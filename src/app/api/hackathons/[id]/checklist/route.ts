import { NextResponse } from "next/server";
import { addChecklistItem } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    if (!body.label || typeof body.label !== "string" || !body.label.trim()) {
      return NextResponse.json(
        { error: "Checklist label is required" },
        { status: 400 }
      );
    }

    const item = addChecklistItem(id, body.label);
    if (!item) {
      return NextResponse.json(
        { error: "Hackathon not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/hackathons/[id]/checklist error:", err);
    return NextResponse.json(
      { error: "Failed to add checklist item" },
      { status: 500 }
    );
  }
}
