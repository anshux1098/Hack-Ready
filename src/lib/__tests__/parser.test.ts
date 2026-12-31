import { describe, expect, it } from "vitest";
import { parseAnnouncementText } from "../parser";
import {
  buildGentleNudges,
  detectConflicts,
  formatFriendlyDuration,
  getActiveUpcomingMilestones,
} from "../nudges";
import type { HackathonWithDetails } from "../types";

describe("parseAnnouncementText", () => {
  const refDate = new Date(2026, 11, 23, 10, 0, 0); // 2026-12-23 10:00 local

  it("parses a messy Unstop email with Indian dates, INR prize, multiple rounds, and duplicate URLs", () => {
    const raw = `
      From: notifications@unstop.com
      Subject: Fwd: Re: Registration Confirmed for **National AI Buildathon 2026**
      Hi there,
      Thanks for registering! Total prize pool: ₹2,00,000 + goodies.
      Portal: https://unstop.com/hackathons/national-ai-buildathon-2026-12-28
      Portal again: https://unstop.com/hackathons/national-ai-buildathon-2026-12-28/
      Starter repo: https://github.com/ai-build/starter
      Mirror repo: https://github.com/ai-build/starter
      Join Discord: https://discord.gg/aibuild
      PPT Template: https://figma.com/file/abc123
      Round 1 (Idea & PPT): 28/12/2026 11:59 PM IST
      Round 2 (Working Prototype): 2nd Jan 6:00 PM
      Grand Finale Pitch: Dec 29
    `;

    const parsed = parseAnnouncementText(raw, refDate);
    expect(parsed.title).toBe("National AI Buildathon 2026");
    expect(parsed.platform).toBe("unstop");
    expect(parsed.mode).toBe("online");
    expect(parsed.prize_pool).toBe("₹2,00,000");

    expect(parsed.links.portal).toBe(
      "https://unstop.com/hackathons/national-ai-buildathon-2026-12-28"
    );
    expect(parsed.links.github).toBe("https://github.com/ai-build/starter");
    expect(parsed.links.community).toBe("https://discord.gg/aibuild");
    expect(parsed.links.deck).toBe("https://figma.com/file/abc123");

    // URL date (2026-12-28 in slug) must NOT create a bogus milestone
    expect(parsed.milestones).toHaveLength(3);

    expect(parsed.milestones[0]).toMatchObject({
      stage_type: "idea_ppt",
      dueLocal: "2026-12-28T23:59",
      is_date_only: false,
    });
    // "2nd Jan" from Dec 23, 2026 rolls over to 2027-01-02
    expect(parsed.milestones[1]).toMatchObject({
      stage_type: "prototype",
      dueLocal: "2027-01-02T18:00",
      is_date_only: false,
    });
    // "Dec 29" without time is date-only defaulting to 23:59
    expect(parsed.milestones[2]).toMatchObject({
      stage_type: "pitch",
      dueLocal: "2026-12-29T23:59",
      is_date_only: true,
    });
  });

  it("parses HackerRank contest invites with coding_round stage and USD prize pool", () => {
    const raw = `
      Subject: Invitation: HackerRank Winter CodeSprint
      Dear coder,
      Compete for $10,000 in prizes!
      Round 1: Online Coding Test on 28th Dec 11:59 PM IST
      Contest link: https://www.hackerrank.com/contests/winter-sprint
    `;

    const parsed = parseAnnouncementText(raw, refDate);
    expect(parsed.title).toBe("HackerRank Winter CodeSprint");
    expect(parsed.platform).toBe("hackerrank");
    expect(parsed.prize_pool).toBe("$10,000");
    expect(parsed.links.portal).toBe(
      "https://www.hackerrank.com/contests/winter-sprint"
    );
    expect(parsed.milestones).toHaveLength(1);
    expect(parsed.milestones[0]).toMatchObject({
      stage_type: "coding_round",
      dueLocal: "2026-12-28T23:59",
      is_date_only: false,
    });
  });

  it("parses WhatsApp/Discord messages with relative dates, inline rounds, and venue", () => {
    const raw = `
      Campus FinTech Sprint (Hybrid)
      Venue: Innovation Center, Block B
      Prize pool: ₹1.5 Lakhs
      Registration closes tomorrow 6pm
      Round 1 (PPT): 28/12/2026 10:30 p.m. | Round 2 (Prototype): 03-01-2027 18:00
      WhatsApp group: https://chat.whatsapp.com/AbCdEf123
      Form: https://forms.gle/xyz987
    `;

    const parsed = parseAnnouncementText(raw, refDate);
    expect(parsed.title).toBe("Campus FinTech Sprint (Hybrid)");
    expect(parsed.platform).toBe("college");
    expect(parsed.mode).toBe("hybrid");
    expect(parsed.location).toBe("Innovation Center, Block B");
    expect(parsed.prize_pool).toBe("₹1.5 Lakhs");
    expect(parsed.links.community).toBe("https://chat.whatsapp.com/AbCdEf123");
    expect(parsed.links.portal).toBe("https://forms.gle/xyz987");

    expect(parsed.milestones).toHaveLength(3);
    expect(parsed.milestones[0]).toMatchObject({
      stage_type: "registration",
      dueLocal: "2026-12-24T18:00",
      is_date_only: false,
    });
    expect(parsed.milestones[1]).toMatchObject({
      stage_type: "idea_ppt",
      dueLocal: "2026-12-28T22:30",
      is_date_only: false,
    });
    expect(parsed.milestones[2]).toMatchObject({
      stage_type: "prototype",
      dueLocal: "2027-01-03T18:00",
      is_date_only: false,
    });
  });

  it("does not spill duplicate GitHub/Discord URLs into portal and prefers known portal domains", () => {
    const raw = `
      Devfolio BuildFest
      Sponsor: https://example-sponsor.io/promo
      Repo 1: https://github.com/team/repo-a
      Repo 2: https://github.com/team/repo-b
      Register here: https://devfolio.co/buildfest
      Demo guide: https://youtu.be/demo123
    `;

    const parsed = parseAnnouncementText(raw, refDate);
    expect(parsed.links.github).toBe("https://github.com/team/repo-a");
    expect(parsed.links.portal).toBe("https://devfolio.co/buildfest");
    expect(parsed.links.demo).toBe("https://youtu.be/demo123");
  });

  it("avoids false-positive prize matches from words ending in 'rs' and ignores invalid dates", () => {
    const raw = `
      Organizers 2026 Hackathon
      Hours 24 nonstop build!
      Invalid date: 31/02/2026
      Another bad date: 35 Dec 2026
      Valid submission: today 11:30 PM
    `;

    const parsed = parseAnnouncementText(raw, refDate);
    expect(parsed.prize_pool).toBe("");
    expect(parsed.milestones).toHaveLength(1);
    expect(parsed.milestones[0].dueLocal).toBe("2026-12-23T23:30");
  });

  it("supports suffixed currency prize pools like 50,000 INR and USD 5K", () => {
    const inr = parseAnnouncementText("Hack A\nWin 50,000 INR cash!", refDate);
    expect(inr.prize_pool).toBe("50,000 INR");

    const usd = parseAnnouncementText("Hack B\nPrizes worth USD 5K", refDate);
    expect(usd.prize_pool).toBe("USD 5K");
  });

  it("detects Sarvam AI platform from domain or keyword", () => {
    const parsed = parseAnnouncementText(
      "Sarvam AI Voice Hack 2026\nPortal: https://sarvam.ai/hackathon\nSubmission: 28/12/2026 11:59 PM",
      refDate
    );
    expect(parsed.platform).toBe("sarvam");
    expect(parsed.links.portal).toBe("https://sarvam.ai/hackathon");
  });
});

