"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Calendar,
  Check,
  Copy,
  Link2,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import type { AppSettings, PendingUpdate } from "@/lib/types";

export interface GmailSyncStatus {
  configured: boolean;
  connected: boolean;
  geminiConfigured: boolean;
  pendingUpdates: PendingUpdate[];
  lastSyncAt: string | null;
}

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  lanUrls: string[];
  onSettingsUpdated: (settings: AppSettings) => void;
  gmailStatus?: GmailSyncStatus;
  gmailHint?: string | null;
  syncingGmail?: boolean;
  onTriggerGmailSync?: () => Promise<void>;
  onRefreshGmailStatus?: () => Promise<void>;
}

type BrowserNotifStatus = NotificationPermission | "unsupported";

const REMINDER_OPTIONS = [
  { hours: 72, label: "3 days before" },
  { hours: 48, label: "48h before" },
  { hours: 24, label: "24h before" },
  { hours: 12, label: "12h before" },
  { hours: 3, label: "3h before" },
  { hours: 1, label: "1h before" },
];

const ENV_SNIPPET = `GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GEMINI_API_KEY=your-gemini-api-key`;

const IMPORT_MODE_OPTIONS: Array<{
  id: AppSettings["gmail_import_mode"];
  label: string;
  desc: string;
}> = [
  {
    id: "hybrid",
    label: "Hybrid",
    desc: "Auto-add clear registrations; queue deadline changes",
  },
  {
    id: "review_only",
    label: "Review Only",
    desc: "Queue every detected email for manual approval",
  },
  {
    id: "auto",
    label: "Full Auto",
    desc: "Apply all high-confidence updates directly",
  },
];

