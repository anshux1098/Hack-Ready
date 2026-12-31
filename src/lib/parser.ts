import type {
  HackathonLinks,
  HackathonMode,
  Platform,
  Priority,
  StageType,
} from "./types";

export interface ParsedMilestoneDraft {
  title: string;
  stage_type: StageType;
  dueLocal: string;
  is_date_only: boolean;
  is_tbd: boolean;
}

export interface ParsedAnnouncement {
  title: string;
  platform: Platform;
  mode: HackathonMode;
  location: string;
  prize_pool: string;
  links: HackathonLinks;
  milestones: ParsedMilestoneDraft[];
  notes: string;
  detectedHints: string[];
}

export interface HackathonTemplate {
  id: string;
  name: string;
  subtitle: string;
  platform: Platform;
  mode: HackathonMode;
  priority: Priority;
  milestones: Array<{
    title: string;
    stage_type: StageType;
    offsetDays: number;
    hour?: number;
  }>;
  checklist: string[];
}

export const HACKATHON_TEMPLATES: HackathonTemplate[] = [
  {
    id: "unstop-3-round",
    name: "Unstop 3-Round",
    subtitle: "PPT → Prototype → Final Pitch",
    platform: "unstop",
    mode: "online",
    priority: "high",
    milestones: [
      { title: "Round 1: Idea & PPT Submission", stage_type: "idea_ppt", offsetDays: 2, hour: 23 },
      { title: "Round 2: Working Prototype Freeze", stage_type: "prototype", offsetDays: 6, hour: 23 },
      { title: "Grand Finale Live Pitch", stage_type: "pitch", offsetDays: 10, hour: 18 },
    ],
    checklist: [
      "Download official Unstop PPT template",
      "Problem statement & architecture slide ready",
      "GitHub repo public with clean README",
      "3-min demo video uploaded & playable",
      "Submitted on Unstop before cutoff",
    ],
  },
  {
    id: "hackerrank-contest",
    name: "HackerRank Contest",
    subtitle: "Timed online coding challenge",
    platform: "hackerrank",
    mode: "online",
    priority: "medium",
    milestones: [
      { title: "Coding Window Closes", stage_type: "coding_round", offsetDays: 2, hour: 22 },
    ],
    checklist: [
      "Verify HackerRank handle & registered email",
      "Check language/compiler & test environment",
      "Warm up on 2–3 medium DSA problems",
      "Complete timed coding round",
    ],
  },
  {
    id: "sprint-24h",
    name: "24h / 36h Sprint",
    subtitle: "Fast weekend offline/hybrid hack",
    platform: "college",
    mode: "offline",
    priority: "high",
    milestones: [
      { title: "Team Lock & Track Selection", stage_type: "team_lock", offsetDays: 1, hour: 18 },
      { title: "Mid-Hack Mentor Checkpoint", stage_type: "prototype", offsetDays: 2, hour: 14 },
      { title: "Code Freeze & Portal Submit", stage_type: "submission", offsetDays: 3, hour: 10 },
      { title: "Final Jury Demo", stage_type: "pitch", offsetDays: 3, hour: 14 },
    ],
    checklist: [
      "Confirm college ID / gate pass & charger",
      "Repo initialized with deployment pipeline",
      "Live demo tested on incognito browser",
      "3-minute pitch script & backup video ready",
    ],
  },
  {
    id: "devfolio-build",
    name: "Devfolio / Devpost",
    subtitle: "Async buildathon + demo video",
    platform: "devfolio",
    mode: "online",
    priority: "medium",
    milestones: [
      { title: "Team & Project Profile Setup", stage_type: "team_lock", offsetDays: 2, hour: 23 },
      { title: "Final Project & Video Submission", stage_type: "submission", offsetDays: 7, hour: 23 },
    ],
    checklist: [
      "Project tagline, banner & tech stack tags",
      "GitHub repo public with setup instructions",
      "Live deployment URL verified",
      "Demo video uploaded (YouTube/Loom)",
      "Submitted on Devfolio / Devpost",
    ],
  },
];

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function offsetDaysToLocalInput(offsetDays: number, hour = 23): string {
  const d = new Date(Date.now() + offsetDays * 24 * 3600 * 1000);
  d.setHours(hour, 59, 0, 0);
  return toLocalDatetimeInput(d);
}

