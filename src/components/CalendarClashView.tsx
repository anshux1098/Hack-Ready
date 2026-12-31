"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GanttChart,
  Grid3X3,
} from "lucide-react";
import {
  ARCHIVED_STATUSES,
  PLATFORM_META,
  STAGE_LABELS,
  type HackathonWithDetails,
  type Milestone,
} from "@/lib/types";
import { detectConflicts, formatFriendlyDuration } from "@/lib/nudges";

interface CalendarClashViewProps {
  hackathons: HackathonWithDetails[];
  now: Date;
  onSelectHackathon: (id: string) => void;
  onOpenWarRoom: (id: string) => void;
}

interface DayEvent {
  hackathon: HackathonWithDetails;
  milestone: Milestone;
  date: Date;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function CalendarClashView({
  hackathons,
  now,
  onSelectHackathon,
  onOpenWarRoom,
}: CalendarClashViewProps) {
  const [mode, setMode] = useState<"week" | "month">("week");
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1)
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() =>
    dayKey(now)
  );

  const activeHackathons = useMemo(
    () => hackathons.filter((h) => !ARCHIVED_STATUSES.includes(h.status)),
    [hackathons]
  );

  const conflicts = useMemo(
    () => detectConflicts(hackathons, now),
    [hackathons, now]
  );

  const conflictMilestoneIds = useMemo(() => {
    const s = new Set<string>();
    for (const group of conflicts) {
      for (const item of group.items) s.add(item.milestone.id);
    }
    return s;
  }, [conflicts]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, DayEvent[]>();
    for (const h of activeHackathons) {
      for (const m of h.milestones) {
        if (m.is_tbd || !m.due_at_utc) continue;
        const d = new Date(m.due_at_utc);
        if (Number.isNaN(d.getTime())) continue;
        const key = dayKey(d);
        const list = map.get(key) ?? [];
        list.push({ hackathon: h, milestone: m, date: d });
        map.set(key, list);
      }
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.date.getTime() - b.date.getTime());
      map.set(k, list);
    }
    return map;
  }, [activeHackathons]);

  const weekDays = useMemo(() => {
    const base = startOfDay(now);
    base.setDate(base.getDate() + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, [now, weekOffset]);

  const monthCells = useMemo(() => {
    const first = new Date(
      monthCursor.getFullYear(),
      monthCursor.getMonth(),
      1
    );
    const startWeekday = first.getDay();
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startWeekday);

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return {
        date: d,
        key: dayKey(d),
        inMonth: d.getMonth() === monthCursor.getMonth(),
      };
    });
  }, [monthCursor]);

  const todayKey = dayKey(now);
  const selectedDayEvents = eventsByDay.get(selectedDayKey) ?? [];

  const isDayClashing = (key: string): boolean => {
    const evs = eventsByDay.get(key) ?? [];
    if (evs.some((e) => conflictMilestoneIds.has(e.milestone.id))) return true;
    const uniqueH = new Set(
      evs
        .filter((e) => e.milestone.status !== "done")
        .map((e) => e.hackathon.id)
    );
    return uniqueH.size >= 2;
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[#141210] pb-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5C554C]">
            SECTION 02 // SWISS RAILWAY TIMETABLE
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#141210] leading-none mt-1 flex items-center gap-2.5">
            <CalendarIcon className="h-6 w-6 text-[#E03E2D]" />
            Calendar &amp; Clash Map
          </h2>
          <p className="text-xs text-[#5C554C] mt-1.5">
            Audit overlapping sprint deadlines across every active portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mode Toggle */}
          <div className="inline-flex border-2 border-[#141210] bg-[#EAE2D3] p-0.5 shadow-[3px_3px_0px_#141210]">
            <button
              type="button"
              onClick={() => setMode("week")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                mode === "week"
                  ? "bg-[#141210] text-[#F4EFE6]"
                  : "text-[#5C554C] hover:text-[#141210]"
              }`}
            >
              <GanttChart className="h-3.5 w-3.5" />
              Week Clash
            </button>
            <button
              type="button"
              onClick={() => setMode("month")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                mode === "month"
                  ? "bg-[#141210] text-[#F4EFE6]"
                  : "text-[#5C554C] hover:text-[#141210]"
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              Month Grid
            </button>
          </div>

          {/* Nav Controls */}
          <div className="inline-flex items-center border-2 border-[#141210] bg-[#FBF8F1] shadow-[3px_3px_0px_#141210]">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() =>
                mode === "week"
                  ? setWeekOffset((w) => w - 1)
                  : setMonthCursor(
                      (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                    )
              }
              className="p-2 text-[#141210] border-r border-[#141210] hover:bg-[#EAE2D3] transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekOffset(0);
                setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDayKey(todayKey);
              }}
              className="px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#EAE2D3] transition"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next period"
              onClick={() =>
                mode === "week"
                  ? setWeekOffset((w) => w + 1)
                  : setMonthCursor(
                      (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                    )
              }
              className="p-2 text-[#141210] border-l border-[#141210] hover:bg-[#EAE2D3] transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Clash Summary Strip */}
      {conflicts.length > 0 && (
        <div className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#E03E2D] overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#141210] bg-[#E03E2D] text-[#FBF8F1]">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <p className="text-xs text-[#141210]">
              <span className="font-mono font-bold uppercase tracking-wider text-[#E03E2D]">
                CLASH // {conflicts.length} OVERLAP WINDOW
                {conflicts.length > 1 ? "S" : ""}:
              </span>{" "}
              <span className="font-medium">{conflicts[0].summary}</span>
            </p>
          </div>
          <span className="px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#E03E2D] clash-hatch border-t sm:border-t-0 sm:border-l border-[#141210]/30">
            Hatched cells = 24h overlap
          </span>
        </div>
      )}

      {mode === "week" ? (
        /* WEEK CLASH SWIMLANE TIMETABLE */
        <div className="border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] overflow-x-auto">
          <div className="min-w-[780px]">
            {/* Column Headers */}
            <div className="grid grid-cols-12 border-b-2 border-[#141210] bg-[#EAE2D3]">
              <div className="col-span-3 px-4 py-3 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center">
                ACTIVE TRACKS ({String(activeHackathons.length).padStart(2, "0")})
              </div>
              <div className="col-span-9 grid grid-cols-7">
                {weekDays.map((d) => {
                  const key = dayKey(d);
                  const isToday = key === todayKey;
                  const clash = isDayClashing(key);
                  return (
                    <div
                      key={key}
                      className={`px-2 py-2.5 text-center border-l border-[#141210] ${
                        isToday
                          ? "bg-[#141210] text-[#F4EFE6]"
                          : clash
                            ? "clash-hatch text-[#141210]"
                            : "text-[#141210]"
                      }`}
                    >
                      <p
                        className={`font-mono text-[9px] font-bold uppercase tracking-widest ${
                          isToday ? "text-[#F4EFE6]/70" : "text-[#5C554C]"
                        }`}
                      >
                        {d.toLocaleDateString(undefined, { weekday: "short" })}
                      </p>
                      <div className="mt-1 flex items-center justify-center gap-1">
                        <span className="font-mono text-sm font-bold leading-none">
                          {String(d.getDate()).padStart(2, "0")}
                        </span>
                        {clash && (
                          <span
                            className="inline-block h-2 w-2 bg-[#E03E2D] border border-[#141210]"
                            title="Overlapping deadlines"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Swimlanes */}
            {activeHackathons.length === 0 ? (
              <div className="p-10 text-center font-mono text-xs text-[#5C554C] uppercase tracking-wider">
                NO ACTIVE HACKATHONS MAPPED THIS WEEK.
              </div>
            ) : (
              <div className="divide-y divide-[#141210]">
                {activeHackathons.map((h, idx) => {
                  const pMeta = PLATFORM_META[h.platform] ?? PLATFORM_META.other;
                  return (
                    <div
                      key={h.id}
                      className="grid grid-cols-12 hover:bg-[#EAE2D3]/45 transition"
                    >
                      {/* Hackathon Label */}
                      <div
                        onClick={() => onSelectHackathon(h.id)}
                        className="col-span-3 cursor-pointer px-4 py-3.5 flex flex-col justify-center gap-1"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold text-[#5C554C] shrink-0">
                            #{String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="font-display text-lg text-[#141210] leading-tight truncate">
                            {h.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pl-6">
                          <span
                            className={`font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 border border-[#141210] ${pMeta.bg} ${pMeta.color}`}
                          >
                            {pMeta.short}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenWarRoom(h.id);
                            }}
                            className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#E03E2D] hover:underline inline-flex items-center gap-0.5"
                          >
                            <Flame className="h-2.5 w-2.5" />
                            FOCUS
                          </button>
                        </div>
                      </div>

                      {/* 7 Day Cells */}
                      <div className="col-span-9 grid grid-cols-7">
                        {weekDays.map((d) => {
                          const key = dayKey(d);
                          const isToday = key === todayKey;
                          const dayClash = isDayClashing(key);
                          const cellEvents = (eventsByDay.get(key) ?? []).filter(
                            (e) => e.hackathon.id === h.id
                          );
                          const hasClashHere = cellEvents.some((e) =>
                            conflictMilestoneIds.has(e.milestone.id)
                          );

                          return (
                            <div
                              key={key}
                              className={`min-h-[76px] border-l border-[#141210] p-1.5 flex flex-col justify-center gap-1 ${
                                hasClashHere
                                  ? "clash-hatch"
                                  : isToday
                                    ? "bg-[#EAE2D3]/65"
                                    : dayClash
                                      ? "bg-[#E03E2D]/[0.04]"
                                      : ""
                              }`}
                            >
                              {cellEvents.map(({ milestone }) => {
                                const isDone = milestone.status === "done";
                                const isClash = conflictMilestoneIds.has(
                                  milestone.id
                                );
                                const dueTime = milestone.is_date_only
                                  ? "ALL DAY"
                                  : new Date(
                                      milestone.due_at_utc!
                                    ).toLocaleTimeString(undefined, {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    });

                                return (
                                  <button
                                    key={milestone.id}
                                    type="button"
                                    onClick={() => onSelectHackathon(h.id)}
                                    className={`w-full text-left border-2 px-2 py-1.5 transition hover:translate-x-[1px] hover:translate-y-[1px] ${
                                      isDone
                                        ? "border-[#141210]/40 bg-[#EAE2D3] text-[#5C554C] line-through"
                                        : isClash
                                          ? "border-[#141210] bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                                          : "border-[#141210] bg-[#FBF8F1] text-[#141210] shadow-[2px_2px_0px_#141210]"
                                    }`}
                                  >
                                    <p className="font-sans text-[10px] font-bold leading-tight truncate">
                                      {milestone.title}
                                    </p>
                                    <p
                                      className={`font-mono text-[9px] font-bold mt-0.5 ${
                                        isClash && !isDone
                                          ? "text-[#FBF8F1]/90"
                                          : "text-[#5C554C]"
                                      }`}
                                    >
                                      {dueTime}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ARCHIVAL MONTH GRID + DAY INSPECTOR */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b-2 border-[#141210] bg-[#EAE2D3]">
              <h3 className="font-display text-2xl text-[#141210] leading-none">
                {monthCursor.toLocaleDateString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </h3>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                SELECT DATE TO INSPECT
              </span>
            </div>

            <div className="grid grid-cols-7 border-b-2 border-[#141210] bg-[#F4EFE6] text-center font-mono text-[10px] font-bold uppercase tracking-widest text-[#141210] py-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const evs = eventsByDay.get(cell.key) ?? [];
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDayKey;
                const clash = isDayClashing(cell.key);

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDayKey(cell.key)}
                    className={`min-h-[86px] border-b border-r border-[#141210]/30 p-1.5 text-left align-top flex flex-col gap-1 transition ${
                      !cell.inMonth ? "opacity-35 bg-[#EAE2D3]/40" : ""
                    } ${
                      isSelected
                        ? "bg-[#141210] text-[#F4EFE6]"
                        : clash
                          ? "clash-hatch hover:bg-[#EAE2D3]"
                          : "hover:bg-[#EAE2D3]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex h-5 min-w-[20px] items-center justify-center font-mono text-[11px] font-bold px-1 ${
                          isToday && !isSelected
                            ? "bg-[#E03E2D] text-[#FBF8F1]"
                            : isToday && isSelected
                              ? "bg-[#E03E2D] text-[#FBF8F1]"
                              : isSelected
                                ? "text-[#F4EFE6]"
                                : "text-[#141210]"
                        }`}
                      >
                        {String(cell.date.getDate()).padStart(2, "0")}
                      </span>
                      {clash && (
                        <span
                          className="h-2 w-2 bg-[#E03E2D] border border-[#141210]"
                          title="Clash day"
                        />
                      )}
                    </div>

                    <div className="space-y-0.5 w-full overflow-hidden">
                      {evs.slice(0, 2).map(({ hackathon, milestone }) => (
                        <div
                          key={milestone.id}
                          className={`px-1 py-0.5 font-mono text-[9px] font-bold truncate border ${
                            isSelected
                              ? "border-[#F4EFE6]/30 bg-[#F4EFE6]/15 text-[#F4EFE6]"
                              : "border-[#141210]/40 bg-[#FBF8F1] text-[#141210]"
                          }`}
                        >
                          {hackathon.title}
                        </div>
                      ))}
                      {evs.length > 2 && (
                        <div
                          className={`font-mono text-[9px] font-bold pl-0.5 ${
                            isSelected ? "text-[#F4EFE6]/75" : "text-[#E03E2D]"
                          }`}
                        >
                          +{evs.length - 2} MORE
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day Inspector */}
          <div className="lg:col-span-4 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 space-y-4">
            <div className="flex items-start justify-between border-b-2 border-[#141210] pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C554C]">
                  DAY INSPECTOR
                </p>
                <h3 className="font-display text-2xl text-[#141210] leading-tight mt-0.5">
                  {new Date(`${selectedDayKey}T12:00:00`).toLocaleDateString(
                    undefined,
                    { weekday: "long", month: "short", day: "numeric" }
                  )}
                </h3>
              </div>
              <span className="border-2 border-[#141210] bg-[#EAE2D3] px-2 py-0.5 font-mono text-xs font-bold text-[#141210]">
                {String(selectedDayEvents.length).padStart(2, "0")}
              </span>
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="border border-dashed border-[#141210]/40 bg-[#F4EFE6] p-6 text-center font-mono text-[11px] uppercase tracking-wider text-[#5C554C]">
                Clear Schedule — No Deadlines
              </p>
            ) : (
              <div className="space-y-3">
                {selectedDayEvents.map(({ hackathon, milestone, date }) => {
                  const pMeta = PLATFORM_META[hackathon.platform] ?? PLATFORM_META.other;
                  const hours =
                    (date.getTime() - now.getTime()) / (1000 * 60 * 60);
                  const isClash = conflictMilestoneIds.has(milestone.id);
                  return (
                    <div
                      key={milestone.id}
                      onClick={() => onSelectHackathon(hackathon.id)}
                      className={`cursor-pointer border-2 border-[#141210] p-3.5 transition hover:translate-x-[2px] hover:translate-y-[2px] space-y-2 ${
                        isClash
                          ? "bg-[#FBF8F1] shadow-[3px_3px_0px_#E03E2D]"
                          : "bg-[#FBF8F1] shadow-[3px_3px_0px_#141210]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`border border-[#141210] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${pMeta.bg} ${pMeta.color}`}
                        >
                          {pMeta.label}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#141210] flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#E03E2D]" />
                          {milestone.is_date_only
                            ? "ALL DAY"
                            : date.toLocaleTimeString(undefined, {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                        </span>
                      </div>
                      <p className="font-sans text-xs font-bold text-[#141210]">
                        {milestone.title}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-[#5C554C] border-t border-dashed border-[#141210]/30 pt-1.5">
                        <span className="truncate font-medium">
                          {hackathon.title}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[#1B4FD8] ml-2">
                          {STAGE_LABELS[milestone.stage_type]} ·{" "}
                          {formatFriendlyDuration(hours)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
