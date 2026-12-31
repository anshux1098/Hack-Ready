import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { getHackathonById } from "@/lib/db";
import { MissionBriefPage } from "@/components/MissionBriefPage";

export const dynamic = "force-dynamic";

export default async function HackathonMissionBriefRoute(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const hackathon = getHackathonById(id);

  if (!hackathon) {
    return (
      <main className="min-h-screen px-4 py-12 sm:px-8 flex items-center justify-center bg-[#F4EFE6]">
        <div className="w-full max-w-md rounded-none border-2 border-[#141210] bg-[#FBF8F1] p-8 text-center space-y-5 shadow-[6px_6px_0px_#141210]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center border-2 border-[#141210] bg-[#EAE2D3] text-[#E03E2D]">
            <Compass className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[#E03E2D]">
              ERR 404 // DOSSIER MISSING
            </p>
            <h1 className="font-display text-4xl text-[#141210] leading-none">
              Brief Not Found
            </h1>
            <p className="text-xs font-sans text-[#5C554C] leading-relaxed">
              This hackathon record may have been archived, removed, or the
              index reference is no longer valid.
            </p>
          </div>
          <div className="border-t border-dashed border-[#141210]/30 pt-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2 border-2 border-[#141210] bg-[#141210] px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-[#F4EFE6] shadow-[3px_3px_0px_#E03E2D] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[1px_1px_0px_#E03E2D] transition-all"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Command Center
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <MissionBriefPage initialHackathon={hackathon} />;
}
