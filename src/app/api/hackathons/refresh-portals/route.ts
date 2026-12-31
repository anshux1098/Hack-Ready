import { NextResponse } from "next/server";
import {
  addMilestone,
  listHackathons,
  updateMilestone,
} from "@/lib/db";
import { fetchViaPlatformAdapter } from "@/lib/platformAdapters";
import { ACTIVE_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

export interface PortalRefreshChange {
  hackathonId: string;
  hackathonTitle: string;
  milestoneTitle: string;
  kind: "extended" | "moved" | "added";
  oldDueUtc?: string | null;
  newDueUtc: string;
}

export async function POST() {
  try {
    const active = listHackathons().filter(
      (h) => ACTIVE_STATUSES.includes(h.status) && Boolean(h.links.portal)
    );

    const changes: PortalRefreshChange[] = [];
    let checked = 0;

    for (const h of active) {
      const portalUrl = h.links.portal!;
      const live = await fetchViaPlatformAdapter(portalUrl).catch(() => null);
      if (!live || live.milestones.length === 0) continue;
      checked++;

      for (const liveMs of live.milestones) {
        const liveKey = liveMs.title.toLowerCase().trim();
        const liveTime = new Date(liveMs.due_at_utc).getTime();

        const match = h.milestones.find(
          (m) =>
            m.title.toLowerCase().trim() === liveKey ||
            (m.stage_type === liveMs.stage_type &&
              m.stage_type !== "submission" &&
              m.stage_type !== "other" &&
              m.title.toLowerCase().includes(liveKey.slice(0, 10)))
        );

        if (match) {
          if (!match.due_at_utc || match.is_tbd) {
            updateMilestone(match.id, {
              due_at_utc: liveMs.due_at_utc,
              is_tbd: false,
            });
            changes.push({
              hackathonId: h.id,
              hackathonTitle: h.title,
              milestoneTitle: match.title,
              kind: "moved",
              oldDueUtc: null,
              newDueUtc: liveMs.due_at_utc,
            });
            continue;
          }

          const oldTime = new Date(match.due_at_utc).getTime();
          const diffMin = Math.abs(liveTime - oldTime) / 60000;
          if (diffMin >= 15) {
            updateMilestone(match.id, { due_at_utc: liveMs.due_at_utc });
            changes.push({
              hackathonId: h.id,
              hackathonTitle: h.title,
              milestoneTitle: match.title,
              kind: liveTime > oldTime ? "extended" : "moved",
              oldDueUtc: match.due_at_utc,
              newDueUtc: liveMs.due_at_utc,
            });
          }
        } else {
          // Avoid duplicating registration close if team_lock already sits on the same day
          const liveDay = liveMs.due_at_utc.slice(0, 10);
          const sameDaySimilar = h.milestones.some(
            (m) =>
              !m.is_tbd &&
              m.due_at_utc &&
              m.due_at_utc.slice(0, 10) === liveDay &&
              (m.stage_type === liveMs.stage_type ||
                (m.stage_type === "team_lock" && liveMs.stage_type === "registration"))
          );
          if (sameDaySimilar) continue;

          addMilestone(h.id, liveMs);
          changes.push({
            hackathonId: h.id,
            hackathonTitle: h.title,
            milestoneTitle: liveMs.title,
            kind: "added",
            newDueUtc: liveMs.due_at_utc,
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      checked,
      totalActiveWithLinks: active.length,
      changes,
    });
  } catch (err) {
    console.error("POST /api/hackathons/refresh-portals error:", err);
    return NextResponse.json(
      { error: "Failed to refresh portals" },
      { status: 500 }
    );
  }
}
