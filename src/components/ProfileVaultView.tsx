"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import type { AppSettings, ProfileVault } from "@/lib/types";

interface ProfileVaultViewProps {
  settings: AppSettings;
  onSettingsUpdated: (settings: AppSettings) => void;
}

const INPUT_CLS =
  "w-full rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-2 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none transition-colors";

export function ProfileVaultView({
  settings,
  onSettingsUpdated,
}: ProfileVaultViewProps) {
  const [vault, setVault] = useState<ProfileVault>(settings.profile_vault);
  const [prevPropVault, setPrevPropVault] = useState<ProfileVault>(
    settings.profile_vault
  );
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState("");
  const [memberContact, setMemberContact] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (settings.profile_vault !== prevPropVault) {
    setPrevPropVault(settings.profile_vault);
    setVault(settings.profile_vault);
  }

  const persistVault = async (next: ProfileVault) => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_vault: next }),
      });
      if (res.ok) {
        const data = await res.json();
        onSettingsUpdated(data.settings);
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 1800);
      }
    } finally {
      setSaving(false);
    }
  };

  const copyField = async (key: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const addTeammate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    const next: ProfileVault = {
      ...vault,
      saved_teammates: [
        ...vault.saved_teammates,
        {
          name: memberName.trim(),
          role: memberRole.trim() || undefined,
          contact: memberContact.trim() || undefined,
        },
      ],
    };
    setVault(next);
    setMemberName("");
    setMemberRole("");
    setMemberContact("");
    await persistVault(next);
  };

  const removeTeammate = async (idx: number) => {
    const next: ProfileVault = {
      ...vault,
      saved_teammates: vault.saved_teammates.filter((_, i) => i !== idx),
    };
    setVault(next);
    await persistVault(next);
  };

  const fields: Array<{
    key: keyof Omit<ProfileVault, "saved_teammates" | "bio">;
    label: string;
    placeholder: string;
  }> = [
    { key: "full_name", label: "Full Name", placeholder: "Your full name" },
    { key: "email", label: "Hackathon Email", placeholder: "you@college.edu" },
    { key: "college", label: "College / Organization", placeholder: "Institute name" },
    { key: "github", label: "GitHub Profile", placeholder: "https://github.com/username" },
    { key: "linkedin", label: "LinkedIn Profile", placeholder: "https://linkedin.com/in/..." },
    { key: "portfolio", label: "Portfolio Website", placeholder: "https://yourname.dev" },
    { key: "resume_url", label: "Resume Link", placeholder: "https://drive.google.com/..." },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b-2 border-[#141210]">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5C554C] flex items-center gap-1.5">
            <KeyRound className="h-3 w-3 text-[#E03E2D]" />
            DOSSIER 05 // IDENTITY &amp; CREW
          </p>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight text-[#141210] mt-0.5 leading-none">
            Profile &amp; Team Vault
          </h2>
          <p className="text-xs text-[#5C554C] mt-1.5">
            Save your details once and 1-click copy them into Unstop,
            HackerRank, or Devfolio registration forms.
          </p>
        </div>

        <button
          type="button"
          onClick={() => persistVault(vault)}
          disabled={saving}
          className={`inline-flex items-center gap-2 self-start rounded-[2px] border-2 border-[#141210] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50 ${
            savedToast
              ? "bg-[#166534] text-[#FBF8F1] shadow-[3px_3px_0px_#141210]"
              : "bg-[#141210] text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:bg-[#23201C]"
          }`}
        >
          {savedToast ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Saved to SQLite
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Vault"}
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Personal Info */}
        <div className="lg:col-span-7 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] shadow-[4px_4px_0px_#141210] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-[#141210]/30">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210]">
              01 // Quick-Copy Profile
            </h3>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#5C554C] bg-[#EAE2D3] border border-[#141210]/40 px-1.5 py-0.5 rounded-[2px]">
              LOCAL SQLITE
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {fields.map((f) => (
              <div key={f.key}>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                    {f.label}
                  </label>
                  <button
                    type="button"
                    disabled={!vault[f.key]}
                    onClick={() => copyField(f.key, vault[f.key])}
                    className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider transition disabled:opacity-30 ${
                      copiedKey === f.key
                        ? "text-[#166534]"
                        : "text-[#1B4FD8] hover:text-[#141210]"
                    }`}
                  >
                    {copiedKey === f.key ? (
                      <>
                        <Check className="h-3 w-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  value={vault[f.key]}
                  onChange={(e) =>
                    setVault((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  placeholder={f.placeholder}
                  className={INPUT_CLS}
                />
              </div>
            ))}
          </div>

          <div className="pt-1">
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C554C]">
                Short Bio / Intro (for Team &amp; Portal Profiles)
              </label>
              <button
                type="button"
                disabled={!vault.bio}
                onClick={() => copyField("bio", vault.bio)}
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider transition disabled:opacity-30 ${
                  copiedKey === "bio"
                    ? "text-[#166534]"
                    : "text-[#1B4FD8] hover:text-[#141210]"
                }`}
              >
                {copiedKey === "bio" ? (
                  <>
                    <Check className="h-3 w-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={3}
              value={vault.bio}
              onChange={(e) =>
                setVault((prev) => ({ ...prev, bio: e.target.value }))
              }
              placeholder="Full-stack & AI builder, comfortable shipping fast under 24h..."
              className={`${INPUT_CLS} resize-none leading-relaxed`}
            />
          </div>
        </div>

        {/* Frequent Teammates */}
        <div className="lg:col-span-5 rounded-[2px] border-2 border-[#141210] bg-[#EAE2D3] shadow-[4px_4px_0px_#141210] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-[#141210]/30">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#141210] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#166534]" />
              02 // Saved Teammates
            </h3>
            <span className="font-mono text-[10px] font-bold text-[#141210] bg-[#FBF8F1] border border-[#141210] px-1.5 py-0.5 rounded-[2px]">
              {vault.saved_teammates.length}
            </span>
          </div>

          <div className="space-y-2">
            {vault.saved_teammates.length === 0 ? (
              <p className="rounded-[2px] border-2 border-dashed border-[#141210]/35 bg-[#FBF8F1] p-5 text-center text-xs text-[#5C554C] leading-relaxed">
                Save your usual teammates&apos; emails or handles here so you
                never have to hunt for them in WhatsApp chats.
              </p>
            ) : (
              vault.saved_teammates.map((tm, idx) => (
                <div
                  key={`${tm.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3.5 py-2.5 shadow-[2px_2px_0px_#141210]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#141210]">
                      {tm.name}{" "}
                      {tm.role && (
                        <span className="font-mono text-[10px] font-medium uppercase text-[#5C554C]">
                          {"//"} {tm.role}
                        </span>
                      )}
                    </p>
                    {tm.contact && (
                      <p className="text-[11px] font-mono text-[#5C554C] truncate mt-0.5">
                        {tm.contact}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {tm.contact && (
                      <button
                        type="button"
                        onClick={() => copyField(`tm-${idx}`, tm.contact!)}
                        className={`rounded-[2px] border border-[#141210]/30 p-1.5 transition ${
                          copiedKey === `tm-${idx}`
                            ? "bg-[#166534] text-[#FBF8F1] border-[#166534]"
                            : "bg-[#EAE2D3] text-[#141210] hover:bg-[#141210] hover:text-[#F4EFE6]"
                        }`}
                        title="Copy contact/email"
                      >
                        {copiedKey === `tm-${idx}` ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeTeammate(idx)}
                      className="rounded-[2px] border border-[#141210]/30 bg-[#FBF8F1] p-1.5 text-[#5C554C] hover:bg-[#E03E2D] hover:text-[#FBF8F1] hover:border-[#E03E2D] transition"
                      title="Remove teammate"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={addTeammate}
            className="space-y-2.5 pt-4 border-t border-dashed border-[#141210]/30"
          >
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C]">
              + Add Crew Member
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Teammate name"
                className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
              />
              <input
                type="text"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                placeholder="Role (e.g. Backend)"
                className="rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={memberContact}
                onChange={(e) => setMemberContact(e.target.value)}
                placeholder="Email / GitHub / Phone"
                className="flex-1 rounded-[2px] border-2 border-[#141210] bg-[#FBF8F1] px-3 py-1.5 text-xs text-[#141210] placeholder:text-[#787065] focus:border-[#1B4FD8] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-[2px] border-2 border-[#141210] bg-[#141210] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[2px_2px_0px_#E03E2D] hover:bg-[#23201C] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
