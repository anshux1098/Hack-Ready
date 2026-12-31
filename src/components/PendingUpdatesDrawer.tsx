"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  ExternalLink,
  Inbox,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  PLATFORM_META,
  type HackathonWithDetails,
  type PendingUpdate,
  type Platform,
} from "@/lib/types";

interface PendingUpdatesDrawerProps {
  open: boolean;
  onClose: () => void;
  pendingUpdates: PendingUpdate[];
  hackathons: HackathonWithDetails[];
  onResolved: () => Promise<void>;
}

const UPDATE_TYPE_META: Record<
  PendingUpdate["update_type"],
  { label: string; cls: string }
> = {
  new_hackathon: {
    label: "NEW ENTRY",
    cls: "border-[#1B4FD8] bg-[#1B4FD8]/10 text-[#1B4FD8]",
  },
  deadline_change: {
    label: "DEADLINE SHIFT",
    cls: "border-[#B45309] bg-[#B45309]/10 text-[#B45309]",
  },
  status_change: {
    label: "STATUS UPDATE",
    cls: "border-[#166534] bg-[#166534]/10 text-[#166534]",
  },
};

function formatConfidencePct(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
}

function summarizePayload(
  payload: Record<string, unknown>,
  targetHackathonTitle?: string
): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];

  if (targetHackathonTitle) {
    rows.push({ label: "Target", value: targetHackathonTitle });
  }
  if (typeof payload.title === "string" && payload.title.trim()) {
    rows.push({ label: "Title", value: payload.title.trim() });
  }
  if (typeof payload.platform === "string" && payload.platform in PLATFORM_META) {
    rows.push({
      label: "Platform",
      value: PLATFORM_META[payload.platform as Platform].label,
    });
  }
  if (typeof payload.status === "string" && payload.status.trim()) {
    rows.push({ label: "Status", value: payload.status.trim() });
  }
  if (typeof payload.prize_pool === "string" && payload.prize_pool.trim()) {
    rows.push({ label: "Prize Pool", value: payload.prize_pool.trim() });
  }
  if (
    typeof payload.milestone_title === "string" &&
    payload.milestone_title.trim()
  ) {
    rows.push({ label: "Milestone", value: payload.milestone_title.trim() });
  }
  if (typeof payload.due_at_utc === "string" && payload.due_at_utc.trim()) {
    const parsed = new Date(payload.due_at_utc);
    rows.push({
      label: "Proposed Due",
      value: Number.isNaN(parsed.getTime())
        ? payload.due_at_utc
        : parsed.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }),
    });
  }
  if (Array.isArray(payload.milestones) && payload.milestones.length > 0) {
    const first = payload.milestones[0] as Record<string, unknown> | undefined;
    const label =
      first && typeof first.title === "string" ? first.title : "Deadline";
    const extra =
      payload.milestones.length > 1
        ? ` (+${payload.milestones.length - 1} more)`
        : "";
    rows.push({ label: "Milestones", value: `${label}${extra}` });
  }
  if (typeof payload.reason === "string" && payload.reason.trim()) {
    rows.push({ label: "Note", value: payload.reason.trim() });
  }

  return rows;
}

export function PendingUpdatesDrawer(props: PendingUpdatesDrawerProps) {
  if (!props.open) return null;
  return <PendingUpdatesDrawerContent {...props} />;
}