function detectPlatform(text: string): Platform {
  const lower = text.toLowerCase();
  if (lower.includes("unstop.com") || lower.includes("dare2compete") || /\bunstop\b/.test(lower)) {
    return "unstop";
  }
  if (lower.includes("sarvam.ai") || /\bsarvam\b/.test(lower)) {
    return "sarvam";
  }
  if (lower.includes("hackerrank.com") || /\bhackerrank\b/.test(lower)) {
    return "hackerrank";
  }
  if (lower.includes("devfolio.co") || /\bdevfolio\b/.test(lower)) {
    return "devfolio";
  }
  if (lower.includes("devpost.com") || /\bdevpost\b/.test(lower)) {
    return "devpost";
  }
  if (lower.includes("hackerearth.com") || /\bhackerearth\b/.test(lower)) {
    return "hackerearth";
  }
  if (lower.includes("mlh.io") || /\bmlh\b/.test(lower)) {
    return "mlh";
  }
  if (lower.includes("lu.ma") || /\bluma\b/.test(lower)) {
    return "luma";
  }
  if (lower.includes("forms.gle") || lower.includes("docs.google.com/forms") || /\bcollege\b|\bcampus\b/.test(lower)) {
    return "college";
  }
  return "other";
}

function detectStageType(context: string): { stage: StageType; label: string } {
  const lower = context.toLowerCase();
  if (/ppt|pitch\s*deck|idea|abstract/.test(lower)) {
    return { stage: "idea_ppt", label: "Idea / PPT Round" };
  }
  if (/coding|contest|test|assessment|hackerrank|dsa|algorithm/.test(lower)) {
    return { stage: "coding_round", label: "Coding Round" };
  }
  if (/prototype|freeze|mvp|build/.test(lower)) {
    return { stage: "prototype", label: "Prototype Freeze" };
  }
  if (/pitch|finale|demo|jury|presentation/.test(lower)) {
    return { stage: "pitch", label: "Final Pitch & Demo" };
  }
  if (/team\s*(lock|formation|freeze)/.test(lower)) {
    return { stage: "team_lock", label: "Team Lock" };
  }
  if (/regist/.test(lower)) {
    return { stage: "registration", label: "Registration Closes" };
  }
  if (/round\s*1\b/.test(lower)) {
    return { stage: "idea_ppt", label: "Round 1" };
  }
  if (/round\s*2\b/.test(lower)) {
    return { stage: "prototype", label: "Round 2" };
  }
  if (/round\s*3\b/.test(lower)) {
    return { stage: "pitch", label: "Round 3" };
  }
  return { stage: "submission", label: "Submission Deadline" };
}

function parseTimeFromLine(line: string): { hours: number; minutes: number; hasTime: boolean } {
  const m12 = line.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  if (m12) {
    let h = parseInt(m12[1], 10);
    const min = m12[2] ? parseInt(m12[2], 10) : 0;
    if (h >= 1 && h <= 12 && min >= 0 && min <= 59) {
      const ampm = m12[3].replace(/\./g, "").toLowerCase();
      if (ampm === "pm" && h < 12) h += 12;
      if (ampm === "am" && h === 12) h = 0;
      return { hours: h, minutes: min, hasTime: true };
    }
  }
  const m24 = line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24) {
    return {
      hours: parseInt(m24[1], 10),
      minutes: parseInt(m24[2], 10),
      hasTime: true,
    };
  }
  if (/\bmidnight\b/i.test(line)) {
    return { hours: 23, minutes: 59, hasTime: true };
  }
  if (/\bnoon\b/i.test(line)) {
    return { hours: 12, minutes: 0, hasTime: true };
  }
  return { hours: 23, minutes: 59, hasTime: false };
}

