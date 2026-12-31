import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CURRENT_VERSION = "1.0.0";
const REPO = "anshux1098/Hack-Ready";

function normalizeVersion(tag: string): string {
  return tag.trim().replace(/^v/i, "");
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest).split(".").map((n) => parseInt(n, 10) || 0);
  const b = normalizeVersion(current).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export async function GET() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/tags?per_page=5`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Hack-Ready-Local-App",
      },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({
        current: CURRENT_VERSION,
        latest: null,
        updateAvailable: false,
        repoUrl: `https://github.com/${REPO}`,
        offline: true,
      });
    }

    const tags = (await res.json()) as Array<{ name?: string }>;
    const latestTag = tags.find((t) => typeof t.name === "string")?.name ?? null;
    const latest = latestTag ? normalizeVersion(latestTag) : null;
    const updateAvailable = latest ? isNewerVersion(latest, CURRENT_VERSION) : false;

    return NextResponse.json({
      current: CURRENT_VERSION,
      latest,
      updateAvailable,
      repoUrl: `https://github.com/${REPO}`,
      offline: false,
    });
  } catch {
    return NextResponse.json({
      current: CURRENT_VERSION,
      latest: null,
      updateAvailable: false,
      repoUrl: `https://github.com/${REPO}`,
      offline: true,
    });
  }
}