function PendingUpdatesDrawerContent({
  onClose,
  pendingUpdates,
  hackathons,
  onResolved,
}: PendingUpdatesDrawerProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleResolve = async (id: string, action: "approve" | "dismiss") => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/gmail/pending/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || "Could not update review item.");
        return;
      }
      await onResolved();
    } catch {
      setErrorMsg("Network error while updating review item.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141210]/45 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-lg border-l-2 border-[#141210] bg-[#F4EFE6] shadow-[-6px_0px_0px_#141210] flex flex-col animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#141210] bg-[#EAE2D3] px-6 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#5C554C] flex items-center gap-1.5">
              <Inbox className="h-3 w-3 text-[#B45309]" />
              INBOX // TRIAGE QUEUE
            </p>
            <div className="flex items-center gap-2.5 mt-0.5">
              <h2 className="font-display text-2xl text-[#141210] leading-none">
                Pending Updates
              </h2>
              <span className="rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FBF8F1]">
                {pendingUpdates.length}
              </span>
            </div>
            <p className="text-xs text-[#5C554C] mt-1">
              Review email-detected hackathons &amp; deadline changes before they
              touch your timeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pending updates"
            className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-1.5 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-[2px] border-2 border-[#E03E2D] bg-[#E03E2D]/10 px-3.5 py-2.5 font-mono text-xs font-medium text-[#E03E2D]">
              ERR // {errorMsg}
            </div>
          )}

          {pendingUpdates.length === 0 ? (
            <div className="rounded-[2px] border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] p-8 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[2px] border-2 border-[#141210] bg-[#166534] text-[#FBF8F1] shadow-[3px_3px_0px_#141210]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl text-[#141210]">
                  Review queue is all clear
                </p>
                <p className="text-xs text-[#5C554C] leading-relaxed max-w-sm mx-auto">
                  HackPulse&apos;s Hybrid Review Queue automatically imports
                  high-confidence registrations while holding ambiguous emails,
                  promotional noise, and deadline changes here so your real
                  schedule stays protected.
                </p>
              </div>
            </div>
          ) : (
            pendingUpdates.map((item, idx) => {
              const typeMeta = UPDATE_TYPE_META[item.update_type];
              const pct = formatConfidencePct(item.confidence);
              const targetHackathon = item.target_hackathon_id
                ? hackathons.find((h) => h.id === item.target_hackathon_id)
                : undefined;
              const summaryRows = summarizePayload(
                item.proposed_payload,
                targetHackathon?.title
              );
              const isBusy = busyId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-4 space-y-3.5"
                >
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#141210]/30">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10px] font-bold text-[#5C554C]">
                        #{String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${typeMeta.cls}`}
                      >
                        <CalendarClock className="h-3 w-3" />
                        {typeMeta.label}
                      </span>
                      <span
                        className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          pct >= 80
                            ? "border-[#166534] bg-[#166534]/10 text-[#166534]"
                            : pct >= 55
                              ? "border-[#B45309] bg-[#B45309]/10 text-[#B45309]"
                              : "border-[#141210]/40 bg-[#EAE2D3] text-[#141210]"
                        }`}
                      >
                        {pct}% CONF
                      </span>
                    </div>

                    {item.gmail_link && (
                      <a
                        href={item.gmail_link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[#141210] bg-[#EAE2D3] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition"
                      >
                        <Mail className="h-3 w-3" />
                        Gmail
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>

                  {/* Email Subject & Snippet */}
                  <div className="space-y-1">
                    <h3 className="font-display text-xl text-[#141210] leading-snug">
                      {item.email_subject || "Untitled email update"}
                    </h3>
                    {item.email_snippet && (
                      <p className="text-xs text-[#5C554C] leading-relaxed line-clamp-3">
                        {item.email_snippet}
                      </p>
                    )}
                  </div>

                  {/* Proposed Payload Summary */}
                  {summaryRows.length > 0 && (
                    <div className="rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] p-3 space-y-1.5">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#141210] flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-[#1B4FD8]" />
                        Proposed Changes
                      </p>
                      <dl className="space-y-1 pt-1 border-t border-dashed border-[#141210]/25">
                        {summaryRows.map((row) => (
                          <div
                            key={`${item.id}-${row.label}`}
                            className="flex items-baseline justify-between gap-3 text-xs"
                          >
                            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#5C554C] shrink-0">
                              {row.label}
                            </dt>
                            <dd className="text-[#141210] font-semibold text-right truncate">
                              {row.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleResolve(item.id, "dismiss")}
                      className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] disabled:opacity-50 transition"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleResolve(item.id, "approve")}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:bg-[#23201C] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isBusy ? "Applying…" : "Approve"}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
