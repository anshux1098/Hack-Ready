import {
  ARCHIVED_STATUSES,
  type ConflictGroup,
  type GentleNudge,
  type HackathonWithDetails,
  type UpcomingMilestoneItem,
} from "./types";

const CONFLICT_WINDOW_HOURS = 24;

export function getActiveUpcomingMilestones(
  hackathons: HackathonWithDetails[],
  now: Date = new Date()
): UpcomingMilestoneItem[] {
  const nowMs = now.getTime();
  const items: UpcomingMilestoneItem[] = [];

  for (const h of hackathons) {
    if (ARCHIVED_STATUSES.includes(h.status)) continue;

    const checklistTotal = h.checklist.length;
    const checklistDone = h.checklist.filter((c) => c.is_done).length;

    for (const m of h.milestones) {
      if (m.status === "done" || m.status === "skipped" || m.status === "missed") continue;

      let hoursUntil: number | null = null;
      if (!m.is_tbd && m.due_at_utc) {
        const dueMs = new Date(m.due_at_utc).getTime();
        if (!Number.isNaN(dueMs)) {
          hoursUntil = (dueMs - nowMs) / (1000 * 60 * 60);
        }
      }

      items.push({
        milestone: m,
        hackathon: h,
        hoursUntil,
        hasConflict: false,
        checklistDone,
        checklistTotal,
      });
    }
  }

  items.sort((a, b) => {
    if (a.hoursUntil === null && b.hoursUntil === null) return 0;
    if (a.hoursUntil === null) return 1;
    if (b.hoursUntil === null) return -1;
    return a.hoursUntil - b.hoursUntil;
  });

  // Mark conflicts across different hackathons within 24h (only upcoming or slightly overdue within 6h)
  const dated = items.filter(
    (item) => item.hoursUntil !== null && item.hoursUntil >= -6
  );

  for (let i = 0; i < dated.length; i++) {
    for (let j = i + 1; j < dated.length; j++) {
      const a = dated[i];
      const b = dated[j];
      if (a.hackathon.id === b.hackathon.id) continue;
      if (
        a.hoursUntil !== null &&
        b.hoursUntil !== null &&
        Math.abs(b.hoursUntil - a.hoursUntil) <= CONFLICT_WINDOW_HOURS
      ) {
        a.hasConflict = true;
        b.hasConflict = true;
      }
    }
  }

  return items;
}

export function detectConflicts(
  hackathons: HackathonWithDetails[],
  now: Date = new Date()
): ConflictGroup[] {
  const items = getActiveUpcomingMilestones(hackathons, now).filter(
    (item) => item.hasConflict && item.hoursUntil !== null && item.hoursUntil >= -6
  );

  const groups: ConflictGroup[] = [];
  let current: UpcomingMilestoneItem[] = [];

  for (const item of items) {
    if (current.length === 0) {
      current = [item];
      continue;
    }
    const prev = current[current.length - 1];
    if (
      item.hoursUntil !== null &&
      prev.hoursUntil !== null &&
      item.hoursUntil - prev.hoursUntil <= CONFLICT_WINDOW_HOURS
    ) {
      current.push(item);
    } else {
      const uniqueHackathons = new Set(current.map((c) => c.hackathon.id));
      if (uniqueHackathons.size >= 2) {
        groups.push(formatConflictGroup(current, groups.length));
      }
      current = [item];
    }
  }

  if (current.length >= 2) {
    const uniqueHackathons = new Set(current.map((c) => c.hackathon.id));
    if (uniqueHackathons.size >= 2) {
      groups.push(formatConflictGroup(current, groups.length));
    }
  }

  return groups;
}

function formatNameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function formatConflictGroup(
  items: UpcomingMilestoneItem[],
  index: number
): ConflictGroup {
  const first = items[0].hoursUntil ?? 0;
  const last = items[items.length - 1].hoursUntil ?? 0;
  const spanHours = Math.max(1, Math.round(last - first));
  const names = Array.from(new Set(items.map((i) => i.hackathon.title)));

  return {
    id: `conflict-${index}`,
    items,
    spanHours,
    summary: `${formatNameList(names)} have milestones within ${spanHours}h of each other.`,
  };
}