function formatLastSync(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getBrowserNotifStatus(): BrowserNotifStatus {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export function SettingsDrawer(props: SettingsDrawerProps) {
  if (!props.open) return null;
  return <SettingsDrawerContent {...props} />;
}

function SettingsDrawerContent({
  onClose,
  settings,
  lanUrls,
  onSettingsUpdated,
  gmailStatus,
  gmailHint,
  syncingGmail,
  onTriggerGmailSync,
  onRefreshGmailStatus,
}: SettingsDrawerProps) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [versionInfo, setVersionInfo] = useState<{
    current: string;
    latest: string | null;
    updateAvailable: boolean;
    repoUrl: string;
    offline: boolean;
  } | null>(null);
  const [checkingVersion, setCheckingVersion] = useState(false);

  const handleCheckUpdate = async () => {
    setCheckingVersion(true);
    try {
      const res = await fetch("/api/version", { cache: "no-store" });
      if (res.ok) setVersionInfo(await res.json());
    } finally {
      setCheckingVersion(false);
    }
  };
  const [disconnecting, setDisconnecting] = useState(false);
  const [notifStatus, setNotifStatus] = useState<BrowserNotifStatus>(() =>
    getBrowserNotifStatus()
  );
  const [requestingNotif, setRequestingNotif] = useState(false);
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleRequestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("unsupported");
      return;
    }
    setRequestingNotif(true);
    try {
      const permission = await Notification.requestPermission();
      setNotifStatus(permission);
    } finally {
      setRequestingNotif(false);
    }
  };

  const handleSendTestNudge = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
      setNotifStatus(permission);
    }
    if (permission === "granted") {
      new Notification("HackPulse — Deadline Nudge", {
        body: "Browser alerts are active. You'll get gentle heads-ups before submission windows close.",
      });
      setTestSent(true);
      setTimeout(() => setTestSent(false), 2200);
    }
  };

  const toggleReminder = async (hours: number) => {
    const exists = settings.default_reminders_hours.includes(hours);
    const next = exists
      ? settings.default_reminders_hours.filter((h) => h !== hours)
      : [...settings.default_reminders_hours, hours].sort((a, b) => b - a);

    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ default_reminders_hours: next }),
      });
      if (res.ok) {
        const data = await res.json();
        onSettingsUpdated(data.settings);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleImportModeChange = async (
    mode: AppSettings["gmail_import_mode"]
  ) => {
    if (mode === settings.gmail_import_mode) return;
    setSavingMode(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gmail_import_mode: mode }),
      });
      if (res.ok) {
        const data = await res.json();
        onSettingsUpdated(data.settings);
      }
    } finally {
      setSavingMode(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/auth/google", { method: "DELETE" });
      if (res.ok && onRefreshGmailStatus) {
        await onRefreshGmailStatus();
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const statusBadge =
    notifStatus === "granted"
      ? {
          label: "GRANTED",
          cls: "border-[#166534] bg-[#166534]/10 text-[#166534]",
        }
      : notifStatus === "denied"
        ? {
            label: "BLOCKED",
            cls: "border-[#E03E2D] bg-[#E03E2D]/10 text-[#E03E2D]",
          }
        : notifStatus === "unsupported"
          ? {
              label: "UNSUPPORTED",
              cls: "border-[#141210]/40 bg-[#EAE2D3] text-[#5C554C]",
            }
          : {
              label: "DEFAULT",
              cls: "border-[#B45309] bg-[#B45309]/10 text-[#B45309]",
            };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141210]/45 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-md border-l-2 border-[#141210] bg-[#F4EFE6] shadow-[-6px_0px_0px_#141210] flex flex-col animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#141210] bg-[#EAE2D3] px-6 py-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#5C554C]">
              SYS // CONFIGURATION
            </p>
            <h2 className="font-display text-2xl text-[#141210] leading-none mt-0.5">
              Settings &amp; Phone Access
            </h2>
            <p className="text-xs text-[#5C554C] mt-1">
              Deadline alerts, .ics reminders, Wi-Fi access &amp; Gmail sync
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-1.5 text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 01 // Browser Deadline Alerts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <BellRing className="h-3.5 w-3.5 text-[#166534]" />
                01 // Browser Alerts
              </h3>
              <span
                className={`inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
            </div>

            <p className="text-xs text-[#5C554C] leading-relaxed">
              Get desktop notifications for approaching submission windows while
              HackPulse is open in your browser.
            </p>

            {notifStatus === "denied" ? (
              <div className="flex items-start gap-2.5 rounded-[2px] border-2 border-[#E03E2D] bg-[#E03E2D]/10 px-3.5 py-2.5 text-[11px] text-[#141210] leading-relaxed">
                <ShieldAlert className="h-4 w-4 text-[#E03E2D] shrink-0 mt-0.5" />
                <span>
                  Notifications are blocked for this site. Re-enable them in
                  your browser&apos;s site permissions (lock icon in the address
                  bar), then reload.
                </span>
              </div>
            ) : notifStatus === "unsupported" ? (
              <div className="rounded-[2px] border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] px-3.5 py-2.5 text-xs text-[#5C554C]">
                This browser does not support the Notification API. Use{" "}
                <span className="font-semibold text-[#141210]">
                  .ics calendar alarms
                </span>{" "}
                below instead.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {notifStatus === "default" && (
                  <button
                    type="button"
                    onClick={handleRequestNotifications}
                    disabled={requestingNotif}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:bg-[#23201C] disabled:opacity-60 transition"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {requestingNotif ? "Requesting…" : "Enable Alerts"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSendTestNudge}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider shadow-[2px_2px_0px_#141210] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition ${
                    testSent
                      ? "bg-[#166534] text-[#FBF8F1]"
                      : "bg-[#FBF8F1] text-[#141210] hover:bg-[#EAE2D3]"
                  }`}
                >
                  {testSent ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Test Nudge Sent
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5 text-[#1B4FD8]" />
                      Send Test Nudge
                    </>
                  )}
                </button>
              </div>
            )}
          </section>

          {/* 02 // Calendar Reminders */}
          <section className="space-y-3 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-[#1B4FD8]" />
                02 // Calendar Alarms (.ics)
              </h3>
              {saving && (
                <span className="font-mono text-[10px] font-bold text-[#1B4FD8] uppercase">
                  Saving…
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C554C] leading-relaxed">
              Every exported .ics calendar file includes these alarms and uses
              stable event IDs—so re-importing after a deadline change updates
              existing events instead of duplicating them.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {REMINDER_OPTIONS.map((opt) => {
                const active = settings.default_reminders_hours.includes(
                  opt.hours
                );
                return (
                  <button
                    key={opt.hours}
                    type="button"
                    onClick={() => toggleReminder(opt.hours)}
                    className={`flex items-center justify-between rounded-[2px] border-2 border-[#141210] px-3 py-2 font-mono text-[11px] font-bold transition ${
                      active
                        ? "bg-[#141210] text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D]"
                        : "bg-[#FBF8F1] text-[#5C554C] hover:bg-[#EAE2D3] hover:text-[#141210]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="h-3.5 w-3.5 text-[#E03E2D]" />}
                  </button>
                );
              })}
            </div>

            <a
              href="/api/export/ics"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] shadow-[3px_3px_0px_#141210] hover:bg-[#1B4FD8] hover:text-[#FBF8F1] transition"
            >
              <Calendar className="h-4 w-4" />
              Download All Active Deadlines (.ics)
            </a>
          </section>

          {/* 03 // Phone Access on Wi-Fi */}
          <section className="space-y-3 pt-5 border-t border-dashed border-[#141210]/30">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-[#166534]" />
              03 // Phone Access (LAN)
            </h3>
            <p className="text-xs text-[#5C554C] leading-relaxed">
              While this app is running on your laptop, open any address below on
              your phone browser (same Wi-Fi) to view and update your hackathons:
            </p>
            {lanUrls.length > 0 ? (
              <div className="space-y-2">
                {lanUrls.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3.5 py-2.5 shadow-[2px_2px_0px_#141210]"
                  >
                    <code className="text-xs font-mono font-bold text-[#166534] truncate">
                      {url}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(url)}
                      className={`inline-flex items-center gap-1 rounded-[2px] border border-[#141210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition shrink-0 ${
                        copiedUrl === url
                          ? "bg-[#166534] text-[#FBF8F1] border-[#166534]"
                          : "bg-[#EAE2D3] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                      }`}
                    >
                      {copiedUrl === url ? (
                        <>
                          <Check className="h-3 w-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[2px] border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] px-3.5 py-2.5 text-xs text-[#5C554C]">
                No LAN IP detected right now. Run with{" "}
                <code className="font-mono font-bold text-[#141210] bg-[#EAE2D3] px-1">
                  npm run dev -- -H 0.0.0.0
                </code>{" "}
                to expose on Wi-Fi.
              </div>
            )}
          </section>

          {/* 04 // Gmail & Gemini Sync */}
          <section className="space-y-3.5 pt-5 border-t border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#141210] flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#E03E2D]" />
                04 // Gmail &amp; Gemini Sync
              </h3>
              {savingMode && (
                <span className="font-mono text-[10px] font-bold text-[#1B4FD8] uppercase">
                  Saving…
                </span>
              )}
            </div>

            {gmailHint && (
              <div className="rounded-[2px] border-2 border-[#B45309] bg-[#B45309]/10 px-3.5 py-2.5 text-[11px] font-medium text-[#141210] leading-relaxed">
                {gmailHint}
              </div>
            )}

            {/* Status Badges */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-2">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Google OAuth
                </p>
                <p
                  className={`mt-0.5 font-mono text-[11px] font-bold ${
                    gmailStatus?.connected
                      ? "text-[#166534]"
                      : gmailStatus?.configured
                        ? "text-[#B45309]"
                        : "text-[#5C554C]"
                  }`}
                >
                  {gmailStatus?.connected
                    ? "Connected"
                    : gmailStatus?.configured
                      ? "Ready"
                      : "Not Set"}
                </p>
              </div>
              <div className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-2">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Gemini AI
                </p>
                <p
                  className={`mt-0.5 font-mono text-[11px] font-bold ${
                    gmailStatus?.geminiConfigured
                      ? "text-[#1B4FD8]"
                      : "text-[#5C554C]"
                  }`}
                >
                  {gmailStatus?.geminiConfigured ? "Active" : "Offline"}
                </p>
              </div>
              <div className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-2.5 py-2">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C554C]">
                  Last Sync
                </p>
                <p className="mt-0.5 text-[11px] font-mono font-bold text-[#141210] truncate">
                  {formatLastSync(
                    gmailStatus?.lastSyncAt ?? settings.last_gmail_sync_at
                  )}
                </p>
              </div>
            </div>

            {/* OAuth Connect / Disconnect or .env.local Guide */}
            {gmailStatus?.configured ? (
              <div className="flex flex-wrap items-center gap-2">
                {gmailStatus.connected ? (
                  <>
                    {onTriggerGmailSync && (
                      <button
                        type="button"
                        onClick={onTriggerGmailSync}
                        disabled={syncingGmail}
                        className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:bg-[#23201C] disabled:opacity-50 transition"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            syncingGmail ? "animate-spin" : ""
                          }`}
                        />
                        {syncingGmail ? "Syncing…" : "Sync Gmail Now"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDisconnectGoogle}
                      disabled={disconnecting}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#141210] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] disabled:opacity-50 transition"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {disconnecting ? "Disconnecting…" : "Disconnect"}
                    </button>
                  </>
                ) : (
                  <a
                    href="/api/auth/google"
                    className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[#141210] bg-[#E03E2D] px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FBF8F1] shadow-[3px_3px_0px_#141210] hover:brightness-105 transition"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Connect Google Account
                  </a>
                )}
              </div>
            ) : (
              <div className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#141210]">
                    Optional Direct OAuth (.env.local)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyEnv}
                    className={`inline-flex items-center gap-1 rounded-[2px] border border-[#141210] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                      copiedEnv
                        ? "bg-[#166534] text-[#FBF8F1] border-[#166534]"
                        : "bg-[#EAE2D3] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                    }`}
                  >
                    {copiedEnv ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3 py-2.5 text-[10px] font-mono text-[#F4EFE6] leading-relaxed">
                  {ENV_SNIPPET}
                </pre>
                <p className="text-[11px] text-[#5C554C] leading-relaxed flex items-start gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#B45309] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#141210]">
                      Zero-Setup Agent Sync:
                    </strong>{" "}
                    You can also sync Gmail directly via Antigravity&apos;s
                    Gmail plugin without configuring{" "}
                    <code className="font-mono font-bold text-[#141210]">
                      .env.local
                    </code>
                    .
                  </span>
                </p>
              </div>
            )}

            {/* Gmail Import Mode Selector */}
            <div className="space-y-2 pt-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C]">
                Gmail Import Mode
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {IMPORT_MODE_OPTIONS.map((opt) => {
                  const active = settings.gmail_import_mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={savingMode}
                      onClick={() => handleImportModeChange(opt.id)}
                      className={`rounded-[2px] border-2 border-[#141210] px-2.5 py-2 text-left transition ${
                        active
                          ? "bg-[#141210] text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D]"
                          : "bg-[#FBF8F1] text-[#141210] hover:bg-[#EAE2D3]"
                      }`}
                    >
                      <span className="block font-mono text-[10px] font-bold uppercase">
                        {opt.label}
                      </span>
                      <span
                        className={`mt-0.5 block text-[10px] leading-snug ${
                          active ? "text-[#EAE2D3]" : "text-[#5C554C]"
                        }`}
                      >
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 05 // App Version & Updates */}
          <section className="space-y-3 pt-5 border-t-2 border-dashed border-[#141210]/30">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#141210]">
                05 {"//"} App Version & Updates
              </h3>
              <button
                type="button"
                onClick={handleCheckUpdate}
                disabled={checkingVersion}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#141210] bg-[#EAE2D3] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6] disabled:opacity-50 transition"
              >
                <RefreshCw
                  className={`h-3 w-3 ${checkingVersion ? "animate-spin" : ""}`}
                />
                {checkingVersion ? "Checking" : "Check"}
              </button>
            </div>

            <div className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] p-3 font-mono text-[11px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#5C554C]">Installed</span>
                <span className="font-bold text-[#141210]">
                  v{versionInfo?.current ?? "1.0.0"}
                </span>
              </div>
              {versionInfo && (
                <div className="text-[10px] pt-1 border-t border-dashed border-[#141210]/20">
                  {versionInfo.updateAvailable ? (
                    <span className="text-[#E03E2D] font-bold">
                      Update v{versionInfo.latest} available — run{" "}
                      <code>git pull</code> and restart!
                    </span>
                  ) : versionInfo.offline ? (
                    <span className="text-[#5C554C]">
                      Could not reach GitHub right now.
                    </span>
                  ) : (
                    <span className="text-[#166534] font-bold">
                      Up to date (latest: v{versionInfo.latest ?? versionInfo.current})
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
