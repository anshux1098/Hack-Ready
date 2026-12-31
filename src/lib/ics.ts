import {
  ARCHIVED_STATUSES,
  PLATFORM_META,
  STAGE_LABELS,
  type HackathonWithDetails,
  type Milestone,
} from "./types";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let remaining = line;
  while (remaining.length > 75) {
    parts.push(remaining.slice(0, 75));
    remaining = " " + remaining.slice(75);
  }
  parts.push(remaining);
  return parts.join("\r\n");
}

function formatUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    "T" +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    "Z"
  );
}

function formatDateOnly(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate())
  );
}

export interface GenerateIcsOptions {
  reminderHours?: number[];
  includeArchived?: boolean;
  includeCompletedMilestones?: boolean;
  now?: Date;
}

export function generateIcsCalendar(
  hackathons: HackathonWithDetails[],
  options: GenerateIcsOptions = {}
): string {
  const reminderHours = options.reminderHours ?? [48, 24, 3];
  const includeArchived = options.includeArchived ?? false;
  const includeCompletedMilestones =
    options.includeCompletedMilestones ?? false;
  const dtStamp = formatUtcTimestamp(options.now ?? new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hackathon Command Center//Local Tracker v1//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Hackathons",
  ];

  for (const hackathon of hackathons) {
    if (!includeArchived && ARCHIVED_STATUSES.includes(hackathon.status)) {
      continue;
    }

    for (const milestone of hackathon.milestones) {
      if (milestone.is_tbd || !milestone.due_at_utc) continue;
      if (
        !includeCompletedMilestones &&
        (milestone.status === "done" || milestone.status === "skipped")
      ) {
        continue;
      }

      const eventLines = buildMilestoneEvent(
        hackathon,
        milestone,
        dtStamp,
        reminderHours
      );
      lines.push(...eventLines);
    }
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

function buildMilestoneEvent(
  hackathon: HackathonWithDetails,
  milestone: Milestone,
  dtStamp: string,
  reminderHours: number[]
): string[] {
  const dueDate = new Date(milestone.due_at_utc!);
  const platformLabel = PLATFORM_META[hackathon.platform]?.label ?? "Hackathon";
  const stageLabel = STAGE_LABELS[milestone.stage_type] ?? "Milestone";
  const summary = `[${platformLabel}] ${hackathon.title} — ${milestone.title}`;

  const descParts = [
    `Stage: ${stageLabel}`,
    `Platform: ${platformLabel}`,
    `Priority: ${hackathon.priority.toUpperCase()}`,
  ];
  if (hackathon.links.portal) descParts.push(`Portal: ${hackathon.links.portal}`);
  if (hackathon.links.github) descParts.push(`GitHub: ${hackathon.links.github}`);
  if (hackathon.notes) descParts.push(`Notes: ${hackathon.notes}`);

  const eventLines: string[] = [
    "BEGIN:VEVENT",
    `UID:milestone-${milestone.id}@hackathon-tracker.local`,
    `DTSTAMP:${dtStamp}`,
    `SEQUENCE:${milestone.ics_sequence ?? 0}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
  ];

  if (hackathon.location) {
    eventLines.push(`LOCATION:${escapeIcsText(hackathon.location)}`);
  }

  if (milestone.is_date_only) {
    const startStr = formatDateOnly(dueDate);
    const nextDay = new Date(dueDate.getTime() + 24 * 3600 * 1000);
    const endStr = formatDateOnly(nextDay);
    eventLines.push(`DTSTART;VALUE=DATE:${startStr}`);
    eventLines.push(`DTEND;VALUE=DATE:${endStr}`);
  } else {
    // 30-minute deadline block ending at the due time
    const startDate = new Date(dueDate.getTime() - 30 * 60 * 1000);
    eventLines.push(`DTSTART:${formatUtcTimestamp(startDate)}`);
    eventLines.push(`DTEND:${formatUtcTimestamp(dueDate)}`);
  }

  for (const hrs of reminderHours) {
    if (hrs <= 0) continue;
    eventLines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `TRIGGER:-PT${Math.round(hrs)}H`,
      `DESCRIPTION:${escapeIcsText(`Reminder: ${summary} in ${hrs}h`)}`,
      "END:VALARM"
    );
  }

  eventLines.push("END:VEVENT");
  return eventLines;
}

export function buildGoogleCalendarUrl(
  hackathon: Pick<HackathonWithDetails, "title" | "platform" | "location" | "links" | "notes">,
  milestone: Pick<Milestone, "title" | "stage_type" | "due_at_utc" | "is_date_only" | "is_tbd">
): string | null {
  if (milestone.is_tbd || !milestone.due_at_utc) return null;
  const dueDate = new Date(milestone.due_at_utc);
  if (Number.isNaN(dueDate.getTime())) return null;

  const platformLabel = PLATFORM_META[hackathon.platform]?.label ?? "Hackathon";
  const stageLabel = STAGE_LABELS[milestone.stage_type] ?? "Milestone";
  const title = `[${platformLabel}] ${hackathon.title} — ${milestone.title}`;

  let dates: string;
  if (milestone.is_date_only) {
    const startStr = formatDateOnly(dueDate);
    const nextDay = new Date(dueDate.getTime() + 24 * 3600 * 1000);
    dates = `${startStr}/${formatDateOnly(nextDay)}`;
  } else {
    const startDate = new Date(dueDate.getTime() - 30 * 60 * 1000);
    dates = `${formatUtcTimestamp(startDate)}/${formatUtcTimestamp(dueDate)}`;
  }

  const details: string[] = [`Stage: ${stageLabel}`, `Platform: ${platformLabel}`];
  if (hackathon.links.portal) details.push(`Portal: ${hackathon.links.portal}`);
  if (hackathon.links.github) details.push(`GitHub: ${hackathon.links.github}`);
  if (hackathon.notes) details.push(`Notes: ${hackathon.notes}`);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates,
    details: details.join("\n"),
  });
  if (hackathon.location) {
    params.set("location", hackathon.location);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
