"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Timer,
} from "lucide-react";
import {
  ARCHIVED_STATUSES,
  PLATFORM_META,
  STAGE_LABELS,
  type HackathonWithDetails,
} from "@/lib/types";

interface WarRoomViewProps {
  hackathons: HackathonWithDetails[];
  focusedId: string | null;
  onSelectFocusId: (id: string) => void;
  onRefresh: () => Promise<void>;
  onUpdated: (h: HackathonWithDetails) => void;
}

function formatHms(ms: number): {
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
  isPast: boolean;
} {
  const isPast = ms < 0;
  const abs = Math.abs(ms);
  const totalSec = Math.floor(abs / 1000);
  const days = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    days,
    hours: pad(h),
    minutes: pad(m),
    seconds: pad(s),
    isPast,
  };
}

export function WarRoomView({
  hackathons,
  focusedId,
  onSelectFocusId,
  onRefresh,
  onUpdated,
}: WarRoomViewProps) {
  const activeHackathons = useMemo(
    () => hackathons.filter((h) => !ARCHIVED_STATUSES.includes(h.status)),
    [hackathons]
  );

  const current = useMemo(() => {
    if (focusedId) {
      const found = hackathons.find((h) => h.id === focusedId);
      if (found) return found;
    }
    return activeHackathons[0] ?? hackathons[0] ?? null;
  }, [hackathons, activeHackathons, focusedId]);

  const [tickNow, setTickNow] = useState(() => Date.now());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [timerPresetMin, setTimerPresetMin] = useState(25);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const [pitch, setPitch] = useState(() => current?.pitch_tagline || "");
  const [stackInput, setStackInput] = useState(() =>
    (current?.tech_stack || []).join(", ")
  );
  const [syncedCurrent, setSyncedCurrent] =
    useState<HackathonWithDetails | null>(current);
  const [savingKit, setSavingKit] = useState(false);

  if (current !== syncedCurrent) {
    setSyncedCurrent(current);
    setPitch(current?.pitch_tagline || "");
    setStackInput((current?.tech_stack || []).join(", "));
  }

  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  if (!current) {
    return (
      <div className="border-2 border-dashed border-[#141210]/40 bg-[#FBF8F1] p-12 text-center space-y-2">
        <Flame className="h-8 w-8 text-[#E03E2D] mx-auto" />
        <p className="font-display text-2xl text-[#141210]">
          No Active Hackathon
        </p>
        <p className="font-mono text-xs text-[#5C554C]">
          Log a hackathon first to engage War Room focus deck.
        </p>
      </div>
    );
  }

  const pMeta = PLATFORM_META[current.platform] ?? PLATFORM_META.other;
  const nextMilestone = current.milestones.find(
    (m) => m.status !== "done" && m.status !== "skipped"
  );
  const diffMs =
    nextMilestone && !nextMilestone.is_tbd && nextMilestone.due_at_utc
      ? new Date(nextMilestone.due_at_utc).getTime() - tickNow
      : null;
  const hms = diffMs !== null ? formatHms(diffMs) : null;

  const doneCount = current.checklist.filter((c) => c.is_done).length;
  const totalCount = current.checklist.length;
  const readinessPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const filledBlocks = Math.round((readinessPct / 100) * 10);

  const copyValue = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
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

  const handleSaveKit = async () => {
    setSavingKit(true);
    try {
      const stack = stackInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/hackathons/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pitch_tagline: pitch, tech_stack: stack }),
      });
      if (res.ok) {
        const data = await res.json();
        onUpdated(data.hackathon);
      }
    } finally {
      setSavingKit(false);
    }
  };

  const setPreset = (min: number) => {
    setTimerRunning(false);
    setTimerPresetMin(min);
    setTimerSeconds(min * 60);
  };

  const tMin = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const tSec = String(timerSeconds % 60).padStart(2, "0");

  return (
    <div className="space-y-5">
      {/* Top Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[#141210] pb-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5C554C]">
            SECTION 04 // HARDWARE FOCUS DECK
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#141210] leading-none mt-1 flex items-center gap-2.5">
            <Flame className="h-6 w-6 text-[#E03E2D]" />
            War Room
          </h2>
          <p className="text-xs text-[#5C554C] mt-1.5">
            Lock in on one target with a live departure clock, sprint timer, and
            1-click submission kit.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {activeHackathons.map((h) => {
            const active = h.id === current.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => onSelectFocusId(h.id)}
                className={`border-2 border-[#141210] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                  active
                    ? "bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                    : "bg-[#FBF8F1] text-[#141210] hover:bg-[#EAE2D3]"
                }`}
              >
                {h.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Teenage Engineering Carbon Console: Countdown + Sprint Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Carbon Countdown Module */}
        <div className="lg:col-span-8 border-2 border-[#141210] bg-[#141210] text-[#F4EFE6] shadow-[5px_5px_0px_#E03E2D] p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 border border-[#E03E2D] bg-[#E03E2D]/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FF7B6B]">
                <span className="h-2 w-2 bg-[#E03E2D] animate-pulse" />
                LIVE DECK
              </span>
              <span className="border border-[#F4EFE6]/30 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F4EFE6]">
                {pMeta.label}
              </span>
              {current.prize_pool && (
                <span className="border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FCD34D]">
                  {current.prize_pool}
                </span>
              )}
              {current.team_name && (
                <span className="font-mono text-[10px] text-[#F4EFE6]/65 uppercase tracking-wider">
                  TEAM // {current.team_name}
                </span>
              )}
            </div>

            {current.links.portal && (
              <a
                href={current.links.portal}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 border-2 border-[#F4EFE6]/40 bg-[#F4EFE6]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F4EFE6] hover:bg-[#F4EFE6] hover:text-[#141210] transition"
              >
                OPEN PORTAL
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <h3 className="font-display text-3xl sm:text-4xl text-[#FBF8F1] leading-tight">
            {current.title}
          </h3>

          {nextMilestone ? (
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-dashed border-[#F4EFE6]/25 pt-4">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F4EFE6]/60">
                  NEXT // {STAGE_LABELS[nextMilestone.stage_type]}
                </p>
                <p className="text-sm font-medium text-[#FBF8F1] mt-1">
                  {nextMilestone.title}
                </p>
              </div>

              {hms ? (
                <div className="flex items-end gap-1.5 font-mono tabular-nums">
                  {hms.isPast && (
                    <span className="border border-[#E03E2D] bg-[#E03E2D] px-2 py-1 text-[10px] font-bold uppercase text-[#FBF8F1] mr-1 self-center">
                      OVERDUE
                    </span>
                  )}
                  {hms.days > 0 && (
                    <div className="border border-[#F4EFE6]/30 bg-[#221F1B] px-3 py-2 text-center min-w-[54px]">
                      <span className="text-2xl sm:text-3xl font-bold text-[#FBF8F1] leading-none">
                        {String(hms.days).padStart(2, "0")}
                      </span>
                      <span className="block text-[9px] uppercase text-[#F4EFE6]/55 mt-1">
                        D
                      </span>
                    </div>
                  )}
                  <div className="border border-[#F4EFE6]/30 bg-[#221F1B] px-3 py-2 text-center min-w-[54px]">
                    <span className="text-2xl sm:text-3xl font-bold text-[#FBF8F1] leading-none">
                      {hms.hours}
                    </span>
                    <span className="block text-[9px] uppercase text-[#F4EFE6]/55 mt-1">
                      HRS
                    </span>
                  </div>
                  <span className="text-xl text-[#F4EFE6]/45 pb-2">:</span>
                  <div className="border border-[#F4EFE6]/30 bg-[#221F1B] px-3 py-2 text-center min-w-[54px]">
                    <span className="text-2xl sm:text-3xl font-bold text-[#FBF8F1] leading-none">
                      {hms.minutes}
                    </span>
                    <span className="block text-[9px] uppercase text-[#F4EFE6]/55 mt-1">
                      MIN
                    </span>
                  </div>
                  <span className="text-xl text-[#F4EFE6]/45 pb-2">:</span>
                  <div className="border border-[#E03E2D] bg-[#E03E2D]/20 px-3 py-2 text-center min-w-[54px]">
                    <span className="text-2xl sm:text-3xl font-bold text-[#FF7B6B] leading-none">
                      {hms.seconds}
                    </span>
                    <span className="block text-[9px] uppercase text-[#FF7B6B]/80 mt-1">
                      SEC
                    </span>
                  </div>
                </div>
              ) : (
                <span className="border border-[#F4EFE6]/30 bg-[#221F1B] px-4 py-2 font-mono text-xs font-bold uppercase text-[#F4EFE6]">
                  DATE TBD
                </span>
              )}
            </div>
          ) : (
            <p className="border-t border-dashed border-[#F4EFE6]/25 pt-4 font-mono text-xs text-[#6EE7B7]">
              ALL MILESTONES COMPLETED.
            </p>
          )}
        </div>

        {/* Teenage Engineering Sprint Timer Unit */}
        <div className="lg:col-span-4 border-2 border-[#141210] bg-[#141210] text-[#F4EFE6] shadow-[5px_5px_0px_#141210] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between border-b border-[#F4EFE6]/20 pb-2.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F4EFE6]/75 flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-[#E03E2D]" />
              SPRINT TIMER
            </span>
            <div className="flex gap-1">
              {[15, 25, 50].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setPreset(min)}
                  className={`border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                    timerPresetMin === min
                      ? "border-[#F4EFE6] bg-[#F4EFE6] text-[#141210]"
                      : "border-[#F4EFE6]/25 text-[#F4EFE6]/65 hover:text-[#F4EFE6]"
                  }`}
                >
                  {min}M
                </button>
              ))}
            </div>
          </div>

          <div className="border-2 border-[#F4EFE6]/20 bg-[#0D0C0A] py-5 text-center">
            <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-[#FBF8F1]">
              {tMin}
              <span className={timerRunning ? "text-[#E03E2D]" : "text-[#F4EFE6]/45"}>
                :
              </span>
              {tSec}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className={`flex-1 inline-flex items-center justify-center gap-2 border-2 border-[#141210] py-2.5 font-mono text-xs font-bold uppercase tracking-widest transition ${
                timerRunning
                  ? "bg-[#EAE2D3] text-[#141210] shadow-[3px_3px_0px_#E03E2D]"
                  : "bg-[#E03E2D] text-[#FBF8F1] shadow-[3px_3px_0px_#F4EFE6] hover:translate-x-[1px] hover:translate-y-[1px]"
              }`}
            >
              {timerRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  PAUSE
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  START
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPreset(timerPresetMin)}
              className="border-2 border-[#F4EFE6]/35 bg-[#221F1B] p-2.5 text-[#F4EFE6] hover:bg-[#F4EFE6] hover:text-[#141210] transition"
              title="Reset timer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Ivory Checklist + 1-Click Submission Kit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pre-Flight Checklist */}
        <div className="lg:col-span-6 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-4">
          <div className="flex items-start justify-between border-b-2 border-[#141210] pb-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C554C]">
                PRE-FLIGHT VERIFICATION
              </p>
              <h3 className="font-display text-2xl text-[#141210] leading-tight mt-0.5">
                Submission Checklist
              </h3>
            </div>
            <div className="text-right">
              <span className="font-mono text-2xl font-bold text-[#141210] leading-none">
                {readinessPct}%
              </span>
              <span className="block font-mono text-[10px] text-[#5C554C] mt-0.5">
                {doneCount}/{totalCount} DONE
              </span>
            </div>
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

          <div className="space-y-2">
            {current.checklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleToggleChecklist(item.id, item.is_done)}
                className={`w-full flex items-center gap-3 border-2 border-[#141210] px-3.5 py-2.5 text-left transition ${
                  item.is_done
                    ? "bg-[#EAE2D3] text-[#5C554C]"
                    : "bg-[#FBF8F1] hover:bg-[#EAE2D3]/60 text-[#141210]"
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center border-2 border-[#141210] ${
                    item.is_done
                      ? "bg-[#166534] text-[#FBF8F1]"
                      : "bg-[#FBF8F1]"
                  }`}
                >
                  {item.is_done && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span
                  className={`text-xs font-medium ${
                    item.is_done ? "line-through text-[#5C554C]" : "text-[#141210]"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 1-Click Submission Kit */}
        <div className="lg:col-span-6 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-4">
          <div className="flex items-start justify-between border-b-2 border-[#141210] pb-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C554C]">
                FINAL DISPATCH
              </p>
              <h3 className="font-display text-2xl text-[#141210] leading-tight mt-0.5 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#E03E2D]" />
                1-Click Submission Kit
              </h3>
            </div>
            <button
              type="button"
              onClick={handleSaveKit}
              disabled={savingKit}
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#141210] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D] hover:translate-x-[1px] hover:translate-y-[1px] disabled:opacity-60 transition"
            >
              <Save className="h-3 w-3" />
              {savingKit ? "SAVING…" : "SAVE"}
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Elevator Pitch / Tagline
                </label>
                <button
                  type="button"
                  onClick={() => copyValue("pitch", pitch)}
                  className="font-mono text-[10px] font-bold uppercase text-[#1B4FD8] hover:underline inline-flex items-center gap-1"
                >
                  {copiedKey === "pitch" ? (
                    <>
                      <Check className="h-3 w-3 text-[#166534]" /> COPIED
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> COPY
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={2}
                value={pitch}
                onChange={(e) => setPitch(e.target.value)}
                placeholder="One-liner describing what you built..."
                className="w-full border-2 border-[#141210] bg-[#F4EFE6] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none resize-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Tech Stack Tags
                </label>
                <button
                  type="button"
                  onClick={() => copyValue("stack", stackInput)}
                  className="font-mono text-[10px] font-bold uppercase text-[#1B4FD8] hover:underline inline-flex items-center gap-1"
                >
                  {copiedKey === "stack" ? (
                    <>
                      <Check className="h-3 w-3 text-[#166534]" /> COPIED
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> COPY
                    </>
                  )}
                </button>
              </div>
              <input
                type="text"
                value={stackInput}
                onChange={(e) => setStackInput(e.target.value)}
                placeholder="Next.js, Python, Gemini, Tailwind..."
                className="w-full border-2 border-[#141210] bg-[#F4EFE6] px-3 py-2 font-mono text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
              />
            </div>

            <div className="pt-1 space-y-2">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                Quick-Copy Links &amp; Team
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    { key: "portal", label: "PORTAL URL", val: current.links.portal },
                    { key: "github", label: "GITHUB REPO", val: current.links.github },
                    { key: "deck", label: "PITCH DECK", val: current.links.deck },
                    { key: "demo", label: "DEMO VIDEO", val: current.links.demo },
                    {
                      key: "team",
                      label: "TEAM ROSTER",
                      val: current.team_members.map((m) => m.name).join(", "),
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!item.val}
                    onClick={() => item.val && copyValue(item.key, item.val)}
                    className="flex items-center justify-between border-2 border-[#141210] bg-[#F4EFE6] px-3 py-2 text-left hover:bg-[#EAE2D3] disabled:opacity-45 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] font-bold tracking-wider text-[#5C554C]">
                        {item.label}
                      </p>
                      <p className="font-mono text-[11px] font-medium text-[#141210] truncate">
                        {item.val || "NOT SET"}
                      </p>
                    </div>
                    {copiedKey === item.key ? (
                      <Check className="h-3.5 w-3.5 text-[#166534] shrink-0" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#5C554C] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
