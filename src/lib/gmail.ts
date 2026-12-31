import {
  createHackathon,
  createPendingUpdate,
  getAppSettings,
  getOAuthTokens,
  isEmailProcessed,
  listHackathons,
  listPendingUpdates,
  recordProcessedEmail,
  saveOAuthTokens,
  updateAppSettings,
  type OAuthTokens,
} from "./db";
import { htmlToCleanText } from "./enricher";
import { parseAnnouncementText } from "./parser";
import type { HackathonStatus, PendingUpdate, Platform } from "./types";

export const GMAIL_SEARCH_QUERY =
  "(unstop OR dare2compete OR sarvam OR hackerrank OR devfolio OR devpost OR hackerearth OR mlh OR lu.ma OR hackathon) -category:promotions newer_than:60d";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function getGoogleRedirectUri(requestUrl?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  if (requestUrl) {
    return new URL("/api/auth/google/callback", requestUrl).toString();
  }
  return "http://localhost:3000/api/auth/google/callback";
}

export function buildGoogleAuthUrl(redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string
): Promise<OAuthTokens> {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google token exchange failed (${res.status}): ${text}`);
  }

  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
  };

  const tokens: OAuthTokens = {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expiry_date: json.expires_in
      ? Date.now() + json.expires_in * 1000
      : undefined,
    scope: json.scope,
    token_type: json.token_type,
  };

  saveOAuthTokens(tokens);
  return tokens;
}

export async function getValidAccessToken(): Promise<string | null> {
  const tokens = getOAuthTokens();
  if (!tokens) return null;

  const isExpired =
    tokens.expiry_date !== undefined && Date.now() >= tokens.expiry_date - 60000;

  if (!isExpired) {
    return tokens.access_token;
  }

  if (!tokens.refresh_token || !isGoogleOAuthConfigured()) {
    return null;
  }

  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    refresh_token: tokens.refresh_token,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    return null;
  }

  const json = (await res.json()) as {
    access_token: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
  };

  const refreshed: OAuthTokens = {
    ...tokens,
    access_token: json.access_token,
    expiry_date: json.expires_in
      ? Date.now() + json.expires_in * 1000
      : undefined,
    scope: json.scope ?? tokens.scope,
    token_type: json.token_type ?? tokens.token_type,
  };
  saveOAuthTokens(refreshed);
  return refreshed.access_token;
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id: string;
  threadId?: string;
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: Array<{ name: string; value: string }>;
    mimeType?: string;
    body?: { data?: string };
    parts?: GmailMessagePart[];
  };
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function extractBodyFromPayload(part?: GmailMessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts && part.parts.length > 0) {
    for (const child of part.parts) {
      if (child.mimeType === "text/plain" && child.body?.data) {
        return decodeBase64Url(child.body.data);
      }
    }
    for (const child of part.parts) {
      const nested = extractBodyFromPayload(child);
      if (nested) return nested;
    }
  }
  if (part.mimeType === "text/html" && part.body?.data) {
    return htmlToCleanText(decodeBase64Url(part.body.data));
  }
  return "";
}

export interface EmailClassification {
  classification:
    | "new_registration"
    | "deadline_update"
    | "status_update"
    | "irrelevant";
  confidence: number;
  title: string;
  platform: Platform;
  status?: HackathonStatus;
  prize_pool?: string;
  links?: Record<string, string>;
  milestones: Array<{
    title: string;
    stage_type: string;
    due_at_utc: string | null;
    is_date_only?: boolean;
    is_tbd?: boolean;
  }>;
}

function classifyEmailOffline(
  subject: string,
  sender: string,
  body: string,
  receivedAt: Date
): EmailClassification {
  const combined = `Subject: ${subject}\nFrom: ${sender}\n${body}`;
  const lower = combined.toLowerCase();

  const isPromoOrNoise =
    /\bunsubscribe\b/.test(lower) &&
    !/registered|confirmation|shortlisted|selected|submission|round\s*\d|deadline|extended|team/.test(
      lower
    );

  if (isPromoOrNoise) {
    return {
      classification: "irrelevant",
      confidence: 0.2,
      title: subject,
      platform: "other",
      milestones: [],
    };
  }

  const parsed = parseAnnouncementText(combined, receivedAt);
  const milestones = parsed.milestones.map((m) => ({
    title: m.title,
    stage_type: m.stage_type,
    due_at_utc: m.dueLocal ? new Date(m.dueLocal).toISOString() : null,
    is_date_only: m.is_date_only,
    is_tbd: m.is_tbd,
  }));

  if (/\b(shortlisted|selected for|congratulations.*round|eliminated|not selected)\b/.test(lower)) {
    const status: HackathonStatus = /\b(eliminated|not selected)\b/.test(lower)
      ? "eliminated"
      : "shortlisted";
    return {
      classification: "status_update",
      confidence: 0.78,
      title: parsed.title || subject,
      platform: parsed.platform,
      status,
      prize_pool: parsed.prize_pool || undefined,
      links: parsed.links as Record<string, string>,
      milestones,
    };
  }

  if (/\b(extended|rescheduled|updated deadline|new deadline|reminder)\b/.test(lower)) {
    return {
      classification: "deadline_update",
      confidence: 0.75,
      title: parsed.title || subject,
      platform: parsed.platform,
      prize_pool: parsed.prize_pool || undefined,
      links: parsed.links as Record<string, string>,
      milestones,
    };
  }

  const strongRegistration =
    /\b(registration confirmed|successfully registered|you['’]re registered|welcome to|thank you for registering)\b/.test(
      lower
    );

  return {
    classification: "new_registration",
    confidence: strongRegistration && parsed.platform !== "other" ? 0.9 : 0.7,
    title: parsed.title || subject,
    platform: parsed.platform,
    prize_pool: parsed.prize_pool || undefined,
    links: parsed.links as Record<string, string>,
    milestones,
  };
}

async function classifyEmailWithGemini(
  subject: string,
  sender: string,
  body: string,
  receivedAt: Date
): Promise<EmailClassification> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return classifyEmailOffline(subject, sender, body, receivedAt);
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt = `Classify this hackathon-related email and extract structured data.
Return ONLY valid JSON:
{
  "classification": "new_registration" | "deadline_update" | "status_update" | "irrelevant",
  "confidence": 0.0 to 1.0,
  "title": "Hackathon name",
  "platform": "unstop" | "sarvam" | "hackerrank" | "devfolio" | "devpost" | "hackerearth" | "mlh" | "luma" | "college" | "other",
  "status": "registered" | "shortlisted" | "submitted" | "eliminated" | null,
  "prize_pool": "string or empty",
  "milestones": [{"title": "string", "stage_type": "registration|team_lock|idea_ppt|coding_round|prototype|submission|pitch|other", "due_at_utc": "ISO 8601 UTC string or null", "is_date_only": false, "is_tbd": false}]
}

Received: ${receivedAt.toISOString()}
From: ${sender}
Subject: ${subject}
Body:
${body.slice(0, 8000)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return classifyEmailOffline(subject, sender, body, receivedAt);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) {
      return classifyEmailOffline(subject, sender, body, receivedAt);
    }

    const parsed = JSON.parse(raw) as Partial<EmailClassification>;
    const offlineFallback = classifyEmailOffline(subject, sender, body, receivedAt);

    return {
      classification: parsed.classification ?? offlineFallback.classification,
      confidence:
        typeof parsed.confidence === "number"
          ? parsed.confidence
          : offlineFallback.confidence,
      title: parsed.title?.trim() || offlineFallback.title,
      platform: parsed.platform || offlineFallback.platform,
      status: parsed.status || undefined,
      prize_pool: parsed.prize_pool || offlineFallback.prize_pool,
      links: offlineFallback.links,
      milestones:
        Array.isArray(parsed.milestones) && parsed.milestones.length > 0
          ? parsed.milestones
          : offlineFallback.milestones,
    };
  } catch {
    return classifyEmailOffline(subject, sender, body, receivedAt);
  }
}

