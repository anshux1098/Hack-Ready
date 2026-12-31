import type { StageType } from "./types";

export interface PlatformDiscoveredMilestone {
  title: string;
  stage_type: StageType;
  due_at_utc: string;
  original_timezone: string;
  is_date_only: boolean;
  is_tbd: boolean;
}

export interface PlatformAdapterResult {
  platform: "unstop" | "luma" | "devpost" | "devfolio";
  title?: string;
  text: string;
  milestones: PlatformDiscoveredMilestone[];
  prizeBreakdown: string[];
  prizePool?: string;
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function stripHtmlBasic(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
    .replace(/<\/?(?:p|div|section|article|li|tr|h[1-6]|br|hr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8377;/gi, "â‚¹")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function inferStageType(title: string): StageType {
  const lower = title.toLowerCase();
  if (/ppt|idea|proposal|abstract|concept|deck|round\s*1/.test(lower)) {
    return "idea_ppt";
  }
  if (/coding|quiz|assessment|test|mcq|hackerrank/.test(lower)) {
    return "coding_round";
  }
  if (/prototype|build|mvp|development|round\s*2|video|demo/.test(lower)) {
    return "prototype";
  }
  if (/finale|pitch|jury|grand\s*final|presentation/.test(lower)) {
    return "pitch";
  }
  if (/team|regist/.test(lower)) {
    return "team_lock";
  }
  return "submission";
}

function formatInr(amount: number): string {
  return `â‚¹${amount.toLocaleString("en-IN")}`;
}

export function extractUnstopCompetitionId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/unstop\.com$/i.test(parsed.hostname) && !/\.unstop\.com$/i.test(parsed.hostname)) {
      return null;
    }
    const shortMatch = parsed.pathname.match(/\/o\/(\d+)/i);
    if (shortMatch) return shortMatch[1];
    const slugMatch = parsed.pathname.match(/-(\d+)\/?$/);
    if (slugMatch) return slugMatch[1];
    return null;
  } catch {
    return null;
  }
}


export async function fetchUnstopCompetition(
  url: string
): Promise<PlatformAdapterResult | null> {
  const compId = extractUnstopCompetitionId(url);
  if (!compId) return null;

  const res = await fetch(`https://unstop.com/api/public/competition/${compId}`, {
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;

  const json = (await res.json()) as {
    data?: {
      competition?: {
        title?: string;
        details?: string;
        end_date?: string;
        regnRequirements?: { end_regn_dt?: string };
        prizes?: Array<{
          rank?: string;
          cash?: number | null;
          others?: string | null;
          currency?: string | null;
        }>;
        rounds?: Array<{
          details?: Array<{
            title?: string;
            start_date?: string;
            end_date?: string;
            display_text?: string;
            description?: string;
          }>;
        }>;
      };
    };
  };

  const c = json.data?.competition;
  if (!c) return null;

  const sections: string[] = [];
  if (c.details) {
    sections.push(stripHtmlBasic(c.details));
  }

  const milestones: PlatformDiscoveredMilestone[] = [];
  const regEnd = c.regnRequirements?.end_regn_dt;
  if (regEnd) {
    const d = new Date(regEnd);
    if (!Number.isNaN(d.getTime())) {
      milestones.push({
        title: "Registration Closes",
        stage_type: "registration",
        due_at_utc: d.toISOString(),
        original_timezone: "Asia/Kolkata",
        is_date_only: false,
        is_tbd: false,
      });
    }
  }

  const roundLines: string[] = [];
  for (const r of c.rounds ?? []) {
    const det = r.details?.[0];
    if (!det?.title) continue;
    const title = det.title.trim();
    const endDateStr = det.end_date || det.start_date;
    if (endDateStr) {
      const d = new Date(endDateStr);
      if (!Number.isNaN(d.getTime())) {
        milestones.push({
          title,
          stage_type: inferStageType(title),
          due_at_utc: d.toISOString(),
          original_timezone: "Asia/Kolkata",
          is_date_only: false,
          is_tbd: false,
        });
      }
    }
    const roundBody = stripHtmlBasic(det.display_text || det.description || "");
    if (roundBody) {
      roundLines.push(`${title}\n${roundBody}`);
    }
  }

  if (roundLines.length > 0) {
    sections.push(`Submission Requirements\n${roundLines.join("\n\n")}`);
  }

  const prizeBreakdown: string[] = [];
  let totalCash = 0;
  for (const p of c.prizes ?? []) {
    const isInr = !p.currency || p.currency.includes("rupee") || p.currency.toLowerCase() === "inr";
    const parts: string[] = [];
    if (p.rank) parts.push(p.rank.trim());
    if (typeof p.cash === "number" && p.cash > 0) {
      if (isInr && !(p.rank || "").toLowerCase().includes("top ")) {
        totalCash += p.cash;
      }
      parts.push(isInr ? `${formatInr(p.cash)} cash` : `${p.cash} cash`);
    }
    if (p.others && p.others.trim()) {
      parts.push(stripHtmlBasic(p.others));
    }
    if (parts.length > 0) {
      prizeBreakdown.push(parts.join(": "));
    }
  }

  if (prizeBreakdown.length > 0) {
    sections.push(`Prizes\n${prizeBreakdown.map((p) => `- ${p}`).join("\n")}`);
  }

  return {
    platform: "unstop",
    title: c.title?.trim(),
    text: sections.join("\n\n").trim(),
    milestones,
    prizeBreakdown,
    prizePool: totalCash > 0 ? formatInr(totalCash) : undefined,
  };
}

function walkProseMirror(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (typeof n.text === "string") return n.text;
  if (!Array.isArray(n.content)) return "";
  const inner = n.content.map(walkProseMirror).join("");
  if (n.type === "paragraph" || n.type === "heading" || n.type === "listItem") {
    return `${inner}\n`;
  }
  return inner;
}

export function isLumaUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === "luma.com" || h === "lu.ma" || h.endsWith(".luma.com");
  } catch {
    return false;
  }
}

