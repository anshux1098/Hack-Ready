import { describe, expect, it } from "vitest";
import { generateIcsCalendar } from "../ics";
import type { HackathonWithDetails } from "../types";

describe("RFC 5545 .ics export", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");

  const sample: HackathonWithDetails = {
    id: "h-1",
    title: "Unstop AI Hack",
    platform: "unstop",
    mode: "online",
    location: null,
    status: "registered",
    priority: "high",
    team_name: "ByteCraft",
    team_members: [],
    links: { portal: "https://unstop.com" },
    notes: "Bring slides",
    prize_pool: null,
    pitch_tagline: "",
    tech_stack: [],
    brief: null,
    selected_track_id: null,
    auto_imported: false,
    needs_review: false,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    milestones: [
      {
        id: "m-timed",
        hackathon_id: "h-1",
        title: "Prototype Freeze",
        stage_type: "prototype",
        due_at_utc: "2026-12-25T18:30:00.000Z",
        original_timezone: "Asia/Kolkata",
        is_date_only: false,
        is_tbd: false,
        status: "pending",
        google_event_id: null,
        ics_sequence: 2,
        source_email_id: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: "m-dateonly",
        hackathon_id: "h-1",
        title: "Pitch Day",
        stage_type: "pitch",
        due_at_utc: "2026-12-28T00:00:00.000Z",
        original_timezone: "Asia/Kolkata",
        is_date_only: true,
        is_tbd: false,
        status: "pending",
        google_event_id: null,
        ics_sequence: 0,
        source_email_id: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: "m-tbd",
        hackathon_id: "h-1",
        title: "TBD Round",
        stage_type: "other",
        due_at_utc: null,
        original_timezone: "Asia/Kolkata",
        is_date_only: false,
        is_tbd: true,
        status: "pending",
        google_event_id: null,
        ics_sequence: 0,
        source_email_id: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ],
    checklist: [],
    source_emails: [],
  };

  it("emits deterministic UIDs, SEQUENCE, VALARMs, and skips TBD milestones", () => {
    const ics = generateIcsCalendar([sample], {
      reminderHours: [24, 3],
      now,
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:milestone-m-timed@hackathon-tracker.local");
    expect(ics).toContain("SEQUENCE:2");
    expect(ics).toContain("DTSTART:20261225T180000Z");
    expect(ics).toContain("DTEND:20261225T183000Z");
    expect(ics).toContain("TRIGGER:-PT24H");
    expect(ics).toContain("TRIGGER:-PT3H");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261228");
    expect(ics).not.toContain("m-tbd");
  });

  it("excludes eliminated hackathons by default", () => {
    const eliminated: HackathonWithDetails = {
      ...sample,
      status: "eliminated",
    };
    const ics = generateIcsCalendar([eliminated], { now });
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});