function findMatchingHackathonId(title: string): string | null {
  const norm = title.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
  const words = norm.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return null;

  const existing = listHackathons();
  for (const h of existing) {
    const hNorm = h.title.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    if (hNorm.includes(norm) || norm.includes(hNorm.trim())) {
      return h.id;
    }
    const overlap = words.filter((w) => hNorm.includes(w)).length;
    if (overlap >= Math.min(2, words.length) && overlap / words.length >= 0.6) {
      return h.id;
    }
  }
  return null;
}

export interface GmailSyncResult {
  scanned: number;
  skipped: number;
  autoAdded: number;
  pendingCreated: number;
  pendingUpdates: PendingUpdate[];
  lastSyncAt: string;
}

export async function syncGmailHackathons(): Promise<GmailSyncResult> {
  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    throw new Error("Google account is not connected or token expired.");
  }

  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(GMAIL_SEARCH_QUERY)}&maxResults=25`;
  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });

  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail list failed (${listRes.status}): ${errText}`);
  }

  const listJson = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId?: string }>;
  };

  const messages = listJson.messages ?? [];
  const settings = getAppSettings();

  let scanned = 0;
  let skipped = 0;
  let autoAdded = 0;
  let pendingCreated = 0;

  for (const msgRef of messages) {
    if (isEmailProcessed(msgRef.id)) {
      skipped += 1;
      continue;
    }

    const msgUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgRef.id)}?format=full`;
    const msgRes = await fetch(msgUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!msgRes.ok) continue;

    const msg = (await msgRes.json()) as GmailMessageResponse;
    scanned += 1;

    const headers = msg.payload?.headers ?? [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ||
      "";

    const subject = getHeader("Subject") || "(No subject)";
    const sender = getHeader("From");
    const receivedAt = msg.internalDate
      ? new Date(Number(msg.internalDate))
      : new Date();
    const body = extractBodyFromPayload(msg.payload) || msg.snippet || "";
    const gmailLink = `https://mail.google.com/mail/u/0/#inbox/${msg.threadId || msg.id}`;

    const extracted = await classifyEmailWithGemini(
      subject,
      sender,
      body,
      receivedAt
    );

    if (extracted.classification === "irrelevant") {
      recordProcessedEmail({
        gmail_message_id: msg.id,
        thread_id: msg.threadId ?? null,
        subject,
        sender,
        received_at: receivedAt.toISOString(),
        classification: "irrelevant",
        confidence: extracted.confidence,
        raw_extracted: extracted,
        linked_hackathon_id: null,
      });
      continue;
    }

    const matchedId = findMatchingHackathonId(extracted.title);

    if (
      extracted.classification === "new_registration" &&
      !matchedId &&
      extracted.confidence >= 0.85 &&
      settings.gmail_import_mode !== "review_only"
    ) {
      const created = createHackathon({
        title: extracted.title,
        platform: extracted.platform,
        prize_pool: extracted.prize_pool ?? null,
        links: extracted.links ?? {},
        notes: (msg.snippet || body).slice(0, 500),
        auto_imported: true,
        needs_review: false,
        milestones: extracted.milestones.map((m) => ({
          title: m.title,
          stage_type: m.stage_type as Parameters<typeof createHackathon>[0]["milestones"] extends Array<infer U>
            ? U extends { stage_type?: infer S }
              ? S
              : never
            : never,
          due_at_utc: m.due_at_utc,
          is_date_only: m.is_date_only,
          is_tbd: m.is_tbd,
        })),
      });

      recordProcessedEmail({
        gmail_message_id: msg.id,
        thread_id: msg.threadId ?? null,
        subject,
        sender,
        received_at: receivedAt.toISOString(),
        classification: extracted.classification,
        confidence: extracted.confidence,
        raw_extracted: extracted,
        linked_hackathon_id: created.id,
      });
      autoAdded += 1;
      continue;
    }

    const updateType: PendingUpdate["update_type"] =
      extracted.classification === "status_update" && matchedId
        ? "status_change"
        : extracted.classification === "deadline_update" || matchedId
          ? "deadline_change"
          : "new_registration" === extracted.classification
            ? "new_hackathon"
            : "new_hackathon";

    recordProcessedEmail({
      gmail_message_id: msg.id,
      thread_id: msg.threadId ?? null,
      subject,
      sender,
      received_at: receivedAt.toISOString(),
      classification: extracted.classification,
      confidence: extracted.confidence,
      raw_extracted: extracted,
      linked_hackathon_id: matchedId,
    });

    createPendingUpdate({
      gmail_message_id: msg.id,
      thread_id: msg.threadId ?? null,
      email_subject: subject,
      email_snippet: (msg.snippet || body).slice(0, 280),
      gmail_link: gmailLink,
      update_type: updateType,
      target_hackathon_id: matchedId,
      proposed_payload: {
        title: extracted.title,
        platform: extracted.platform,
        status: extracted.status,
        prize_pool: extracted.prize_pool,
        links: extracted.links,
        milestones: extracted.milestones,
        notes: (msg.snippet || body).slice(0, 400),
      },
      confidence: extracted.confidence,
    });
    pendingCreated += 1;
  }

  const lastSyncAt = new Date().toISOString();
  updateAppSettings({ last_gmail_sync_at: lastSyncAt });

  return {
    scanned,
    skipped,
    autoAdded,
    pendingCreated,
    pendingUpdates: listPendingUpdates("pending"),
    lastSyncAt,
  };
}
