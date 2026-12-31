import { NextResponse } from "next/server";
import { addMilestone } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Milestone title is required" },
        { status: 400 }
      );
    }

    const milestone = addMilestone(id, body);
    if (!milestone) {
      return NextResponse.json(
        { error: "Hackathon not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ milestone }, { status: 201 });
  } catch (err) {
    console.error("POST /api/hackathons/[id]/milestones error:", err);
    return NextResponse.json(
      { error: "Failed to add milestone" },
      { status: 500 }
    );
  }
}