function makeHackathon(
  id: string,
  title: string,
  milestones: Array<{
    id?: string;
    title?: string;
    due_at_utc: string | null;
    is_tbd?: boolean;
    status?: HackathonWithDetails["milestones"][number]["status"];
  }>,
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
    milestones: milestones.map((m, idx) => ({
      id: m.id ?? `m-${id}-${idx}`,
      hackathon_id: id,
      title: m.title ?? "Submission",
      stage_type: "submission",
      due_at_utc: m.due_at_utc,
      original_timezone: "Asia/Kolkata",
      is_date_only: false,
      is_tbd: m.is_tbd ?? !m.due_at_utc,
      status: m.status ?? "pending",
      google_event_id: null,
      ics_sequence: 0,
      source_email_id: null,
      created_at: now,
      updated_at: now,
    })),
    checklist: [
      { id: `c-${id}`, hackathon_id: id, label: "Deck", is_done: false, sort_order: 0 },
    ],
    source_emails: [],
  };
}

describe("nudges multi-hackathon edge cases", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");

  it("handles empty state and all-archived hackathons cleanly", () => {
    expect(detectConflicts([], now)).toEqual([]);
    const emptyNudges = buildGentleNudges([], now);
    expect(emptyNudges).toHaveLength(1);
    expect(emptyNudges[0].kind).toBe("calm");
    expect(emptyNudges[0].title).toBe("Ready when you are");

    const withdrawn = makeHackathon(
      "w1",
      "Withdrawn Hack",
      [{ due_at_utc: "2026-12-24T12:00:00.000Z" }],
      "withdrawn"
    );
    const eliminated = makeHackathon(
      "e1",
      "Eliminated Hack",
      [{ due_at_utc: "2026-12-24T14:00:00.000Z" }],
      "eliminated"
    );
    expect(detectConflicts([withdrawn, eliminated], now)).toEqual([]);
    expect(buildGentleNudges([withdrawn, eliminated], now)[0].title).toBe(
      "Ready when you are"
    );
  });

  it("handles same-day 3-hackathon clash with proper phrasing and no non-conflicting leakage", () => {
    const h1 = makeHackathon("1", "Alpha Hack", [
      { id: "m1-early", due_at_utc: "2026-12-23T14:00:00.000Z" }, // 2h out (not within 24h of h2/h3? wait: 30h before h2)
      { id: "m1-clash", due_at_utc: "2026-12-24T20:00:00.000Z" }, // 32h out
    ]);
    const h2 = makeHackathon("2", "Beta Hack", [
      { id: "m2-clash", due_at_utc: "2026-12-24T20:00:00.000Z" }, // same exact time as m1-clash
    ]);
    const h3 = makeHackathon("3", "Gamma Hack", [
      { id: "m3-clash", due_at_utc: "2026-12-25T02:00:00.000Z" }, // 6h after m2-clash
    ]);

    const conflicts = detectConflicts([h1, h2, h3], now);
    expect(conflicts).toHaveLength(1);
    // m1-early (30h before m2-clash) must NOT be dragged into the conflict group
    expect(conflicts[0].items.map((i) => i.milestone.id)).toEqual([
      "m1-clash",
      "m2-clash",
      "m3-clash",
    ]);
    expect(conflicts[0].summary).toContain("Alpha Hack, Beta Hack, and Gamma Hack");

    const nudges = buildGentleNudges([h1, h2, h3], now);
    expect(nudges[0].kind).toBe("overlap");
    expect(nudges[0].title).toContain("3 hackathons");
  });

  it("surfaces a gentle overdue check-in instead of 'Smooth sailing' when milestones are past due", () => {
    const overdueHack = makeHackathon("o1", "Late Submission Hack", [
      { title: "PPT Upload", due_at_utc: "2026-12-23T09:00:00.000Z" }, // 3h overdue
    ]);

    const nudges = buildGentleNudges([overdueHack], now);
    expect(nudges).toHaveLength(1);
    expect(nudges[0].kind).toBe("readiness");
    expect(nudges[0].title).toContain("Past due (3h ago)");
    expect(nudges[0].hackathonId).toBe("o1");
  });

  it("ignores missed/done/skipped milestones and formats edge durations cleanly", () => {
    const h = makeHackathon("m1", "Done Hack", [
      { due_at_utc: "2026-12-23T08:00:00.000Z", status: "missed" },
      { due_at_utc: "2026-12-24T12:00:00.000Z", status: "done" },
    ]);
    expect(getActiveUpcomingMilestones([h], now)).toHaveLength(0);

    expect(formatFriendlyDuration(-0.25)).toBe("15m ago");
    expect(formatFriendlyDuration(-3)).toBe("3h ago");
    expect(formatFriendlyDuration(71.9)).toBe("3 days");
  });
});
