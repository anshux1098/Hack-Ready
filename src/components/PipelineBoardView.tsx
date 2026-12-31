"use client";

import React from "react";
import { ArrowRight, Flame, Kanban, Trophy } from "lucide-react";
import {
  ARCHIVED_STATUSES,
  PLATFORM_META,
  type HackathonStatus,
  type HackathonWithDetails,
} from "@/lib/types";
import { formatFriendlyDuration } from "@/lib/nudges";

interface PipelineBoardViewProps {
  hackathons: HackathonWithDetails[];
  now: Date;
  onSelectHackathon: (id: string) => void;
  onOpenWarRoom: (id: string) => void;
  onChangeStatus: (id: string, status: HackathonStatus) => Promise<void>;
}

const COLUMNS: Array<{
  id: string;
  index: string;
  title: string;
  headerBg: string;
  barColor: string;
  statuses: HackathonStatus[];
  nextStatus?: HackathonStatus;
  nextLabel?: string;
}> = [
  {
    id: "registered",
    index: "01",
    title: "REGISTERED",
    headerBg: "bg-[#EAE2D3]",
    barColor: "bg-[#1B4FD8]",
    statuses: ["registered"],
    nextStatus: "shortlisted",
    nextLabel: "Shortlist",
  },
  {
    id: "shortlisted",
    index: "02",
    title: "SHORTLISTED",
    headerBg: "bg-[#EAE2D3]",
    barColor: "bg-[#166534]",
    statuses: ["shortlisted"],
    nextStatus: "submitted",
    nextLabel: "Submit",
  },
  {
    id: "submitted",
    index: "03",
    title: "SUBMITTED",
    headerBg: "bg-[#EAE2D3]",
    barColor: "bg-[#B45309]",
    statuses: ["submitted"],
    nextStatus: "completed",
    nextLabel: "Complete",
  },
  {
    id: "archived",
    index: "04",
    title: "ARCHIVED",
    headerBg: "bg-[#141210] text-[#F4EFE6]",
    barColor: "bg-[#5C554C]",
    statuses: ARCHIVED_STATUSES,
  },
];

function SegmentedMeter({ pct, fillClass }: { pct: number; fillClass: string }) {
  const filled = Math.round((pct / 100) * 10);
  return (
    <div className="flex items-center gap-1" aria-label={`${pct}% ready`}>
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 border border-[#141210] ${
            i < filled ? fillClass : "bg-[#F4EFE6]"
          }`}
        />
      ))}
    </div>
  );
}

export function PipelineBoardView({
  hackathons,
  now,
  onSelectHackathon,
  onOpenWarRoom,
  onChangeStatus,
}: PipelineBoardViewProps) {
  return (
    <div className="space-y-5">
      <div className="border-b-2 border-[#141210] pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5C554C]">
          SECTION 03 // PRODUCTION BOARD
        </p>
        <h2 className="font-display text-3xl sm:text-4xl text-[#141210] leading-none mt-1 flex items-center gap-2.5">
          <Kanban className="h-6 w-6 text-[#E03E2D]" />
          Pipeline Board
        </h2>
        <p className="text-xs text-[#5C554C] mt-1.5">
          Advance every active dossier from initial registration through final
          submission.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => {
          const items = hackathons.filter((h) =>
            col.statuses.includes(h.status)
          );
          const isDarkHeader = col.id === "archived";

          return (
            <div
              key={col.id}
              className="border-2 border-[#141210] bg-[#EAE2D3]/60 shadow-[4px_4px_0px_#141210] flex flex-col min-h-[300px]"
            >
              {/* Column Header */}
              <div
                className={`flex items-center justify-between px-3.5 py-2.5 border-b-2 border-[#141210] ${col.headerBg}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono text-[10px] font-bold px-1.5 py-0.5 border ${
                      isDarkHeader
                        ? "border-[#F4EFE6]/40 bg-[#E03E2D] text-[#FBF8F1]"
                        : "border-[#141210] bg-[#FBF8F1] text-[#141210]"
                    }`}
                  >
                    {col.index}
                  </span>
                  <h3 className="font-mono text-[11px] font-bold tracking-widest">
                    {col.title}
                  </h3>
                </div>
                <span
                  className={`font-mono text-[11px] font-bold ${
                    isDarkHeader ? "text-[#F4EFE6]/80" : "text-[#5C554C]"
                  }`}
                >
                  [{String(items.length).padStart(2, "0")}]
                </span>
              </div>

              {/* Cards */}
              <div className="p-3 space-y-3 flex-1">
                {items.length === 0 ? (
                  <div className="border border-dashed border-[#141210]/35 bg-[#F4EFE6]/70 py-10 text-center font-mono text-[10px] font-bold uppercase tracking-widest text-[#5C554C]">
                    EMPTY SLOT
                  </div>
                ) : (
                  items.map((h) => {
                    const pMeta = PLATFORM_META[h.platform] ?? PLATFORM_META.other;
                    const nextMs = h.milestones.find(
                      (m) => m.status !== "done" && m.status !== "skipped"
                    );
                    const hrs =
                      nextMs && !nextMs.is_tbd && nextMs.due_at_utc
                        ? (new Date(nextMs.due_at_utc).getTime() -
                            now.getTime()) /
                          3600000
                        : null;
                    const done = h.checklist.filter((c) => c.is_done).length;
                    const total = h.checklist.length;
                    const pct =
                      total > 0 ? Math.round((done / total) * 100) : 0;

                    return (
                      <div
                        key={h.id}
                        onClick={() => onSelectHackathon(h.id)}
                        className="cursor-pointer border-2 border-[#141210] bg-[#FBF8F1] p-3.5 shadow-[3px_3px_0px_#141210] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[1px_1px_0px_#141210] transition-all space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`border border-[#141210] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${pMeta.bg} ${pMeta.color}`}
                          >
                            {pMeta.label}
                          </span>
                          {h.prize_pool && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#B45309]">
                              <Trophy className="h-2.5 w-2.5" />
                              {h.prize_pool}
                            </span>
                          )}
                        </div>

                        <p className="font-display text-xl text-[#141210] leading-tight">
                          {h.title}
                        </p>

                        {nextMs && (
                          <div className="flex items-center justify-between text-[10px] text-[#5C554C] gap-2">
                            <span className="truncate font-medium">
                              {nextMs.title}
                            </span>
                            {hrs !== null && (
                              <span
                                className={`shrink-0 font-mono font-bold ${
                                  hrs < 0
                                    ? "text-[#E03E2D]"
                                    : hrs <= 24
                                      ? "text-[#B45309]"
                                      : "text-[#1B4FD8]"
                                }`}
                              >
                                {formatFriendlyDuration(hrs)}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="space-y-1">
                          <SegmentedMeter pct={pct} fillClass={col.barColor} />
                          <div className="flex justify-between font-mono text-[9px] text-[#5C554C]">
                            <span>READY</span>
                            <span className="font-bold text-[#141210]">
                              {pct}%
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-dashed border-[#141210]/30 pt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenWarRoom(h.id);
                            }}
                            className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#E03E2D] hover:underline"
                          >
                            <Flame className="h-3 w-3" />
                            Focus
                          </button>

                          {col.nextStatus && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onChangeStatus(h.id, col.nextStatus!);
                              }}
                              className="inline-flex items-center gap-1 border border-[#141210] bg-[#141210] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#F4EFE6] hover:bg-[#E03E2D] transition"
                            >
                              {col.nextLabel}
                              <ArrowRight className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
