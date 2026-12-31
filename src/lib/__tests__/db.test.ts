import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addChecklistItem,
  addMilestone,
  clearAllHackathons,
  clearOAuthTokens,
  createHackathon,
  createPendingUpdate,
  deleteHackathon,
  getAppSettings,
  getHackathonById,
  getOAuthTokens,
  isEmailProcessed,
  listHackathons,
  listPendingUpdates,
  recordProcessedEmail,
  resetDbForTests,
  resolvePendingUpdate,
  saveOAuthTokens,
  updateAppSettings,
  updateChecklistItem,
  updateHackathon,
  updateMilestone,
} from "../db";

describe("SQLite persistence layer", () => {
  beforeEach(() => {
    process.env.HACKATHON_DB_PATH = ":memory:";
    process.env.DISABLE_DEMO_SEED = "1";
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it("creates, updates, increments ics_sequence on reschedule, and deletes hackathons", () => {
    const created = createHackathon({
      title: "HackerRank Winter Sprint",
      platform: "hackerrank",
      priority: "high",
      milestones: [
        {
          title: "Round 1",
          stage_type: "coding_round",
          due_at_utc: "2026-12-26T10:00:00.000Z",
        },
      ],
    });

    expect(created.title).toBe("HackerRank Winter Sprint");
    expect(created.milestones).toHaveLength(1);
    expect(created.checklist.length).toBeGreaterThan(0);

    const ms = created.milestones[0];
    expect(ms.ics_sequence).toBe(0);

    // Reschedule increments ics_sequence
    const moved = updateMilestone(ms.id, {
      due_at_utc: "2026-12-27T10:00:00.000Z",
    });
    expect(moved?.ics_sequence).toBe(1);

    // Adding a second milestone & toggling checklist
    const extra = addMilestone(created.id, {
      title: "Finals",
      is_tbd: true,
    });
    expect(extra?.is_tbd).toBe(true);

    const task = addChecklistItem(created.id, "Test custom task");
    expect(task?.is_done).toBe(false);
    const doneTask = updateChecklistItem(task!.id, { is_done: true });
    expect(doneTask?.is_done).toBe(true);

    expect(listHackathons()).toHaveLength(1);
    expect(deleteHackathon(created.id)).toBe(true);
    expect(getHackathonById(created.id)).toBeNull();
  });

  it("persists and updates prize_pool, pitch_tagline, and tech_stack", () => {
    const created = createHackathon({
      title: "Unstop AI Buildathon",
      platform: "unstop",
      prize_pool: "₹2,00,000",
      pitch_tagline: "Real-time multimodal study copilot",
      tech_stack: ["Next.js", "TypeScript", "SQLite"],
    });

    expect(created.prize_pool).toBe("₹2,00,000");
    expect(created.pitch_tagline).toBe("Real-time multimodal study copilot");
    expect(created.tech_stack).toEqual(["Next.js", "TypeScript", "SQLite"]);

    const fetched = getHackathonById(created.id);
    expect(fetched?.prize_pool).toBe("₹2,00,000");
    expect(fetched?.pitch_tagline).toBe("Real-time multimodal study copilot");
    expect(fetched?.tech_stack).toEqual(["Next.js", "TypeScript", "SQLite"]);

    const updated = updateHackathon(created.id, {
      prize_pool: "₹2,50,000 + Swag",
      pitch_tagline: "Live whiteboard OCR study copilot",
      tech_stack: ["Next.js", "Python", "Gemini"],
    });

    expect(updated?.prize_pool).toBe("₹2,50,000 + Swag");
    expect(updated?.pitch_tagline).toBe("Live whiteboard OCR study copilot");
    expect(updated?.tech_stack).toEqual(["Next.js", "Python", "Gemini"]);

    const listed = listHackathons();
    expect(listed).toHaveLength(1);
    expect(listed[0].prize_pool).toBe("₹2,50,000 + Swag");
    expect(listed[0].tech_stack).toEqual(["Next.js", "Python", "Gemini"]);
  });

  it("persists profile_vault settings and preserves unrelated app settings", () => {
    const initial = getAppSettings();
    expect(initial.profile_vault.full_name).toBe("");
    expect(initial.profile_vault.saved_teammates).toEqual([]);

    const saved = updateAppSettings({
      gmail_import_mode: "review_only",
      profile_vault: {
        full_name: "Aarav Sharma",
        email: "aarav@example.com",
        college: "IIT Delhi",
        github: "https://github.com/aarav",
        linkedin: "https://linkedin.com/in/aarav",
        portfolio: "https://aarav.dev",
        resume_url: "https://aarav.dev/resume.pdf",
        bio: "Full-stack & AI builder",
        saved_teammates: [
          { name: "Rohan", role: "Backend", contact: "rohan@example.com" },
          { name: "Ananya", role: "Design" },
        ],
      },
    });

    expect(saved.gmail_import_mode).toBe("review_only");
    expect(saved.profile_vault.full_name).toBe("Aarav Sharma");
    expect(saved.profile_vault.college).toBe("IIT Delhi");
    expect(saved.profile_vault.saved_teammates).toHaveLength(2);
    expect(saved.profile_vault.saved_teammates[0]).toEqual({
      name: "Rohan",
      role: "Backend",
      contact: "rohan@example.com",
    });

    // Updating another setting must preserve profile_vault
    const reloaded = updateAppSettings({ default_reminders_hours: [24, 6] });
    expect(reloaded.default_reminders_hours).toEqual([24, 6]);
    expect(reloaded.gmail_import_mode).toBe("review_only");
    expect(reloaded.profile_vault.full_name).toBe("Aarav Sharma");
    expect(reloaded.profile_vault.saved_teammates).toHaveLength(2);
  });

  it("persists MissionBrief, selected_track_id, source_emails, pending_updates, OAuth tokens, and clearAllHackathons", () => {
    const created = createHackathon({
      title: "Sarvam Voice Buildathon",
      platform: "sarvam",
      brief: {
        overview: "Build voice-first Indian language AI agents.",
        topics: ["Voice AI", "Indic NLP"],
        tracks: [
          {
            id: "track-1",
            title: "Voice Support Agent",
            problem_statement: "Handle multilingual customer calls under 600ms.",
            prize: "₹1,00,000",
          },
        ],
        judging_criteria: ["Latency", "Accuracy"],
        rules: ["Team size 1-4"],
        submission_requirements: ["GitHub repo", "3-min demo video"],
        prize_breakdown: ["1st: ₹1,00,000"],
        enrichment_source: "offline",
      },
      selected_track_id: "track-1",
    });

    expect(created.brief?.tracks).toHaveLength(1);
    expect(created.selected_track_id).toBe("track-1");

    recordProcessedEmail({
      gmail_message_id: "msg-101",
      thread_id: "thr-101",
      subject: "Welcome to Sarvam Voice Buildathon",
      sender: "events@sarvam.ai",
      classification: "new_registration",
      confidence: 0.95,
      linked_hackathon_id: created.id,
    });
    expect(isEmailProcessed("msg-101")).toBe(true);
    expect(isEmailProcessed("msg-999")).toBe(false);

    const fetched = getHackathonById(created.id);
    expect(fetched?.source_emails).toHaveLength(1);
    expect(fetched?.source_emails[0].gmail_link).toBe(
      "https://mail.google.com/mail/u/0/#inbox/thr-101"
    );

    // Pending update approval creates a new hackathon
    const pending = createPendingUpdate({
      gmail_message_id: "msg-202",
      email_subject: "Unstop Cloud Hack",
      email_snippet: "Registered!",
      update_type: "new_hackathon",
      proposed_payload: {
        title: "Unstop Cloud Hack",
        platform: "unstop",
        prize_pool: "₹50,000",
      },
      confidence: 0.72,
    });
    expect(listPendingUpdates("pending")).toHaveLength(1);

    const resolved = resolvePendingUpdate(pending.id, "approve");
    expect(resolved?.pending.state).toBe("approved");
    expect(resolved?.hackathon?.title).toBe("Unstop Cloud Hack");
    expect(listPendingUpdates("pending")).toHaveLength(0);

    // OAuth tokens round-trip
    saveOAuthTokens({
      access_token: "tok-abc",
      refresh_token: "ref-xyz",
      expiry_date: Date.now() + 3600_000,
    });
    expect(getOAuthTokens()?.access_token).toBe("tok-abc");
    clearOAuthTokens();
    expect(getOAuthTokens()).toBeNull();

    // Clear all hackathons
    expect(clearAllHackathons()).toBe(2);
    expect(listHackathons()).toHaveLength(0);
  });
});
