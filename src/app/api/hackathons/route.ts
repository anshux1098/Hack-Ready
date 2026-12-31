import os from "node:os";
import { NextResponse } from "next/server";
import {
  createHackathon,
  getAppSettings,
  listHackathons,
  type CreateHackathonInput,
} from "@/lib/db";

export const dynamic = "force-dynamic";

function getLanUrls(port = 3000): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

export async function GET() {
  try {
    const hackathons = listHackathons();
    const settings = getAppSettings();
    const lanUrls = getLanUrls();
    return NextResponse.json({ hackathons, settings, lanUrls });
  } catch (err) {
    console.error("GET /api/hackathons error:", err);
    return NextResponse.json(
      { error: "Failed to load hackathons" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<CreateHackathonInput>;
    if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Hackathon title is required" },
        { status: 400 }
      );
    }

    const created = createHackathon({
      title: body.title,
      platform: body.platform,
      mode: body.mode,
      location: body.location,
      status: body.status,
      priority: body.priority,
      team_name: body.team_name,
      team_members: body.team_members,
      links: body.links,
      notes: body.notes,
      prize_pool: body.prize_pool,
      pitch_tagline: body.pitch_tagline,
      tech_stack: body.tech_stack,
      milestones: body.milestones,
      checklist: body.checklist,
    });

    return NextResponse.json({ hackathon: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/hackathons error:", err);
    return NextResponse.json(
      { error: "Failed to create hackathon" },
      { status: 500 }
    );
  }
}
