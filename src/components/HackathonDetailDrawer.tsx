"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Presentation,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  PLATFORM_META,
  STAGE_LABELS,
  STATUS_META,
  type HackathonLinks,
  type HackathonStatus,
  type HackathonWithDetails,
  type Milestone,
  type Priority,
  type StageType,
  type TeamMember,
} from "@/lib/types";
import { formatFriendlyDuration } from "@/lib/nudges";

interface HackathonDetailDrawerProps {
  hackathon: HackathonWithDetails | null;
  onClose: () => void;
  onUpdated: (hackathon: HackathonWithDetails) => void;
  onDeleted: (id: string) => void;
  onRefresh: () => Promise<void>;
}

const ALL_STATUSES = Object.keys(STATUS_META) as HackathonStatus[];

const INPUT_CLS =
  "w-full rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none transition-colors";

function formatLocalDateTime(iso: string | null, isDateOnly: boolean): string {
  if (!iso) return "Date TBD";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Date TBD";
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
    hour: "numeric",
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

function parseTechStack(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(clean);
  }
  return tags;
}

export function HackathonDetailDrawer(props: HackathonDetailDrawerProps) {
  if (!props.hackathon) return null;
  return (
    <HackathonDetailDrawerInner
      key={props.hackathon.id}
      {...props}
      hackathon={props.hackathon}
    />
  );
}

interface HackathonDetailDrawerInnerProps
  extends Omit<HackathonDetailDrawerProps, "hackathon"> {
  hackathon: HackathonWithDetails;
}

