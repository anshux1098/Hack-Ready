import { describe, expect, it } from "vitest";
import {
  enrichFromUrlOrText,
  extractBriefOffline,
  htmlToCleanText,
} from "../enricher";

describe("enricher (offline extraction & HTML cleaning)", () => {
  it("strips scripts, styles, and tags cleanly from HTML", () => {
    const html = `
      <html>
        <head><style>body { color: red; }</style><script>alert(1)</script></head>
        <body>
          <h1>Sarvam AI Buildathon</h1>
          <p>Build voice agents for &#8377;2,00,000 &amp; swag.</p>
        </body>
      </html>
    `;
    const clean = htmlToCleanText(html);
    expect(clean).toContain("Sarvam AI Buildathon");
    expect(clean).toContain("₹2,00,000 & swag.");
    expect(clean).not.toContain("alert(1)");
    expect(clean).not.toContain("color: red");
  });

  it("extracts structured MissionBrief sections offline", () => {
    const raw = `
      Overview
      A 48-hour national buildathon focused on practical multilingual AI agents.

      Topics
      Voice AI, Indic NLP, Healthcare, Education

      Tracks
      Track 1: Rural Health Triage - Build a Hindi/Tamil voice triage assistant (₹1,00,000)
      Track 2: FinTech Copilot - Explain UPI statements in regional languages

      Judging Criteria
      - Technical depth & latency (40%)
      - Real-world impact (35%)
      - Demo clarity (25%)

      Rules
      - Teams of 1 to 4 members
      - All code must be written during the hackathon

      Submission Requirements
      - Public GitHub repository
      - 3-minute demo video

      Prizes
      - Winner: ₹1,00,000
      - Runner-up: ₹50,000
    `;

    const brief = extractBriefOffline(raw, {
      url: "https://sarvam.ai/hack",
      hackathonTitle: "Sarvam AI Buildathon",
    });

    expect(brief.enrichment_source).toBe("offline");
    expect(brief.source_url).toBe("https://sarvam.ai/hack");
    expect(brief.overview).toContain("48-hour national buildathon");
    expect(brief.topics).toEqual([
      "Voice AI",
      "Indic NLP",
      "Healthcare",
      "Education",
    ]);
    expect(brief.tracks).toHaveLength(2);
    expect(brief.tracks[0].title).toBe("Rural Health Triage");
    expect(brief.tracks[0].prize).toBe("₹1,00,000");
    expect(brief.judging_criteria).toHaveLength(3);
    expect(brief.rules).toHaveLength(2);
    expect(brief.submission_requirements).toHaveLength(2);
    expect(brief.prize_breakdown).toHaveLength(2);
  });

  it("attaches Problem Statement lines to preceding Track headers and strips inline Overview prefix", () => {
    const raw = `
      Overview: Build practical Indian-language AI systems for Bharat.
      Track 1: Voice Agents for Rural Banking
      Problem Statement: Build a multilingual voice agent that answers account queries in Hindi and Tamil.
      Track 2: Document Understanding
      Problem Statement: Extract structured data from scanned regional-language invoices.
    `;

    const brief = extractBriefOffline(raw, {
      hackathonTitle: "Sarvam Buildathon",
    });

    expect(brief.overview).toBe(
      "Build practical Indian-language AI systems for Bharat."
    );
    expect(brief.tracks).toHaveLength(2);
    expect(brief.tracks[0]).toMatchObject({
      id: "track-1",
      title: "Voice Agents for Rural Banking",
      problem_statement:
        "Build a multilingual voice agent that answers account queries in Hindi and Tamil.",
    });
    expect(brief.tracks[1]).toMatchObject({
      id: "track-2",
      title: "Document Understanding",
      problem_statement:
        "Extract structured data from scanned regional-language invoices.",
    });
  });

  it("enriches from rawText without GEMINI_API_KEY and discovers milestones/prize", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const res = await enrichFromUrlOrText({
        rawText: `
          Overview
          Build an AI copilot for students. Total prize pool: ₹1,50,000.
          Round 1 (PPT): 28/12/2026 11:59 PM
          Submission Requirements
          - GitHub repo
        `,
        hackathonTitle: "Student AI Hack",
      });

      expect(res.brief.enrichment_source).toBe("offline");
      expect(res.brief.submission_requirements).toContain("GitHub repo");
      expect(res.discoveredPrizePool).toBe("₹1,50,000");
      expect(res.discoveredMilestones).toHaveLength(1);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