export async function fetchLumaEvent(
  url: string
): Promise<PlatformAdapterResult | null> {
  if (!isLumaUrl(url)) return null;

  const res = await fetch(url, {
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/i
  );
  if (!match) return null;

  try {
    const data = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          initialData?: {
            data?: {
              event?: { name?: string; start_at?: string; end_at?: string };
              description_mirror?: unknown;
            };
          };
        };
      };
    };

    const inner = data.props?.pageProps?.initialData?.data;
    if (!inner) return null;

    const text = walkProseMirror(inner.description_mirror).trim();
    const milestones: PlatformDiscoveredMilestone[] = [];
    if (inner.event?.start_at) {
      const d = new Date(inner.event.start_at);
      if (!Number.isNaN(d.getTime())) {
        milestones.push({
          title: "Event Starts",
          stage_type: "prototype",
          due_at_utc: d.toISOString(),
          original_timezone: "Asia/Kolkata",
          is_date_only: false,
          is_tbd: false,
        });
      }
    }
    if (inner.event?.end_at) {
      const d = new Date(inner.event.end_at);
      if (!Number.isNaN(d.getTime())) {
        milestones.push({
          title: "Event Ends / Final Submission",
          stage_type: "submission",
          due_at_utc: d.toISOString(),
          original_timezone: "Asia/Kolkata",
          is_date_only: false,
          is_tbd: false,
        });
      }
    }

    return {
      platform: "luma",
      title: inner.event?.name?.trim(),
      text,
      milestones,
      prizeBreakdown: [],
    };
  } catch {
    return null;
  }
}

export function isDevpostUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.endsWith(".devpost.com") && h !== "devpost.com" && h !== "www.devpost.com";
  } catch {
    return false;
  }
}

