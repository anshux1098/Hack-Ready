"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  FileCheck2,
  FileText,
  Globe,
  Layers,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Presentation,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Upload,
  Users,
  Video,
  Wand2,
  X,
} from "lucide-react";
import {
  PLATFORM_META,
  STAGE_LABELS,
  STATUS_META,
  type HackathonLinks,
  type HackathonStatus,
  type HackathonTrack,
  type HackathonWithDetails,
  type Milestone,
  type MissionBrief,
  type Priority,
  type StageType,
} from "@/lib/types";
import { formatFriendlyDuration } from "@/lib/nudges";
import { buildGoogleCalendarUrl } from "@/lib/ics";

interface MissionBriefPageProps {
  initialHackathon: HackathonWithDetails;
}

type BriefTab = "tracks" | "rules" | "timeline" | "enricher";

const ALL_STATUSES = Object.keys(STATUS_META) as HackathonStatus[];

const EMPTY_BRIEF: MissionBrief = {
  overview: "",
  topics: [],
  tracks: [],
  judging_criteria: [],
  rules: [],
  submission_requirements: [],
  prize_breakdown: [],
};

function formatLocalDateTime(iso: string | null, isDateOnly: boolean): string {
  if (!iso) return "DATE TBD";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "DATE TBD";
  if (isDateOnly) {
    return d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toLocalInputValue(iso: string | null, isDateOnly: boolean): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  if (isDateOnly) return `${yyyy}-${mm}-${dd}`;
  const hh = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function localInputToUtcIso(value: string, isDateOnly: boolean): string | null {
  if (!value) return null;
  const parsed = isDateOnly
    ? new Date(`${value.slice(0, 10)}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatCountdown(msRemaining: number): {
  label: string;
  isOverdue: boolean;
} {
  if (msRemaining <= 0) {
    return {
      label: formatFriendlyDuration(msRemaining / 3600000).toUpperCase(),
      isOverdue: true,
    };
  }
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (days > 0) {
    return {
      label: `${String(days).padStart(2, "0")}D ${pad(hours)}:${pad(mins)}:${pad(secs)}`,
      isOverdue: false,
    };
  }
  return {
    label: `${pad(hours)}:${pad(mins)}:${pad(secs)}`,
    isOverdue: false,
  };
}

export function MissionBriefPage({ initialHackathon }: MissionBriefPageProps) {
  const [hackathon, setHackathon] =
    useState<HackathonWithDetails>(initialHackathon);
  const [activeTab, setActiveTab] = useState<BriefTab>("tracks");
  const [savingMeta, setSavingMeta] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [editingOverview, setEditingOverview] = useState(false);
  const [overviewDraft, setOverviewDraft] = useState(
    initialHackathon.brief?.overview ?? ""
  );
  const [topicsDraft, setTopicsDraft] = useState(
    (initialHackathon.brief?.topics ?? []).join(", ")
  );

  const [showAddTrack, setShowAddTrack] = useState(false);
  const [trackTitle, setTrackTitle] = useState("");
  const [trackStatement, setTrackStatement] = useState("");
  const [trackPrize, setTrackPrize] = useState("");
  const [trackDeliverables, setTrackDeliverables] = useState("");

  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msStage, setMsStage] = useState<StageType>("submission");
  const [msDueLocal, setMsDueLocal] = useState("");
  const [msDateOnly, setMsDateOnly] = useState(false);
  const [msTbd, setMsTbd] = useState(false);

  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(
    null
  );
  const [editMsTitle, setEditMsTitle] = useState("");
  const [editMsStage, setEditMsStage] = useState<StageType>("submission");
  const [editMsDueLocal, setEditMsDueLocal] = useState("");
  const [editMsDateOnly, setEditMsDateOnly] = useState(false);
  const [editMsTbd, setEditMsTbd] = useState(false);
  const [savingMilestone, setSavingMilestone] = useState(false);

  const [newTask, setNewTask] = useState("");

  const [enrichUrl, setEnrichUrl] = useState(
    initialHackathon.links.portal ?? initialHackathon.brief?.source_url ?? ""
  );
  const [enrichText, setEnrichText] = useState("");
  const [enriching, setEnriching] = useState(false);
  const [enrichWarning, setEnrichWarning] = useState<string | null>(null);
  const [enrichSuccess, setEnrichSuccess] = useState<string | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const brief = hackathon.brief;
  const platformMeta = PLATFORM_META[hackathon.platform] ?? PLATFORM_META.other;
  const selectedTrack =
    brief?.tracks.find((t) => t.id === hackathon.selected_track_id) ?? null;

  const nextMilestone =
    hackathon.milestones.find(
      (m) =>
        m.status !== "done" &&
        m.status !== "skipped" &&
        !m.is_tbd &&
        m.due_at_utc
    ) ??
    hackathon.milestones.find(
      (m) => m.status !== "done" && m.status !== "skipped"
    ) ??
    null;

  const nextMsRemaining =
    nextMilestone && !nextMilestone.is_tbd && nextMilestone.due_at_utc
      ? new Date(nextMilestone.due_at_utc).getTime() - nowMs
      : null;

  const checklistDone = hackathon.checklist.filter((c) => c.is_done).length;
  const checklistTotal = hackathon.checklist.length;
  const readinessPct =
    checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;
  const filledBlocks = Math.round((readinessPct / 100) * 10);

  const refreshHackathon = async () => {
    const res = await fetch(`/api/hackathons/${hackathon.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data.hackathon) setHackathon(data.hackathon);
    }
  };

  const patchHackathon = async (patch: Record<string, unknown>) => {
    setSavingMeta(true);
    try {
      const res = await fetch(`/api/hackathons/${hackathon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.hackathon) setHackathon(data.hackathon);
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSelectTrack = async (trackId: string) => {
    const nextId = hackathon.selected_track_id === trackId ? null : trackId;
    await patchHackathon({ selected_track_id: nextId });
  };

  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    const base: MissionBrief = brief ?? { ...EMPTY_BRIEF };
    const topics = topicsDraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const updatedBrief: MissionBrief = {
      ...base,
      overview: overviewDraft.trim(),
      topics,
      enriched_at: base.enriched_at ?? new Date().toISOString(),
      enrichment_source: base.enrichment_source ?? "offline",
    };
    await patchHackathon({ brief: updatedBrief });
    setEditingOverview(false);
  };

  const handleAddTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackTitle.trim() || !trackStatement.trim()) return;
    const base: MissionBrief = brief ?? { ...EMPTY_BRIEF };
    const deliverables = trackDeliverables
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    const newTrack: HackathonTrack = {
      id: `track-${Date.now()}`,
      title: trackTitle.trim(),
      problem_statement: trackStatement.trim(),
      ...(trackPrize.trim() ? { prize: trackPrize.trim() } : {}),
      ...(deliverables.length > 0 ? { deliverables } : {}),
    };
    const updatedBrief: MissionBrief = {
      ...base,
      tracks: [...base.tracks, newTrack],
      enriched_at: base.enriched_at ?? new Date().toISOString(),
      enrichment_source: base.enrichment_source ?? "offline",
    };
    await patchHackathon({ brief: updatedBrief });
    setTrackTitle("");
    setTrackStatement("");
    setTrackPrize("");
    setTrackDeliverables("");
    setShowAddTrack(false);
  };

  const handleDeleteTrack = async (trackId: string) => {
    if (!brief) return;
    const updatedBrief: MissionBrief = {
      ...brief,
      tracks: brief.tracks.filter((t) => t.id !== trackId),
    };
    await patchHackathon({
      brief: updatedBrief,
      ...(hackathon.selected_track_id === trackId
        ? { selected_track_id: null }
        : {}),
    });
  };

  const runEnrich = async (payload: { url?: string; rawText?: string }) => {
    setEnriching(true);
    setEnrichWarning(null);
    setEnrichSuccess(null);
    setEnrichError(null);
    try {
      const res = await fetch(`/api/hackathons/${hackathon.id}/enrich`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setEnrichError(data.error || "Failed to enrich hackathon brief.");
        return;
      }
      if (data.hackathon) {
        setHackathon(data.hackathon);
        setOverviewDraft(data.hackathon.brief?.overview ?? "");
        setTopicsDraft((data.hackathon.brief?.topics ?? []).join(", "));
      }
      if (data.warning) {
        setEnrichWarning(data.warning);
      }
      if (data.brief) {
        const sourceLabel =
          data.brief.enrichment_source === "gemini"
            ? "Gemini AI"
            : data.brief.enrichment_source === "agent"
              ? "Agent"
              : "Offline Extractor";
        const trackCount = data.brief.tracks?.length ?? 0;
        const rulesCount =
          (data.brief.rules?.length ?? 0) +
          (data.brief.judging_criteria?.length ?? 0);
        setEnrichSuccess(
          `Mission Brief updated via ${sourceLabel} (${trackCount} tracks, ${rulesCount} rules/criteria).`
        );
      }
    } catch {
      setEnrichError(
        "Network error while enriching. Try pasting the hackathon text below."
      );
    } finally {
      setEnriching(false);
    }
  };

  const handleHeroEnrichClick = () => {
    setActiveTab("enricher");
    if (enrichUrl.trim() && !brief) {
      void runEnrich({ url: enrichUrl.trim() });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const cleaned = text
          .replace(/[^\x20-\x7E\n\r\t]/g, " ")
          .replace(/\s{3,}/g, "\n")
          .trim();
        if (cleaned.length < 80) {
          setEnrichWarning(
            "PDF appears binary or compressed. Copy-paste the text from your PDF viewer into the box below for best results."
          );
        } else {
          setEnrichText(cleaned.slice(0, 20000));
          setEnrichWarning(
            "Extracted raw text from PDF. Review or paste directly from your PDF viewer if anything looks garbled."
          );
        }
      } else {
        setEnrichText(text.slice(0, 25000));
        setEnrichWarning(null);
      }
    } catch {
      setEnrichError("Could not read file. Try pasting the text directly.");
    } finally {
      e.target.value = "";
    }
  };

  const handleToggleMilestone = async (m: Milestone) => {
    const nextStatus = m.status === "done" ? "pending" : "done";
    const res = await fetch(`/api/milestones/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) await refreshHackathon();
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    const dueUtc = msTbd ? null : localInputToUtcIso(msDueLocal, msDateOnly);
    const isTbd = msTbd || !dueUtc;
    const tz =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    const res = await fetch(`/api/hackathons/${hackathon.id}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: msTitle.trim(),
        stage_type: msStage,
        due_at_utc: dueUtc,
        original_timezone: tz,
        is_date_only: isTbd ? false : msDateOnly,
        is_tbd: isTbd,
      }),
    });
    if (res.ok) {
      setMsTitle("");
      setMsDueLocal("");
      setMsTbd(false);
      setMsDateOnly(false);
      setShowAddMilestone(false);
      await refreshHackathon();
    }
  };

  const startEditMilestone = (m: Milestone) => {
    setEditingMilestoneId(m.id);
    setEditMsTitle(m.title);
    setEditMsStage(m.stage_type);
    setEditMsDateOnly(m.is_date_only);
    setEditMsTbd(m.is_tbd);
    setEditMsDueLocal(
      m.is_tbd ? "" : toLocalInputValue(m.due_at_utc, m.is_date_only)
    );
  };

  const handleSaveEditMilestone = async (e: React.FormEvent, m: Milestone) => {
    e.preventDefault();
    if (!editMsTitle.trim()) return;
    setSavingMilestone(true);
    try {
      const dueUtc = editMsTbd
        ? null
        : localInputToUtcIso(editMsDueLocal, editMsDateOnly);
      const isTbd = editMsTbd || !dueUtc;
      const tz =
        Intl.DateTimeFormat().resolvedOptions().timeZone ||
        m.original_timezone ||
        "Asia/Kolkata";
      const res = await fetch(`/api/milestones/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editMsTitle.trim(),
          stage_type: editMsStage,
          due_at_utc: dueUtc,
          original_timezone: tz,
          is_date_only: isTbd ? false : editMsDateOnly,
          is_tbd: isTbd,
        }),
      });
      if (res.ok) {
        setEditingMilestoneId(null);
        await refreshHackathon();
      }
    } finally {
      setSavingMilestone(false);
    }
  };

  const handleDeleteMilestone = async (id: string) => {
    const res = await fetch(`/api/milestones/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (editingMilestoneId === id) setEditingMilestoneId(null);
      await refreshHackathon();
    }
  };

  const handleToggleChecklist = async (id: string, isDone: boolean) => {
    const res = await fetch(`/api/checklist/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_done: !isDone }),
    });
    if (res.ok) await refreshHackathon();
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const res = await fetch(`/api/hackathons/${hackathon.id}/checklist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: newTask.trim() }),
    });
    if (res.ok) {
      setNewTask("");
      await refreshHackathon();
    }
  };

  const handleDeleteChecklist = async (id: string) => {
    const res = await fetch(`/api/checklist/${id}`, { method: "DELETE" });
    if (res.ok) await refreshHackathon();
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const buildFullSubmissionKit = () => {
    const lines = [`${hackathon.title} (${platformMeta.label})`];
    if (selectedTrack) lines.push(`Track: ${selectedTrack.title}`);
    if (hackathon.pitch_tagline) lines.push(`Pitch: ${hackathon.pitch_tagline}`);
    if (hackathon.tech_stack.length > 0) {
      lines.push(`Tech Stack: ${hackathon.tech_stack.join(", ")}`);
    }
    if (hackathon.team_name) lines.push(`Team: ${hackathon.team_name}`);
    if (hackathon.links.portal) lines.push(`Portal: ${hackathon.links.portal}`);
    if (hackathon.links.github) lines.push(`GitHub: ${hackathon.links.github}`);
    if (hackathon.links.deck) lines.push(`Deck: ${hackathon.links.deck}`);
    if (hackathon.links.demo) lines.push(`Demo: ${hackathon.links.demo}`);
    return lines.join("\n");
  };

  const quickLinks: Array<{
    key: keyof HackathonLinks;
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: "portal", label: "PORTAL", icon: <Globe className="h-3.5 w-3.5" /> },
    { key: "github", label: "GITHUB", icon: <Code2 className="h-3.5 w-3.5" /> },
    {
      key: "deck",
      label: "DECK",
      icon: <Presentation className="h-3.5 w-3.5" />,
    },
    { key: "demo", label: "DEMO", icon: <Video className="h-3.5 w-3.5" /> },
    {
      key: "community",
      label: "COMMUNITY",
      icon: <MessageSquare className="h-3.5 w-3.5" />,
    },
  ];

  const tabs: Array<{
    id: BriefTab;
    code: string;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
  }> = [
    {
      id: "tracks",
      code: "01",
      label: "TRACKS & BRIEFS",
      icon: <Layers className="h-3.5 w-3.5" />,
      badge: brief?.tracks.length || undefined,
    },
    {
      id: "rules",
      code: "02",
      label: "RULES & JUDGING",
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
      badge:
        brief &&
        brief.rules.length +
          brief.judging_criteria.length +
          brief.submission_requirements.length >
          0
          ? brief.rules.length +
            brief.judging_criteria.length +
            brief.submission_requirements.length
          : undefined,
    },
    {
      id: "timeline",
      code: "03",
      label: "TIMELINE & CHECKLIST",
      icon: <Clock className="h-3.5 w-3.5" />,
      badge: `${readinessPct}%`,
    },
    {
      id: "enricher",
      code: "04",
      label: "EMAILS & ENRICHER",
      icon: <Sparkles className="h-3.5 w-3.5" />,
      badge: hackathon.source_emails.length || undefined,
    },
  ];

  const countdown =
    nextMsRemaining !== null ? formatCountdown(nextMsRemaining) : null;

  return (
    <div className="min-h-screen pb-16">
      {/* Top Index Header Strip */}
      <header className="sticky top-0 z-30 border-b-2 border-[#141210] bg-[#EAE2D3]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] shadow-[2px_2px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_#141210] transition-all shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Command Center
            </Link>
            <span className="hidden sm:inline font-mono text-xs text-[#5C554C]">
              {"//"}
            </span>
            <span className="hidden sm:inline font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#141210] truncate">
              DOSSIER: {hackathon.id.slice(0, 8).toUpperCase()}
            </span>
            {savingMeta && (
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1B4FD8]">
                SAVING…
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const activeTrack = hackathon.brief?.tracks.find(
                  (t) => t.id === hackathon.selected_track_id
                );
                const nextMs = hackathon.milestones
                  .filter((m) => m.status !== "done" && m.status !== "skipped")
                  .slice(0, 3)
                  .map((m) => {
                    const dt = m.is_tbd || !m.due_at_utc
                      ? "TBD"
                      : new Date(m.due_at_utc).toLocaleString("en-IN", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                          timeZone: "Asia/Kolkata",
                        }) + " IST";
                    return `• ${m.title}: ${dt}`;
                  });
                const openTasks = hackathon.checklist
                  .filter((c) => !c.is_done)
                  .slice(0, 4)
                  .map((c) => `[ ] ${c.label}`);
                const lines = [
                  `*${hackathon.title}* (${platformMeta.label})`,
                  hackathon.prize_pool ? `Prize: ${hackathon.prize_pool}` : "",
                  activeTrack ? `Active Track: ${activeTrack.title}` : "",
                  nextMs.length > 0 ? `\nDeadlines:\n${nextMs.join("\n")}` : "",
                  openTasks.length > 0 ? `\nOpen Tasks:\n${openTasks.join("\n")}` : "",
                  hackathon.links.portal ? `\nPortal: ${hackathon.links.portal}` : "",
                  hackathon.links.github ? `GitHub: ${hackathon.links.github}` : "",
                ].filter(Boolean);
                try {
                  await navigator.clipboard.writeText(lines.join("\n"));
                  setCopiedKey("team-brief");
                  setTimeout(() => setCopiedKey(null), 1800);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#EAE2D3] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
              title="Copy WhatsApp / Discord team brief"
            >
              {copiedKey === "team-brief" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#166534]" />
                  <span className="hidden sm:inline">COPIED</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">TEAM BRIEF</span>
                </>
              )}
            </button>
            <a
              href={`/api/export/ics?hackathonId=${hackathon.id}`}
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">EXPORT .ICS</span>
            </a>
            <button
              type="button"
              onClick={handleHeroEnrichClick}
              disabled={enriching}
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] disabled:opacity-60 transition-all"
            >
              {enriching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              ENRICH BRIEF
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 space-y-6">
        {/* Hero Dossier Header */}
        <section className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[5px_5px_0px_#141210] p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-3 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 border-2 border-[#141210] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${platformMeta.bg} ${platformMeta.color}`}
                >
                  <span className={`h-2 w-2 ${platformMeta.dot}`} />
                  {platformMeta.label}
                </span>
                <span className="border border-[#141210] bg-[#EAE2D3] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#141210]">
                  {hackathon.mode}
                </span>
                {hackathon.prize_pool && (
                  <span className="inline-flex items-center gap-1 border border-[#141210] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
                    <Trophy className="h-3 w-3" />
                    {hackathon.prize_pool}
                  </span>
                )}
                {hackathon.team_name && (
                  <span className="inline-flex items-center gap-1 border border-[#141210] bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534]">
                    <Users className="h-3 w-3" />
                    {hackathon.team_name}
                  </span>
                )}
                {hackathon.location && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5C554C]">
                    <MapPin className="h-3 w-3" />
                    {hackathon.location}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-4xl sm:text-5xl text-[#141210] leading-[0.98] tracking-tight">
                  {hackathon.title}
                </h1>
                {hackathon.pitch_tagline && (
                  <p className="text-sm text-[#5C554C] max-w-2xl leading-relaxed">
                    {hackathon.pitch_tagline}
                  </p>
                )}
              </div>

              {selectedTrack && (
                <div className="inline-flex items-center gap-2 border-2 border-[#E03E2D] bg-[#FEE2E2]/60 px-3 py-1.5 font-mono text-[11px] font-bold text-[#141210]">
                  <Star className="h-3.5 w-3.5 text-[#E03E2D] fill-[#E03E2D] shrink-0" />
                  <span className="text-[#E03E2D] uppercase">ACTIVE TRACK:</span>
                  <span>{selectedTrack.title}</span>
                </div>
              )}
            </div>

            {/* Carbon Countdown Strip */}
            <div className="lg:w-80 shrink-0 border-2 border-[#141210] bg-[#141210] text-[#F4EFE6] shadow-[4px_4px_0px_#E03E2D] p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-[#F4EFE6]/20 pb-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#FF7B6B] flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-[#E03E2D] animate-pulse" />
                  NEXT DEADLINE
                </span>
                {nextMilestone && (
                  <span className="border border-[#F4EFE6]/30 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#F4EFE6]">
                    {STAGE_LABELS[nextMilestone.stage_type]}
                  </span>
                )}
              </div>
              {nextMilestone ? (
                <>
                  <p className="text-xs font-medium text-[#FBF8F1] truncate">
                    {nextMilestone.title}
                  </p>
                  {countdown ? (
                    <div
                      className={`font-mono text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
                        countdown.isOverdue
                          ? "text-[#FF7B6B]"
                          : nextMsRemaining !== null &&
                              nextMsRemaining <= 24 * 3600000
                            ? "text-[#FCD34D]"
                            : "text-[#FBF8F1]"
                      }`}
                    >
                      {countdown.label}
                    </div>
                  ) : (
                    <div className="font-mono text-xl font-bold text-[#F4EFE6]">
                      DATE TBD
                    </div>
                  )}
                  <p className="font-mono text-[10px] text-[#F4EFE6]/65 uppercase">
                    {nextMilestone.is_tbd
                      ? "Awaiting organizer schedule"
                      : formatLocalDateTime(
                          nextMilestone.due_at_utc,
                          nextMilestone.is_date_only
                        )}
                  </p>
                </>
              ) : (
                <p className="font-mono text-xs text-[#6EE7B7] py-2">
                  ALL MILESTONES COMPLETED.
                </p>
              )}
            </div>
          </div>

          {/* Controls + Quick Links Row */}
          <div className="pt-4 border-t border-dashed border-[#141210]/35 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                  STATUS
                </span>
                <select
                  value={hackathon.status}
                  onChange={(e) =>
                    patchHackathon({
                      status: e.target.value as HackathonStatus,
                    })
                  }
                  className="border-2 border-[#141210] bg-[#F4EFE6] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C] mr-1">
                  PRIORITY
                </span>
                {(["high", "medium", "low"] as Priority[]).map((pr) => (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => patchHackathon({ priority: pr })}
                    className={`border px-2 py-1 font-mono text-[10px] font-bold uppercase transition ${
                      hackathon.priority === pr
                        ? pr === "high"
                          ? "border-[#141210] bg-[#E03E2D] text-[#FBF8F1]"
                          : pr === "medium"
                            ? "border-[#141210] bg-[#1B4FD8] text-[#FBF8F1]"
                            : "border-[#141210] bg-[#141210] text-[#F4EFE6]"
                        : "border-[#141210]/40 bg-[#F4EFE6] text-[#5C554C] hover:border-[#141210] hover:text-[#141210]"
                    }`}
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {quickLinks.map((ql) => {
                const href = hackathon.links[ql.key];
                if (!href) return null;
                return (
                  <a
                    key={ql.key}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#F4EFE6] px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
                  >
                    {ql.icon}
                    {ql.label}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* Manila Folder Index Tabs */}
        <nav
          aria-label="Mission brief sections"
          className="flex flex-wrap items-end gap-1 border-b-2 border-[#141210]"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-2 border-b-0 border-[#141210] px-4 py-2.5 font-mono text-[11px] font-bold tracking-wider transition ${
                  active
                    ? "bg-[#FBF8F1] text-[#141210] -mb-[2px] pb-[12px] border-t-4 border-t-[#E03E2D]"
                    : "bg-[#EAE2D3] text-[#5C554C] hover:bg-[#F4EFE6] hover:text-[#141210]"
                }`}
              >
                <span className={active ? "text-[#E03E2D]" : "text-[#5C554C]"}>
                  {tab.code} {"//"}
                </span>
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono border border-[#141210] ${
                      active
                        ? "bg-[#141210] text-[#F4EFE6]"
                        : "bg-[#FBF8F1] text-[#141210]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: Problem Statements & Tracks */}
        {activeTab === "tracks" && (
          <div className="space-y-6">
            {/* Overview & Topics Card */}
            <section className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-dashed border-[#141210]/35 pb-3">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#E03E2D]" />
                  Overview &amp; Focus Areas
                </h2>
                <div className="flex items-center gap-2">
                  {brief?.enrichment_source && (
                    <span className="border border-[#141210] bg-[#EAE2D3] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#141210]">
                      SRC: {brief.enrichment_source}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewDraft(brief?.overview ?? "");
                      setTopicsDraft((brief?.topics ?? []).join(", "));
                      setEditingOverview((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 border-2 border-[#141210] bg-[#F4EFE6] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
                  >
                    <Pencil className="h-3 w-3" />
                    {editingOverview ? "Cancel" : "Edit"}
                  </button>
                </div>
              </div>

              {editingOverview ? (
                <form onSubmit={handleSaveOverview} className="space-y-3">
                  <textarea
                    rows={4}
                    value={overviewDraft}
                    onChange={(e) => setOverviewDraft(e.target.value)}
                    placeholder="Summarize the hackathon theme, goals, and key context..."
                    className="w-full border-2 border-[#141210] bg-[#F4EFE6] px-3.5 py-2.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none leading-relaxed"
                  />
                  <input
                    type="text"
                    value={topicsDraft}
                    onChange={(e) => setTopicsDraft(e.target.value)}
                    placeholder="Topics (comma-separated, e.g. Agentic AI, Voice, Indic NLP)"
                    className="w-full border-2 border-[#141210] bg-[#F4EFE6] px-3.5 py-2 font-mono text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingOverview(false)}
                      className="border border-[#141210] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#5C554C] hover:text-[#141210]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#141210] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Overview
                    </button>
                  </div>
                </form>
              ) : brief?.overview || (brief?.topics && brief.topics.length > 0) ? (
                <div className="space-y-4">
                  {brief.overview && (
                    <p className="text-sm text-[#141210] leading-relaxed whitespace-pre-line">
                      {brief.overview}
                    </p>
                  )}
                  {brief.topics.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {brief.topics.map((topic) => (
                        <span
                          key={topic}
                          className="border border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141210]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="border-2 border-dashed border-[#141210]/35 bg-[#F4EFE6] p-6 text-center space-y-3">
                  <p className="text-xs text-[#5C554C]">
                    No mission brief enriched yet. Fetch directly from the event
                    portal, paste problem statements, or write an overview
                    manually.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("enricher")}
                      className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Auto-Enrich Brief
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingOverview(true)}
                      className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#141210]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Write Manually
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Tracks & Problem Statements */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#1B4FD8]" />
                  Tracks &amp; Problem Statements [{String(brief?.tracks.length ?? 0).padStart(2, "0")}]
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddTrack((v) => !v)}
                  className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#141210] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:translate-x-[1px] hover:translate-y-[1px] transition-all"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Track
                </button>
              </div>

              {showAddTrack && (
                <form
                  onSubmit={handleAddTrack}
                  className="border-2 border-[#141210] bg-[#EAE2D3] shadow-[4px_4px_0px_#141210] p-5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={trackTitle}
                      onChange={(e) => setTrackTitle(e.target.value)}
                      placeholder="Track Title (e.g. Track 1: Voice AI)"
                      className="sm:col-span-2 border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={trackPrize}
                      onChange={(e) => setTrackPrize(e.target.value)}
                      placeholder="Track prize (optional)"
                      className="border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 font-mono text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={trackStatement}
                    onChange={(e) => setTrackStatement(e.target.value)}
                    placeholder="Full problem statement and context..."
                    className="w-full border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    value={trackDeliverables}
                    onChange={(e) => setTrackDeliverables(e.target.value)}
                    placeholder="Deliverables (comma-separated, optional)"
                    className="w-full border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddTrack(false)}
                      className="border border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#5C554C]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="border-2 border-[#141210] bg-[#E03E2D] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                    >
                      Save Track
                    </button>
                  </div>
                </form>
              )}

              {brief && brief.tracks.length > 0 ? (
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                  {brief.tracks.map((track, idx) => {
                    const isSelected = hackathon.selected_track_id === track.id;
                    return (
                      <article
                        key={track.id}
                        className={`relative group border-2 border-[#141210] bg-[#FBF8F1] p-5 flex flex-col justify-between gap-4 transition ${
                          isSelected
                            ? "shadow-[5px_5px_0px_#E03E2D] bg-[#FFFDF8]"
                            : "shadow-[4px_4px_0px_#141210]"
                        }`}
                      >
                        {isSelected && (
                          <span className="stamp-badge absolute -top-3 right-3 border-2 border-[#E03E2D] bg-[#FBF8F1] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#E03E2D] rotate-[-3deg] shadow-[2px_2px_0px_rgba(224,62,45,0.2)]">
                            ACTIVE TRACK
                          </span>
                        )}

                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#5C554C]">
                                TRACK #{String(idx + 1).padStart(2, "0")}
                              </p>
                              <h3 className="font-display text-2xl text-[#141210] leading-tight">
                                {track.title}
                              </h3>
                              {track.prize && (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#B45309]">
                                  <Trophy className="h-3 w-3" />
                                  {track.prize}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteTrack(track.id)}
                              title="Remove track"
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 border border-[#141210] p-1 text-[#5C554C] hover:bg-[#E03E2D] hover:text-[#FBF8F1] transition"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <p className="text-xs text-[#141210]/90 leading-relaxed whitespace-pre-line border-t border-dashed border-[#141210]/30 pt-3">
                            {track.problem_statement}
                          </p>

                          {track.deliverables && track.deliverables.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                                DELIVERABLES
                              </span>
                              <ul className="space-y-1">
                                {track.deliverables.map((deliv, dIdx) => (
                                  <li
                                    key={dIdx}
                                    className="flex items-start gap-2 text-xs text-[#141210]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-[#166534] shrink-0 mt-0.5" />
                                    <span>{deliv}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-dashed border-[#141210]/35 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => handleSelectTrack(track.id)}
                            className={`inline-flex items-center gap-1.5 border-2 border-[#141210] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                              isSelected
                                ? "bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                                : "bg-[#EAE2D3] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                isSelected ? "fill-current" : ""
                              }`}
                            />
                            {isSelected
                              ? "Selected Active Track"
                              : "Select Active Track"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] p-8 text-center space-y-2">
                  <p className="text-xs font-medium text-[#141210]">
                    No problem statements or tracks captured yet.
                  </p>
                  <p className="font-mono text-[11px] text-[#5C554C]">
                    Use ENRICH BRIEF to extract tracks from the portal URL or
                    add one manually above.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Rules & Judging */}
        {activeTab === "rules" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <BriefListCard
              index="01"
              title="Judging Criteria"
              icon={<Award className="h-4 w-4 text-[#B45309]" />}
              items={brief?.judging_criteria ?? []}
              emptyText="No judging criteria extracted yet."
              onEnrich={() => setActiveTab("enricher")}
            />
            <BriefListCard
              index="02"
              title="Rules & Eligibility"
              icon={<ShieldCheck className="h-4 w-4 text-[#166534]" />}
              items={brief?.rules ?? []}
              emptyText="No rules or eligibility notes extracted yet."
              onEnrich={() => setActiveTab("enricher")}
            />
            <BriefListCard
              index="03"
              title="Submission Requirements"
              icon={<FileCheck2 className="h-4 w-4 text-[#1B4FD8]" />}
              items={brief?.submission_requirements ?? []}
              emptyText="No submission requirements extracted yet."
              onEnrich={() => setActiveTab("enricher")}
            />
            <BriefListCard
              index="04"
              title="Prize Breakdown"
              icon={<Trophy className="h-4 w-4 text-[#E03E2D]" />}
              items={brief?.prize_breakdown ?? []}
              emptyText="No prize breakdown extracted yet."
              onEnrich={() => setActiveTab("enricher")}
            />
          </div>
        )}

        {/* TAB 3: Timeline & Checklist */}
        {activeTab === "timeline" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Milestones Column */}
            <section className="lg:col-span-7 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-4">
              <div className="flex items-center justify-between border-b-2 border-[#141210] pb-3">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#E03E2D]" />
                  Milestones &amp; Deadlines [{String(hackathon.milestones.length).padStart(2, "0")}]
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddMilestone((v) => !v)}
                  className="inline-flex items-center gap-1 border-2 border-[#141210] bg-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#F4EFE6] hover:bg-[#E03E2D] transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Round
                </button>
              </div>

              {showAddMilestone && (
                <form
                  onSubmit={handleAddMilestone}
                  className="border-2 border-[#141210] bg-[#EAE2D3] p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={msStage}
                      onChange={(e) => setMsStage(e.target.value as StageType)}
                      className="border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-xs text-[#141210] focus:outline-none"
                    >
                      {(Object.keys(STAGE_LABELS) as StageType[]).map((st) => (
                        <option key={st} value={st}>
                          {STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      placeholder="e.g. Final Demo Submission"
                      className="border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:outline-none"
                      required
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {!msTbd && (
                      <input
                        type={msDateOnly ? "date" : "datetime-local"}
                        value={msDueLocal}
                        onChange={(e) => setMsDueLocal(e.target.value)}
                        className="border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-xs text-[#141210] focus:outline-none"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#141210]">
                      <input
                        type="checkbox"
                        checked={msDateOnly}
                        disabled={msTbd}
                        onChange={(e) => setMsDateOnly(e.target.checked)}
                        className="accent-[#141210]"
                      />
                      Date only
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#141210]">
                      <input
                        type="checkbox"
                        checked={msTbd}
                        onChange={(e) => setMsTbd(e.target.checked)}
                        className="accent-[#141210]"
                      />
                      TBD
                    </label>
                    <button
                      type="submit"
                      className="ml-auto border-2 border-[#141210] bg-[#E03E2D] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1]"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {hackathon.milestones.length === 0 ? (
                  <p className="border border-dashed border-[#141210]/40 bg-[#F4EFE6] p-6 text-center font-mono text-xs text-[#5C554C]">
                    No milestones scheduled yet.
                  </p>
                ) : (
                  hackathon.milestones.map((m) => {
                    const isDone = m.status === "done";
                    const isEditing = editingMilestoneId === m.id;
                    const hours =
                      !m.is_tbd && m.due_at_utc
                        ? (new Date(m.due_at_utc).getTime() - nowMs) / 3600000
                        : null;

                    if (isEditing) {
                      return (
                        <form
                          key={m.id}
                          onSubmit={(e) => handleSaveEditMilestone(e, m)}
                          className="border-2 border-[#141210] bg-[#EAE2D3] p-3.5 space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={editMsStage}
                              onChange={(e) =>
                                setEditMsStage(e.target.value as StageType)
                              }
                              className="border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-xs text-[#141210]"
                            >
                              {(Object.keys(STAGE_LABELS) as StageType[]).map(
                                (st) => (
                                  <option key={st} value={st}>
                                    {STAGE_LABELS[st]}
                                  </option>
                                )
                              )}
                            </select>
                            <input
                              type="text"
                              value={editMsTitle}
                              onChange={(e) => setEditMsTitle(e.target.value)}
                              className="border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210]"
                              required
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            {!editMsTbd && (
                              <input
                                type={editMsDateOnly ? "date" : "datetime-local"}
                                value={editMsDueLocal}
                                onChange={(e) =>
                                  setEditMsDueLocal(e.target.value)
                                }
                                className="border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-xs text-[#141210]"
                              />
                            )}
                            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#141210]">
                              <input
                                type="checkbox"
                                checked={editMsDateOnly}
                                disabled={editMsTbd}
                                onChange={(e) =>
                                  setEditMsDateOnly(e.target.checked)
                                }
                                className="accent-[#141210]"
                              />
                              Date only
                            </label>
                            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#141210]">
                              <input
                                type="checkbox"
                                checked={editMsTbd}
                                onChange={(e) => setEditMsTbd(e.target.checked)}
                                className="accent-[#141210]"
                              />
                              TBD
                            </label>
                            <div className="ml-auto flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMilestoneId(null)}
                                className="border border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-[#5C554C]"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingMilestone}
                                className="inline-flex items-center gap-1 border-2 border-[#141210] bg-[#141210] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-[#F4EFE6]"
                              >
                                <Save className="h-3 w-3" />
                                {savingMilestone ? "Saving…" : "Update"}
                              </button>
                            </div>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={m.id}
                        className={`group flex items-center justify-between gap-3 border-2 border-[#141210] px-3.5 py-3 transition ${
                          isDone
                            ? "bg-[#EAE2D3] opacity-75"
                            : "bg-[#F4EFE6] hover:bg-[#FBF8F1]"
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleMilestone(m)}
                            className="mt-0.5 text-[#141210] hover:text-[#166534] transition"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4 text-[#166534]" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-sm font-bold ${
                                  isDone
                                    ? "line-through text-[#5C554C]"
                                    : "text-[#141210]"
                                }`}
                              >
                                {m.title}
                              </span>
                              <span className="border border-[#141210] bg-[#FBF8F1] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#141210]">
                                {STAGE_LABELS[m.stage_type]}
                              </span>
                              {m.ics_sequence > 0 && (
                                <span className="border border-[#1B4FD8] bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#1B4FD8]">
                                  UPDATED
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-[#5C554C] flex-wrap">
                              <span>
                                {m.is_tbd
                                  ? "DATE TBD"
                                  : formatLocalDateTime(
                                      m.due_at_utc,
                                      m.is_date_only
                                    )}
                              </span>
                              {!isDone && hours !== null && (
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-bold border border-[#141210] ${
                                    hours < 0
                                      ? "bg-[#E03E2D] text-[#FBF8F1]"
                                      : hours <= 24
                                        ? "bg-[#FEF3C7] text-[#92400E]"
                                        : "bg-[#DBEAFE] text-[#1B4FD8]"
                                  }`}
                                >
                                  {hours < 0
                                    ? formatFriendlyDuration(hours)
                                    : `IN ${formatFriendlyDuration(hours)}`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
                          {(() => {
                            const gcalUrl = buildGoogleCalendarUrl(hackathon, m);
                            if (!gcalUrl) return null;
                            return (
                              <a
                                href={gcalUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Add to Google Calendar (1-tap)"
                                className="border border-[#141210] bg-[#EAE2D3] px-1.5 py-1 font-mono text-[9px] font-bold uppercase text-[#141210] hover:bg-[#1B4FD8] hover:text-[#FBF8F1]"
                              >
                                +GCAL
                              </a>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => startEditMilestone(m)}
                            title="Reschedule milestone"
                            className="border border-[#141210] bg-[#FBF8F1] p-1.5 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMilestone(m.id)}
                            title="Delete milestone"
                            className="border border-[#141210] bg-[#FBF8F1] p-1.5 text-[#E03E2D] hover:bg-[#E03E2D] hover:text-[#FBF8F1]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Checklist Column */}
            <section className="lg:col-span-5 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-4">
              <div className="flex items-start justify-between border-b-2 border-[#141210] pb-3">
                <div>
                  <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210]">
                    Submission Readiness
                  </h2>
                  <p className="font-mono text-[10px] text-[#5C554C] mt-0.5">
                    {checklistDone} OF {checklistTotal} VERIFIED
                  </p>
                </div>
                <span className="border-2 border-[#141210] bg-[#141210] px-2.5 py-1 font-mono text-sm font-bold text-[#F4EFE6]">
                  {readinessPct}%
                </span>
              </div>

              <div className="flex gap-1" aria-label="Readiness meter">
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2.5 flex-1 border border-[#141210] ${
                      i < filledBlocks ? "bg-[#166534]" : "bg-[#F4EFE6]"
                    }`}
                  />
                ))}
              </div>

              <div className="space-y-1.5">
                {hackathon.checklist.map((item) => (
                  <div
                    key={item.id}
                    className={`group flex items-center justify-between gap-2 border border-[#141210] px-3 py-2 transition ${
                      item.is_done ? "bg-[#EAE2D3]" : "bg-[#F4EFE6]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleChecklist(item.id, item.is_done)
                      }
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center border-2 border-[#141210] ${
                          item.is_done
                            ? "bg-[#166534] text-[#FBF8F1]"
                            : "bg-[#FBF8F1]"
                        }`}
                      >
                        {item.is_done && (
                          <Check className="h-3 w-3 stroke-[3]" />
                        )}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          item.is_done
                            ? "line-through text-[#5C554C]"
                            : "text-[#141210]"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteChecklist(item.id)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-[#5C554C] hover:text-[#E03E2D]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddChecklist} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newTask}
                  onChange={(e) => setNewTask(e.target.value)}
                  placeholder="Add readiness item..."
                  className="flex-1 border-2 border-[#141210] bg-[#F4EFE6] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                />
                <button
                  type="submit"
                  className="border-2 border-[#141210] bg-[#141210] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#F4EFE6] hover:bg-[#E03E2D] transition"
                >
                  Add
                </button>
              </form>
            </section>
          </div>
        )}

        {/* TAB 4: Source Emails & Enricher */}
        {activeTab === "enricher" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Hybrid Auto-Enricher Panel */}
            <section className="lg:col-span-7 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-6 space-y-5">
              <div className="space-y-1 border-b-2 border-[#141210] pb-3">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-[#E03E2D]" />
                  Hybrid Auto-Enricher
                </h2>
                <p className="text-xs text-[#5C554C] leading-relaxed">
                  Fetch the hackathon portal URL to extract tracks, problem
                  statements, rules, and judging criteria—or paste page/PDF text
                  directly for login-gated portals.
                </p>
              </div>

              {enrichError && (
                <div className="flex items-start gap-2.5 border-2 border-[#E03E2D] bg-[#FEE2E2] p-3.5 text-xs text-[#7F1D1D]">
                  <AlertTriangle className="h-4 w-4 text-[#E03E2D] shrink-0 mt-0.5" />
                  <span className="font-medium">{enrichError}</span>
                </div>
              )}

              {enrichWarning && (
                <div className="flex items-start gap-2.5 border-2 border-[#B45309] bg-[#FEF3C7] p-3.5 text-xs text-[#78350F]">
                  <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                  <span className="font-medium">{enrichWarning}</span>
                </div>
              )}

              {enrichSuccess && (
                <div className="flex items-start gap-2.5 border-2 border-[#166534] bg-[#DCFCE7] p-3.5 text-xs text-[#14532D]">
                  <CheckCircle2 className="h-4 w-4 text-[#166534] shrink-0 mt-0.5" />
                  <span className="font-medium">{enrichSuccess}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (enrichUrl.trim()) void runEnrich({ url: enrichUrl.trim() });
                }}
                className="space-y-2"
              >
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Event / Portal URL
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={enrichUrl}
                    onChange={(e) => setEnrichUrl(e.target.value)}
                    placeholder="https://unstop.com/hackathons/... or https://devfolio.co/..."
                    className="flex-1 border-2 border-[#141210] bg-[#F4EFE6] px-3.5 py-2 font-mono text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={enriching || !enrichUrl.trim()}
                    className="inline-flex items-center justify-center gap-1.5 border-2 border-[#141210] bg-[#141210] px-4 py-2 font-mono text-[11px] font-bold uppercase text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] disabled:opacity-50 transition shrink-0"
                  >
                    {enriching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    Fetch &amp; Enrich
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t border-dashed border-[#141210]/35 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                    Paste Page / Rulebook / PDF Text
                  </label>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.md,.markdown,.pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 border border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
                    >
                      <Upload className="h-3 w-3" />
                      Load .txt / .md / .pdf
                    </button>
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={enrichText}
                  onChange={(e) => setEnrichText(e.target.value)}
                  placeholder="Paste the hackathon description, tracks, problem statements, judging criteria, or rules here..."
                  className="w-full border-2 border-[#141210] bg-[#F4EFE6] px-3.5 py-2.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none leading-relaxed"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={enriching || !enrichText.trim()}
                    onClick={() =>
                      void runEnrich({ rawText: enrichText.trim() })
                    }
                    className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-4 py-2 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] shadow-[3px_3px_0px_#141210] disabled:opacity-50 transition"
                  >
                    {enriching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileText className="h-3.5 w-3.5" />
                    )}
                    Extract Brief from Text
                  </button>
                </div>
              </div>
            </section>

            {/* Right Column: Source Emails + 1-Click Submission Kit */}
            <div className="lg:col-span-5 space-y-6">
              <section className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-3">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2 border-b-2 border-[#141210] pb-2.5">
                  <Mail className="h-4 w-4 text-[#1B4FD8]" />
                  Source Emails [{String(hackathon.source_emails.length).padStart(2, "0")}]
                </h2>

                {hackathon.source_emails.length > 0 ? (
                  <div className="space-y-2.5">
                    {hackathon.source_emails.map((email) => (
                      <div
                        key={email.gmail_message_id}
                        className="border-2 border-[#141210] bg-[#F4EFE6] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#141210] leading-snug">
                            {email.subject || "Hackathon Email"}
                          </p>
                          <span className="border border-[#141210] bg-[#EAE2D3] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#141210] shrink-0">
                            {email.classification.replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-[#5C554C] truncate">
                          {email.sender}
                        </p>
                        <div className="flex items-center justify-between border-t border-dashed border-[#141210]/30 pt-1.5">
                          <span className="font-mono text-[10px] text-[#5C554C]">
                            {formatLocalDateTime(email.received_at, false)}
                          </span>
                          <a
                            href={email.gmail_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#1B4FD8] hover:underline"
                          >
                            Open in Gmail
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="border border-dashed border-[#141210]/40 bg-[#F4EFE6] p-4 text-xs text-[#5C554C] leading-relaxed">
                    No Gmail messages linked yet. Sync Gmail from the Command
                    Center to auto-attach registration &amp; shortlist threads.
                  </p>
                )}
              </section>

              <section className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-3">
                <div className="flex items-center justify-between border-b-2 border-[#141210] pb-2.5">
                  <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#E03E2D]" />
                    Submission Kit
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText("full_kit", buildFullSubmissionKit())
                    }
                    className={`inline-flex items-center gap-1 border-2 border-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition ${
                      copiedKey === "full_kit"
                        ? "bg-[#166534] text-[#FBF8F1]"
                        : "bg-[#EAE2D3] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                    }`}
                  >
                    {copiedKey === "full_kit" ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy All
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2">
                  <KitCopyRow
                    label="PITCH TAGLINE"
                    value={hackathon.pitch_tagline}
                    copied={copiedKey === "pitch"}
                    onCopy={() =>
                      void copyText("pitch", hackathon.pitch_tagline)
                    }
                  />
                  <KitCopyRow
                    label="TECH STACK"
                    value={hackathon.tech_stack.join(", ")}
                    copied={copiedKey === "stack"}
                    onCopy={() =>
                      void copyText("stack", hackathon.tech_stack.join(", "))
                    }
                  />
                  <KitCopyRow
                    label="PORTAL URL"
                    value={hackathon.links.portal ?? ""}
                    copied={copiedKey === "portal"}
                    onCopy={() =>
                      void copyText("portal", hackathon.links.portal ?? "")
                    }
                  />
                  <KitCopyRow
                    label="GITHUB REPO"
                    value={hackathon.links.github ?? ""}
                    copied={copiedKey === "github"}
                    onCopy={() =>
                      void copyText("github", hackathon.links.github ?? "")
                    }
                  />
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function BriefListCard({
  index,
  title,
  icon,
  items,
  emptyText,
  onEnrich,
}: {
  index: string;
  title: string;
  icon: React.ReactNode;
  items: string[];
  emptyText: string;
  onEnrich: () => void;
}) {
  return (
    <section className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-3">
      <div className="flex items-center justify-between border-b-2 border-[#141210] pb-2.5">
        <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#141210] flex items-center gap-2">
          <span className="text-[#E03E2D]">{index} {"//"}</span>
          {icon}
          {title}
        </h2>
        <span className="border border-[#141210] bg-[#EAE2D3] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141210]">
          {String(items.length).padStart(2, "0")}
        </span>
      </div>
      {items.length > 0 ? (
        <ul className="space-y-2.5">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-xs text-[#141210] leading-relaxed"
            >
              <span className="mt-1.5 h-2 w-2 bg-[#E03E2D] border border-[#141210] shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="border border-dashed border-[#141210]/40 bg-[#F4EFE6] p-4 text-center space-y-2">
          <p className="text-xs text-[#5C554C]">{emptyText}</p>
          <button
            type="button"
            onClick={onEnrich}
            className="font-mono text-[10px] font-bold uppercase text-[#1B4FD8] hover:underline"
          >
            Enrich from portal or text →
          </button>
        </div>
      )}
    </section>
  );
}

function KitCopyRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-2 border-[#141210] bg-[#F4EFE6] px-3 py-2">
      <div className="min-w-0">
        <p className="font-mono text-[9px] font-bold tracking-wider text-[#5C554C]">
          {label}
        </p>
        <p className="font-mono text-[11px] font-medium text-[#141210] truncate">
          {value || <span className="text-[#787065]">NOT SET</span>}
        </p>
      </div>
      {value && (
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 border border-[#141210] bg-[#FBF8F1] px-2 py-1 font-mono text-[10px] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition shrink-0"
        >
          {copied ? (
            <Check className="h-3 w-3 text-[#166534]" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
        </button>
      )}
    </div>
  );
}