export function buildGentleNudges(
  hackathons: HackathonWithDetails[],
  now: Date = new Date()
): GentleNudge[] {
  const nudges: GentleNudge[] = [];
  const upcoming = getActiveUpcomingMilestones(hackathons, now);
  const conflicts = detectConflicts(hackathons, now);

  // 1. Calm overlap nudge (if two or more hackathons collide)
  if (conflicts.length > 0) {
    const first = conflicts[0];
    const uniqueCount = new Set(first.items.map((i) => i.hackathon.id)).size;
    nudges.push({
      id: "nudge-overlap",
      kind: "overlap",
      title:
        uniqueCount > 2
          ? `${uniqueCount} hackathons have close deadlines`
          : "Two deadlines are close together",
      message: `${first.summary} No rush — if your week gets busy, you can tap a card to lower its priority or focus on one first.`,
    });
  }

  // 2. Gentle overdue check-in (if any active milestone is past its due time)
  const overdue = upcoming.filter(
    (u) => u.hoursUntil !== null && u.hoursUntil <= 0
  );
  if (overdue.length > 0) {
    const first = overdue[0];
    const agoLabel =
      first.hoursUntil !== null && first.hoursUntil < 0
        ? formatFriendlyDuration(first.hoursUntil)
        : "just now";
    nudges.push({
      id: `nudge-overdue-${first.milestone.id}`,
      kind: "readiness",
      title:
        overdue.length === 1
          ? `Past due (${agoLabel}): ${first.hackathon.title}`
          : `${overdue.length} milestones are past their deadline`,
      message:
        overdue.length === 1
          ? `${first.milestone.title} passed its target time. Mark it done if you submitted, or reschedule / skip to keep your timeline tidy.`
          : `Starting with ${first.hackathon.title} (${first.milestone.title}). Mark completed ones done or reschedule them whenever you're ready.`,
      hackathonId: first.hackathon.id,
    });
  }

  // 3. Friendly next-up nudge (within 48h)
  const soon = upcoming.find(
    (u) => u.hoursUntil !== null && u.hoursUntil > 0 && u.hoursUntil <= 48
  );
  if (soon && soon.hoursUntil !== null && nudges.length < 2) {
    const timeLabel = formatFriendlyDuration(soon.hoursUntil);
    const remainingTasks = soon.checklistTotal - soon.checklistDone;
    const taskHint =
      remainingTasks > 0
        ? ` ${remainingTasks} checklist item${remainingTasks === 1 ? "" : "s"} left whenever you're ready.`
        : " Your checklist is already all set!";

    nudges.push({
      id: `nudge-soon-${soon.milestone.id}`,
      kind: remainingTasks > 0 ? "readiness" : "upcoming",
      title: `Up next in ${timeLabel}: ${soon.hackathon.title}`,
      message: `${soon.milestone.title} is your closest milestone.${taskHint}`,
      hackathonId: soon.hackathon.id,
    });
  }

  // 4. All clear calm message
  if (nudges.length === 0) {
    const activeCount = hackathons.filter(
      (h) => !ARCHIVED_STATUSES.includes(h.status)
    ).length;

    nudges.push({
      id: "nudge-calm",
      kind: "calm",
      title:
        activeCount === 0
          ? "Ready when you are"
          : "Smooth sailing this week",
      message:
        activeCount === 0
          ? "Add your first hackathon from Unstop, HackerRank, or anywhere else to keep everything in one calm place."
          : `You're tracking ${activeCount} active hackathon${activeCount === 1 ? "" : "s"} with no overlapping deadlines in the next 48 hours.`,
    });
  }

  return nudges.slice(0, 2);
}

export function formatFriendlyDuration(hours: number): string {
  if (hours < 0) {
    const absH = Math.abs(hours);
    if (absH < 1) return `${Math.max(1, Math.round(absH * 60))}m ago`;
    if (absH < 24) return `${Math.round(absH)}h ago`;
    return `${Math.round(absH / 24)}d ago`;
  }
  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))}m`;
  }
  if (hours < 48) {
    return `${Math.round(hours)}h`;
  }
  let days = Math.floor(hours / 24);
  let remHours = Math.round(hours % 24);
  if (remHours >= 24) {
    days += 1;
    remHours = 0;
  }
  return remHours > 0 && days < 5 ? `${days}d ${remHours}h` : `${days} days`;
}