function buildValidatedDate(
  year: number,
  monthIndex: number,
  day: number,
  hours: number,
  minutes: number
): Date | null {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const d = new Date(year, monthIndex, day, hours, minutes, 0, 0);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== monthIndex ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

function resolveDateWithOptionalYear(
  explicitYear: number | null,
  monthIndex: number,
  day: number,
  hours: number,
  minutes: number,
  referenceDate: Date
): Date | null {
  if (explicitYear !== null) {
    return buildValidatedDate(explicitYear, monthIndex, day, hours, minutes);
  }
  const refYear = referenceDate.getFullYear();
  const candidate = buildValidatedDate(refYear, monthIndex, day, hours, minutes);
  if (!candidate) {
    // Handle Feb 29 when refYear is not a leap year
    return buildValidatedDate(refYear + 1, monthIndex, day, hours, minutes);
  }
  const sixtyDaysMs = 60 * 24 * 3600 * 1000;
  if (referenceDate.getTime() - candidate.getTime() > sixtyDaysMs) {
    const nextYear = buildValidatedDate(refYear + 1, monthIndex, day, hours, minutes);
    if (nextYear) return nextYear;
  }
  return candidate;
}

function extractDateFromLine(line: string, referenceDate: Date): { date: Date; isDateOnly: boolean } | null {
  const cleanLine = line.replace(/https?:\/\/[^\s)>\]"']+/gi, " ");
  const { hours, minutes, hasTime } = parseTimeFromLine(cleanLine);

  // Pattern 1: "28 Dec 2026" or "28th December" or "28th Dec 11:59 PM IST"
  const p1 = cleanLine.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:[,\s]+(20\d{2}))?\b/i
  );
  if (p1) {
    const day = parseInt(p1[1], 10);
    const month = MONTHS[p1[2].toLowerCase()];
    const year = p1[3] ? parseInt(p1[3], 10) : null;
    const d = resolveDateWithOptionalYear(year, month, day, hours, minutes, referenceDate);
    if (d) {
      return { date: d, isDateOnly: !hasTime };
    }
  }

  // Pattern 2: "Dec 28, 2026" or "December 28" or "Dec 29"
  const p2 = cleanLine.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:[,\s]+(20\d{2}))?\b/i
  );
  if (p2) {
    const month = MONTHS[p2[1].toLowerCase()];
    const day = parseInt(p2[2], 10);
    const year = p2[3] ? parseInt(p2[3], 10) : null;
    const d = resolveDateWithOptionalYear(year, month, day, hours, minutes, referenceDate);
    if (d) {
      return { date: d, isDateOnly: !hasTime };
    }
  }

  // Pattern 3: ISO "2026-12-28"
  const p3 = cleanLine.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (p3) {
    const d = buildValidatedDate(
      parseInt(p3[1], 10),
      parseInt(p3[2], 10) - 1,
      parseInt(p3[3], 10),
      hours,
      minutes
    );
    if (d) {
      return { date: d, isDateOnly: !hasTime };
    }
  }

  // Pattern 4: Indian DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (also 2-digit year DD/MM/YY)
  const p4 = cleanLine.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2}|\d{2})\b/);
  if (p4) {
    let day = parseInt(p4[1], 10);
    let month = parseInt(p4[2], 10);
    let year = parseInt(p4[3], 10);
    if (year < 100) year += 2000;
    // Gracefully handle unambiguous US MM/DD/YYYY when second number > 12
    if (month > 12 && day <= 12) {
      [day, month] = [month, day];
    }
    const d = buildValidatedDate(year, month - 1, day, hours, minutes);
    if (d) {
      return { date: d, isDateOnly: !hasTime };
    }
  }

  // Pattern 5: "tomorrow"
  if (/\btomorrow\b/i.test(cleanLine)) {
    const d = new Date(referenceDate.getTime() + 24 * 3600 * 1000);
    d.setHours(hours, minutes, 0, 0);
    return { date: d, isDateOnly: !hasTime };
  }

  // Pattern 6: "today"
  if (/\btoday\b/i.test(cleanLine)) {
    const d = new Date(referenceDate.getTime());
    d.setHours(hours, minutes, 0, 0);
    return { date: d, isDateOnly: !hasTime };
  }

  return null;
}

const KNOWN_PORTAL_DOMAINS = [
  "unstop.com",
  "dare2compete.com",
  "sarvam.ai",
  "hackerrank.com",
  "devfolio.co",
  "devpost.com",
  "hackerearth.com",
  "mlh.io",
  "lu.ma",
  "forms.gle",
  "docs.google.com/forms",
];

