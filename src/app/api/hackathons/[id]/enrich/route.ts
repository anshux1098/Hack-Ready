import { NextResponse } from "next/server";
import {
  addMilestone,
  deleteMilestone,
  getHackathonById,
  updateHackathon,
} from "@/lib/db";
import { enrichFromUrlOrText } from "@/lib/enricher";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const hackathon = getHackathonById(id);
    if (!hackathon) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      url?: string;
      rawText?: string;
    };

    const targetUrl =
      typeof body.url === "string" && body.url.trim()
        ? body.url.trim()
        : !body.rawText && hackathon.links.portal
          ? hackathon.links.portal
          : undefined;

    const rawText =
      typeof body.rawText === "string" ? body.rawText.trim() : undefined;

    if (!targetUrl && !rawText) {
      return NextResponse.json(
        {
          error:
            "Provide a hackathon URL or paste the hackathon details text to enrich.",
        },
        { status: 400 }
      );
    }

    const result = await enrichFromUrlOrText({
      url: targetUrl,
      rawText,
      hackathonTitle: hackathon.title,
    });

    const hasUsefulBrief =
      Boolean(result.brief.overview) ||
      result.brief.topics.length > 0 ||
      result.brief.tracks.length > 0 ||
      result.brief.judging_criteria.length > 0 ||
      result.brief.rules.length > 0 ||
      result.brief.submission_requirements.length > 0 ||
      result.brief.prize_breakdown.length > 0;

    let updated = hackathon;
    let milestonesImported = 0;

    if (
      Array.isArray(result.structuredMilestones) &&
      result.structuredMilestones.length > 0
    ) {
      // Replace generic TBD placeholders with real discovered platform rounds
      for (const existingMs of hackathon.milestones) {
        if (existingMs.is_tbd) {
          deleteMilestone(existingMs.id);
        }
      }
      const existingTitles = new Set(
        hackathon.milestones
          .filter((m) => !m.is_tbd)
          .map((m) => m.title.toLowerCase().trim())
      );
      for (const dm of result.structuredMilestones) {
        const key = dm.title.toLowerCase().trim();
        if (existingTitles.has(key)) continue;
        // Skip duplicate registration close if a registration/team_lock milestone already matches the same day
        const dmDay = dm.due_at_utc.slice(0, 10);
        const sameDayExists = hackathon.milestones.some(
          (m) =>
            !m.is_tbd &&
            m.due_at_utc &&
            m.due_at_utc.slice(0, 10) === dmDay &&
            (m.stage_type === dm.stage_type ||
              (m.stage_type === "team_lock" && dm.stage_type === "registration"))
        );
        if (sameDayExists) continue;
        addMilestone(id, dm);
        existingTitles.add(key);
        milestonesImported++;
      }
    }

    if (hasUsefulBrief) {
      const saved = updateHackathon(id, {
        brief: result.brief,
        prize_pool:
          result.discoveredPrizePool ||
          hackathon.prize_pool ||
          undefined,
      });
      if (saved) updated = saved;
    } else if (milestonesImported > 0) {
      const refreshed = getHackathonById(id);
      if (refreshed) updated = refreshed;
    }

    return NextResponse.json({
      hackathon: updated,
      brief: hasUsefulBrief ? result.brief : updated.brief,
      discoveredMilestones: result.discoveredMilestones,
      milestonesImported,
      platformAdapter: result.platformAdapter ?? null,
      ...(result.warning ? { warning: result.warning } : {}),
      ...(result.fetchError ? { fetchError: result.fetchError } : {}),
    });
  } catch (err) {
    console.error("POST /api/hackathons/[id]/enrich error:", err);
    return NextResponse.json(
      { error: "Failed to enrich hackathon brief" },
      { status: 500 }
    );
  }
}
