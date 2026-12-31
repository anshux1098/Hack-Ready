import { NextResponse } from "next/server";
import {
  clearAllHackathons,
  createHackathon,
  getHackathonById,
  isEmailProcessed,
  listHackathons,
  recordProcessedEmail,
  type CreateHackathonInput,
} from "@/lib/db";
import { parseAnnouncementText } from "@/lib/parser";
import type { HackathonWithDetails } from "@/lib/types";

export const dynamic = "force-dynamic";

interface IngestSourceEmail {
  gmail_message_id: string;
  thread_id?: string | null;
  subject?: string;
  sender?: string;
  received_at?: string;
  classification?: string;
  confidence?: number;
}

interface IngestHackathonPayload extends CreateHackathonInput {
  source_emails?: IngestSourceEmail[];
}

interface IngestRawEmail {
  gmail_message_id: string;
  thread_id?: string | null;
  subject: string;
  sender?: string;
  received_at?: string;
  body?: string;
  snippet?: string;
  linked_hackathon_id?: string | null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      clearDemo?: boolean;
      hackathons?: IngestHackathonPayload[];
      emails?: IngestRawEmail[];
    };

    let cleared = 0;
    if (body.clearDemo) {
      cleared = clearAllHackathons();
    }

    const createdHackathons: HackathonWithDetails[] = [];

    if (Array.isArray(body.hackathons)) {
      for (const item of body.hackathons) {
        if (!item || typeof item.title !== "string" || !item.title.trim()) {
          continue;
        }
        const created = createHackathon({
          ...item,
          auto_imported: item.auto_imported ?? true,
        });

        if (Array.isArray(item.source_emails)) {
          for (const em of item.source_emails) {
            if (!em?.gmail_message_id) continue;
            recordProcessedEmail({
              gmail_message_id: em.gmail_message_id,
              thread_id: em.thread_id ?? null,
              subject: em.subject ?? item.title,
              sender: em.sender ?? "",
              received_at: em.received_at ?? new Date().toISOString(),
              classification: em.classification ?? "new_registration",
              confidence: em.confidence ?? 0.95,
              linked_hackathon_id: created.id,
            });
          }
        }

        const refreshed = getHackathonById(created.id);
        if (refreshed) createdHackathons.push(refreshed);
      }
    }

    let processedEmailCount = 0;
    if (Array.isArray(body.emails)) {
      for (const em of body.emails) {
        if (!em?.gmail_message_id || isEmailProcessed(em.gmail_message_id)) {
          continue;
        }

        let linkedId = em.linked_hackathon_id ?? null;
        if (!linkedId) {
          const parsed = parseAnnouncementText(
            `Subject: ${em.subject}\nFrom: ${em.sender ?? ""}\n${em.body ?? em.snippet ?? ""}`,
            em.received_at ? new Date(em.received_at) : new Date()
          );
          const created = createHackathon({
            title: parsed.title || em.subject,
            platform: parsed.platform,
            mode: parsed.mode,
            location: parsed.location || null,
            prize_pool: parsed.prize_pool || null,
            links: parsed.links,
            notes: (em.snippet || em.body || "").slice(0, 600),
            auto_imported: true,
            milestones: parsed.milestones.map((m) => ({
              title: m.title,
              stage_type: m.stage_type,
              due_at_utc: m.dueLocal ? new Date(m.dueLocal).toISOString() : null,
              is_date_only: m.is_date_only,
              is_tbd: m.is_tbd,
            })),
          });
          linkedId = created.id;
          createdHackathons.push(created);
        }

        recordProcessedEmail({
          gmail_message_id: em.gmail_message_id,
          thread_id: em.thread_id ?? null,
          subject: em.subject,
          sender: em.sender ?? "",
          received_at: em.received_at ?? new Date().toISOString(),
          classification: "agent_ingested",
          confidence: 0.95,
          linked_hackathon_id: linkedId,
        });
        processedEmailCount += 1;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        cleared,
        importedCount: createdHackathons.length,
        processedEmailCount,
        hackathons: createdHackathons,
        totalHackathons: listHackathons().length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/ingest/email error:", err);
    return NextResponse.json(
      { error: "Failed to ingest email payload" },
      { status: 500 }
    );
  }
}