export async function fetchDevpostHackathon(
  url: string
): Promise<PlatformAdapterResult | null> {
  if (!isDevpostUrl(url)) return null;

  const res = await fetch(url, {
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const text = stripHtmlBasic(html);
  if (text.length < 180) return null;

  const titleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
  const title = titleMatch?.[1]?.replace(/\s*\|\s*Devpost\s*$/i, "").trim();

  const prizeBreakdown: string[] = [];
  const prizeMatches = html.matchAll(/<span[^>]*data-currency-value[^>]*>([^<]+)<\/span>/gi);
  for (const pm of prizeMatches) {
    const val = stripHtmlBasic(pm[1]);
    if (val) prizeBreakdown.push(val);
  }
  const prizePool = prizeBreakdown[0];

  const milestones: PlatformDiscoveredMilestone[] = [];
  const deadlineMatch = html.match(
    /submission[_\s-]*period[^>]*>[\s\S]{0,200}?([A-Z][a-z]{2}\s+\d{1,2},?\s+20\d{2})/i
  );
  if (deadlineMatch) {
    const d = new Date(deadlineMatch[1]);
    if (!Number.isNaN(d.getTime())) {
      milestones.push({
        title: "Devpost Submission Deadline",
        stage_type: "submission",
        due_at_utc: d.toISOString(),
        original_timezone: "UTC",
        is_date_only: true,
        is_tbd: false,
      });
    }
  }

  return {
    platform: "devpost",
    title,
    text,
    milestones,
    prizeBreakdown: prizeBreakdown.slice(0, 6),
    prizePool,
  };
}

export function isDevfolioUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.endsWith(".devfolio.co") && h !== "devfolio.co" && h !== "www.devfolio.co";
  } catch {
    return false;
  }
}

export async function fetchDevfolioHackathon(
  url: string
): Promise<PlatformAdapterResult | null> {
  if (!isDevfolioUrl(url)) return null;

  const res = await fetch(url, {
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/i
  );
  if (!nextDataMatch) {
    const fallbackText = stripHtmlBasic(html);
    return fallbackText.length >= 250
      ? { platform: "devfolio", text: fallbackText, milestones: [], prizeBreakdown: [] }
      : null;
  }

  try {
    const data = JSON.parse(nextDataMatch[1]) as {
      props?: {
        pageProps?: {
          hackathon?: {
            name?: string;
            desc?: string;
            tagline?: string;
            starts_at?: string;
            ends_at?: string;
            prize_pool?: string | number;
            themes?: Array<{ name?: string }>;
          };
        };
      };
    };

    const h = data.props?.pageProps?.hackathon;
    if (!h) return null;

    const parts: string[] = [];
    if (h.tagline) parts.push(h.tagline);
    if (h.desc) parts.push(stripHtmlBasic(h.desc));
    if (Array.isArray(h.themes) && h.themes.length > 0) {
      parts.push(`Topics\n${h.themes.map((t) => `- ${t.name}`).join("\n")}`);
    }

    const milestones: PlatformDiscoveredMilestone[] = [];
    if (h.starts_at) {
      const d = new Date(h.starts_at);
      if (!Number.isNaN(d.getTime())) {
        milestones.push({
          title: "Hackathon Starts",
          stage_type: "prototype",
          due_at_utc: d.toISOString(),
          original_timezone: "Asia/Kolkata",
          is_date_only: false,
          is_tbd: false,
        });
      }
    }
    if (h.ends_at) {
      const d = new Date(h.ends_at);
      if (!Number.isNaN(d.getTime())) {
        milestones.push({
          title: "Final Submission",
          stage_type: "submission",
          due_at_utc: d.toISOString(),
          original_timezone: "Asia/Kolkata",
          is_date_only: false,
          is_tbd: false,
        });
      }
    }

    const prizePool =
      h.prize_pool !== undefined && h.prize_pool !== null && String(h.prize_pool).trim()
        ? String(h.prize_pool).trim()
        : undefined;

    return {
      platform: "devfolio",
      title: h.name?.trim(),
      text: parts.join("\n\n").trim(),
      milestones,
      prizeBreakdown: prizePool ? [prizePool] : [],
      prizePool,
    };
  } catch {
    return null;
  }
}

export async function fetchViaPlatformAdapter(
  url: string
): Promise<PlatformAdapterResult | null> {
  return (
    (await fetchUnstopCompetition(url)) ??
    (await fetchLumaEvent(url)) ??
    (await fetchDevfolioHackathon(url)) ??
    (await fetchDevpostHackathon(url))
  );
}
