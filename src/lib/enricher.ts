import { parseAnnouncementText, type ParsedMilestoneDraft } from "./parser";
import {
  fetchLumaEvent,
  fetchUnstopCompetition,
  type PlatformDiscoveredMilestone,
} from "./platformAdapters";
import type { HackathonTrack, MissionBrief } from "./types";

export interface EnrichInput {
  url?: string;
  rawText?: string;
  hackathonTitle?: string;
}

export interface EnrichResult {
  brief: MissionBrief;
  discoveredMilestones: ParsedMilestoneDraft[];
  structuredMilestones?: PlatformDiscoveredMilestone[];
  discoveredPrizePool?: string;
  platformAdapter?: "unstop" | "luma";
  warning?: string;
  fetchError?: string;
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function htmlToCleanText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "\n")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "\n")
    .replace(/<\/?(?:p|div|section|article|li|tr|h[1-6]|br|hr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8377;/gi, "₹")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isLikelyLoginOrJsWall(text: string): boolean {
  if (text.length < 180) return true;
  const lower = text.toLowerCase();
  const wallSignals = [
    "enable javascript",
    "you need to enable javascript",
    "please sign in",
    "log in to continue",
    "access denied",
    "just a moment...",
    "checking your browser",
  ];
  if (text.length < 700 && wallSignals.some((signal) => lower.includes(signal))) {
    return true;
  }
  // Catch generic SPA SEO boilerplate (e.g. Unstop shell with no rendered content)
  const spaShellSignals = [
    "unstop - competitions, quizzes, hackathons",
    "explore opportunities, hackathons, competitions",
    "window.__initial_state__",
  ];
  if (
    text.length < 900 &&
    spaShellSignals.some((signal) => lower.includes(signal))
  ) {
    return true;
  }
  return false;
}

async function fetchUrlAsText(
  url: string
): Promise<{ text: string; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return {
        text: "",
        error: `Portal returned HTTP ${res.status}. Paste the hackathon details or PDF text below instead.`,
      };
    }

    const contentType = res.headers.get("content-type") || "";
    const raw = await res.text();
    const clean = contentType.includes("text/plain")
      ? raw.trim()
      : htmlToCleanText(raw);

    if (isLikelyLoginOrJsWall(clean)) {
      return {
        text: "",
        error:
          "This portal appears to require login or JavaScript rendering. Copy-paste the hackathon page text or problem statement below for instant extraction.",
      };
    }

    return { text: clean };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return {
      text: "",
      error: `Could not fetch URL (${msg}). Paste the hackathon details or PDF text below instead.`,
    };
  }
}

type SectionKey =
  | "overview"
  | "topics"
  | "tracks"
  | "judging"
  | "rules"
  | "submission"
  | "prizes";