function HackathonDetailDrawerInner({
  hackathon,
  onClose,
  onUpdated,
  onDeleted,
  onRefresh,
}: HackathonDetailDrawerInnerProps) {
  const [notes, setNotes] = useState(hackathon.notes || "");
  const [links, setLinks] = useState<HackathonLinks>(hackathon.links || {});
  const [teamName, setTeamName] = useState(hackathon.team_name || "");
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(
    hackathon.team_members || []
  );
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("");
  const [editingLinks, setEditingLinks] = useState(false);

  // Project metadata state (prize_pool, pitch_tagline, tech_stack)
  const [prizePool, setPrizePool] = useState(hackathon.prize_pool || "");
  const [pitchTagline, setPitchTagline] = useState(
    hackathon.pitch_tagline || ""
  );
  const [techStackInput, setTechStackInput] = useState(
    (hackathon.tech_stack || []).join(", ")
  );

  // Add milestone state
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msStage, setMsStage] = useState<StageType>("submission");
  const [msDueLocal, setMsDueLocal] = useState("");
  const [msDateOnly, setMsDateOnly] = useState(false);
  const [msTbd, setMsTbd] = useState(false);

  // Inline edit milestone state
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(
    null
  );
  const [editMsTitle, setEditMsTitle] = useState("");
  const [editMsStage, setEditMsStage] = useState<StageType>("submission");
  const [editMsDueLocal, setEditMsDueLocal] = useState("");
  const [editMsDateOnly, setEditMsDateOnly] = useState(false);
  const [editMsTbd, setEditMsTbd] = useState(false);
  const [savingMilestone, setSavingMilestone] = useState(false);

  // Add checklist item
  const [newTask, setNewTask] = useState("");

  // Copy summary, live clock & delete confirmation
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const platformMeta = PLATFORM_META[hackathon.platform];
  const checklistDone = hackathon.checklist.filter((c) => c.is_done).length;
  const checklistTotal = hackathon.checklist.length;
  const readinessPct =
    checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;
  const filledBlocks = Math.round((readinessPct / 100) * 10);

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
        onUpdated(data.hackathon);
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSavePrizePool = () => {
    const trimmed = prizePool.trim() || null;
    if (trimmed !== (hackathon.prize_pool ?? null)) {
      patchHackathon({ prize_pool: trimmed });
    }
  };

  const handleSavePitchTagline = () => {
    const trimmed = pitchTagline.trim();
    if (trimmed !== (hackathon.pitch_tagline ?? "")) {
      patchHackathon({ pitch_tagline: trimmed });
    }
  };

  const handleSaveTechStack = () => {
    const parsed = parseTechStack(techStackInput);
    const current = hackathon.tech_stack || [];
    const changed =
      parsed.length !== current.length ||
      parsed.some((t, i) => t !== current[i]);
    setTechStackInput(parsed.join(", "));
    if (changed) {
      patchHackathon({ tech_stack: parsed });
    }
  };

  const handleRemoveTechTag = (tagToRemove: string) => {
    const next = (hackathon.tech_stack || []).filter((t) => t !== tagToRemove);
    setTechStackInput(next.join(", "));
    patchHackathon({ tech_stack: next });
  };

  const handleCopySummary = async () => {
    const nextMilestone =
      hackathon.milestones.find(
        (m) =>
          m.status !== "done" && m.status !== "skipped" && !m.is_tbd && m.due_at_utc
      ) ??
      hackathon.milestones.find(
        (m) => m.status !== "done" && m.status !== "skipped"
      );

    const lines: string[] = [
      `${hackathon.title} (${platformMeta.label} · ${hackathon.mode})`,
    ];
    if (hackathon.pitch_tagline) {
      lines.push(`Pitch: ${hackathon.pitch_tagline}`);
    }
    if (hackathon.prize_pool) {
      lines.push(`Prize Pool: ${hackathon.prize_pool}`);
    }
    if (nextMilestone) {
      const when = nextMilestone.is_tbd
        ? "Date TBD"
        : formatLocalDateTime(
            nextMilestone.due_at_utc,
            nextMilestone.is_date_only
          );
      lines.push(`Next Deadline: ${nextMilestone.title} — ${when}`);
    } else {
      lines.push("Next Deadline: None scheduled");
    }
    if (hackathon.team_name) {
      lines.push(`Team: ${hackathon.team_name}`);
    }
    if (hackathon.links.portal) {
      lines.push(`Portal: ${hackathon.links.portal}`);
    }
    if (hackathon.links.github) {
      lines.push(`GitHub: ${hackathon.links.github}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleMilestone = async (m: Milestone) => {
    const nextStatus = m.status === "done" ? "pending" : "done";
    const res = await fetch(`/api/milestones/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await onRefresh();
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

  const cancelEditMilestone = () => {
    setEditingMilestoneId(null);
  };

  const handleToggleEditDateOnly = (checked: boolean) => {
    setEditMsDateOnly(checked);
    if (editMsDueLocal) {
      if (checked) {
        setEditMsDueLocal(editMsDueLocal.slice(0, 10));
      } else if (editMsDueLocal.length === 10) {
        setEditMsDueLocal(`${editMsDueLocal}T23:59`);
      }
    }
  };

  const handleToggleAddDateOnly = (checked: boolean) => {
    setMsDateOnly(checked);
    if (msDueLocal) {
      if (checked) {
        setMsDueLocal(msDueLocal.slice(0, 10));
      } else if (msDueLocal.length === 10) {
        setMsDueLocal(`${msDueLocal}T23:59`);
      }
    }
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
        await onRefresh();
      }
    } finally {
      setSavingMilestone(false);
    }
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
      await onRefresh();
    }
  };

  const handleDeleteMilestone = async (id: string) => {
    const res = await fetch(`/api/milestones/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (editingMilestoneId === id) setEditingMilestoneId(null);
      await onRefresh();
    }
  };

  const handleToggleChecklist = async (id: string, isDone: boolean) => {
    const res = await fetch(`/api/checklist/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_done: !isDone }),
    });
    if (res.ok) await onRefresh();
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
      await onRefresh();
    }
  };

  const handleDeleteChecklist = async (id: string) => {
    const res = await fetch(`/api/checklist/${id}`, { method: "DELETE" });
    if (res.ok) await onRefresh();
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const updated = [
      ...teamMembers,
      {
        name: newMemberName.trim(),
        role: newMemberRole.trim() || undefined,
      },
    ];
    setTeamMembers(updated);
    setNewMemberName("");
    setNewMemberRole("");
    await patchHackathon({ team_members: updated });
  };

  const handleRemoveMember = async (idx: number) => {
    const updated = teamMembers.filter((_, i) => i !== idx);
    setTeamMembers(updated);
    await patchHackathon({ team_members: updated });
  };

  const handleSaveLinks = async () => {
    await patchHackathon({ links });
    setEditingLinks(false);
  };

  const handleDeleteHackathon = async () => {
    const res = await fetch(`/api/hackathons/${hackathon.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onDeleted(hackathon.id);
      onClose();
    }
  };

  const linkItems: Array<{
    key: keyof HackathonLinks;
    label: string;
    icon: React.ReactNode;
    placeholder: string;
  }> = [
    {
      key: "portal",
      label: "Portal",
      icon: <Globe className="h-3.5 w-3.5 text-[#1B4FD8]" />,
      placeholder: "https://unstop.com/...",
    },
    {
      key: "github",
      label: "GitHub",
      icon: <Code2 className="h-3.5 w-3.5 text-[#141210]" />,
      placeholder: "https://github.com/...",
    },
    {
      key: "deck",
      label: "Deck / Figma",
      icon: <Presentation className="h-3.5 w-3.5 text-[#B45309]" />,
      placeholder: "https://figma.com/...",
    },
    {
      key: "demo",
      label: "Demo Video",
      icon: <Video className="h-3.5 w-3.5 text-[#E03E2D]" />,
      placeholder: "https://youtu.be/...",
    },
    {
      key: "community",
      label: "Discord / Group",
      icon: <MessageSquare className="h-3.5 w-3.5 text-[#166534]" />,
      placeholder: "https://discord.gg/...",
    },
  ];

  const liveTechTags = parseTechStack(techStackInput);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141210]/45 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-xl border-l-2 border-[#141210] bg-[#F4EFE6] shadow-[-6px_0px_0px_#141210] flex flex-col animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="border-b-2 border-[#141210] bg-[#EAE2D3] px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${platformMeta.bg} ${platformMeta.color} ${platformMeta.border}`}
                >
                  {platformMeta.label}
                </span>
                <span className="rounded-[2px] border border-[#141210] bg-[#FBF8F1] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#141210]">
                  {hackathon.mode}
                </span>
                {hackathon.prize_pool && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#B45309] bg-[#B45309]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B45309]">
                    <Trophy className="h-3 w-3" />
                    {hackathon.prize_pool}
                  </span>
                )}
                {hackathon.location && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#5C554C]">
                    <MapPin className="h-3 w-3" />
                    {hackathon.location}
                  </span>
                )}
                {savingMeta && (
                  <span className="font-mono text-[10px] font-bold uppercase text-[#1B4FD8]">
                    Saving…
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl text-[#141210] leading-tight">
                {hackathon.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopySummary}
                title="Copy title, next deadline & links for WhatsApp/Discord"
                className={`inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                  copiedSummary
                    ? "bg-[#166534] text-[#FBF8F1]"
                    : "bg-[#FBF8F1] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                }`}
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Summary
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-1.5 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick Status & Priority Controls */}
          <div className="mt-4 pt-3 border-t border-dashed border-[#141210]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold uppercase text-[#5C554C]">
                  Status
                </span>
                <select
                  value={hackathon.status}
                  onChange={(e) =>
                    patchHackathon({ status: e.target.value as HackathonStatus })
                  }
                  className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2 py-1 font-mono text-[11px] font-bold text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <span className="font-mono text-[10px] font-bold uppercase text-[#5C554C] mr-0.5">
                  Prio
                </span>
                <div className="inline-flex rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-0.5">
                  {(["high", "medium", "low"] as Priority[]).map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => patchHackathon({ priority: pr })}
                      className={`rounded-[1px] px-2 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                        hackathon.priority === pr
                          ? pr === "high"
                            ? "bg-[#E03E2D] text-[#FBF8F1]"
                            : pr === "medium"
                              ? "bg-[#1B4FD8] text-[#FBF8F1]"
                              : "bg-[#141210] text-[#F4EFE6]"
                          : "text-[#5C554C] hover:text-[#141210]"
                      }`}
                    >
                      {pr}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href={`/hackathons/${hackathon.id}`}
              className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D] hover:bg-[#23201C] transition"
            >
              <FileText className="h-3.5 w-3.5" />
              Full Brief
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Pitch, Prize & Tech Stack */}
          <section className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] shadow-[3px_3px_0px_#141210] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C] flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[#E03E2D]" />
                  Pitch Tagline
                </label>
                <input
                  type="text"
                  value={pitchTagline}
                  onChange={(e) => setPitchTagline(e.target.value)}
                  onBlur={handleSavePitchTagline}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="One-line elevator pitch for judges..."
                  className={INPUT_CLS}
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C] flex items-center gap-1">
                  <Trophy className="h-3 w-3 text-[#B45309]" />
                  Prize Pool
                </label>
                <input
                  type="text"
                  value={prizePool}
                  onChange={(e) => setPrizePool(e.target.value)}
                  onBlur={handleSavePrizePool}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="e.g. ₹1,00,000"
                  className={`${INPUT_CLS} font-mono font-bold text-[#B45309]`}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C] flex items-center gap-1">
                <Tag className="h-3 w-3 text-[#1B4FD8]" />
                Tech Stack
              </label>
              {liveTechTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {liveTechTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#141210] bg-[#EAE2D3] px-2 py-0.5 font-mono text-[10px] font-bold text-[#141210]"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTechTag(tag)}
                        aria-label={`Remove ${tag}`}
                        className="text-[#5C554C] hover:text-[#E03E2D] transition"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <input
                type="text"
                value={techStackInput}
                onChange={(e) => setTechStackInput(e.target.value)}
                onBlur={handleSaveTechStack}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Comma-separated tags (e.g. Next.js, Python, FastAPI, SQLite)"
                className={INPUT_CLS}
              />
            </div>
          </section>

          {/* 01 // Multi-Stage Milestones */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#E03E2D]" />
                01 // Milestones ({hackathon.milestones.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddMilestone((v) => !v)}
                className="inline-flex items-center gap-1 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Round
              </button>
            </div>

            {showAddMilestone && (
              <form
                onSubmit={handleAddMilestone}
                className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-3.5 space-y-3 shadow-[3px_3px_0px_#141210]"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={msStage}
                    onChange={(e) => setMsStage(e.target.value as StageType)}
                    className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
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
                    placeholder="e.g. Prototype Submission"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {!msTbd && (
                    <input
                      type={msDateOnly ? "date" : "datetime-local"}
                      value={msDueLocal}
                      onChange={(e) => setMsDueLocal(e.target.value)}
                      className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 text-xs font-mono text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#141210] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={msDateOnly}
                      disabled={msTbd}
                      onChange={(e) =>
                        handleToggleAddDateOnly(e.target.checked)
                      }
                      className="accent-[#141210]"
                    />
                    Date only
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#141210] cursor-pointer">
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
                    className="ml-auto rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D] hover:bg-[#23201C] transition"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {hackathon.milestones.length === 0 ? (
                <p className="rounded-[2px] border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] p-4 text-center text-xs text-[#5C554C]">
                  No deadlines added yet. Click &ldquo;Add Round&rdquo; to track
                  submission stages.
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
                        className="rounded-[2px] border-2 border-[#1B4FD8] bg-[#EAE2D3] p-3.5 space-y-3 shadow-[3px_3px_0px_#141210]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1B4FD8]">
                            Reschedule / Edit Milestone
                          </span>
                          <span className="font-mono text-[10px] text-[#5C554C]">
                            Auto-bumps .ics rev
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={editMsStage}
                            onChange={(e) =>
                              setEditMsStage(e.target.value as StageType)
                            }
                            className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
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
                            placeholder="Milestone title"
                            className={INPUT_CLS}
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
                              className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 text-xs font-mono text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
                            />
                          )}
                          <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#141210] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editMsDateOnly}
                              disabled={editMsTbd}
                              onChange={(e) =>
                                handleToggleEditDateOnly(e.target.checked)
                              }
                              className="accent-[#141210]"
                            />
                            Date only
                          </label>
                          <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#141210] cursor-pointer">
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
                              onClick={cancelEditMilestone}
                              className="rounded-[2px] border border-[#141210]/40 bg-[#FBF8F1] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210]/10 transition"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingMilestone}
                              className="inline-flex items-center gap-1 rounded-[2px] border-2 border-[#141210] bg-[#1B4FD8] px-3 py-1 font-mono text-[10px] font-bold uppercase text-[#FBF8F1] hover:brightness-110 disabled:opacity-60 transition"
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
                      className={`group flex items-center justify-between gap-3 rounded-[2px] border-2 border-[#141210] px-3.5 py-3 transition ${
                        isDone
                          ? "bg-[#EAE2D3]/60 opacity-75"
                          : "bg-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleMilestone(m)}
                          className="mt-0.5 text-[#5C554C] hover:text-[#166534] transition shrink-0"
                          title={isDone ? "Mark pending" : "Mark done"}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-[#166534]" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-sm font-bold ${
                                isDone
                                  ? "line-through text-[#5C554C]"
                                  : "text-[#141210]"
                              }`}
                            >
                              {m.title}
                            </span>
                            <span className="rounded-[2px] border border-[#141210]/30 bg-[#EAE2D3] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#5C554C]">
                              {STAGE_LABELS[m.stage_type]}
                            </span>
                            {m.ics_sequence > 0 && (
                              <span
                                title={`Rescheduled ${m.ics_sequence}x (.ics sequence #${m.ics_sequence})`}
                                className="rounded-[2px] border border-[#1B4FD8] bg-[#1B4FD8]/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#1B4FD8]"
                              >
                                REV.{m.ics_sequence}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs text-[#5C554C] flex-wrap">
                            <span className="font-mono text-[11px] font-medium">
                              {m.is_tbd
                                ? "Date TBD"
                                : formatLocalDateTime(
                                    m.due_at_utc,
                                    m.is_date_only
                                  )}
                            </span>
                            {!isDone && hours !== null && (
                              <span
                                className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  hours < 0
                                    ? "border-[#E03E2D] bg-[#E03E2D] text-[#FBF8F1]"
                                    : hours <= 24
                                      ? "border-[#B45309] bg-[#B45309]/15 text-[#B45309]"
                                      : "border-[#1B4FD8] bg-[#1B4FD8]/10 text-[#1B4FD8]"
                                }`}
                              >
                                {hours < 0
                                  ? formatFriendlyDuration(hours)
                                  : `in ${formatFriendlyDuration(hours)}`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                        <button
                          type="button"
                          onClick={() => startEditMilestone(m)}
                          className="rounded-[2px] border border-[#141210]/30 bg-[#EAE2D3] p-1.5 text-[#141210] hover:bg-[#1B4FD8] hover:text-[#FBF8F1] hover:border-[#1B4FD8] transition"
                          title="Edit or reschedule milestone"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(m.id)}
                          className="rounded-[2px] border border-[#141210]/30 bg-[#FBF8F1] p-1.5 text-[#5C554C] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] transition"
                          title="Delete milestone"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* 02 // Submission Readiness Checklist */}
          <section className="space-y-3 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210]">
                02 // Submission Checklist
              </h3>
              <span className="font-mono text-[11px] font-bold text-[#141210]">
                {checklistDone}/{checklistTotal} ({readinessPct}%)
              </span>
            </div>

            {/* 10-block segmented ink tick-bar */}
            <div className="grid grid-cols-10 gap-1" aria-label={`Readiness ${readinessPct}%`}>
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2.5 border border-[#141210] transition-colors ${
                    i < filledBlocks
                      ? readinessPct === 100
                        ? "bg-[#166534]"
                        : "bg-[#141210]"
                      : "bg-[#FBF8F1]"
                  }`}
                />
              ))}
            </div>

            <div className="space-y-1">
              {hackathon.checklist.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center justify-between gap-2 rounded-[2px] border border-transparent hover:border-[#141210]/25 hover:bg-[#FBF8F1] px-2 py-1.5 transition"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleChecklist(item.id, item.is_done)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[1px] border-2 border-[#141210] transition ${
                        item.is_done
                          ? "bg-[#166534] text-[#FBF8F1] border-[#166534]"
                          : "bg-[#FBF8F1]"
                      }`}
                    >
                      {item.is_done && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        item.is_done
                          ? "line-through text-[#5C554C]"
                          : "text-[#141210] font-medium"
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteChecklist(item.id)}
                    aria-label={`Delete ${item.label}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-[#5C554C] hover:text-[#E03E2D] transition"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddChecklist} className="flex gap-2">
              <input
                type="text"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add a readiness task..."
                className={`${INPUT_CLS} flex-1`}
              />
              <button
                type="submit"
                className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
              >
                Add
              </button>
            </form>
          </section>

          {/* 03 // Links Hub */}
          <section className="space-y-3 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-[#1B4FD8]" />
                03 // Links Hub
              </h3>
              <button
                type="button"
                onClick={() =>
                  editingLinks ? handleSaveLinks() : setEditingLinks(true)
                }
                className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1B4FD8] hover:text-[#141210] underline underline-offset-4 transition"
              >
                {editingLinks ? "Save Links" : "Edit"}
              </button>
            </div>

            {editingLinks ? (
              <div className="space-y-2">
                {linkItems.map((li) => (
                  <div key={li.key} className="flex items-center gap-2">
                    <span className="w-28 font-mono text-[11px] font-bold text-[#5C554C] flex items-center gap-1.5 shrink-0">
                      {li.icon}
                      {li.label}
                    </span>
                    <input
                      type="url"
                      value={links[li.key] ?? ""}
                      onChange={(e) =>
                        setLinks((prev) => ({
                          ...prev,
                          [li.key]: e.target.value || undefined,
                        }))
                      }
                      placeholder={li.placeholder}
                      className={`${INPUT_CLS} flex-1`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {linkItems.map((li) => {
                  const href = hackathon.links[li.key];
                  if (!href) return null;
                  return (
                    <a
                      key={li.key}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold text-[#141210] shadow-[2px_2px_0px_#141210] hover:bg-[#EAE2D3] transition"
                    >
                      {li.icon}
                      {li.label}
                      <ExternalLink className="h-3 w-3 text-[#5C554C]" />
                    </a>
                  );
                })}
                {!Object.values(hackathon.links).some(Boolean) && (
                  <p className="text-xs text-[#5C554C]">
                    No links saved yet. Click Edit to add Unstop/GitHub/Deck
                    URLs.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 04 // Team Hub */}
          <section className="space-y-3 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#166534]" />
                04 // Team
              </h3>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                onBlur={() =>
                  teamName !== (hackathon.team_name ?? "") &&
                  patchHackathon({ team_name: teamName.trim() || null })
                }
                placeholder="Team name"
                className="w-40 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1 text-xs font-bold text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none text-right"
              />
            </div>

            {teamMembers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {teamMembers.map((member, idx) => (
                  <div
                    key={`${member.name}-${idx}`}
                    className="inline-flex items-center gap-2 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1 text-xs"
                  >
                    <span className="font-bold text-[#141210]">
                      {member.name}
                    </span>
                    {member.role && (
                      <span className="font-mono text-[10px] uppercase text-[#5C554C]">
                        {"//"} {member.role}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(idx)}
                      aria-label={`Remove ${member.name}`}
                      className="text-[#5C554C] hover:text-[#E03E2D]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddMember} className="flex gap-2">
              <input
                type="text"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Teammate name"
                className={`${INPUT_CLS} flex-1`}
              />
              <input
                type="text"
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value)}
                placeholder="Role"
                className={`${INPUT_CLS} w-28`}
              />
              <button
                type="submit"
                className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
              >
                Add
              </button>
            </form>
          </section>

          {/* 05 // Notes */}
          <section className="space-y-2 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210]">
                05 // Notes &amp; Track Info
              </h3>
              {notes !== (hackathon.notes || "") && (
                <button
                  type="button"
                  onClick={() => patchHackathon({ notes })}
                  className="inline-flex items-center gap-1 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#F4EFE6] hover:bg-[#23201C] transition"
                >
                  <Save className="h-3 w-3" />
                  Save Notes
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() =>
                notes !== (hackathon.notes || "") && patchHackathon({ notes })
              }
              placeholder="Write problem statement details, track rules, or mentor feedback..."
              className={`${INPUT_CLS} resize-none leading-relaxed p-3`}
            />
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#141210] bg-[#EAE2D3] px-6 py-3.5">
          <div className="flex items-center gap-2">
            <Link
              href={`/hackathons/${hackathon.id}`}
              className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:bg-[#23201C] transition"
            >
              Mission Brief →
            </Link>
            <a
              href={`/api/export/ics?hackathonId=${hackathon.id}`}
              className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#1B4FD8] hover:text-[#FBF8F1] transition"
            >
              <Calendar className="h-3.5 w-3.5" />
              .ics
            </a>
          </div>

          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase text-[#E03E2D]">
                Delete?
              </span>
              <button
                type="button"
                onClick={handleDeleteHackathon}
                className="rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-[#FBF8F1] hover:brightness-105 transition"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-[2px] border border-[#141210]/40 bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-[#141210]"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#141210]/40 bg-[#FBF8F1] px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#5C554C] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
