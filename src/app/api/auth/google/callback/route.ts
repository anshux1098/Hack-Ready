import { NextResponse } from "next/server";
import {
  exchangeCodeForTokens,
  getGoogleRedirectUri,
  isGoogleOAuthConfigured,
} from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code || !isGoogleOAuthConfigured()) {
    const redirectTarget = new URL("/?google=error", url.origin);
    return NextResponse.redirect(redirectTarget);
  }

  try {
    const redirectUri = getGoogleRedirectUri(req.url);
    await exchangeCodeForTokens(code, redirectUri);
    const redirectTarget = new URL("/?google=connected", url.origin);
    return NextResponse.redirect(redirectTarget);
  } catch (err) {
    console.error("GET /api/auth/google/callback error:", err);
    const redirectTarget = new URL("/?google=error", url.origin);
    return NextResponse.redirect(redirectTarget);
  }
}
