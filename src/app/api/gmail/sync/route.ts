import { NextResponse } from "next/server";
import {
  getAppSettings,
  getOAuthTokens,
  listPendingUpdates,
} from "@/lib/db";
import {
  isGeminiConfigured,
  isGoogleOAuthConfigured,
  syncGmailHackathons,
} from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = getAppSettings();
    const tokens = getOAuthTokens();
    return NextResponse.json({
      configured: isGoogleOAuthConfigured(),
      connected: Boolean(tokens?.access_token),
      geminiConfigured: isGeminiConfigured(),
      pendingUpdates: listPendingUpdates("pending"),
      lastSyncAt: settings.last_gmail_sync_at,
    });
  } catch (err) {
    console.error("GET /api/gmail/sync error:", err);
    return NextResponse.json(
      { error: "Failed to load Gmail sync status" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    if (!isGoogleOAuthConfigured()) {
      return NextResponse.json(
        {
          error:
            "Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local.",
        },
        { status: 400 }
      );
    }

    const tokens = getOAuthTokens();
    if (!tokens?.access_token) {
      return NextResponse.json(
        { error: "Connect your Google account first to sync Gmail." },
        { status: 401 }
      );
    }

    const result = await syncGmailHackathons();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("POST /api/gmail/sync error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to sync Gmail";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