function detectSectionHeading(line: string): SectionKey | null {
  const clean = line
    .replace(/^[#*\-\d.\s]+/, "")
    .replace(/[:\-–—]+$/, "")
    .trim();
  if (clean.length === 0 || clean.length > 65) return null;
  const lower = clean.toLowerCase();

  if (
    /^(?:overview|about(?:\s+the\s+hackathon)?|description|background|introduction)$/.test(
      lower
    )
  ) {
    return "overview";
  }
  if (/^(?:topics?|themes?|domains?|focus\s+areas?|categories)$/.test(lower)) {
    return "topics";
  }
  if (
    /^(?:tracks?|problem\s+statements?|challenges?|tracks?\s*(?:&|and)\s*problem\s+statements?)$/.test(
      lower
    )
  ) {
    return "tracks";
  }
  if (
    /^(?:judging|judging\s+criteria|evaluation|evaluation\s+criteria|scoring|rubric)$/.test(
      lower
    )
  ) {
    return "judging";
  }
  if (
    /^(?:rules?|eligibility|guidelines|rules?\s*(?:&|and)\s*(?:guidelines|eligibility))$/.test(
      lower
    )
  ) {
    return "rules";
  }
  if (
    /^(?:submission|submissions?|submission\s+requirements?|deliverables?|what\s+to\s+submit)$/.test(
      lower
    )
  ) {
    return "submission";
  }
  if (
    /^(?:prizes?|prize\s+pool|prize\s+breakdown|rewards?|awards?)$/.test(lower)
  ) {
    return "prizes";
  }
  return null;
}

function cleanBullet(line: string): string {
  return line
    .replace(/^[\s•*\-–—]+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .trim();
}

function dedupeList(items: string[], max = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= max) break;
  }
  return out;
}

export function extractBriefOffline(
  text: string,
  meta: { url?: string; hackathonTitle?: string } = {}
): MissionBrief {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const buckets: Record<SectionKey, string[]> = {
    overview: [],
    topics: [],
    tracks: [],
    judging: [],
    rules: [],
    submission: [],
    prizes: [],
  };

  let currentSection: SectionKey | null = null;

  for (const line of lines) {
    const heading = detectSectionHeading(line);
    if (heading) {
      currentSection = heading;
      continue;
    }

    // Inline "Track N: ..." / "Challenge N: ..." header
    const inlineTrackHeader = line.match(
      /^(?:track|challenge)\s*#?\d*\s*[:\-–—]\s*(.+)$/i
    );
    if (inlineTrackHeader) {
      currentSection = "tracks";
      buckets.tracks.push(line);
      continue;
    }

    // Continuation lines belonging to the preceding Track header
    const trackDetailMatch = line.match(
      /^(?:problem\s*statement|problem|description|deliverables?|prize)\s*[:\-–—]\s*(.+)$/i
    );
    if (trackDetailMatch && currentSection === "tracks" && buckets.tracks.length > 0) {
      buckets.tracks.push(line);
      continue;
    }

    // Standalone "Problem Statement N: ..." outside an existing track
    const inlineProblemStatement = line.match(
      /^problem\s*statement\s*#?\d*\s*[:\-–—]\s*(.+)$/i
    );
    if (inlineProblemStatement) {
      currentSection = "tracks";
      buckets.tracks.push(line);
      continue;
    }

    // Inline "Overview: ..." / "About: ..."
    const inlineOverview = line.match(
      /^(?:overview|about(?:\s+the\s+hackathon)?)\s*[:\-–—]\s*(.+)$/i
    );
    if (inlineOverview) {
      currentSection = "overview";
      buckets.overview.push(inlineOverview[1].trim());
      continue;
    }

    if (currentSection) {
      buckets[currentSection].push(line);
    } else if (buckets.overview.length < 3 && line.length >= 30 && !/^https?:\/\//i.test(line)) {
      buckets.overview.push(line);
    }
  }

  const overview = (
    buckets.overview.length > 0
      ? buckets.overview.join(" ")
      : lines
          .filter((l) => l.length >= 25 && !/^https?:\/\//i.test(l))
          .slice(0, 3)
          .join(" ")
  )
    .replace(/^(?:overview|about(?:\s+the\s+hackathon)?)\s*:\s*/i, "")
    .trim()
    .slice(0, 600);

  // Parse topics (split comma-separated lists if needed)
  const rawTopics: string[] = [];
  for (const line of buckets.topics) {
    const cleaned = cleanBullet(line);
    if (cleaned.includes(",") && cleaned.length < 140) {
      rawTopics.push(...cleaned.split(",").map((t) => t.trim()));
    } else {
      rawTopics.push(cleaned);
    }
  }
  const topics = dedupeList(rawTopics, 12);

  // Parse tracks (attaching Problem Statement / Description / Deliverables / Prize to preceding Track)
  const tracks: HackathonTrack[] = [];
  const prizeRegex =
    /(?:₹|\$|\b(?:rs\.?|inr|usd)\s*)\s*[\d,]+(?:\.\d+)?(?:\s*(?:k|l|lakh|lakhs|cr)\b)?/i;

  for (const rawLine of buckets.tracks) {
    const cleaned = cleanBullet(rawLine);
    if (cleaned.length < 4) continue;

    const prevTrack = tracks[tracks.length - 1];

    const problemContinuation = cleaned.match(
      /^(?:problem\s*statement|problem|description)\s*[:\-–—]\s*(.+)$/i
    );
    if (problemContinuation && prevTrack) {
      const detail = problemContinuation[1].trim();
      prevTrack.problem_statement = prevTrack.problem_statement
        ? `${prevTrack.problem_statement} ${detail}`
        : detail;
      if (!prevTrack.prize) {
        const pm = detail.match(prizeRegex);
        if (pm) prevTrack.prize = pm[0].trim();
      }
      continue;
    }

    const deliverablesContinuation = cleaned.match(
      /^deliverables?\s*[:\-–—]\s*(.+)$/i
    );
    if (deliverablesContinuation && prevTrack) {
      const items = deliverablesContinuation[1]
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      prevTrack.deliverables = [...(prevTrack.deliverables ?? []), ...items];
      continue;
    }

    const prizeContinuation = cleaned.match(/^(?:prize|reward)\s*[:\-–—]\s*(.+)$/i);
    if (prizeContinuation && prevTrack) {
      prevTrack.prize = prizeContinuation[1].trim();
      continue;
    }

    const withoutPrefix = cleaned
      .replace(/^(?:track|challenge|problem\s*statement)\s*#?\d*\s*[:\-–—]\s*/i, "")
      .trim();
    if (!withoutPrefix) continue;

    const splitMatch = withoutPrefix.match(
      /^([^:–—\-]{3,70}?)\s*(?:[:–—]|\s-\s)\s*(.+)$/
    );
    const title = splitMatch ? splitMatch[1].trim() : withoutPrefix.slice(0, 70);
    const problem_statement = splitMatch ? splitMatch[2].trim() : "";
    const prizeMatch = withoutPrefix.match(prizeRegex);

    tracks.push({
      id: `track-${tracks.length + 1}`,
      title,
      problem_statement,
      prize: prizeMatch ? prizeMatch[0].trim() : undefined,
    });
  }

  for (const t of tracks) {
    if (!t.problem_statement) {
      t.problem_statement = t.title;
    }
  }

  const judging_criteria = dedupeList(buckets.judging.map(cleanBullet), 10);
  const rules = dedupeList(buckets.rules.map(cleanBullet), 12);
  const submission_requirements = dedupeList(
    buckets.submission.map(cleanBullet),
    10
  );
  const prize_breakdown = dedupeList(buckets.prizes.map(cleanBullet), 8);

  return {
    overview:
      overview ||
      (meta.hackathonTitle
        ? `Mission brief for ${meta.hackathonTitle}.`
        : ""),
    topics,
    tracks: tracks.slice(0, 12),
    judging_criteria,
    rules,
    submission_requirements,
    prize_breakdown,
    source_url: meta.url,
    enriched_at: new Date().toISOString(),
    enrichment_source: "offline",
  };
}

async function extractBriefWithGemini(
  text: string,
  meta: { url?: string; hackathonTitle?: string }
): Promise<{ brief: MissionBrief; prizePool?: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY not configured");
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = `You are extracting a structured Hackathon Mission Brief from raw hackathon text.
Hackathon title hint: ${meta.hackathonTitle || "Unknown"}
Return ONLY valid JSON matching this exact schema:
{
  "overview": "2-3 sentence concise summary of the hackathon",
  "topics": ["short topic tags like AI, FinTech, Voice"],
  "tracks": [
    {
      "id": "track-1",
      "title": "Track or Problem Statement Title",
      "problem_statement": "Concise description of what to build",
      "deliverables": ["optional deliverable"],
      "prize": "optional track prize"
    }
  ],
  "judging_criteria": ["Criterion (weight if mentioned)"],
  "rules": ["Key rule or eligibility constraint"],
  "submission_requirements": ["Required deliverable like GitHub repo, 3-min demo video, PPT"],
  "prize_breakdown": ["1st place: ...", "2nd place: ..."],
  "prize_pool": "Total prize pool string if mentioned, else empty string"
}

Raw hackathon content:
${text.slice(0, 24000)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) {
    throw new Error("Empty Gemini response");
  }

  const parsed = JSON.parse(jsonText) as Partial<MissionBrief> & {
    prize_pool?: string;
  };

  const tracks: HackathonTrack[] = Array.isArray(parsed.tracks)
    ? parsed.tracks
        .filter((t) => t && typeof t.title === "string" && t.title.trim())
        .map((t, idx) => ({
          id: typeof t.id === "string" && t.id.trim() ? t.id.trim() : `track-${idx + 1}`,
          title: t.title.trim(),
          problem_statement:
            typeof t.problem_statement === "string" ? t.problem_statement.trim() : "",
          deliverables: Array.isArray(t.deliverables)
            ? t.deliverables.filter((d): d is string => typeof d === "string")
            : undefined,
          prize: typeof t.prize === "string" && t.prize.trim() ? t.prize.trim() : undefined,
        }))
    : [];

  const toStringList = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      : [];

  return {
    brief: {
      overview: typeof parsed.overview === "string" ? parsed.overview.trim() : "",
      topics: toStringList(parsed.topics),
      tracks,
      judging_criteria: toStringList(parsed.judging_criteria),
      rules: toStringList(parsed.rules),
      submission_requirements: toStringList(parsed.submission_requirements),
      prize_breakdown: toStringList(parsed.prize_breakdown),
      source_url: meta.url,
      enriched_at: new Date().toISOString(),
      enrichment_source: "gemini",
    },
    prizePool:
      typeof parsed.prize_pool === "string" && parsed.prize_pool.trim()
        ? parsed.prize_pool.trim()
        : undefined,
  };
}

export async function enrichFromUrlOrText(
  input: EnrichInput
): Promise<EnrichResult> {
  let combinedText = (input.rawText || "").trim();
  let fetchError: string | undefined;
  let warning: string | undefined;
  let structuredMilestones: PlatformDiscoveredMilestone[] | undefined;
  let structuredPrizeBreakdown: string[] = [];
  let structuredPrizePool: string | undefined;
  let platformAdapter: "unstop" | "luma" | undefined;

  if (input.url && input.url.trim()) {
    const cleanUrl = input.url.trim();
    // Try native zero-auth platform adapters first (Unstop public API, Luma __NEXT_DATA__)
    try {
      const adapterResult =
        (await fetchUnstopCompetition(cleanUrl)) ??
        (await fetchLumaEvent(cleanUrl));
      if (adapterResult && adapterResult.text) {
        platformAdapter = adapterResult.platform;
        combinedText = combinedText
          ? `${combinedText}\n\n${adapterResult.text}`
          : adapterResult.text;
        if (adapterResult.milestones.length > 0) {
          structuredMilestones = adapterResult.milestones;
        }
        if (adapterResult.prizeBreakdown.length > 0) {
          structuredPrizeBreakdown = adapterResult.prizeBreakdown;
        }
        if (adapterResult.prizePool) {
          structuredPrizePool = adapterResult.prizePool;
        }
      }
    } catch {
      // Fall through to standard HTML fetch
    }

    if (!platformAdapter) {
      const fetched = await fetchUrlAsText(cleanUrl);
      if (fetched.error) {
        fetchError = fetched.error;
        if (!combinedText) {
          warning = fetched.error;
        }
      } else if (fetched.text) {
        combinedText = combinedText
          ? `${combinedText}\n\n${fetched.text}`
          : fetched.text;
      }
    }
  }

  if (!combinedText) {
    return {
      brief: {
        overview: "",
        topics: [],
        tracks: [],
        judging_criteria: [],
        rules: [],
        submission_requirements: [],
        prize_breakdown: [],
        source_url: input.url,
        enriched_at: new Date().toISOString(),
        enrichment_source: "offline",
      },
      discoveredMilestones: [],
      warning:
        warning ||
        "No text could be extracted. Paste the hackathon description or problem statement to enrich.",
      fetchError,
    };
  }

  const parsedHints = parseAnnouncementText(combinedText);

  if (process.env.GEMINI_API_KEY) {
    try {
      const geminiResult = await extractBriefWithGemini(combinedText, {
        url: input.url,
        hackathonTitle: input.hackathonTitle,
      });
      return {
        brief: {
          ...geminiResult.brief,
          prize_breakdown:
            geminiResult.brief.prize_breakdown.length > 0
              ? geminiResult.brief.prize_breakdown
              : structuredPrizeBreakdown,
        },
        discoveredMilestones: parsedHints.milestones,
        structuredMilestones,
        discoveredPrizePool:
          structuredPrizePool ||
          geminiResult.prizePool ||
          parsedHints.prize_pool ||
          undefined,
        platformAdapter,
        warning,
        fetchError,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gemini call failed";
      warning = `Gemini enrichment unavailable (${msg}); used offline extractor.`;
    }
  }

  const offlineBrief = extractBriefOffline(combinedText, {
    url: input.url,
    hackathonTitle: input.hackathonTitle,
  });

  if (
    structuredPrizeBreakdown.length > 0 &&
    offlineBrief.prize_breakdown.length === 0
  ) {
    offlineBrief.prize_breakdown = structuredPrizeBreakdown;
  }

  return {
    brief: offlineBrief,
    discoveredMilestones: parsedHints.milestones,
    structuredMilestones,
    discoveredPrizePool:
      structuredPrizePool || parsedHints.prize_pool || undefined,
    platformAdapter,
    warning,
    fetchError,
  };
}
