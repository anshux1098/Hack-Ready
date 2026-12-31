import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  AppSettings,
  ChecklistItem,
  Hackathon,
  HackathonLinks,
  HackathonMode,
  HackathonStatus,
  HackathonWithDetails,
  Milestone,
  MilestoneStatus,
  MissionBrief,
  PendingUpdate,
  Platform,
  Priority,
  ProfileVault,
  SourceEmailRef,
  StageType,
  TeamMember,
} from "./types";
import { DEFAULT_CHECKLIST_LABELS, DEFAULT_PROFILE_VAULT } from "./types";

let dbInstance: DatabaseSync | null = null;
let dbInstancePath: string | null = null;

function getDbPath(): string {
  if (process.env.HACKATHON_DB_PATH) {
    return process.env.HACKATHON_DB_PATH;
  }
  return path.join(process.cwd(), "data", "hackathons.db");
}

export function getDb(): DatabaseSync {
  const targetPath = getDbPath();
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  initializeSchema(db);

  if (targetPath !== ":memory:" && process.env.DISABLE_DEMO_SEED !== "1") {
    seedInitialDemoIfNeeded(db);
  }

  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}

export function resetDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
  }
  dbInstance = null;
  dbInstancePath = null;
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  const cols = db
    .prepare(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hackathons (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'unstop',
      mode TEXT NOT NULL DEFAULT 'online',
      location TEXT,
      status TEXT NOT NULL DEFAULT 'registered',
      priority TEXT NOT NULL DEFAULT 'medium',
      team_name TEXT,
      team_members_json TEXT NOT NULL DEFAULT '[]',
      links_json TEXT NOT NULL DEFAULT '{}',
      notes TEXT NOT NULL DEFAULT '',
      prize_pool TEXT,
      pitch_tagline TEXT NOT NULL DEFAULT '',
      tech_stack_json TEXT NOT NULL DEFAULT '[]',
      brief_json TEXT,
      selected_track_id TEXT,
      auto_imported INTEGER NOT NULL DEFAULT 0,
      needs_review INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      hackathon_id TEXT NOT NULL,
      title TEXT NOT NULL,
      stage_type TEXT NOT NULL DEFAULT 'submission',
      due_at_utc TEXT,
      original_timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      is_date_only INTEGER NOT NULL DEFAULT 0,
      is_tbd INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      google_event_id TEXT,
      ics_sequence INTEGER NOT NULL DEFAULT 0,
      source_email_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (hackathon_id) REFERENCES hackathons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS checklist_items (
      id TEXT PRIMARY KEY,
      hackathon_id TEXT NOT NULL,
      label TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (hackathon_id) REFERENCES hackathons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS processed_emails (
      gmail_message_id TEXT PRIMARY KEY,
      thread_id TEXT,
      subject TEXT,
      sender TEXT,
      received_at TEXT,
      classification TEXT,
      confidence REAL,
      raw_extracted_json TEXT,
      linked_hackathon_id TEXT,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_updates (
      id TEXT PRIMARY KEY,
      gmail_message_id TEXT,
      thread_id TEXT,
      email_subject TEXT,
      email_snippet TEXT,
      gmail_link TEXT,
      update_type TEXT NOT NULL,
      target_hackathon_id TEXT,
      proposed_payload_json TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.5,
      state TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_milestones_hackathon ON milestones(hackathon_id);
    CREATE INDEX IF NOT EXISTS idx_milestones_due ON milestones(due_at_utc);
    CREATE INDEX IF NOT EXISTS idx_checklist_hackathon ON checklist_items(hackathon_id);
  `);

  // Safe migrations for existing v1 databases
  ensureColumn(db, "hackathons", "prize_pool", "TEXT");
  ensureColumn(db, "hackathons", "pitch_tagline", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    db,
    "hackathons",
    "tech_stack_json",
    "TEXT NOT NULL DEFAULT '[]'"
  );
  ensureColumn(db, "hackathons", "brief_json", "TEXT");
  ensureColumn(db, "hackathons", "selected_track_id", "TEXT");
}

function seedInitialDemoIfNeeded(db: DatabaseSync): void {
  const seeded = db
    .prepare("SELECT value_json FROM app_settings WHERE key = ?")
    .get("seeded_v1") as { value_json: string } | undefined;

  if (seeded) return;

  const existingCount = db
    .prepare("SELECT COUNT(*) as count FROM hackathons")
    .get() as { count: number };

  if (existingCount.count > 0) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)"
    ).run("seeded_v1", JSON.stringify(true));
    return;
  }

  const now = Date.now();
  const hoursFromNow = (h: number) =>
    new Date(now + h * 3600 * 1000).toISOString();

  createHackathonRecord(db, {
    title: "Unstop National AI Buildathon",
    platform: "unstop",
    mode: "online",
    status: "shortlisted",
    priority: "high",
    prize_pool: "₹2,00,000",
    pitch_tagline: "Real-time multimodal study copilot with live whiteboard OCR.",
    tech_stack: ["Next.js", "Python", "Gemini", "PostgreSQL"],
    team_name: "ByteCraft",
    team_members: [
      { name: "You", role: "Full-Stack & AI" },
      { name: "Rohan", role: "Backend" },
      { name: "Ananya", role: "UI/UX & Pitch" },
    ],
    links: {
      portal: "https://unstop.com",
      github: "https://github.com",
      deck: "https://figma.com",
    },
    notes:
      "Shortlisted for Round 2! Focus on clean live demo and 3-minute pitch deck.",
    milestones: [
      {
        title: "Idea & PPT Round",
        stage_type: "idea_ppt",
        due_at_utc: hoursFromNow(-48),
        status: "done",
      },
      {
        title: "Working Prototype & GitHub Freeze",
        stage_type: "prototype",
        due_at_utc: hoursFromNow(20),
        status: "in_progress",
      },
      {
        title: "Final Pitch & Q&A",
        stage_type: "pitch",
        due_at_utc: hoursFromNow(96),
        status: "pending",
      },
    ],
    checklist: [
      { label: "Problem statement & idea finalized", is_done: true },
      { label: "GitHub repository public & README ready", is_done: true },
      { label: "Presentation deck / PPT completed", is_done: false },
      { label: "Demo video recorded (3 min max)", is_done: false },
      { label: "Submitted on Unstop portal", is_done: false },
    ],
  });

  createHackathonRecord(db, {
    title: "HackerRank Spring CodeSprint",
    platform: "hackerrank",
    mode: "online",
    status: "registered",
    priority: "medium",
    prize_pool: "₹50,000 + Swag",
    pitch_tagline: "Timed DSA & system design challenge.",
    tech_stack: ["C++", "TypeScript"],
    team_name: "Solo",
    team_members: [{ name: "You", role: "Solo Participant" }],
    links: {
      portal: "https://www.hackerrank.com/contests",
    },
    notes:
      "3-hour algorithmic + system design challenge. Make sure environment is ready.",
    milestones: [
      {
        title: "Online Coding Round Window Closes",
        stage_type: "coding_round",
        due_at_utc: hoursFromNow(34),
        status: "pending",
      },
    ],
    checklist: [
      { label: "Verify HackerRank handle & email", is_done: true },
      { label: "Warm up on 3 practice problems", is_done: false },
      { label: "Complete timed coding round", is_done: false },
    ],
  });

  createHackathonRecord(db, {
    title: "Campus FinTech Hack 2026",
    platform: "devfolio",
    mode: "hybrid",
    location: "Innovation Center, Block B",
    status: "registered",
    priority: "low",
    prize_pool: "₹75,000",
    pitch_tagline: "UPI expense splitter with instant receipt scanning.",
    tech_stack: ["React", "Node.js", "Tailwind"],
    team_name: "LedgerSpark",
    team_members: [
      { name: "You", role: "Frontend" },
      { name: "Kabir", role: "Backend" },
    ],
    links: {
      portal: "https://devfolio.co",
      community: "https://discord.com",
    },
    notes:
      "Lower priority if Unstop Round 2 runs late—decide by Thursday.",
    milestones: [
      {
        title: "Team Lock & Track Selection",
        stage_type: "team_lock",
        due_at_utc: hoursFromNow(72),
        status: "pending",
      },
      {
        title: "Final Devfolio Submission",
        stage_type: "submission",
        due_at_utc: hoursFromNow(140),
        status: "pending",
      },
    ],
  });

  db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)"
  ).run("seeded_v1", JSON.stringify(true));
}

interface RawHackathonRow {
  id: string;
  title: string;
  platform: string;
  mode: string;
  location: string | null;
  status: string;
  priority: string;
  team_name: string | null;
  team_members_json: string;
  links_json: string;
  notes: string;
  prize_pool?: string | null;
  pitch_tagline?: string;
  tech_stack_json?: string;
  brief_json?: string | null;
  selected_track_id?: string | null;
  auto_imported: number;
  needs_review: number;
  created_at: string;
  updated_at: string;
}

interface RawMilestoneRow {
  id: string;
  hackathon_id: string;
  title: string;
  stage_type: string;
  due_at_utc: string | null;
  original_timezone: string;
  is_date_only: number;
  is_tbd: number;
  status: string;
  google_event_id: string | null;
  ics_sequence: number;
  source_email_id: string | null;
  created_at: string;
  updated_at: string;
}

interface RawChecklistRow {
  id: string;
  hackathon_id: string;
  label: string;
  is_done: number;
  sort_order: number;
}

function mapHackathon(row: RawHackathonRow): Hackathon {
  let team_members: TeamMember[] = [];
  let links: HackathonLinks = {};
  let tech_stack: string[] = [];
  let brief: MissionBrief | null = null;
  try {
    team_members = JSON.parse(row.team_members_json || "[]");
  } catch {
    team_members = [];
  }
  try {
    links = JSON.parse(row.links_json || "{}");
  } catch {
    links = {};
  }
  try {
    tech_stack = JSON.parse(row.tech_stack_json || "[]");
  } catch {
    tech_stack = [];
  }
  try {
    brief = row.brief_json ? (JSON.parse(row.brief_json) as MissionBrief) : null;
  } catch {
    brief = null;
  }

  return {
    id: row.id,
    title: row.title,
    platform: row.platform as Platform,
    mode: row.mode as HackathonMode,
    location: row.location,
    status: row.status as HackathonStatus,
    priority: row.priority as Priority,
    team_name: row.team_name,
    team_members,
    links,
    notes: row.notes || "",
    prize_pool: row.prize_pool ?? null,
    pitch_tagline: row.pitch_tagline ?? "",
    tech_stack,
    brief,
    selected_track_id: row.selected_track_id ?? null,
    auto_imported: Boolean(row.auto_imported),
    needs_review: Boolean(row.needs_review),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapMilestone(row: RawMilestoneRow): Milestone {
  return {
    id: row.id,
    hackathon_id: row.hackathon_id,
    title: row.title,
    stage_type: row.stage_type as StageType,
    due_at_utc: row.due_at_utc,
    original_timezone: row.original_timezone || "Asia/Kolkata",
    is_date_only: Boolean(row.is_date_only),
    is_tbd: Boolean(row.is_tbd),
    status: row.status as MilestoneStatus,
    google_event_id: row.google_event_id,
    ics_sequence: row.ics_sequence ?? 0,
    source_email_id: row.source_email_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapChecklist(row: RawChecklistRow): ChecklistItem {
  return {
    id: row.id,
    hackathon_id: row.hackathon_id,
    label: row.label,
    is_done: Boolean(row.is_done),
    sort_order: row.sort_order,
  };
}

interface RawProcessedEmailRow {
  gmail_message_id: string;
  thread_id: string | null;
  subject: string | null;
  sender: string | null;
  received_at: string | null;
  classification: string | null;
  confidence: number | null;
  raw_extracted_json: string | null;
  linked_hackathon_id: string | null;
  processed_at: string;
}

interface RawPendingUpdateRow {
  id: string;
  gmail_message_id: string | null;
  thread_id: string | null;
  email_subject: string | null;
  email_snippet: string | null;
  gmail_link: string | null;
  update_type: string;
  target_hackathon_id: string | null;
  proposed_payload_json: string;
  confidence: number;
  state: string;
  created_at: string;
}

function mapSourceEmail(row: RawProcessedEmailRow): SourceEmailRef {
  return {
    gmail_message_id: row.gmail_message_id,
    thread_id: row.thread_id,
    subject: row.subject || "(No subject)",
    sender: row.sender || "",
    received_at: row.received_at || row.processed_at,
    classification: row.classification || "hackathon",
    gmail_link: `https://mail.google.com/mail/u/0/#inbox/${row.thread_id || row.gmail_message_id}`,
  };
}

function mapPendingUpdate(row: RawPendingUpdateRow): PendingUpdate {
  let proposed_payload: Record<string, unknown> = {};
  try {
    proposed_payload = JSON.parse(row.proposed_payload_json || "{}");
  } catch {
    proposed_payload = {};
  }
  return {
    id: row.id,
    gmail_message_id: row.gmail_message_id,
    thread_id: row.thread_id,
    email_subject: row.email_subject || "(No subject)",
    email_snippet: row.email_snippet || "",
    gmail_link: row.gmail_link,
    update_type: row.update_type as PendingUpdate["update_type"],
    target_hackathon_id: row.target_hackathon_id,
    proposed_payload,
    confidence: row.confidence ?? 0.5,
    state: row.state as PendingUpdate["state"],
    created_at: row.created_at,
  };
}

export function listHackathons(): HackathonWithDetails[] {
  const db = getDb();
  const hRows = db
    .prepare("SELECT * FROM hackathons ORDER BY created_at DESC")
    .all() as unknown as RawHackathonRow[];

  const mRows = db
    .prepare(
      "SELECT * FROM milestones ORDER BY is_tbd ASC, due_at_utc ASC, created_at ASC"
    )
    .all() as unknown as RawMilestoneRow[];

  const cRows = db
    .prepare("SELECT * FROM checklist_items ORDER BY sort_order ASC")
    .all() as unknown as RawChecklistRow[];

  const eRows = db
    .prepare(
      "SELECT * FROM processed_emails WHERE linked_hackathon_id IS NOT NULL ORDER BY received_at DESC, processed_at DESC"
    )
    .all() as unknown as RawProcessedEmailRow[];

  const milestonesByHackathon = new Map<string, Milestone[]>();
  for (const row of mRows) {
    const m = mapMilestone(row);
    const list = milestonesByHackathon.get(m.hackathon_id) ?? [];
    list.push(m);
    milestonesByHackathon.set(m.hackathon_id, list);
  }

  const checklistByHackathon = new Map<string, ChecklistItem[]>();
  for (const row of cRows) {
    const c = mapChecklist(row);
    const list = checklistByHackathon.get(c.hackathon_id) ?? [];
    list.push(c);
    checklistByHackathon.set(c.hackathon_id, list);
  }

  const emailsByHackathon = new Map<string, SourceEmailRef[]>();
  for (const row of eRows) {
    if (!row.linked_hackathon_id) continue;
    const list = emailsByHackathon.get(row.linked_hackathon_id) ?? [];
    list.push(mapSourceEmail(row));
    emailsByHackathon.set(row.linked_hackathon_id, list);
  }

  return hRows.map((row) => {
    const h = mapHackathon(row);
    return {
      ...h,
      milestones: milestonesByHackathon.get(h.id) ?? [],
      checklist: checklistByHackathon.get(h.id) ?? [],
      source_emails: emailsByHackathon.get(h.id) ?? [],
    };
  });
}

export function getHackathonById(id: string): HackathonWithDetails | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM hackathons WHERE id = ?")
    .get(id) as unknown as RawHackathonRow | undefined;

  if (!row) return null;

  const mRows = db
    .prepare(
      "SELECT * FROM milestones WHERE hackathon_id = ? ORDER BY is_tbd ASC, due_at_utc ASC, created_at ASC"
    )
    .all(id) as unknown as RawMilestoneRow[];

  const cRows = db
    .prepare(
      "SELECT * FROM checklist_items WHERE hackathon_id = ? ORDER BY sort_order ASC"
    )
    .all(id) as unknown as RawChecklistRow[];

  const eRows = db
    .prepare(
      "SELECT * FROM processed_emails WHERE linked_hackathon_id = ? ORDER BY received_at DESC, processed_at DESC"
    )
    .all(id) as unknown as RawProcessedEmailRow[];

  return {
    ...mapHackathon(row),
    milestones: mRows.map(mapMilestone),
    checklist: cRows.map(mapChecklist),
    source_emails: eRows.map(mapSourceEmail),
  };
}

export interface CreateHackathonInput {
  title: string;
  platform?: Platform;
  mode?: HackathonMode;
  location?: string | null;
  status?: HackathonStatus;
  priority?: Priority;
  team_name?: string | null;
  team_members?: TeamMember[];
  links?: HackathonLinks;
  notes?: string;
  prize_pool?: string | null;
  pitch_tagline?: string;
  tech_stack?: string[];
  brief?: MissionBrief | null;
  selected_track_id?: string | null;
  auto_imported?: boolean;
  needs_review?: boolean;
  milestones?: Array<{
    title: string;
    stage_type?: StageType;
    due_at_utc?: string | null;
    original_timezone?: string;
    is_date_only?: boolean;
    is_tbd?: boolean;
    status?: MilestoneStatus;
  }>;
  checklist?: Array<{ label: string; is_done?: boolean }>;
}

function createHackathonRecord(
  db: DatabaseSync,
  input: CreateHackathonInput
): string {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO hackathons (
      id, title, platform, mode, location, status, priority,
      team_name, team_members_json, links_json, notes,
      prize_pool, pitch_tagline, tech_stack_json, brief_json, selected_track_id,
      auto_imported, needs_review, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.title.trim(),
    input.platform ?? "unstop",
    input.mode ?? "online",
    input.location ?? null,
    input.status ?? "registered",
    input.priority ?? "medium",
    input.team_name ?? null,
    JSON.stringify(input.team_members ?? []),
    JSON.stringify(input.links ?? {}),
    input.notes ?? "",
    input.prize_pool ?? null,
    input.pitch_tagline ?? "",
    JSON.stringify(input.tech_stack ?? []),
    input.brief ? JSON.stringify(input.brief) : null,
    input.selected_track_id ?? null,
    input.auto_imported ? 1 : 0,
    input.needs_review ? 1 : 0,
    now,
    now
  );

  if (input.milestones && input.milestones.length > 0) {
    const insertMilestone = db.prepare(
      `INSERT INTO milestones (
        id, hackathon_id, title, stage_type, due_at_utc, original_timezone,
        is_date_only, is_tbd, status, google_event_id, ics_sequence,
        source_email_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, ?, ?)`
    );

    for (const m of input.milestones) {
      insertMilestone.run(
        crypto.randomUUID(),
        id,
        m.title.trim(),
        m.stage_type ?? "submission",
        m.is_tbd ? null : (m.due_at_utc ?? null),
        m.original_timezone ?? "Asia/Kolkata",
        m.is_date_only ? 1 : 0,
        m.is_tbd || !m.due_at_utc ? 1 : 0,
        m.status ?? "pending",
        now,
        now
      );
    }
  }

  const checklistToInsert =
    input.checklist ??
    DEFAULT_CHECKLIST_LABELS.map((label) => ({ label, is_done: false }));

  const insertCheck = db.prepare(
    `INSERT INTO checklist_items (id, hackathon_id, label, is_done, sort_order)
     VALUES (?, ?, ?, ?, ?)`
  );

  checklistToInsert.forEach((item, idx) => {
    insertCheck.run(
      crypto.randomUUID(),
      id,
      item.label.trim(),
      item.is_done ? 1 : 0,
      idx
    );
  });

  return id;
}

export function createHackathon(
  input: CreateHackathonInput
): HackathonWithDetails {
  const db = getDb();
  const id = createHackathonRecord(db, input);
  return getHackathonById(id)!;
}

export function updateHackathon(
  id: string,
  patch: Partial<{
    title: string;
    platform: Platform;
    mode: HackathonMode;
    location: string | null;
    status: HackathonStatus;
    priority: Priority;
    team_name: string | null;
    team_members: TeamMember[];
    links: HackathonLinks;
    notes: string;
    prize_pool: string | null;
    pitch_tagline: string;
    tech_stack: string[];
    brief: MissionBrief | null;
    selected_track_id: string | null;
    needs_review: boolean;
  }>
): HackathonWithDetails | null {
  const db = getDb();
  const existing = getHackathonById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextBrief = patch.brief !== undefined ? patch.brief : existing.brief;
  db.prepare(
    `UPDATE hackathons SET
      title = ?, platform = ?, mode = ?, location = ?, status = ?,
      priority = ?, team_name = ?, team_members_json = ?, links_json = ?,
      notes = ?, prize_pool = ?, pitch_tagline = ?, tech_stack_json = ?,
      brief_json = ?, selected_track_id = ?,
      needs_review = ?, updated_at = ?
    WHERE id = ?`
  ).run(
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.platform ?? existing.platform,
    patch.mode ?? existing.mode,
    patch.location !== undefined ? patch.location : existing.location,
    patch.status ?? existing.status,
    patch.priority ?? existing.priority,
    patch.team_name !== undefined ? patch.team_name : existing.team_name,
    JSON.stringify(patch.team_members ?? existing.team_members),
    JSON.stringify(patch.links ?? existing.links),
    patch.notes !== undefined ? patch.notes : existing.notes,
    patch.prize_pool !== undefined ? patch.prize_pool : existing.prize_pool,
    patch.pitch_tagline !== undefined
      ? patch.pitch_tagline
      : existing.pitch_tagline,
    JSON.stringify(patch.tech_stack ?? existing.tech_stack),
    nextBrief ? JSON.stringify(nextBrief) : null,
    patch.selected_track_id !== undefined
      ? patch.selected_track_id
      : existing.selected_track_id,
    patch.needs_review !== undefined
      ? patch.needs_review
        ? 1
        : 0
      : existing.needs_review
        ? 1
        : 0,
    now,
    id
  );

  return getHackathonById(id);
}

export function deleteHackathon(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM hackathons WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function addMilestone(
  hackathonId: string,
  input: {
    title: string;
    stage_type?: StageType;
    due_at_utc?: string | null;
    original_timezone?: string;
    is_date_only?: boolean;
    is_tbd?: boolean;
    status?: MilestoneStatus;
  }
): Milestone | null {
  const db = getDb();
  const exists = db
    .prepare("SELECT id FROM hackathons WHERE id = ?")
    .get(hackathonId);
  if (!exists) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const isTbd = Boolean(input.is_tbd || !input.due_at_utc);

  db.prepare(
    `INSERT INTO milestones (
      id, hackathon_id, title, stage_type, due_at_utc, original_timezone,
      is_date_only, is_tbd, status, google_event_id, ics_sequence,
      source_email_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, ?, ?)`
  ).run(
    id,
    hackathonId,
    input.title.trim(),
    input.stage_type ?? "submission",
    isTbd ? null : (input.due_at_utc ?? null),
    input.original_timezone ?? "Asia/Kolkata",
    input.is_date_only ? 1 : 0,
    isTbd ? 1 : 0,
    input.status ?? "pending",
    now,
    now
  );

  db.prepare("UPDATE hackathons SET updated_at = ? WHERE id = ?").run(
    now,
    hackathonId
  );

  const row = db
    .prepare("SELECT * FROM milestones WHERE id = ?")
    .get(id) as unknown as RawMilestoneRow;
  return mapMilestone(row);
}

export function updateMilestone(
  milestoneId: string,
  patch: Partial<{
    title: string;
    stage_type: StageType;
    due_at_utc: string | null;
    original_timezone: string;
    is_date_only: boolean;
    is_tbd: boolean;
    status: MilestoneStatus;
  }>
): Milestone | null {
  const db = getDb();
  const existingRow = db
    .prepare("SELECT * FROM milestones WHERE id = ?")
    .get(milestoneId) as unknown as RawMilestoneRow | undefined;
  if (!existingRow) return null;

  const existing = mapMilestone(existingRow);
  const now = new Date().toISOString();

  const nextIsTbd =
    patch.is_tbd !== undefined ? patch.is_tbd : existing.is_tbd;
  const nextDue = nextIsTbd
    ? null
    : patch.due_at_utc !== undefined
      ? patch.due_at_utc
      : existing.due_at_utc;

  const scheduleChanged =
    nextDue !== existing.due_at_utc ||
    (patch.title !== undefined && patch.title.trim() !== existing.title) ||
    (patch.is_date_only !== undefined &&
      patch.is_date_only !== existing.is_date_only);

  const nextSequence = scheduleChanged
    ? existing.ics_sequence + 1
    : existing.ics_sequence;

  db.prepare(
    `UPDATE milestones SET
      title = ?, stage_type = ?, due_at_utc = ?, original_timezone = ?,
      is_date_only = ?, is_tbd = ?, status = ?, ics_sequence = ?, updated_at = ?
    WHERE id = ?`
  ).run(
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.stage_type ?? existing.stage_type,
    nextDue,
    patch.original_timezone ?? existing.original_timezone,
    (patch.is_date_only !== undefined
      ? patch.is_date_only
      : existing.is_date_only)
      ? 1
      : 0,
    nextIsTbd ? 1 : 0,
    patch.status ?? existing.status,
    nextSequence,
    now,
    milestoneId
  );

  db.prepare("UPDATE hackathons SET updated_at = ? WHERE id = ?").run(
    now,
    existing.hackathon_id
  );

  const updatedRow = db
    .prepare("SELECT * FROM milestones WHERE id = ?")
    .get(milestoneId) as unknown as RawMilestoneRow;
  return mapMilestone(updatedRow);
}

export function deleteMilestone(milestoneId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM milestones WHERE id = ?")
    .run(milestoneId);
  return Number(res.changes) > 0;
}

export function addChecklistItem(
  hackathonId: string,
  label: string
): ChecklistItem | null {
  const db = getDb();
  const exists = db
    .prepare("SELECT id FROM hackathons WHERE id = ?")
    .get(hackathonId);
  if (!exists) return null;

  const maxOrder = db
    .prepare(
      "SELECT COALESCE(MAX(sort_order), -1) as max_order FROM checklist_items WHERE hackathon_id = ?"
    )
    .get(hackathonId) as { max_order: number };

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO checklist_items (id, hackathon_id, label, is_done, sort_order)
     VALUES (?, ?, ?, 0, ?)`
  ).run(id, hackathonId, label.trim(), maxOrder.max_order + 1);

  const row = db
    .prepare("SELECT * FROM checklist_items WHERE id = ?")
    .get(id) as unknown as RawChecklistRow;
  return mapChecklist(row);
}

export function updateChecklistItem(
  itemId: string,
  patch: Partial<{ label: string; is_done: boolean }>
): ChecklistItem | null {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM checklist_items WHERE id = ?")
    .get(itemId) as unknown as RawChecklistRow | undefined;
  if (!existing) return null;

  db.prepare(
    "UPDATE checklist_items SET label = ?, is_done = ? WHERE id = ?"
  ).run(
    patch.label !== undefined ? patch.label.trim() : existing.label,
    patch.is_done !== undefined ? (patch.is_done ? 1 : 0) : existing.is_done,
    itemId
  );

  const row = db
    .prepare("SELECT * FROM checklist_items WHERE id = ?")
    .get(itemId) as unknown as RawChecklistRow;
  return mapChecklist(row);
}

export function deleteChecklistItem(itemId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM checklist_items WHERE id = ?")
    .run(itemId);
  return Number(res.changes) > 0;
}

export function getAppSettings(): AppSettings {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value_json FROM app_settings")
    .all() as Array<{ key: string; value_json: string }>;

  const map = new Map<string, unknown>();
  for (const r of rows) {
    try {
      map.set(r.key, JSON.parse(r.value_json));
    } catch {
      // ignore
    }
  }

  const savedVault = (map.get("profile_vault") as Partial<ProfileVault>) ?? {};

  return {
    gmail_import_mode:
      (map.get("gmail_import_mode") as AppSettings["gmail_import_mode"]) ??
      "hybrid",
    default_reminders_hours:
      (map.get("default_reminders_hours") as number[]) ?? [48, 24, 3],
    last_gmail_sync_at: (map.get("last_gmail_sync_at") as string) ?? null,
    profile_vault: {
      ...DEFAULT_PROFILE_VAULT,
      ...savedVault,
      saved_teammates: savedVault.saved_teammates ?? [],
    },
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const upsert = db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)"
  );

  if (patch.gmail_import_mode !== undefined) {
    upsert.run("gmail_import_mode", JSON.stringify(patch.gmail_import_mode));
  }
  if (patch.default_reminders_hours !== undefined) {
    upsert.run(
      "default_reminders_hours",
      JSON.stringify(patch.default_reminders_hours)
    );
  }
  if (patch.last_gmail_sync_at !== undefined) {
    upsert.run("last_gmail_sync_at", JSON.stringify(patch.last_gmail_sync_at));
  }
  if (patch.profile_vault !== undefined) {
    upsert.run("profile_vault", JSON.stringify(patch.profile_vault));
  }

  return getAppSettings();
}

export function clearAllHackathons(): number {
  const db = getDb();
  const res = db.prepare("DELETE FROM hackathons").run();
  db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)"
  ).run("seeded_v1", JSON.stringify(true));
  return Number(res.changes);
}

export function isEmailProcessed(gmailMessageId: string): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT gmail_message_id FROM processed_emails WHERE gmail_message_id = ?")
    .get(gmailMessageId);
  return Boolean(row);
}

export function recordProcessedEmail(input: {
  gmail_message_id: string;
  thread_id?: string | null;
  subject?: string;
  sender?: string;
  received_at?: string;
  classification?: string;
  confidence?: number;
  raw_extracted?: unknown;
  linked_hackathon_id?: string | null;
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO processed_emails (
      gmail_message_id, thread_id, subject, sender, received_at,
      classification, confidence, raw_extracted_json, linked_hackathon_id, processed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.gmail_message_id,
    input.thread_id ?? null,
    input.subject ?? "",
    input.sender ?? "",
    input.received_at ?? now,
    input.classification ?? "hackathon",
    input.confidence ?? 0.5,
    input.raw_extracted !== undefined ? JSON.stringify(input.raw_extracted) : null,
    input.linked_hackathon_id ?? null,
    now
  );
}

export function listPendingUpdates(
  state: "pending" | "approved" | "dismissed" | "all" = "pending"
): PendingUpdate[] {
  const db = getDb();
  const rows =
    state === "all"
      ? (db
          .prepare("SELECT * FROM pending_updates ORDER BY created_at DESC")
          .all() as unknown as RawPendingUpdateRow[])
      : (db
          .prepare(
            "SELECT * FROM pending_updates WHERE state = ? ORDER BY created_at DESC"
          )
          .all(state) as unknown as RawPendingUpdateRow[]);
  return rows.map(mapPendingUpdate);
}

export function createPendingUpdate(input: {
  gmail_message_id?: string | null;
  thread_id?: string | null;
  email_subject: string;
  email_snippet?: string;
  gmail_link?: string | null;
  update_type: PendingUpdate["update_type"];
  target_hackathon_id?: string | null;
  proposed_payload: Record<string, unknown>;
  confidence?: number;
}): PendingUpdate {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO pending_updates (
      id, gmail_message_id, thread_id, email_subject, email_snippet, gmail_link,
      update_type, target_hackathon_id, proposed_payload_json, confidence, state, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    id,
    input.gmail_message_id ?? null,
    input.thread_id ?? null,
    input.email_subject,
    input.email_snippet ?? "",
    input.gmail_link ?? null,
    input.update_type,
    input.target_hackathon_id ?? null,
    JSON.stringify(input.proposed_payload ?? {}),
    input.confidence ?? 0.5,
    now
  );
  const row = db
    .prepare("SELECT * FROM pending_updates WHERE id = ?")
    .get(id) as unknown as RawPendingUpdateRow;
  return mapPendingUpdate(row);
}

export function resolvePendingUpdate(
  id: string,
  action: "approve" | "dismiss"
): { pending: PendingUpdate; hackathon: HackathonWithDetails | null } | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM pending_updates WHERE id = ?")
    .get(id) as unknown as RawPendingUpdateRow | undefined;
  if (!row) return null;

  const existing = mapPendingUpdate(row);
  if (action === "dismiss") {
    db.prepare("UPDATE pending_updates SET state = 'dismissed' WHERE id = ?").run(id);
    const updatedRow = db
      .prepare("SELECT * FROM pending_updates WHERE id = ?")
      .get(id) as unknown as RawPendingUpdateRow;
    return { pending: mapPendingUpdate(updatedRow), hackathon: null };
  }

  let affectedHackathon: HackathonWithDetails | null = null;
  const payload = existing.proposed_payload;

  if (existing.update_type === "new_hackathon") {
    const title =
      typeof payload.title === "string" && payload.title.trim()
        ? payload.title.trim()
        : existing.email_subject || "Imported Hackathon";
    affectedHackathon = createHackathon({
      title,
      platform: (payload.platform as Platform) ?? "other",
      mode: (payload.mode as HackathonMode) ?? "online",
      location: typeof payload.location === "string" ? payload.location : null,
      status: (payload.status as HackathonStatus) ?? "registered",
      priority: (payload.priority as Priority) ?? "medium",
      prize_pool: typeof payload.prize_pool === "string" ? payload.prize_pool : null,
      pitch_tagline:
        typeof payload.pitch_tagline === "string" ? payload.pitch_tagline : "",
      links: (payload.links as HackathonLinks) ?? {},
      notes: typeof payload.notes === "string" ? payload.notes : existing.email_snippet,
      brief: (payload.brief as MissionBrief) ?? null,
      auto_imported: true,
      needs_review: false,
      milestones: Array.isArray(payload.milestones)
        ? (payload.milestones as CreateHackathonInput["milestones"])
        : undefined,
    });
  } else if (
    existing.update_type === "deadline_change" &&
    existing.target_hackathon_id
  ) {
    const milestoneId =
      typeof payload.milestone_id === "string" ? payload.milestone_id : null;
    if (milestoneId) {
      updateMilestone(milestoneId, {
        title: typeof payload.title === "string" ? payload.title : undefined,
        due_at_utc:
          typeof payload.due_at_utc === "string" ? payload.due_at_utc : undefined,
        is_tbd: typeof payload.is_tbd === "boolean" ? payload.is_tbd : false,
      });
    } else if (Array.isArray(payload.milestones) && payload.milestones.length > 0) {
      for (const m of payload.milestones as Array<{
        title?: string;
        stage_type?: StageType;
        due_at_utc?: string | null;
        is_date_only?: boolean;
        is_tbd?: boolean;
      }>) {
        addMilestone(existing.target_hackathon_id, {
          title: m.title || "Updated Deadline",
          stage_type: m.stage_type ?? "submission",
          due_at_utc: m.due_at_utc ?? null,
          is_date_only: Boolean(m.is_date_only),
          is_tbd: Boolean(m.is_tbd),
        });
      }
    } else if (typeof payload.due_at_utc === "string") {
      addMilestone(existing.target_hackathon_id, {
        title:
          typeof payload.title === "string" ? payload.title : "Updated Deadline",
        stage_type: (payload.stage_type as StageType) ?? "submission",
        due_at_utc: payload.due_at_utc,
        is_date_only: Boolean(payload.is_date_only),
        is_tbd: false,
      });
    }
    affectedHackathon = getHackathonById(existing.target_hackathon_id);
  } else if (
    existing.update_type === "status_change" &&
    existing.target_hackathon_id
  ) {
    const nextStatus = payload.status as HackathonStatus | undefined;
    if (nextStatus) {
      affectedHackathon = updateHackathon(existing.target_hackathon_id, {
        status: nextStatus,
      });
    } else {
      affectedHackathon = getHackathonById(existing.target_hackathon_id);
    }
  }

  if (existing.gmail_message_id && affectedHackathon) {
    db.prepare(
      "UPDATE processed_emails SET linked_hackathon_id = ? WHERE gmail_message_id = ?"
    ).run(affectedHackathon.id, existing.gmail_message_id);
    affectedHackathon = getHackathonById(affectedHackathon.id);
  }

  db.prepare("UPDATE pending_updates SET state = 'approved' WHERE id = ?").run(id);
  const updatedRow = db
    .prepare("SELECT * FROM pending_updates WHERE id = ?")
    .get(id) as unknown as RawPendingUpdateRow;
  return { pending: mapPendingUpdate(updatedRow), hackathon: affectedHackathon };
}

export interface OAuthTokens {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
  token_type?: string;
}

export function getOAuthTokens(): OAuthTokens | null {
  const db = getDb();
  const row = db
    .prepare("SELECT value_json FROM app_settings WHERE key = ?")
    .get("google_oauth_tokens") as { value_json: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value_json) as OAuthTokens;
    return parsed && parsed.access_token ? parsed : null;
  } catch {
    return null;
  }
}

export function saveOAuthTokens(tokens: OAuthTokens): void {
  const db = getDb();
  const existing = getOAuthTokens();
  const merged: OAuthTokens = {
    ...existing,
    ...tokens,
    refresh_token: tokens.refresh_token ?? existing?.refresh_token,
  };
  db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)"
  ).run("google_oauth_tokens", JSON.stringify(merged));
}

export function clearOAuthTokens(): void {
  const db = getDb();
  db.prepare("DELETE FROM app_settings WHERE key = ?").run(
    "google_oauth_tokens"
  );
}
