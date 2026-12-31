export type Platform =
  | "unstop"
  | "sarvam"
  | "hackerrank"
  | "devfolio"
  | "devpost"
  | "hackerearth"
  | "mlh"
  | "luma"
  | "college"
  | "other";

export type HackathonMode = "online" | "offline" | "hybrid";

export type HackathonStatus =
  | "registered"
  | "shortlisted"
  | "submitted"
  | "eliminated"
  | "withdrawn"
  | "completed";

export type Priority = "high" | "medium" | "low";

export type StageType =
  | "registration"
  | "team_lock"
  | "idea_ppt"
  | "coding_round"
  | "prototype"
  | "submission"
  | "pitch"
  | "other";

export type MilestoneStatus =
  | "pending"
  | "in_progress"
  | "done"
  | "missed"
  | "skipped";

export interface TeamMember {
  name: string;
  role?: string;
  contact?: string;
}

export interface HackathonLinks {
  portal?: string;
  github?: string;
  deck?: string;
  demo?: string;
  community?: string;
}

export interface Milestone {
  id: string;
  hackathon_id: string;
  title: string;
  stage_type: StageType;
  due_at_utc: string | null;
  original_timezone: string;
  is_date_only: boolean;
  is_tbd: boolean;
  status: MilestoneStatus;
  google_event_id: string | null;
  ics_sequence: number;
  source_email_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChecklistItem {
  id: string;
  hackathon_id: string;
  label: string;
  is_done: boolean;
  sort_order: number;
}

export interface HackathonTrack {
  id: string;
  title: string;
  problem_statement: string;
  deliverables?: string[];
  prize?: string;
}

export interface MissionBrief {
  overview: string;
  topics: string[];
  tracks: HackathonTrack[];
  judging_criteria: string[];
  rules: string[];
  submission_requirements: string[];
  prize_breakdown: string[];
  source_url?: string;
  enriched_at?: string;
  enrichment_source?: "gemini" | "offline" | "agent";
}

export interface SourceEmailRef {
  gmail_message_id: string;
  thread_id: string | null;
  subject: string;
  sender: string;
  received_at: string;
  classification: string;
  gmail_link: string;
}

export interface PendingUpdate {
  id: string;
  gmail_message_id: string | null;
  thread_id: string | null;
  email_subject: string;
  email_snippet: string;
  gmail_link: string | null;
  update_type: "new_hackathon" | "deadline_change" | "status_change";
  target_hackathon_id: string | null;
  proposed_payload: Record<string, unknown>;
  confidence: number;
  state: "pending" | "approved" | "dismissed";
  created_at: string;
}

export interface Hackathon {
  id: string;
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
  auto_imported: boolean;
  needs_review: boolean;
  created_at: string;
  updated_at: string;
}

export interface HackathonWithDetails extends Hackathon {
  milestones: Milestone[];
  checklist: ChecklistItem[];
  source_emails: SourceEmailRef[];
}

export interface UpcomingMilestoneItem {
  milestone: Milestone;
  hackathon: Hackathon;
  hoursUntil: number | null;
  hasConflict: boolean;
  checklistDone: number;
  checklistTotal: number;
}

export interface ConflictGroup {
  id: string;
  items: UpcomingMilestoneItem[];
  spanHours: number;
  summary: string;
}

export interface GentleNudge {
  id: string;
  kind: "overlap" | "upcoming" | "readiness" | "calm";
  title: string;
  message: string;
  hackathonId?: string;
}

export interface ProfileVault {
  full_name: string;
  email: string;
  college: string;
  github: string;
  linkedin: string;
  portfolio: string;
  resume_url: string;
  bio: string;
  saved_teammates: TeamMember[];
}

export interface AppSettings {
  gmail_import_mode: "hybrid" | "review_only" | "auto";
  default_reminders_hours: number[];
  last_gmail_sync_at: string | null;
  profile_vault: ProfileVault;
}

export const DEFAULT_PROFILE_VAULT: ProfileVault = {
  full_name: "",
  email: "",
  college: "",
  github: "",
  linkedin: "",
  portfolio: "",
  resume_url: "",
  bio: "",
  saved_teammates: [],
};

export const ARCHIVED_STATUSES: HackathonStatus[] = [
  "eliminated",
  "withdrawn",
  "completed",
];

export const ACTIVE_STATUSES: HackathonStatus[] = [
  "registered",
  "shortlisted",
  "submitted",
];

export const PLATFORM_META: Record<
  Platform,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    border: string;
    dot: string;
  }
