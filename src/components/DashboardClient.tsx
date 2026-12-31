"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Circle,
  ClipboardPaste,
  Clock,
  Code2,
  Command,
  Flame,
  Globe,
  Inbox,
  Layers,
  LayoutDashboard,
  Mail,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Settings,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  DEFAULT_PROFILE_VAULT,
  PLATFORM_META,
  STAGE_LABELS,
  STATUS_META,
  type AppSettings,
  type HackathonStatus,
  type HackathonWithDetails,
  type Platform,
  type Priority,
} from "@/lib/types";
import {
  buildGentleNudges,
  detectConflicts,
  formatFriendlyDuration,
  getActiveUpcomingMilestones,
} from "@/lib/nudges";
import { AddHackathonModal } from "./AddHackathonModal";
import { CalendarClashView } from "./CalendarClashView";
import { CommandPalette, type WorkspaceView } from "./CommandPalette";
import { HackathonDetailDrawer } from "./HackathonDetailDrawer";
import { PendingUpdatesDrawer } from "./PendingUpdatesDrawer";
import { PipelineBoardView } from "./PipelineBoardView";
import { ProfileVaultView } from "./ProfileVaultView";
import { SettingsDrawer, type GmailSyncStatus } from "./SettingsDrawer";
import { WarRoomView } from "./WarRoomView";

type TabFilter = "active" | "shortlisted" | "submitted" | "archived";

