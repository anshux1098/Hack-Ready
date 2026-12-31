import { NextResponse } from "next/server";
import { resolvePendingUpdate } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    if (body.action !== "approve" && body.action !== "dismiss") {
      return NextResponse.json(
        { error: "action must be 'approve' or 'dismiss'" },
        { status: 400 }
      );
    }

    const result = resolvePendingUpdate(id, body.action);
    if (!result) {
      return NextResponse.json(
        { error: "Pending update not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      pending: result.pending,
      hackathon: result.hackathon,
    });
  } catch (err) {
    console.error("POST /api/gmail/pending/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to resolve pending update" },
      { status: 500 }
    );
  }
}
