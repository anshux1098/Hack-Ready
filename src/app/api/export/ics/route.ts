import { NextResponse } from "next/server";
import { getAppSettings, getHackathonById, listHackathons } from "@/lib/db";
import { generateIcsCalendar } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const hackathonId = url.searchParams.get("hackathonId");
    const settings = getAppSettings();

    let hackathons = [];
    let filename = "hackathons-schedule.ics";

    if (hackathonId) {
      const one = getHackathonById(hackathonId);
      if (!one) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      hackathons = [one];
      const slug = one.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      filename = `${slug || "hackathon"}.ics`;
    } else {
      hackathons = listHackathons();
    }

    const icsContent = generateIcsCalendar(hackathons, {
      reminderHours: settings.default_reminders_hours,
      includeArchived: Boolean(hackathonId),
    });

    return new NextResponse(icsContent, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/export/ics error:", err);
    return NextResponse.json(
      { error: "Failed to export .ics calendar" },
      { status: 500 }
    );
  }
}
