import { NextResponse } from "next/server";
import { clearOAuthTokens } from "@/lib/db";
import {
  buildGoogleAuthUrl,
  getGoogleRedirectUri,
  isGoogleOAuthConfigured,
} from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.",
      },
      { status: 400 }
    );
  }

  const redirectUri = getGoogleRedirectUri(req.url);
  const authUrl = buildGoogleAuthUrl(redirectUri);
  return NextResponse.redirect(authUrl);
}

export async function DELETE() {
  try {
    clearOAuthTokens();
    return NextResponse.json({ ok: true, connected: false });
  } catch (err) {
    console.error("DELETE /api/auth/google error:", err);
    return NextResponse.json(
      { error: "Failed to disconnect Google account" },
      { status: 500 }
    );
  }
}
