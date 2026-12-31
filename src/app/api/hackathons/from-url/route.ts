import { NextResponse } from "next/server";
import { createHackathon, getHackathonById, updateHackathon } from "@/lib/db";
import { enrichFromUrlOrText } from "@/lib/enricher";
import { fetchViaPlatformAdapter } from "@/lib/platformAdapters";
import type { Platform } from "@/lib/types";

export const dynamic = "force-dynamic";

function detectPlatformFromUrl(url: string): Platform {
  const lower = url.toLowerCase();
  if (lower.includes("unstop.com")) return "unstop";
  if (lower.includes("sarvam.ai")) return "sarvam";
  if (lower.includes("hackerrank.com")) return "hackerrank";
  if (lower.includes("devfolio.co")) return "devfolio";
  if (lower.includes("devpost.com")) return "devpost";
  if (lower.includes("hackerearth.com")) return "hackerearth";
  if (lower.includes("mlh.io")) return "mlh";
  if (lower.includes("luma.com") || lower.includes("lu.ma")) return "luma";
  return "other";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { url?: string };
    const url = typeof body.url === "string" ? body.url.trim() : "";

    if (!url || !/^https?:\/\//i.test(url)) {
      return NextResponse.json(
        { error: "Paste a valid http(s) hackathon URL." },
        { status: 400 }
      );
    }

    const adapter = await fetchViaPlatformAdapter(url).catch(() => null);
    const enriched = await enrichFromUrlOrText({
      url,
      hackathonTitle: adapter?.title,
    });

    const platform =
      adapter?.platform === "unstop"
        ? "unstop"
        : adapter?.platform === "devfolio"
          ? "devfolio"
          : adapter?.platform === "devpost"
            ? "devpost"
            : adapter?.platform === "luma"
              ? "luma"
              : detectPlatformFromUrl(url);

    const fallbackTitle = (() => {
      try {
        const u = new URL(url);
        const seg = u.pathname.split("/").filter(Boolean).pop() || u.hostname;
        return seg.replace(/[-_]+/g, " ").slice(0, 60);
      } catch {
        return "New Hackathon";
      }
    })();

    const title = (adapter?.title || fallbackTitle).trim();
    const milestones =
      (adapter?.milestones && adapter.milestones.length > 0
        ? adapter.milestones
        : enriched.structuredMilestones) ?? [];

    const created = createHackathon({
      title,
      platform,
      mode: "online",
      status: "registered",
      priority: "medium",
      prize_pool: adapter?.prizePool || enriched.discoveredPrizePool || null,
      links: { portal: url },
      milestones: milestones.map((m) => ({
        title: m.title,
        stage_type: m.stage_type,
        due_at_utc: m.due_at_utc,
        original_timezone: m.original_timezone,
        is_date_only: m.is_date_only,
        is_tbd: m.is_tbd,
      })),
    });

    const hasBrief =
      Boolean(enriched.brief.overview) ||
      enriched.brief.tracks.length > 0 ||
      enriched.brief.prize_breakdown.length > 0 ||
      enriched.brief.submission_requirements.length > 0;

    if (hasBrief) {
      updateHackathon(created.id, { brief: enriched.brief });
    }

    return NextResponse.json(
      {
        hackathon: getHackathonById(created.id) ?? created,
        platformAdapter: adapter?.platform ?? null,
        milestonesImported: milestones.length,
        warning: enriched.warning,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/hackathons/from-url error:", err);
    return NextResponse.json(
      { error: "Failed to import hackathon from URL" },
      { status: 500 }
    );
  }
}