> = {
  unstop: {
    label: "Unstop",
    short: "UN",
    color: "text-[#1B4FD8]",
    bg: "bg-[#1B4FD8]/10",
    border: "border-[#1B4FD8]/45",
    dot: "bg-[#1B4FD8]",
  },
  sarvam: {
    label: "Sarvam",
    short: "SR",
    color: "text-[#B45309]",
    bg: "bg-[#B45309]/10",
    border: "border-[#B45309]/45",
    dot: "bg-[#B45309]",
  },
  hackerrank: {
    label: "HackerRank",
    short: "HR",
    color: "text-[#166534]",
    bg: "bg-[#166534]/10",
    border: "border-[#166534]/45",
    dot: "bg-[#166534]",
  },
  devfolio: {
    label: "Devfolio",
    short: "DF",
    color: "text-[#3730A3]",
    bg: "bg-[#3730A3]/10",
    border: "border-[#3730A3]/45",
    dot: "bg-[#3730A3]",
  },
  devpost: {
    label: "Devpost",
    short: "DP",
    color: "text-[#0F766E]",
    bg: "bg-[#0F766E]/10",
    border: "border-[#0F766E]/45",
    dot: "bg-[#0F766E]",
  },
  hackerearth: {
    label: "HackerEarth",
    short: "HE",
    color: "text-[#6B21A8]",
    bg: "bg-[#6B21A8]/10",
    border: "border-[#6B21A8]/45",
    dot: "bg-[#6B21A8]",
  },
  mlh: {
    label: "MLH",
    short: "MLH",
    color: "text-[#E03E2D]",
    bg: "bg-[#E03E2D]/10",
    border: "border-[#E03E2D]/45",
    dot: "bg-[#E03E2D]",
  },
  luma: {
    label: "Luma",
    short: "LU",
    color: "text-[#9F1239]",
    bg: "bg-[#9F1239]/10",
    border: "border-[#9F1239]/45",
    dot: "bg-[#9F1239]",
  },
  college: {
    label: "College / Form",
    short: "CLG",
    color: "text-[#9A3412]",
    bg: "bg-[#9A3412]/10",
    border: "border-[#9A3412]/45",
    dot: "bg-[#9A3412]",
  },
  other: {
    label: "Other",
    short: "OTH",
    color: "text-[#3F3F46]",
    bg: "bg-[#3F3F46]/10",
    border: "border-[#3F3F46]/45",
    dot: "bg-[#3F3F46]",
  },
};

export const STATUS_META: Record<
  HackathonStatus,
  { label: string; color: string; bg: string; dot: string }
> = {
  registered: {
    label: "Registered",
    color: "text-[#1B4FD8]",
    bg: "bg-[#1B4FD8]/10",
    dot: "bg-[#1B4FD8]",
  },
  shortlisted: {
    label: "Shortlisted",
    color: "text-[#166534]",
    bg: "bg-[#166534]/12",
    dot: "bg-[#166534]",
  },
  submitted: {
    label: "Submitted",
    color: "text-[#3730A3]",
    bg: "bg-[#3730A3]/10",
    dot: "bg-[#3730A3]",
  },
  eliminated: {
    label: "Eliminated",
    color: "text-[#5C554C]",
    bg: "bg-[#EAE2D3]",
    dot: "bg-[#5C554C]",
  },
  withdrawn: {
    label: "Withdrawn",
    color: "text-[#5C554C]",
    bg: "bg-[#EAE2D3]",
    dot: "bg-[#5C554C]",
  },
  completed: {
    label: "Completed",
    color: "text-[#0F766E]",
    bg: "bg-[#0F766E]/12",
    dot: "bg-[#0F766E]",
  },
};

export const STAGE_LABELS: Record<StageType, string> = {
  registration: "Registration",
  team_lock: "Team Lock",
  idea_ppt: "Idea / PPT Round",
  coding_round: "Coding Round",
  prototype: "Prototype / Code Freeze",
  submission: "Final Submission",
  pitch: "Demo / Pitch",
  other: "Milestone",
};

export const DEFAULT_CHECKLIST_LABELS = [
  "Problem statement & idea finalized",
  "GitHub repository public & README ready",
  "Presentation deck / PPT completed",
  "Demo video recorded & tested",
  "Deployed link verified in incognito",
  "Submitted on official portal",
];
