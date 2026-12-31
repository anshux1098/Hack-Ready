import { describe, expect, it } from "vitest";
import { buildGentleNudges, detectConflicts } from "../nudges";
import type { HackathonWithDetails } from "../types";

function makeHackathon(
  id: string,
  title: string,
  dueIso: string,
  status: HackathonWithDetails["status"] = "registered"
): HackathonWithDetails {
  const now = "2026-12-23T12:00:00.000Z";
  return {
    id,
    title,
    platform: "unstop",
    mode: "online",
    location: null,
    status,
    priority: "medium",
    team_name: null,
    team_members: [],
    links: {},
    notes: "",
    prize_pool: null,
    pitch_tagline: "",
    tech_stack: [],
    brief: null,
    selected_track_id: null,
    auto_imported: false,
    needs_review: false,
    created_at: now,
    updated_at: now,
    milestones: [
      {
        id: `m-${id}`,
        hackathon_id: id,
        title: "Submission",
        stage_type: "submission",
        due_at_utc: dueIso,
        original_timezone: "Asia/Kolkata",
        is_date_only: false,
        is_tbd: false,
        status: "pending",
        google_event_id: null,
        ics_sequence: 0,
        source_email_id: null,
        created_at: now,
        updated_at: now,
      },
    ],
    checklist: [{ id: `c-${id}`, hackathon_id: id, label: "Deck", is_done: false, sort_order: 0 }],
    source_emails: [],
  };
}

describe("nudges & conflict detection", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");

  it("detects overlap when two different hackathons are within 24h", () => {
    const h1 = makeHackathon("1", "Unstop AI", "2026-12-24T12:00:00.000Z");
    const h2 = makeHackathon("2", "HackerRank Sprint", "2026-12-24T22:00:00.000Z");

    const conflicts = detectConflicts([h1, h2], now);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].summary).toContain("Unstop AI");
    expect(conflicts[0].summary).toContain("HackerRank Sprint");

    const nudges = buildGentleNudges([h1, h2], now);
    expect(nudges.some((n) => n.kind === "overlap")).toBe(true);
  });

  it("ignores eliminated and withdrawn hackathons", () => {
    const h1 = makeHackathon("1", "Unstop AI", "2026-12-24T12:00:00.000Z");
    const h2 = makeHackathon(
      "2",
      "Eliminated Hack",
      "2026-12-24T15:00:00.000Z",
      "eliminated"
    );

    const conflicts = detectConflicts([h1, h2], now);
    expect(conflicts).toHaveLength(0);
  });

  it("returns a calm nudge when no deadlines are within 48h", () => {
    const h1 = makeHackathon("1", "Future Hack", "2026-12-30T12:00:00.000Z");
    const nudges = buildGentleNudges([h1], now);
    expect(nudges).toHaveLength(1);
    expect(nudges[0].kind).toBe("calm");
  });
});