function formatShortDate(iso: string | null, isDateOnly: boolean): string {
  if (!iso) return "TBD";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBD";
  if (isDateOnly) {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatLiveClock(ms: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const d = Math.floor(abs / 86400);
  const h = Math.floor((abs % 86400) / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0
    ? `${d}D ${pad(h)}:${pad(m)}:${pad(s)}`
    : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

const NEXT_PRIORITY: Record<Priority, Priority> = {
  high: "medium",
  medium: "low",
  low: "high",
};

function SegmentedTickBar({ done, total }: { done: number; total: number }) {
  const segments = 10;
  const filled =
    total > 0 ? Math.round((done / total) * segments) : 0;
  return (
    <div
      className="flex items-center gap-[3px]"
      aria-label={`Checklist readiness ${done} of ${total}`}
      title={`Checklist: ${done}/${total}`}
    >
      {Array.from({ length: segments }, (_, i) => {
        const active = i < filled;
        return (
          <span
            key={i}
            className={`h-3 w-2 border border-[#141210] ${
              active
                ? filled === segments
                  ? "bg-[#166534]"
                  : "bg-[#141210]"
                : "bg-[#EAE2D3]"
            }`}
          />
        );
      })}
    </div>
  );
}

export function DashboardClient() {
  const [hackathons, setHackathons] = useState<HackathonWithDetails[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    gmail_import_mode: "hybrid",
    default_reminders_hours: [48, 24, 3],
    last_gmail_sync_at: null,
    profile_vault: DEFAULT_PROFILE_VAULT,
  });
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  // Navigation State
  const [view, setView] = useState<WorkspaceView>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [warRoomId, setWarRoomId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Overview filters & modals
  const [tab, setTab] = useState<TabFilter>("active");
  const [platformFilter, setPlatformFilter] = useState<Platform | "all">("all");
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addInitialTab, setAddInitialTab] = useState<"manual" | "paste">(
    "manual"
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsHint, setSettingsHint] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // v2 Gmail sync & pending review queue
  const [gmailStatus, setGmailStatus] = useState<GmailSyncStatus>({
    configured: false,
    connected: false,
    geminiConfigured: false,
    pendingUpdates: [],
    lastSyncAt: null,
  });
  const [pendingOpen, setPendingOpen] = useState(false);
  const [syncingGmail, setSyncingGmail] = useState(false);
  const [refreshingPortals, setRefreshingPortals] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const loadGmailStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/gmail/sync", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<GmailSyncStatus>;
      setGmailStatus({
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        geminiConfigured: Boolean(data.geminiConfigured),
        pendingUpdates: Array.isArray(data.pendingUpdates)
          ? data.pendingUpdates
          : [],
        lastSyncAt: data.lastSyncAt ?? null,
      });
    } catch {
      // ignore network error
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [hackRes, gmailRes] = await Promise.all([
        fetch("/api/hackathons", { cache: "no-store" }),
        fetch("/api/gmail/sync", { cache: "no-store" }).catch(() => null),
      ]);
      if (hackRes.ok) {
        const data = await hackRes.json();
        setHackathons(data.hackathons ?? []);
        if (data.settings) setSettings(data.settings);
        if (data.lanUrls) setLanUrls(data.lanUrls);
      }
      if (gmailRes && gmailRes.ok) {
        const gData = (await gmailRes.json()) as Partial<GmailSyncStatus>;
        setGmailStatus({
          configured: Boolean(gData.configured),
          connected: Boolean(gData.connected),
          geminiConfigured: Boolean(gData.geminiConfigured),
          pendingUpdates: Array.isArray(gData.pendingUpdates)
            ? gData.pendingUpdates
            : [],
          lastSyncAt: gData.lastSyncAt ?? null,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefreshPortals = useCallback(async () => {
    setRefreshingPortals(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/hackathons/refresh-portals", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        checked?: number;
        changes?: Array<{
          hackathonTitle: string;
          milestoneTitle: string;
          kind: string;
        }>;
      };
      if (!res.ok) {
        setSyncNotice({ kind: "error", text: data.error || "Portal refresh failed." });
        return;
      }
      const changeCount = data.changes?.length ?? 0;
      setSyncNotice({
        kind: "success",
        text:
          changeCount > 0
            ? `Checked ${data.checked ?? 0} portal(s) · ${changeCount} deadline/round update(s) applied!`
            : `Checked ${data.checked ?? 0} portal(s) · All deadlines up to date.`,
      });
      await loadAll();
    } catch {
      setSyncNotice({ kind: "error", text: "Network error refreshing portals." });
    } finally {
      setRefreshingPortals(false);
    }
  }, [loadAll]);

  const handleSyncGmail = useCallback(async () => {
    if (!gmailStatus.configured) {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const prompt = `Sync my Gmail into HackPulse: search my inbox for registered hackathons and deadline updates (Unstop, Sarvam, HackerRank, Devfolio, Devpost, Luma, etc.), skip promo newsletters, extract rounds/dates/links/tracks, and POST any new or updated hackathons to ${origin}/api/ingest/email.`;
      try {
        await navigator.clipboard.writeText(prompt);
        setSyncNotice({
          kind: "success",
          text: "Antigravity sync prompt copied — paste it into Antigravity chat to sync your Gmail (no Google Cloud setup needed).",
        });
      } catch {
        setSyncNotice({
          kind: "success",
          text: "Open Antigravity chat and say \"sync my Gmail into HackPulse\" — no Google Cloud setup needed.",
        });
      }
      return;
    }
    if (!gmailStatus.connected) {
      setSettingsHint(
        "Connect your Google account below to enable 1-click Gmail sync."
      );
      setSettingsOpen(true);
      return;
    }

    setSyncingGmail(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/gmail/sync", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        scanned?: number;
        autoAdded?: number;
        pendingCreated?: number;
      };
      if (!res.ok) {
        setSyncNotice({
          kind: "error",
          text:
            data.error || "Gmail sync failed. Check your Google connection.",
        });
        return;
      }
      const parts: string[] = [];
      if (typeof data.autoAdded === "number" && data.autoAdded > 0) {
        parts.push(`${data.autoAdded} added`);
      }
      if (typeof data.pendingCreated === "number" && data.pendingCreated > 0) {
        parts.push(`${data.pendingCreated} queued for review`);
      }
      setSyncNotice({
        kind: "success",
        text:
          parts.length > 0
            ? `Gmail synced · ${parts.join(", ")}.`
            : "Gmail synced · No new hackathon updates found.",
      });
      await loadAll();
    } catch {
      setSyncNotice({
        kind: "error",
        text: "Network error while syncing Gmail.",
      });
    } finally {
      setSyncingGmail(false);
    }
  }, [gmailStatus.configured, gmailStatus.connected, loadAll]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [loadAll]);

  // Global keyboard shortcuts (Ctrl+K, 1-5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (addOpen || settingsOpen || selectedId || paletteOpen || pendingOpen) {
        return;
      }

      if (e.key === "1") setView("overview");
      else if (e.key === "2") setView("calendar");
      else if (e.key === "3") setView("pipeline");
      else if (e.key === "4") setView("warroom");
      else if (e.key === "5") setView("vault");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addOpen, settingsOpen, selectedId, paletteOpen, pendingOpen]);

  const selectedHackathon = useMemo(
    () => hackathons.find((h) => h.id === selectedId) ?? null,
    [hackathons, selectedId]
  );

  const upcoming = useMemo(
    () => getActiveUpcomingMilestones(hackathons, now),
    [hackathons, now]
  );

  const conflicts = useMemo(
    () => detectConflicts(hackathons, now),
    [hackathons, now]
  );

  const nudges = useMemo(
    () => buildGentleNudges(hackathons, now),
    [hackathons, now]
  );

  const activeHackathons = useMemo(
    () => hackathons.filter((h) => ACTIVE_STATUSES.includes(h.status)),
    [hackathons]
  );

  const nextUp = useMemo(() => {
    const future = upcoming.find(
      (u) => u.hoursUntil !== null && u.hoursUntil >= 0
    );
    return future ?? upcoming.find((u) => u.hoursUntil !== null) ?? null;
  }, [upcoming]);

  // Active hackathons whose latest dated milestone already passed (e.g. ended events needing status check-in)
  const endedActiveHackathons = useMemo(() => {
    const nowMs = now.getTime();
    return activeHackathons.filter((h) => {
      if (h.status === "submitted") return false;
      const dated = h.milestones.filter((m) => !m.is_tbd && m.due_at_utc);
      if (dated.length === 0) return false;
      const latestMs = Math.max(
        ...dated.map((m) => new Date(m.due_at_utc!).getTime())
      );
      return latestMs < nowMs;
    });
  }, [activeHackathons, now]);

  // 7-day punch-card workload strip
  const sevenDayPulse = useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dayStart = d.getTime();
      const dayEnd = dayStart + 24 * 3600 * 1000;
      const items = upcoming.filter((u) => {
        if (!u.milestone.due_at_utc || u.milestone.is_tbd) return false;
        const t = new Date(u.milestone.due_at_utc).getTime();
        return t >= dayStart && t < dayEnd;
      });
      const uniqueH = new Set(items.map((x) => x.hackathon.id)).size;
      return {
        label: d
          .toLocaleDateString(undefined, { weekday: "short" })
          .toUpperCase(),
        dayNum: String(d.getDate()).padStart(2, "0"),
        count: items.length,
        clash: uniqueH >= 2,
        isToday: i === 0,
      };
    });
  }, [now, upcoming]);

  const conflictMilestoneIds = useMemo(() => {
    const set = new Set<string>();
    for (const u of upcoming) {
      if (u.hasConflict) set.add(u.milestone.id);
    }
    return set;
  }, [upcoming]);

  const filteredHackathons = useMemo(() => {
    return hackathons
      .filter((h) => {
        if (tab === "active") return ACTIVE_STATUSES.includes(h.status);
        if (tab === "shortlisted") return h.status === "shortlisted";
        if (tab === "submitted") return h.status === "submitted";
        return ARCHIVED_STATUSES.includes(h.status);
      })
      .filter((h) =>
        platformFilter === "all" ? true : h.platform === platformFilter
      )
      .filter((h) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          h.title.toLowerCase().includes(q) ||
          PLATFORM_META[h.platform].label.toLowerCase().includes(q) ||
          (h.team_name ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const nextA = a.milestones.find(
          (m) => m.status !== "done" && m.status !== "skipped" && m.due_at_utc
        );
        const nextB = b.milestones.find(
          (m) => m.status !== "done" && m.status !== "skipped" && m.due_at_utc
        );
        const timeA = nextA?.due_at_utc
          ? new Date(nextA.due_at_utc).getTime()
          : Number.MAX_SAFE_INTEGER;
        const timeB = nextB?.due_at_utc
          ? new Date(nextB.due_at_utc).getTime()
          : Number.MAX_SAFE_INTEGER;
        return timeA - timeB;
      });
  }, [hackathons, tab, platformFilter, search]);

  const usedPlatforms = useMemo(() => {
    const set = new Set<Platform>();
    for (const h of hackathons) set.add(h.platform);
    return Array.from(set);
  }, [hackathons]);

  const handleCyclePriority = async (
    e: React.MouseEvent,
    h: HackathonWithDetails
  ) => {
    e.stopPropagation();
    const next = NEXT_PRIORITY[h.priority];
    setHackathons((prev) =>
      prev.map((item) => (item.id === h.id ? { ...item, priority: next } : item))
    );
    await fetch(`/api/hackathons/${h.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority: next }),
    });
  };

  const handleChangeStatus = async (id: string, status: HackathonStatus) => {
    setHackathons((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
    await fetch(`/api/hackathons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  };

  const handleQuickCompleteMilestone = async (
    e: React.MouseEvent,
    milestoneId: string
  ) => {
    e.stopPropagation();
    const res = await fetch(`/api/milestones/${milestoneId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    if (res.ok) await loadAll();
  };

  const openAddModal = (initial: "manual" | "paste") => {
    setAddInitialTab(initial);
    setAddOpen(true);
  };

  const openWarRoom = (id: string) => {
    setWarRoomId(id);
    setView("warroom");
  };

  const timelineGroups = useMemo(() => {
    const overdue = upcoming.filter(
      (u) => u.hoursUntil !== null && u.hoursUntil < 0
    );
    const soon = upcoming.filter(
      (u) => u.hoursUntil !== null && u.hoursUntil >= 0 && u.hoursUntil <= 48
    );
    const thisWeek = upcoming.filter(
      (u) => u.hoursUntil !== null && u.hoursUntil > 48 && u.hoursUntil <= 168
    );
    const later = upcoming.filter(
      (u) => u.hoursUntil === null || u.hoursUntil > 168
    );
    return [
      {
        label: "PAST DUE",
        items: overdue,
        tagCls: "bg-[#E03E2D] text-[#FBF8F1]",
      },
      {
        label: "NEXT 48 HRS",
        items: soon,
        tagCls: "bg-[#B45309] text-[#FBF8F1]",
      },
      {
        label: "THIS WEEK",
        items: thisWeek,
        tagCls: "bg-[#1B4FD8] text-[#FBF8F1]",
      },
      {
        label: "LATER & TBD",
        items: later,
        tagCls: "bg-[#141210] text-[#F4EFE6]",
      },
    ].filter((g) => g.items.length > 0);
  }, [upcoming]);

  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    shortLabel: string;
    num: string;
    icon: React.ReactNode;
    badge?: string | number;
    badgeAlert?: boolean;
  }> = [
    {
      id: "overview",
      label: "Command Center",
      shortLabel: "Index",
      num: "01",
      icon: <LayoutDashboard className="h-4 w-4" strokeWidth={2} />,
      badge: activeHackathons.length,
    },
    {
      id: "calendar",
      label: "Clash Map",
      shortLabel: "Clash",
      num: "02",
      icon: <CalendarDays className="h-4 w-4" strokeWidth={2} />,
      badge: conflicts.length > 0 ? `${conflicts.length}!` : undefined,
      badgeAlert: conflicts.length > 0,
    },
  ];

  const activeNav = navItems.find((n) => n.id === view);
  const dateStamp = now
    .toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-[#F4EFE6] text-[#141210]">
      {/* Drafting-Table Left Rail Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r-2 border-[#141210] bg-[#EAE2D3] transition-all duration-150 sticky top-0 h-screen ${
          sidebarCollapsed ? "w-[72px]" : "w-[248px]"
        }`}
      >
        {/* Masthead Brand Block */}
        <div className="flex items-center justify-between px-3.5 py-4 border-b-2 border-[#141210] bg-[#FBF8F1]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#141210] bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210]">
              <Zap className="h-4 w-4" strokeWidth={2.5} />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 leading-none">
                <span className="font-display text-2xl tracking-tight text-[#141210]">
                  HackPulse
                </span>
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#5C554C] mt-0.5">
                  FIELD MANUAL // V2
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="border border-[#141210] bg-[#EAE2D3] p-1 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
            title={sidebarCollapsed ? "Expand rail" : "Collapse rail"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Index Finder Trigger */}
        <div className="px-3 pt-3 pb-2 border-b border-dashed border-[#141210]/30">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={`w-full flex items-center justify-between border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-2 font-mono text-[11px] font-semibold text-[#141210] shadow-[2px_2px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_#141210] transition-all ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
            title="Index Finder (Ctrl+K)"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
              {!sidebarCollapsed && <span>FIND INDEX…</span>}
            </span>
            {!sidebarCollapsed && (
              <kbd className="border border-[#141210] bg-[#EAE2D3] px-1 py-0.5 text-[9px] font-bold">
                ^K
              </kbd>
            )}
          </button>
        </div>

        {/* Numbered Nav Tabs */}
        <nav className="flex-1 px-2.5 py-3 space-y-1.5 overflow-y-auto">
          {!sidebarCollapsed && (
            <p className="px-1 pb-1 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#5C554C]">
              SECTIONS
            </p>
          )}
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center justify-between px-2.5 py-2.5 border-2 text-xs font-semibold transition-all ${
                  active
                    ? "border-[#141210] bg-[#E03E2D] text-[#FBF8F1] shadow-[3px_3px_0px_#141210]"
                    : "border-transparent text-[#141210] hover:border-[#141210] hover:bg-[#FBF8F1]"
                } ${sidebarCollapsed ? "justify-center" : ""}`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {sidebarCollapsed ? (
                    item.icon
                  ) : (
                    <>
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          active ? "text-[#FBF8F1]/90" : "text-[#5C554C]"
                        }`}
                      >
                        {item.num}
                      </span>
                      <span className="truncate uppercase tracking-wide text-[11px]">
                        {item.label}
                      </span>
                    </>
                  )}
                </span>
                {!sidebarCollapsed && item.badge !== undefined && (
                  <span
                    className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${
                      active
                        ? "border-[#FBF8F1] bg-[#141210] text-[#FBF8F1]"
                        : item.badgeAlert
                          ? "border-[#141210] bg-[#E03E2D] text-[#FBF8F1]"
                          : "border-[#141210] bg-[#FBF8F1] text-[#141210]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Stack */}
        <div className="p-2.5 border-t-2 border-[#141210] bg-[#FBF8F1] space-y-1.5">
          <button
            type="button"
            onClick={() => openAddModal("paste")}
            title="Smart Paste Announcement"
            className={`w-full flex items-center gap-2 border-2 border-[#141210] bg-[#EAE2D3] px-2.5 py-2 font-mono text-[11px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>SMART PASTE</span>}
          </button>

          <a
            href="/api/export/ics"
            title="Export all deadlines (.ics)"
            className={`w-full flex items-center gap-2 border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-2 font-mono text-[11px] font-bold uppercase text-[#141210] hover:bg-[#1B4FD8] hover:text-[#FBF8F1] transition-colors ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>EXPORT .ICS</span>}
          </a>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings & Phone Wi-Fi"
            className={`w-full flex items-center gap-2 border border-[#141210]/40 px-2.5 py-2 font-mono text-[11px] font-bold uppercase text-[#5C554C] hover:border-[#141210] hover:bg-[#EAE2D3] hover:text-[#141210] transition-colors ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>SETTINGS &amp; WI-FI</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Editorial Masthead Top Bar */}
        <header className="sticky top-0 z-30 border-b-2 border-[#141210] bg-[#FBF8F1] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex md:hidden h-8 w-8 shrink-0 items-center justify-center border-2 border-[#141210] bg-[#E03E2D] text-[#FBF8F1]">
              <Zap className="h-4 w-4" strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h1 className="font-display text-2xl sm:text-3xl leading-none tracking-tight text-[#141210] truncate">
                  {activeNav?.label ?? "HackPulse"}
                </h1>
                <span
                  suppressHydrationWarning
                  className="hidden lg:inline-block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C] border border-[#141210]/30 bg-[#EAE2D3] px-1.5 py-0.5"
                >
                  {dateStamp}
                </span>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5C554C] mt-1">
                {String(activeHackathons.length).padStart(2, "0")} ACTIVE ·{" "}
                {String(upcoming.length).padStart(2, "0")} OPEN MILESTONES
                {conflicts.length > 0 && (
                  <span className="ml-2 text-[#E03E2D] font-bold">
                    · {conflicts.length} CLASH{conflicts.length === 1 ? "" : "ES"}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="md:hidden border-2 border-[#141210] bg-[#EAE2D3] p-2 text-[#141210]"
              title="Index Finder"
            >
              <Command className="h-4 w-4" />
            </button>

            {gmailStatus.pendingUpdates.length > 0 && (
              <button
                type="button"
                onClick={() => setPendingOpen(true)}
                className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] transition-all"
                title="Review pending email updates"
              >
                <Inbox className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PENDING</span>
                <span className="bg-[#141210] text-[#FBF8F1] px-1.5 py-0.5 text-[10px]">
                  {gmailStatus.pendingUpdates.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRefreshPortals}
              disabled={refreshingPortals}
              title="Re-check Unstop, Luma, Devfolio & Devpost for deadline extensions"
              className="hidden lg:inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#141210] shadow-[3px_3px_0px_#141210] hover:bg-[#EAE2D3] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] disabled:opacity-50 transition-all"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingPortals ? "animate-spin" : ""}`}
              />
              {refreshingPortals ? "CHECKING…" : "REFRESH"}
            </button>

            <button
              type="button"
              onClick={handleSyncGmail}
              disabled={syncingGmail}
              title={
                gmailStatus.connected
                  ? "Sync hackathon emails from Gmail"
                  : "Configure or connect Gmail sync"
              }
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#141210] shadow-[3px_3px_0px_#141210] hover:bg-[#EAE2D3] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] disabled:opacity-50 transition-all"
            >
              {syncingGmail ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mail className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {syncingGmail ? "SYNCING…" : "SYNC GMAIL"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openAddModal("paste")}
              className="hidden sm:inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#EAE2D3] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#141210] shadow-[3px_3px_0px_#141210] hover:bg-[#141210] hover:text-[#F4EFE6] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] transition-all"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              PASTE
            </button>

            <button
              type="button"
              onClick={() => openAddModal("manual")}
              className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] transition-all"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
              <span>LOG ENTRY</span>
            </button>
          </div>
        </header>

        {/* Sync Feedback Strip */}
        {syncNotice && (
          <div className="mx-auto w-full max-w-[1340px] px-4 sm:px-6 pt-4">
            <div
              className={`flex items-center justify-between gap-3 border-2 border-[#141210] px-4 py-2 font-mono text-xs font-semibold shadow-[3px_3px_0px_#141210] ${
                syncNotice.kind === "error"
                  ? "bg-[#E03E2D] text-[#FBF8F1]"
                  : "bg-[#166534] text-[#FBF8F1]"
              }`}
            >
              <span>
                {syncNotice.kind === "error" ? "ERR // " : "OK // "}
                {syncNotice.text}
              </span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                aria-label="Dismiss notice"
                className="border border-[#FBF8F1]/60 p-0.5 hover:bg-[#141210]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Body */}
        <main className="mx-auto w-full max-w-[1340px] flex-1 px-4 sm:px-6 py-6">
          {view === "calendar" ? (
            <CalendarClashView
              hackathons={hackathons}
              now={now}
              onSelectHackathon={(id) => setSelectedId(id)}
              onOpenWarRoom={openWarRoom}
            />
          ) : view === "pipeline" ? (
            <PipelineBoardView
              hackathons={hackathons}
              now={now}
              onSelectHackathon={(id) => setSelectedId(id)}
              onOpenWarRoom={openWarRoom}
              onChangeStatus={handleChangeStatus}
            />
          ) : view === "warroom" ? (
            <WarRoomView
              hackathons={hackathons}
              focusedId={warRoomId}
              onSelectFocusId={(id) => setWarRoomId(id)}
              onRefresh={loadAll}
              onUpdated={(updated) =>
                setHackathons((prev) =>
                  prev.map((h) => (h.id === updated.id ? updated : h))
                )
              }
            />
          ) : view === "vault" ? (
            <ProfileVaultView
              settings={settings}
              onSettingsUpdated={setSettings}
            />
          ) : (
            /* COMMAND CENTER OVERVIEW */
            <div className="space-y-6">
              {/* Top Row: Swiss Departure-Board Hero + 7-Day Punch-Card Strip */}
              {!loading && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Carbon Departure Board */}
                  <div className="lg:col-span-7 border-2 border-[#141210] bg-[#141210] text-[#F4EFE6] shadow-[5px_5px_0px_#E03E2D] flex flex-col justify-between">
                    {nextUp ? (
                      <>
                        {/* Top Board Bar */}
                        <div className="flex items-center justify-between gap-2 border-b border-[#F4EFE6]/20 px-5 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 bg-[#E03E2D] text-[#FBF8F1] px-2 py-0.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#FBF8F1] animate-pulse" />
                              NEXT DEPARTURE
                            </span>
                            <span className="border border-[#F4EFE6]/30 px-2 py-0.5 text-[#EAE2D3]">
                              {PLATFORM_META[nextUp.hackathon.platform].label}
                            </span>
                            {nextUp.hasConflict && (
                              <span className="bg-[#B45309] text-[#FBF8F1] px-2 py-0.5">
                                CLASH WARNING
                              </span>
                            )}
                          </div>
                          <span className="text-[#EAE2D3]/70 hidden sm:inline">
                            {nextUp.hoursUntil !== null && nextUp.hoursUntil < 0
                              ? "OVERDUE"
                              : "T-MINUS"}
                          </span>
                        </div>

                        {/* Center Title + Giant Mono Clock */}
                        <div className="px-5 py-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                          <div className="min-w-0 space-y-1.5">
                            <h2 className="font-display text-3xl sm:text-4xl leading-[1.05] text-[#FBF8F1] truncate">
                              {nextUp.hackathon.title}
                            </h2>
                            <p className="font-mono text-xs text-[#EAE2D3]/85">
                              {nextUp.milestone.title} ·{" "}
                              <span className="text-[#FBF8F1] font-bold">
                                {formatShortDate(
                                  nextUp.milestone.due_at_utc,
                                  nextUp.milestone.is_date_only
                                ).toUpperCase()}
                              </span>
                            </p>
                          </div>

                          <div className="sm:text-right shrink-0 border-l-2 border-[#E03E2D] pl-3 sm:border-l-0 sm:pl-0">
                            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-[#EAE2D3]/60">
                              {nextUp.hoursUntil !== null && nextUp.hoursUntil < 0
                                ? "PAST DUE BY"
                                : "COUNTDOWN"}
                            </p>
                            <p className="font-mono text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-[#FBF8F1] leading-none mt-1">
                              {nextUp.milestone.due_at_utc
                                ? formatLiveClock(
                                    new Date(
                                      nextUp.milestone.due_at_utc
                                    ).getTime() - now.getTime()
                                  )
                                : "TBD"}
                            </p>
                          </div>
                        </div>

                        {/* Bottom Action Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#F4EFE6]/25 px-5 py-3 bg-[#1C1916]">
                          <div className="flex items-center gap-2 font-mono text-[11px] text-[#EAE2D3]">
                            <span className="text-[#EAE2D3]/60 uppercase">
                              CHECKLIST
                            </span>
                            <strong className="bg-[#F4EFE6] text-[#141210] px-1.5 py-0.5 font-bold">
                              {nextUp.checklistDone}/{nextUp.checklistTotal}
                            </strong>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/hackathons/${nextUp.hackathon.id}`}
                              className="inline-flex items-center gap-1 border border-[#F4EFE6]/40 px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#F4EFE6] hover:bg-[#F4EFE6] hover:text-[#141210] transition-colors"
                            >
                              FULL BRIEF →
                            </Link>
                            <button
                              type="button"
                              onClick={() => setSelectedId(nextUp.hackathon.id)}
                              className="border border-[#F4EFE6]/40 px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#F4EFE6] hover:bg-[#F4EFE6] hover:text-[#141210] transition-colors"
                            >
                              DOSSIER
                            </button>
                            <button
                              type="button"
                              onClick={() => openWarRoom(nextUp.hackathon.id)}
                              className="inline-flex items-center gap-1.5 border border-[#E03E2D] bg-[#E03E2D] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#FBF8F1] hover:bg-[#c73324] transition-colors"
                            >
                              <Flame className="h-3.5 w-3.5" />
                              ENTER WAR ROOM
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-6 space-y-2">
                        <span className="inline-block bg-[#166534] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FBF8F1]">
                          STANDBY
                        </span>
                        <p className="font-display text-3xl text-[#FBF8F1]">
                          All clear — no pending departures.
                        </p>
                        <p className="font-mono text-xs text-[#EAE2D3]/75">
                          Log a hackathon or paste an announcement to populate
                          the timetable.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 7-Day Punch-Card Workload Strip */}
                  <div className="lg:col-span-5 border-2 border-[#141210] bg-[#FBF8F1] shadow-[5px_5px_0px_#141210] p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#141210]/30 pb-3">
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C]">
                          WORKLOAD // 7-DAY
                        </p>
                        <p className="font-display text-2xl leading-tight text-[#141210] mt-0.5">
                          Deadline Punch-Card
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setView("calendar")}
                        className="border border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors shrink-0"
                      >
                        CLASH MAP →
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-2">
                      {sevenDayPulse.map((day) => (
                        <button
                          key={`${day.label}-${day.dayNum}`}
                          type="button"
                          onClick={() => setView("calendar")}
                          className={`border-2 border-[#141210] py-2.5 px-1 flex flex-col items-center justify-between gap-2 transition-all hover:translate-y-[-2px] ${
                            day.clash
                              ? "bg-[#E03E2D] text-[#FBF8F1] shadow-[2px_2px_0px_#141210]"
                              : day.count > 0
                                ? "bg-[#141210] text-[#F4EFE6] shadow-[2px_2px_0px_#1B4FD8]"
                                : day.isToday
                                  ? "bg-[#EAE2D3] text-[#141210] shadow-[2px_2px_0px_#141210]"
                                  : "bg-[#F4EFE6] text-[#5C554C] hover:bg-[#EAE2D3]"
                          }`}
                        >
                          <span className="font-mono text-[9px] font-bold tracking-wider">
                            {day.label}
                          </span>
                          <span className="font-mono text-base font-bold tabular-nums leading-none">
                            {day.dayNum}
                          </span>
                          <div className="flex gap-1 h-2 items-center">
                            {day.count === 0 ? (
                              <span className="h-1 w-3 bg-current opacity-25" />
                            ) : (
                              Array.from({
                                length: Math.min(3, day.count),
                              }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className={`h-1.5 w-1.5 ${
                                    day.clash
                                      ? "bg-[#FBF8F1]"
                                      : "bg-[#E03E2D]"
                                  }`}
                                />
                              ))
                            )}
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#5C554C]">
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 bg-[#141210]" />
                        DUE
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 bg-[#E03E2D]" />
                        CLASH (2+)
                      </span>
                      <span>TAP SLOT TO INSPECT</span>
                    </div>
                  </div>
                </section>
              )}

              {/* Ended Hackathon Check-In Bar (prevents past-due zombies) */}
              {!loading && endedActiveHackathons.length > 0 && (
                <section className="space-y-2">
                  {endedActiveHackathons.map((eh) => (
                    <div
                      key={eh.id}
                      className="border-2 border-[#141210] bg-[#FEF3C7] px-4 py-3 shadow-[3px_3px_0px_#141210] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="inline-block bg-[#141210] text-[#FBF8F1] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase mr-2">
                          ENDED CHECK-IN
                        </span>
                        <span className="text-xs font-bold text-[#141210]">
                          {eh.title}
                        </span>
                        <span className="ml-2 text-xs text-[#5C554C]">
                          — final date has passed. Did you submit?
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleChangeStatus(eh.id, "submitted")}
                          className="border border-[#141210] bg-[#166534] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#FBF8F1] hover:opacity-90 transition-opacity"
                        >
                          SUBMITTED
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeStatus(eh.id, "completed")}
                          className="border border-[#141210] bg-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#FBF8F1] hover:bg-[#1B4FD8] transition-colors"
                        >
                          COMPLETED
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeStatus(eh.id, "withdrawn")}
                          className="border border-[#141210] bg-[#FBF8F1] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#5C554C] hover:bg-[#EAE2D3] transition-colors"
                        >
                          ARCHIVE
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Editorial Field-Note Nudges */}
              {!loading && nudges.length > 0 && (
                <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {nudges.map((nudge) => {
                    const isOverlap = nudge.kind === "overlap";
                    const isCalm = nudge.kind === "calm";
                    return (
                      <div
                        key={nudge.id}
                        onClick={() =>
                          isOverlap
                            ? setView("calendar")
                            : nudge.hackathonId &&
                              setSelectedId(nudge.hackathonId)
                        }
                        className={`cursor-pointer border-2 border-[#141210] px-4 py-3 shadow-[3px_3px_0px_#141210] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141210] transition-all ${
                          isOverlap
                            ? "bg-[#FEE2E2] text-[#141210]"
                            : isCalm
                              ? "bg-[#DCFCE7] text-[#141210] md:col-span-2"
                              : "bg-[#EAE2D3] text-[#141210]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              isOverlap
                                ? "bg-[#E03E2D] text-[#FBF8F1]"
                                : isCalm
                                  ? "bg-[#166534] text-[#FBF8F1]"
                                  : "bg-[#141210] text-[#F4EFE6]"
                            }`}
                          >
                            {isOverlap
                              ? "CLASH //"
                              : isCalm
                                ? "OK //"
                                : "NOTE //"}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#141210]">
                              {nudge.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#5C554C] leading-relaxed">
                              {nudge.message}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Two-Column Main War-Board */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left: Mission Dossier Cards */}
                <section className="xl:col-span-8 space-y-4">
                  {/* Filter Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="inline-flex border-2 border-[#141210] bg-[#EAE2D3] self-start shadow-[2px_2px_0px_#141210]">
                      {(
                        [
                          { id: "active", label: "ACTIVE" },
                          { id: "shortlisted", label: "SHORTLISTED" },
                          { id: "submitted", label: "SUBMITTED" },
                          { id: "archived", label: "ARCHIVED" },
                        ] as Array<{ id: TabFilter; label: string }>
                      ).map((t, i) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTab(t.id)}
                          className={`px-3 py-1.5 font-mono text-[10px] font-bold tracking-wider transition-colors ${
                            i > 0 ? "border-l border-[#141210]" : ""
                          } ${
                            tab === t.id
                              ? "bg-[#141210] text-[#F4EFE6]"
                              : "text-[#141210] hover:bg-[#FBF8F1]"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full sm:w-60">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C554C]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="FILTER DOSSIERS…"
                        className="w-full border-2 border-[#141210] bg-[#FBF8F1] pl-8 pr-3 py-1.5 font-mono text-[11px] font-semibold text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Platform Filter Stamps */}
                  {usedPlatforms.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPlatformFilter("all")}
                        className={`border border-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition-colors ${
                          platformFilter === "all"
                            ? "bg-[#141210] text-[#F4EFE6]"
                            : "bg-[#FBF8F1] text-[#141210] hover:bg-[#EAE2D3]"
                        }`}
                      >
                        ALL
                      </button>
                      {usedPlatforms.map((p) => {
                        const meta = PLATFORM_META[p];
                        const active = platformFilter === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPlatformFilter(p)}
                            className={`border border-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition-colors ${
                              active
                                ? "bg-[#141210] text-[#F4EFE6]"
                                : `${meta.bg} ${meta.color} hover:brightness-95`
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Dossier Card Grid */}
                  {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-56 border-2 border-[#141210]/30 bg-[#EAE2D3] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredHackathons.length === 0 ? (
                    <div className="border-2 border-dashed border-[#141210] bg-[#FBF8F1] p-12 text-center space-y-3">
                      <Layers className="h-7 w-7 text-[#5C554C] mx-auto" />
                      <p className="font-display text-2xl text-[#141210]">
                        No dossiers in this section
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddModal("manual")}
                        className="inline-flex items-center gap-1.5 border-2 border-[#141210] bg-[#E03E2D] px-4 py-2 font-mono text-xs font-bold uppercase text-[#FBF8F1] shadow-[3px_3px_0px_#141210]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        LOG ENTRY
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {filteredHackathons.map((h, cardIdx) => {
                        const pMeta = PLATFORM_META[h.platform];
                        const sMeta = STATUS_META[h.status];
                        const nextMilestone = h.milestones.find(
                          (m) => m.status !== "done" && m.status !== "skipped"
                        );
                        const hoursUntil =
                          nextMilestone &&
                          !nextMilestone.is_tbd &&
                          nextMilestone.due_at_utc
                            ? (new Date(nextMilestone.due_at_utc).getTime() -
                                now.getTime()) /
                              3600000
                            : null;
                        const isConflict = nextMilestone
                          ? conflictMilestoneIds.has(nextMilestone.id)
                          : false;

                        const checkDone = h.checklist.filter(
                          (c) => c.is_done
                        ).length;
                        const checkTotal = h.checklist.length;
                        const serial = String(cardIdx + 1).padStart(2, "0");

                        return (
                          <article
                            key={h.id}
                            onClick={() => setSelectedId(h.id)}
                            className="group cursor-pointer border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_#141210] transition-all flex flex-col justify-between"
                          >
                            <div>
                              {/* Serial Index Header Strip */}
                              <div className="flex items-center justify-between gap-2 border-b-2 border-[#141210] bg-[#EAE2D3] px-3.5 py-1.5">
                                <div className="flex items-center gap-2 min-w-0 font-mono text-[10px] font-bold uppercase tracking-wider">
                                  <span className="text-[#141210]">
                                    #{serial}
                                  </span>
                                  <span className="text-[#5C554C]">{"//"}</span>
                                  <span
                                    className={`truncate ${pMeta.color}`}
                                  >
                                    {pMeta.label}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => handleCyclePriority(e, h)}
                                  title="Click to cycle priority"
                                  className={`border border-[#141210] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                                    h.priority === "high"
                                      ? "bg-[#E03E2D] text-[#FBF8F1]"
                                      : h.priority === "medium"
                                        ? "bg-[#1B4FD8] text-[#FBF8F1]"
                                        : "bg-[#FBF8F1] text-[#5C554C]"
                                  }`}
                                >
                                  {h.priority}
                                </button>
                              </div>

                              {/* Body */}
                              <div className="p-4 space-y-3.5">
                                {/* Title + Rotated Stamp Status */}
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <h3 className="font-display text-2xl leading-[1.08] text-[#141210] group-hover:text-[#E03E2D] transition-colors">
                                      {h.title}
                                    </h3>
                                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#5C554C]">
                                      {h.mode}
                                      {h.team_name
                                        ? ` · TEAM ${h.team_name}`
                                        : ""}
                                    </p>
                                  </div>

                                  <span
                                    className={`shrink-0 border-[1.5px] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] -rotate-2 ${sMeta.bg} ${sMeta.color}`}
                                  >
                                    {sMeta.label}
                                  </span>
                                </div>

                                {/* Prize Pool Tag */}
                                {h.prize_pool && (
                                  <div className="inline-flex items-center gap-1.5 border border-[#141210] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
                                    <Trophy className="h-3 w-3" />
                                    {h.prize_pool}
                                  </div>
                                )}

                                {/* Next Milestone Box */}
                                <div
                                  className={`border-[1.5px] border-[#141210] px-3 py-2 ${
                                    isConflict ? "clash-hatch" : "bg-[#F4EFE6]"
                                  }`}
                                >
                                  {nextMilestone ? (
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-[#141210] truncate">
                                          {nextMilestone.title}
                                        </p>
                                        <p className="font-mono text-[10px] text-[#5C554C] mt-0.5">
                                          {nextMilestone.is_tbd
                                            ? "DATE TBD"
                                            : formatShortDate(
                                                nextMilestone.due_at_utc,
                                                nextMilestone.is_date_only
                                              ).toUpperCase()}
                                        </p>
                                      </div>

                                      {hoursUntil !== null && (
                                        <span
                                          className={`shrink-0 border border-[#141210] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                                            hoursUntil < 0
                                              ? "bg-[#E03E2D] text-[#FBF8F1]"
                                              : hoursUntil <= 24
                                                ? "bg-[#B45309] text-[#FBF8F1]"
                                                : hoursUntil <= 72
                                                  ? "bg-[#1B4FD8] text-[#FBF8F1]"
                                                  : "bg-[#FBF8F1] text-[#141210]"
                                          }`}
                                        >
                                          {formatFriendlyDuration(hoursUntil)}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="font-mono text-[11px] font-bold text-[#166534] flex items-center gap-1.5">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      ALL MILESTONES COMPLETE
                                    </p>
                                  )}
                                </div>

                                {/* 1-Line Next Step (click to tick off checklist item!) */}
                                {(() => {
                                  const nextTask = h.checklist.find((c) => !c.is_done);
                                  const nextLabel =
                                    nextTask?.label ??
                                    nextMilestone?.title ??
                                    null;
                                  if (!nextLabel) return null;
                                  if (nextTask) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          setHackathons((prev) =>
                                            prev.map((item) =>
                                              item.id === h.id
                                                ? {
                                                    ...item,
                                                    checklist: item.checklist.map((c) =>
                                                      c.id === nextTask.id
                                                        ? { ...c, is_done: true }
                                                        : c
                                                    ),
                                                  }
                                                : item
                                            )
                                          );
                                          await fetch(`/api/checklist/${nextTask.id}`, {
                                            method: "PATCH",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({ is_done: true }),
                                          });
                                        }}
                                        title="Click to mark this next step done"
                                        className="w-full flex items-center gap-2 border-l-2 border-[#E03E2D] pl-2.5 py-0.5 text-left hover:bg-[#EAE2D3]/60 transition-colors"
                                      >
                                        <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#E03E2D] shrink-0">
                                          NEXT
                                        </span>
                                        <span className="text-[11px] font-medium text-[#141210] truncate flex-1">
                                          {nextLabel}
                                        </span>
                                        <Circle className="h-3.5 w-3.5 text-[#5C554C] shrink-0" />
                                      </button>
                                    );
                                  }
                                  return (
                                    <div className="flex items-center gap-2 border-l-2 border-[#E03E2D] pl-2.5 py-0.5">
                                      <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#E03E2D] shrink-0">
                                        NEXT
                                      </span>
                                      <span className="text-[11px] font-medium text-[#141210] truncate">
                                        {nextLabel}
                                      </span>
                                    </div>
                                  );
                                })()}

                                {/* 10-Block Segmented Readiness Meter */}
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                                    READY {checkDone}/{checkTotal}
                                  </span>
                                  <SegmentedTickBar
                                    done={checkDone}
                                    total={checkTotal}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Perforated Tear-Line Footer */}
                            <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-[#141210]/35 px-3.5 py-2.5 bg-[#F4EFE6]/60">
                              <div className="flex items-center gap-1">
                                {h.links.portal && (
                                  <a
                                    href={h.links.portal}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="border border-[#141210] bg-[#FBF8F1] p-1 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
                                    title="Open Portal"
                                  >
                                    <Globe className="h-3.5 w-3.5" />
                                  </a>
                                )}
                                {h.links.github && (
                                  <a
                                    href={h.links.github}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="border border-[#141210] bg-[#FBF8F1] p-1 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
                                    title="Open GitHub"
                                  >
                                    <Code2 className="h-3.5 w-3.5" />
                                  </a>
                                )}
                                {h.links.deck && (
                                  <a
                                    href={h.links.deck}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="border border-[#141210] bg-[#FBF8F1] p-1 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
                                    title="Open Deck"
                                  >
                                    <Presentation className="h-3.5 w-3.5" />
                                  </a>
                                )}
                                {h.links.community && (
                                  <a
                                    href={h.links.community}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="border border-[#141210] bg-[#FBF8F1] p-1 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
                                    title="Open Discord / Group"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openWarRoom(h.id);
                                  }}
                                  className="inline-flex items-center gap-1 border border-[#141210] bg-[#FBF8F1] px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition-colors"
                                >
                                  <Flame className="h-3 w-3 text-[#E03E2D]" />
                                  FOCUS
                                </button>
                                <Link
                                  href={`/hackathons/${h.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 border border-[#141210] bg-[#141210] px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#F4EFE6] hover:bg-[#E03E2D] transition-colors"
                                >
                                  BRIEF
                                  <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Right: Swiss Railway Timetable Upcoming Queue */}
                <aside className="xl:col-span-4 border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210]">
                  <div className="flex items-center justify-between border-b-2 border-[#141210] bg-[#141210] px-4 py-3 text-[#F4EFE6]">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#E03E2D]" />
                      <h2 className="font-mono text-xs font-bold uppercase tracking-[0.14em]">
                        UPCOMING TIMETABLE
                      </h2>
                    </div>
                    <span className="border border-[#F4EFE6]/40 px-2 py-0.5 font-mono text-[10px] font-bold">
                      {String(upcoming.length).padStart(2, "0")}
                    </span>
                  </div>

                  {timelineGroups.length === 0 ? (
                    <p className="p-8 text-center font-mono text-xs uppercase text-[#5C554C]">
                      No pending milestones scheduled.
                    </p>
                  ) : (
                    <div>
                      {timelineGroups.map((group) => (
                        <div key={group.label}>
                          <div className="flex items-center justify-between border-y border-[#141210] bg-[#EAE2D3] px-4 py-1.5">
                            <span
                              className={`px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] ${group.tagCls}`}
                            >
                              {group.label}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-[#5C554C]">
                              {group.items.length}
                            </span>
                          </div>
                          <div className="divide-y divide-[#141210]/20">
                            {group.items.map((item) => {
                              const pMeta =
                                PLATFORM_META[item.hackathon.platform];
                              return (
                                <div
                                  key={item.milestone.id}
                                  onClick={() =>
                                    setSelectedId(item.hackathon.id)
                                  }
                                  className="cursor-pointer px-4 py-3 hover:bg-[#EAE2D3]/60 transition-colors"
                                >
                                  <div className="flex items-start gap-2.5">
                                    <button
                                      type="button"
                                      onClick={(e) =>
                                        handleQuickCompleteMilestone(
                                          e,
                                          item.milestone.id
                                        )
                                      }
                                      title="Mark milestone done"
                                      className="mt-0.5 text-[#141210] hover:text-[#166534] transition-colors shrink-0"
                                    >
                                      <Circle className="h-4 w-4" strokeWidth={2} />
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <span className="text-xs font-bold text-[#141210] truncate">
                                          {item.milestone.title}
                                        </span>
                                        {item.hoursUntil !== null && (
                                          <span
                                            className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                                              item.hoursUntil < 0
                                                ? "text-[#E03E2D]"
                                                : item.hoursUntil <= 24
                                                  ? "text-[#B45309]"
                                                  : "text-[#1B4FD8]"
                                            }`}
                                          >
                                            {formatFriendlyDuration(
                                              item.hoursUntil
                                            )}
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-[#5C554C] truncate">
                                        <span
                                          className={`font-mono text-[10px] font-bold uppercase ${pMeta.color}`}
                                        >
                                          {pMeta.short}
                                        </span>{" "}
                                        · {item.hackathon.title}
                                      </p>
                                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#5C554C]">
                                        <span className="tabular-nums">
                                          {item.milestone.is_tbd
                                            ? "TBD"
                                            : formatShortDate(
                                                item.milestone.due_at_utc,
                                                item.milestone.is_date_only
                                              ).toUpperCase()}
                                        </span>
                                        <span className="uppercase">
                                          {
                                            STAGE_LABELS[
                                              item.milestone.stage_type
                                            ]
                                          }
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t-2 border-[#141210] bg-[#EAE2D3] grid grid-cols-5">
        {navItems.map((item, idx) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`flex flex-col items-center justify-center py-2 font-mono text-[9px] font-bold uppercase transition-colors ${
                idx > 0 ? "border-l border-[#141210]/30" : ""
              } ${
                active
                  ? "bg-[#E03E2D] text-[#FBF8F1]"
                  : "text-[#141210] hover:bg-[#FBF8F1]"
              }`}
            >
              {item.icon}
              <span className="mt-0.5 truncate max-w-full">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        hackathons={hackathons}
        settings={settings}
        onNavigate={(v) => setView(v)}
        onSelectHackathon={(id) => setSelectedId(id)}
        onOpenWarRoom={openWarRoom}
        onOpenAdd={openAddModal}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <AddHackathonModal
        key={addInitialTab + String(addOpen)}
        open={addOpen}
        initialTab={addInitialTab}
        onClose={() => setAddOpen(false)}
        onCreated={(created) => {
          setHackathons((prev) => [created, ...prev]);
          setSelectedId(created.id);
        }}
      />

      <HackathonDetailDrawer
        hackathon={selectedHackathon}
        onClose={() => setSelectedId(null)}
        onUpdated={(updated) =>
          setHackathons((prev) =>
            prev.map((h) => (h.id === updated.id ? updated : h))
          )
        }
        onDeleted={(id) =>
          setHackathons((prev) => prev.filter((h) => h.id !== id))
        }
        onRefresh={loadAll}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsHint(null);
        }}
        settings={settings}
        lanUrls={lanUrls}
        onSettingsUpdated={setSettings}
        gmailStatus={gmailStatus}
        gmailHint={settingsHint}
        syncingGmail={syncingGmail}
        onTriggerGmailSync={handleSyncGmail}
        onRefreshGmailStatus={loadGmailStatus}
      />

      <PendingUpdatesDrawer
        open={pendingOpen}
        onClose={() => setPendingOpen(false)}
        pendingUpdates={gmailStatus.pendingUpdates}
        hackathons={hackathons}
        onResolved={loadAll}
      />
    </div>
  );
}
