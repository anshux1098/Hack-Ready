"use client";

import React, { useState } from "react";
import {
  Calendar,
  ClipboardPaste,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  PLATFORM_META,
  STAGE_LABELS,
  type HackathonMode,
  type HackathonWithDetails,
  type Platform,
  type Priority,
  type StageType,
} from "@/lib/types";
import {
  HACKATHON_TEMPLATES,
  offsetDaysToLocalInput,
  parseAnnouncementText,
  type HackathonTemplate,
} from "@/lib/parser";

interface DraftMilestone {
  id: string;
  title: string;
  stage_type: StageType;
  dueLocal: string;
  is_date_only: boolean;
  is_tbd: boolean;
}

interface AddHackathonModalProps {
  open: boolean;
  initialTab?: "manual" | "paste";
  onClose: () => void;
  onCreated: (hackathon: HackathonWithDetails) => void;
}

const PLATFORMS = Object.keys(PLATFORM_META) as Platform[];

const INPUT_CLS =
  "w-full rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none transition-colors";

export function AddHackathonModal({
  open,
  initialTab = "manual",
  onClose,
  onCreated,
}: AddHackathonModalProps) {
  const [entryMode, setEntryMode] = useState<"manual" | "paste">(initialTab);
  const [rawPaste, setRawPaste] = useState("");
  const [parseHints, setParseHints] = useState<string[]>([]);
  const [quickUrl, setQuickUrl] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);

  const handleImportFromUrl = async () => {
    if (!quickUrl.trim()) return;
    setImportingUrl(true);
    setError(null);
    try {
      const res = await fetch("/api/hackathons/from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: quickUrl.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        hackathon?: HackathonWithDetails;
      };
      if (!res.ok || !data.hackathon) {
        throw new Error(data.error || "Could not import from that URL.");
      }
      setQuickUrl("");
      onCreated(data.hackathon);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import URL");
    } finally {
      setImportingUrl(false);
    }
  };

  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<Platform>("unstop");
  const [mode, setMode] = useState<HackathonMode>("online");
  const [location, setLocation] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [prizePool, setPrizePool] = useState("");
  const [teamName, setTeamName] = useState("");
  const [portalUrl, setPortalUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [communityUrl, setCommunityUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [customChecklist, setCustomChecklist] = useState<string[] | null>(null);
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    {
      id: "m-1",
      title: "Idea / PPT Submission",
      stage_type: "idea_ppt",
      dueLocal: offsetDaysToLocalInput(2, 23),
      is_date_only: false,
      is_tbd: false,
    },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const applyTemplate = (tpl: HackathonTemplate) => {
    setPlatform(tpl.platform);
    setMode(tpl.mode);
    setPriority(tpl.priority);
    setMilestones(
      tpl.milestones.map((m, idx) => ({
        id: `tpl-${tpl.id}-${idx}`,
        title: m.title,
        stage_type: m.stage_type,
        dueLocal: offsetDaysToLocalInput(m.offsetDays, m.hour ?? 23),
        is_date_only: false,
        is_tbd: false,
      }))
    );
    setCustomChecklist(tpl.checklist);
    setParseHints([
      `Applied "${tpl.name}" template (${tpl.milestones.length} rounds)`,
    ]);
    setEntryMode("manual");
  };

  const handleRunSmartPaste = () => {
    if (!rawPaste.trim()) return;
    const parsed = parseAnnouncementText(rawPaste);
    if (parsed.title) setTitle(parsed.title);
    setPlatform(parsed.platform);
    setMode(parsed.mode);
    if (parsed.prize_pool) setPrizePool(parsed.prize_pool);
    if (parsed.links.portal) setPortalUrl(parsed.links.portal);
    if (parsed.links.github) setGithubUrl(parsed.links.github);
    if (parsed.links.community) setCommunityUrl(parsed.links.community);
    if (parsed.notes) setNotes(parsed.notes);
    if (parsed.milestones.length > 0) {
      setMilestones(
        parsed.milestones.map((m, i) => ({
          id: `parsed-${i}-${Date.now()}`,
          ...m,
        }))
      );
    }
    setParseHints(
      parsed.detectedHints.length > 0
        ? parsed.detectedHints
        : ["Text imported — review dates & title below"]
    );
    setEntryMode("manual");
  };

  const addMilestoneRow = () => {
    setMilestones((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        title: "Final Submission",
        stage_type: "submission",
        dueLocal: offsetDaysToLocalInput(5, 23),
        is_date_only: false,
        is_tbd: false,
      },
    ]);
  };

  const removeMilestoneRow = (id: string) => {
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const updateMilestoneRow = (id: string, patch: Partial<DraftMilestone>) => {
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
    );
  };

  const resetForm = () => {
    setRawPaste("");
    setParseHints([]);
    setTitle("");
    setPlatform("unstop");
    setMode("online");
    setLocation("");
    setPriority("medium");
    setPrizePool("");
    setTeamName("");
    setPortalUrl("");
    setGithubUrl("");
    setCommunityUrl("");
    setNotes("");
    setCustomChecklist(null);
    setMilestones([
      {
        id: "m-1",
        title: "Idea / PPT Submission",
        stage_type: "idea_ppt",
        dueLocal: offsetDaysToLocalInput(2, 23),
        is_date_only: false,
        is_tbd: false,
      },
    ]);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a hackathon name.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const tz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const parsedMilestones = milestones
        .filter((m) => m.title.trim())
        .map((m) => {
          let dueUtc: string | null = null;
          if (!m.is_tbd && m.dueLocal) {
            const parsed = new Date(m.dueLocal);
            if (!Number.isNaN(parsed.getTime())) {
              dueUtc = parsed.toISOString();
            }
          }
          return {
            title: m.title.trim(),
            stage_type: m.stage_type,
            due_at_utc: dueUtc,
            original_timezone: tz,
            is_date_only: m.is_date_only,
            is_tbd: m.is_tbd || !dueUtc,
          };
        });

      const res = await fetch("/api/hackathons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          platform,
          mode,
          location: location.trim() || null,
          priority,
          prize_pool: prizePool.trim() || null,
          team_name: teamName.trim() || null,
          links: {
            portal: portalUrl.trim() || undefined,
            github: githubUrl.trim() || undefined,
            community: communityUrl.trim() || undefined,
          },
          notes: notes.trim(),
          milestones: parsedMilestones,
          checklist: customChecklist
            ? customChecklist.map((label) => ({ label, is_done: false }))
            : undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to create hackathon");
      }

      const data = await res.json();
      resetForm();
      onCreated(data.hackathon);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/50 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-[2px] border-2 border-[#141210] bg-[#F4EFE6] shadow-[6px_6px_0px_#141210] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#141210] bg-[#EAE2D3] px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210] mt-0.5">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#5C554C]">
                FORM 01 // NEW LOG ENTRY
              </p>
              <h2 className="font-display text-2xl sm:text-3xl text-[#141210] leading-none mt-0.5">
                Track New Hackathon
              </h2>
              <p className="text-xs text-[#5C554C] mt-1">
                Apply a 1-click template, smart-paste an announcement, or log
                manually.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-1.5 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Instant URL Import Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-b-2 border-[#141210] bg-[#141210] px-6 py-2.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#EAE2D3] shrink-0">
            FAST // URL
          </span>
          <input
            type="url"
            value={quickUrl}
            onChange={(e) => setQuickUrl(e.target.value)}
            placeholder="Paste Unstop, Luma, Devfolio, or Devpost link → auto-create!"
            className="flex-1 rounded-[2px] border border-[#F4EFE6]/40 bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] text-[#141210] placeholder:text-[#787065] focus:outline-none"
          />
          <button
            type="button"
            disabled={!quickUrl.trim() || importingUrl}
            onClick={handleImportFromUrl}
            className="rounded-[2px] border border-[#E03E2D] bg-[#E03E2D] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] hover:bg-[#c73324] disabled:opacity-50 transition shrink-0"
          >
            {importingUrl ? "IMPORTING…" : "IMPORT LINK"}
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#141210] bg-[#FBF8F1] px-6 py-2.5">
          <div className="inline-flex rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-0.5">
            <button
              type="button"
              onClick={() => setEntryMode("manual")}
              className={`rounded-[1px] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                entryMode === "manual"
                  ? "bg-[#141210] text-[#F4EFE6]"
                  : "text-[#5C554C] hover:text-[#141210]"
              }`}
            >
              Details &amp; Templates
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("paste")}
              className={`inline-flex items-center gap-1.5 rounded-[1px] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                entryMode === "paste"
                  ? "bg-[#E03E2D] text-[#FBF8F1]"
                  : "text-[#5C554C] hover:text-[#141210]"
              }`}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Smart Paste
            </button>
          </div>
          {parseHints.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5">
              {parseHints.slice(0, 2).map((h) => (
                <span
                  key={h}
                  className="rounded-[2px] border border-[#166534] bg-[#166534]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534]"
                >
                  {h}
                </span>
              ))}
            </div>
          )}
        </div>

        {entryMode === "paste" ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-3.5 text-xs text-[#141210] leading-relaxed">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E03E2D] mr-1.5">
                NOTE //
              </span>
              Paste any <strong>Unstop / HackerRank confirmation email</strong>,{" "}
              <strong>WhatsApp group announcement</strong>, or{" "}
              <strong>Discord message</strong>. HackPulse extracts the platform,
              rounds, dates, prize pool, and links offline—no API key needed.
            </div>
            <textarea
              rows={9}
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              placeholder={`Example:\nUnstop GenAI Innovation Challenge\nPrize Pool: ₹1,50,000\nRound 1 PPT Deadline: 28 Dec 2026 11:59 PM\nPrototype Submission: 2 Jan 2027 10:00 PM\nPortal: https://unstop.com/hackathons/genai`}
              autoFocus
              className="w-full rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-4 text-xs font-mono text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none leading-relaxed"
            />
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setEntryMode("manual")}
                className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#5C554C] hover:text-[#141210] underline underline-offset-4"
              >
                Back to manual form
              </button>
              <button
                type="button"
                onClick={handleRunSmartPaste}
                disabled={!rawPaste.trim()}
                className="inline-flex items-center gap-2 rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-40 transition"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Extract &amp; Review
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {error && (
                <div className="rounded-[2px] border-2 border-[#E03E2D] bg-[#E03E2D]/10 px-4 py-2.5 font-mono text-xs font-bold text-[#E03E2D]">
                  ERR // {error}
                </div>
              )}

              {/* Quick Templates */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C554C] mb-2">
                  01 // Quick Templates
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HACKATHON_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-2.5 text-left shadow-[2px_2px_0px_#141210] hover:bg-[#EAE2D3] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
                    >
                      <p className="text-xs font-bold text-[#141210] truncate">
                        {tpl.name}
                      </p>
                      <p className="font-mono text-[10px] text-[#5C554C] truncate mt-0.5">
                        {tpl.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Title + Prize */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    02 // Hackathon Name *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Smart India Hackathon, Unstop AI..."
                    autoFocus
                    className={`${INPUT_CLS} text-sm font-medium`}
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    <Trophy className="inline h-3 w-3 mr-1 -mt-0.5 text-[#B45309]" />
                    Prize Pool
                  </label>
                  <input
                    type="text"
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    placeholder="e.g. ₹1,00,000"
                    className={`${INPUT_CLS} text-sm font-mono`}
                  />
                </div>
              </div>

              {/* Platform */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                  03 // Platform
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORMS.map((p) => {
                    const meta = PLATFORM_META[p];
                    const active = platform === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPlatform(p)}
                        className={`rounded-[2px] px-2.5 py-1 font-mono text-[11px] font-bold border transition ${
                          active
                            ? `${meta.bg} ${meta.color} ${meta.border} border-2 shadow-[2px_2px_0px_#141210]`
                            : "border-[#141210]/30 bg-[#FBF8F1] text-[#5C554C] hover:border-[#141210] hover:text-[#141210]"
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode + Priority + Team */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    Mode
                  </label>
                  <div className="grid grid-cols-3 gap-0.5 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-0.5">
                    {(["online", "hybrid", "offline"] as HackathonMode[]).map(
                      (m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMode(m)}
                          className={`rounded-[1px] py-1 font-mono text-[10px] font-bold uppercase transition ${
                            mode === m
                              ? "bg-[#141210] text-[#F4EFE6]"
                              : "text-[#5C554C] hover:text-[#141210]"
                          }`}
                        >
                          {m}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    Priority
                  </label>
                  <div className="grid grid-cols-3 gap-0.5 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-0.5">
                    {(["high", "medium", "low"] as Priority[]).map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => setPriority(pr)}
                        className={`rounded-[1px] py-1 font-mono text-[10px] font-bold uppercase transition ${
                          priority === pr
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

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    <Users className="inline h-3 w-3 mr-1 -mt-0.5" />
                    Team Name
                  </label>
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Solo or Team name"
                    className={`${INPUT_CLS} py-1.5`}
                  />
                </div>
              </div>

              {mode !== "online" && (
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                    Venue / Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Innovation Center, Block B"
                    className={INPUT_CLS}
                  />
                </div>
              )}

              {/* Milestones */}
              <div className="space-y-2.5 pt-3 border-t border-dashed border-[#141210]/30">
                <div className="flex items-center justify-between">
                  <label className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#141210] flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#E03E2D]" />
                    04 // Deadlines &amp; Rounds
                  </label>
                  <button
                    type="button"
                    onClick={addMilestoneRow}
                    className="inline-flex items-center gap-1 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Round
                  </button>
                </div>

                <div className="space-y-2">
                  {milestones.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3]/60 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          value={m.stage_type}
                          onChange={(e) =>
                            updateMilestoneRow(m.id, {
                              stage_type: e.target.value as StageType,
                            })
                          }
                          className="sm:col-span-4 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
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
                          value={m.title}
                          onChange={(e) =>
                            updateMilestoneRow(m.id, { title: e.target.value })
                          }
                          placeholder="Milestone title"
                          className="sm:col-span-7 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeMilestoneRow(m.id)}
                          aria-label="Remove round"
                          className="sm:col-span-1 flex items-center justify-center rounded-[2px] border border-[#141210]/30 bg-[#FBF8F1] text-[#5C554C] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {!m.is_tbd && (
                          <input
                            type={m.is_date_only ? "date" : "datetime-local"}
                            value={
                              m.is_date_only
                                ? m.dueLocal.slice(0, 10)
                                : m.dueLocal
                            }
                            onChange={(e) =>
                              updateMilestoneRow(m.id, {
                                dueLocal: m.is_date_only
                                  ? `${e.target.value}T23:59`
                                  : e.target.value,
                              })
                            }
                            className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1 text-xs font-mono text-[#141210] focus:border-[#1B4FD8] focus:outline-none"
                          />
                        )}
                        <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#141210] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.is_date_only}
                            disabled={m.is_tbd}
                            onChange={(e) =>
                              updateMilestoneRow(m.id, {
                                is_date_only: e.target.checked,
                              })
                            }
                            className="accent-[#141210]"
                          />
                          Date only
                        </label>
                        <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#141210] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.is_tbd}
                            onChange={(e) =>
                              updateMilestoneRow(m.id, {
                                is_tbd: e.target.checked,
                              })
                            }
                            className="accent-[#141210]"
                          />
                          Date TBD
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Links */}
              <div className="space-y-2 pt-3 border-t border-dashed border-[#141210]/30">
                <label className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#141210] flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-[#1B4FD8]" />
                  05 // Key Links
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="url"
                    value={portalUrl}
                    onChange={(e) => setPortalUrl(e.target.value)}
                    placeholder="Unstop / HackerRank URL"
                    className={`${INPUT_CLS} py-1.5`}
                  />
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="GitHub Repo URL"
                    className={`${INPUT_CLS} py-1.5`}
                  />
                  <input
                    type="url"
                    value={communityUrl}
                    onChange={(e) => setCommunityUrl(e.target.value)}
                    placeholder="Discord / WhatsApp URL"
                    className={`${INPUT_CLS} py-1.5`}
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mb-1.5">
                  06 // Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Problem statement, rules, or reminder..."
                  className={`${INPUT_CLS} resize-none`}
                />
              </div>
            </div>

            {/* Sticky Footer Actions */}
            <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t-2 border-[#141210] bg-[#EAE2D3]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210]/10 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
              >
                <Plus className="h-4 w-4" />
                {submitting ? "Saving..." : "Add Hackathon"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
