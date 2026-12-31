"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  ClipboardPaste,
  Copy,
  Flame,
  Kanban,
  KeyRound,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import {
  PLATFORM_META,
  type AppSettings,
  type HackathonWithDetails,
} from "@/lib/types";

export type WorkspaceView =
  | "overview"
  | "calendar"
  | "pipeline"
  | "warroom"
  | "vault";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  hackathons: HackathonWithDetails[];
  settings: AppSettings;
  onNavigate: (view: WorkspaceView) => void;
  onSelectHackathon: (id: string) => void;
  onOpenWarRoom: (id: string) => void;
  onOpenAdd: (tab: "manual" | "paste") => void;
  onOpenSettings: () => void;
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return <CommandPaletteDialog {...props} />;
}

function CommandPaletteDialog({
  onClose,
  hackathons,
  settings,
  onNavigate,
  onSelectHackathon,
  onOpenWarRoom,
  onOpenAdd,
  onOpenSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: "act-add",
        group: "ACTIONS",
        label: "Log New Hackathon Entry",
        hint: "MANUAL / TEMPLATE",
        icon: <Plus className="h-4 w-4 text-[#E03E2D]" />,
        run: () => onOpenAdd("manual"),
      },
      {
        id: "act-paste",
        group: "ACTIONS",
        label: "Smart Paste Announcement (Offline)",
        hint: "EXTRACT DATES",
        icon: <ClipboardPaste className="h-4 w-4 text-[#1B4FD8]" />,
        run: () => onOpenAdd("paste"),
      },
      {
        id: "act-ics",
        group: "ACTIONS",
        label: "Export All Deadlines (.ics)",
        hint: "TIMETABLE",
        icon: <Calendar className="h-4 w-4 text-[#166534]" />,
        run: () => {
          const link = document.createElement("a");
          link.href = "/api/export/ics";
          link.download = "hackathon-deadlines.ics";
          document.body.appendChild(link);
          link.click();
          link.remove();
        },
      },
      {
        id: "act-settings",
        group: "ACTIONS",
        label: "Open Settings & Phone Wi-Fi URL",
        icon: <Settings className="h-4 w-4" />,
        run: () => onOpenSettings(),
      },
      {
        id: "nav-overview",
        group: "INDEX",
        label: "Command Center",
        hint: "KEY 01",
        icon: <LayoutDashboard className="h-4 w-4" />,
        run: () => onNavigate("overview"),
      },
      {
        id: "nav-calendar",
        group: "INDEX",
        label: "Calendar & Clash Timetable",
        hint: "KEY 02",
        icon: <CalendarDays className="h-4 w-4" />,
        run: () => onNavigate("calendar"),
      },
      {
        id: "nav-pipeline",
        group: "INDEX",
        label: "Pipeline Production Board",
        hint: "KEY 03",
        icon: <Kanban className="h-4 w-4" />,
        run: () => onNavigate("pipeline"),
      },
      {
        id: "nav-warroom",
        group: "INDEX",
        label: "War Room (Hardware Focus)",
        hint: "KEY 04",
        icon: <Flame className="h-4 w-4 text-[#E03E2D]" />,
        run: () => onNavigate("warroom"),
      },
      {
        id: "nav-vault",
        group: "INDEX",
        label: "Profile & Team Vault",
        hint: "KEY 05",
        icon: <KeyRound className="h-4 w-4" />,
        run: () => onNavigate("vault"),
      },
    ];

    for (const h of hackathons) {
      const pMeta = PLATFORM_META[h.platform];
      list.push({
        id: `hack-${h.id}`,
        group: "DOSSIERS",
        label: h.title,
        hint: `${pMeta.label.toUpperCase()} · BRIEF`,
        icon: (
          <span
            className={`h-2.5 w-2.5 border border-[#141210] ${pMeta.dot}`}
          />
        ),
        run: () => onSelectHackathon(h.id),
      });
      list.push({
        id: `focus-${h.id}`,
        group: "WAR ROOM",
        label: `Focus: ${h.title}`,
        hint: "LAUNCH DECK",
        icon: <Flame className="h-3.5 w-3.5 text-[#E03E2D]" />,
        run: () => onOpenWarRoom(h.id),
      });
    }

    const vault = settings.profile_vault;
    const vaultCopies: Array<{ key: string; label: string; value: string }> = [
      { key: "github", label: "Copy GitHub URL", value: vault.github },
      { key: "linkedin", label: "Copy LinkedIn URL", value: vault.linkedin },
      { key: "email", label: "Copy Hackathon Email", value: vault.email },
      { key: "resume", label: "Copy Resume URL", value: vault.resume_url },
      { key: "portfolio", label: "Copy Portfolio URL", value: vault.portfolio },
    ];
    for (const vc of vaultCopies) {
      if (!vc.value) continue;
      list.push({
        id: `vault-${vc.key}`,
        group: "VAULT",
        label: vc.label,
        hint: vc.value,
        icon: <Copy className="h-3.5 w-3.5 text-[#1B4FD8]" />,
        run: () => {
          navigator.clipboard?.writeText(vc.value).catch(() => {});
        },
      });
    }

    return list;
  }, [
    hackathons,
    settings,
    onNavigate,
    onSelectHackathon,
    onOpenWarRoom,
    onOpenAdd,
    onOpenSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q) ||
          (i.hint ?? "").toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [items, query]);

  const safeActiveIndex =
    filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[safeActiveIndex]) {
      e.preventDefault();
      filtered[safeActiveIndex].run();
      onClose();
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#141210]/45 pt-[13vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border-2 border-[#141210] bg-[#FBF8F1] shadow-[6px_6px_0px_#141210] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Index Finder Header */}
        <div className="flex items-center justify-between border-b-2 border-[#141210] bg-[#EAE2D3] px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5C554C]">
          <span>INDEX FINDER // CTRL+K</span>
          <span>{filtered.length} MATCH{filtered.length === 1 ? "" : "ES"}</span>
        </div>

        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b-2 border-[#141210] bg-[#FBF8F1] px-4 py-3.5">
          <Search className="h-4 w-4 text-[#141210] shrink-0" strokeWidth={2.25} />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to dossier, switch tab, or run command..."
            autoFocus
            className="w-full bg-transparent font-mono text-sm text-[#141210] placeholder:text-[#787065] focus:outline-none"
          />
          <kbd className="border border-[#141210] bg-[#EAE2D3] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141210]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto divide-y divide-[#141210]/15">
          {filtered.length === 0 ? (
            <p className="py-10 text-center font-mono text-xs uppercase tracking-wider text-[#5C554C]">
              No matching index entries
            </p>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === safeActiveIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                    active
                      ? "bg-[#141210] text-[#F4EFE6]"
                      : "bg-[#FBF8F1] text-[#141210] hover:bg-[#EAE2D3]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono text-[10px] w-5 shrink-0 ${
                        active ? "text-[#E03E2D] font-bold" : "text-[#5C554C]"
                      }`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="flex h-4 w-4 items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <span className="text-xs font-semibold truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.hint && (
                      <span
                        className={`max-w-[140px] truncate font-mono text-[10px] ${
                          active ? "text-[#EAE2D3]/80" : "text-[#5C554C]"
                        }`}
                      >
                        {item.hint}
                      </span>
                    )}
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                        active
                          ? "border-[#E03E2D] bg-[#E03E2D] text-[#FBF8F1]"
                          : "border-[#141210]/40 bg-[#EAE2D3] text-[#141210]"
                      }`}
                    >
                      {item.group}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t-2 border-[#141210] bg-[#EAE2D3] px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#5C554C]">
          <span>↑↓ NAVIGATE · ↵ OPEN</span>
          <span>FIELD MANUAL INDEX</span>
        </div>
      </div>
    </div>
  );
}