export function parseAnnouncementText(
  rawText: string,
  referenceDate: Date = new Date()
): ParsedAnnouncement {
  const text = rawText.trim();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const detectedHints: string[] = [];
  const platform = detectPlatform(text);
  if (platform !== "other") {
    detectedHints.push(`Platform: ${platform}`);
  }

  // Extract & deduplicate URLs without letting duplicate categorized URLs spill into portal
  const urls = text.match(/https?:\/\/[^\s)>\]"']+/gi) ?? [];
  const links: HackathonLinks = {};
  const seenUrls = new Set<string>();
  const genericPortalCandidates: string[] = [];

  for (const url of urls) {
    const clean = url.replace(/[.,;!?:]+$/, "");
    const normalizedKey = clean.replace(/\/+$/, "").toLowerCase();
    if (seenUrls.has(normalizedKey)) continue;
    seenUrls.add(normalizedKey);

    const lower = clean.toLowerCase();
    if (lower.includes("github.com")) {
      if (!links.github) links.github = clean;
    } else if (
      lower.includes("discord.gg") ||
      lower.includes("discord.com") ||
      lower.includes("chat.whatsapp.com") ||
      lower.includes("t.me/")
    ) {
      if (!links.community) links.community = clean;
    } else if (
      lower.includes("figma.com") ||
      lower.includes("canva.com") ||
      lower.includes("docs.google.com/presentation")
    ) {
      if (!links.deck) links.deck = clean;
    } else if (
      lower.includes("youtube.com") ||
      lower.includes("youtu.be") ||
      lower.includes("loom.com")
    ) {
      if (!links.demo) links.demo = clean;
    } else if (KNOWN_PORTAL_DOMAINS.some((domain) => lower.includes(domain))) {
      if (!links.portal) links.portal = clean;
    } else {
      genericPortalCandidates.push(clean);
    }
  }

  if (!links.portal && genericPortalCandidates.length > 0) {
    links.portal = genericPortalCandidates[0];
  }

  if (Object.keys(links).length > 0) {
    detectedHints.push(`${Object.keys(links).length} link(s) found`);
  }

  // Mode detection
  const lowerAll = text.toLowerCase();
  let mode: HackathonMode = "online";
  if (/\bhybrid\b/.test(lowerAll)) {
    mode = "hybrid";
  } else if (/\boffline\b|\bin-person\b|\bon-campus\b|\bvenue\b/.test(lowerAll)) {
    mode = "offline";
  }

  // Location extraction (if explicitly labeled)
  let location = "";
  const locationLine = lines.find((l) => /^(?:venue|location)\s*:/i.test(l));
  if (locationLine) {
    location = locationLine
      .replace(/^(?:venue|location)\s*:\s*/i, "")
      .trim()
      .slice(0, 80);
  }

  // Prize pool detection (e.g. ₹1,00,000, ₹1.5 Lakhs, Rs. 50,000, INR 2L, $10,000, USD 5K, 50,000 INR)
  let prize_pool = "";
  const prizePrefixed = text.match(
    /(?:₹|\$|\b(?:rs\.?|inr|usd)\s*)\s*[\d,]+(?:\.\d+)?(?:\s*(?:k|l|lac|lacs|lakh|lakhs|cr|crore|crores|m|million)\b)?/i
  );
  const prizeSuffixed = !prizePrefixed
    ? text.match(
        /\b[\d,]+(?:\.\d+)?(?:\s*(?:k|l|lac|lacs|lakh|lakhs|cr|crore|crores|m|million))?\s*(?:inr|usd|rs\.?)\b/i
      )
    : null;
  const prizeMatch = prizePrefixed ?? prizeSuffixed;
  if (prizeMatch) {
    prize_pool = prizeMatch[0].trim();
    detectedHints.push(`Prize: ${prize_pool}`);
  }

  // Title extraction: prefer Subject: line or first non-URL, non-greeting, non-header line
  let title = "";
  const subjectLine = lines.find((l) => /^subject\s*:/i.test(l));
  if (subjectLine) {
    title = subjectLine.replace(/^subject\s*:\s*/i, "").trim();
  } else {
    const candidate = lines.find(
      (l) =>
        !/^https?:\/\//i.test(l) &&
        !/^(from|to|cc|bcc|date|sent|reply-to)\s*:/i.test(l) &&
        !/^(hi|hello|dear|hey|greetings)\b/i.test(l) &&
        l.length >= 4 &&
        l.length <= 100
    );
    title = candidate ?? lines[0]?.slice(0, 80) ?? "";
  }
  // Clean common email prefixes from title
  title = title
    .replace(/^(?:(?:re|fwd|fw)\s*:\s*)+/i, "")
    .replace(
      /^(?:registration confirmed for|you['’]re registered for|welcome to|invitation\s*:?)\s*:?\s*/i,
      ""
    )
    .replace(/[*#`]+/g, "")
    .trim();

  // Extract milestones line-by-line (also splitting inline round separators like "|" or ";")
  const milestones: ParsedMilestoneDraft[] = [];
  const seenKeys = new Set<string>();

  for (const line of lines) {
    const withoutUrls = line.replace(/https?:\/\/[^\s)>\]"']+/gi, " ").trim();
    if (!withoutUrls) continue;

    const segments = /[|;•]/.test(withoutUrls)
      ? withoutUrls.split(/\s*[|;•]\s*/).filter(Boolean)
      : [withoutUrls];

    for (const segment of segments) {
      const extracted = extractDateFromLine(segment, referenceDate);
      if (!extracted) continue;
      const { stage, label } = detectStageType(segment);
      const dueLocal = toLocalDatetimeInput(extracted.date);
      const dedupKey = `${stage}-${dueLocal.slice(0, 13)}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      milestones.push({
        title: label,
        stage_type: stage,
        dueLocal,
        is_date_only: extracted.isDateOnly,
        is_tbd: false,
      });
    }
  }

  if (milestones.length > 0) {
    detectedHints.push(`${milestones.length} deadline(s) extracted`);
  }

  return {
    title,
    platform,
    mode,
    location,
    prize_pool,
    links,
    milestones,
    notes: text.slice(0, 600),
    detectedHints,
  };
}
