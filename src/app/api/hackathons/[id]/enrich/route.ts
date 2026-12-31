import { NextResponse } from "next/server";
import { getHackathonById, updateHackathon } from "@/lib/db";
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
    if (hasUsefulBrief) {
      const saved = updateHackathon(id, {
        brief: result.brief,
        prize_pool:
          !hackathon.prize_pool && result.discoveredPrizePool
            ? result.discoveredPrizePool
            : undefined,
      });
      if (saved) updated = saved;
    }

    return NextResponse.json({
      hackathon: updated,
      brief: hasUsefulBrief ? result.brief : updated.brief,
      discoveredMilestones: result.discoveredMilestones,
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
