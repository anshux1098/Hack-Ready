# Hack-Ready (HackPulse)

**A local-first Hackathon Field Manual & Command Board** built to juggle 4–5+ simultaneous hackathons across **Unstop, Sarvam, HackerRank, Devfolio, Devpost, MLH, Luma**, and college portals — without losing track of multi-stage rounds, overlapping deadlines, or problem statements.

![Hack-Ready Command Center](docs/screenshots/command-center.png)

---

## Why I Built This

When you register for multiple hackathons at once, a single event isn't just one date — it's a chain of **registration edits, idea/PPT rounds, coding windows, prototype freezes, and final pitches**, with links and problem statements scattered across emails, Discord servers, and portals.

**Hack-Ready** puts everything on one calm, fast, high-contrast **Swiss War-Board** running locally on your machine with SQLite (your data stays yours).

---

## Screenshots

| Mission Brief Dossier (`/hackathons/[id]`) | War Room (Focus Mode) |
| :---: | :---: |
| ![Mission Brief](docs/screenshots/mission-brief.png) | ![War Room](docs/screenshots/war-room.png) |

| Week Clash Timetable |
| :---: |
| ![Clash Map](docs/screenshots/clash-map.png) |

---

## Key Features

- **Departure-Board Command Center** — Live ticking `HH:MM:SS` countdown to your next upcoming milestone (never hijacked by ended events), 7-day workload punch-card, ended-event check-in strip (`Submitted` / `Completed` / `Archive`), and a 1-line **`NEXT`** step on every dossier card.
- **Swiss Railway Clash Map** — Visual 7-day swimlane timetable and month grid highlighting overlapping deadlines within 24 hours.
- **Dedicated Mission Brief Dossier (`/hackathons/[id]`)** — Full tabbed workspace per hackathon:
  - **Tracks & Problem Statements** (star/lock your active track)
  - **Rules & Judging Criteria**
  - **Timeline & Checklist** (inline deadline rescheduling with `.ics` revision bumps)
  - **Source Emails & Hybrid Enricher** (URL fetch with SPA/login-wall detection + paste/file fallback)
- **Hardware War Room** — Distraction-free focus console with live countdown, sprint timer (`15m` / `25m` / `50m`), and 1-click Submission Kit copy.
- **Smart Offline Paste-Parser & Templates** — Paste an Unstop/HackerRank email or WhatsApp announcement to extract platform, rounds, Indian `DD/MM/YYYY` & natural dates, prize pools, and links offline.
- **RFC 5545 `.ics` Calendar Export** — Stable `UID`s, auto-incremented `SEQUENCE` numbers on reschedule (no duplicates on re-import), and configurable `VALARM` reminders.
- **Zero-Setup Gmail Sync (via Antigravity) + Optional Direct OAuth** — Click **`SYNC GMAIL`** to copy a ready-made Antigravity sync prompt (no Google Cloud setup required), or optionally drop your own Google OAuth2 + Gemini keys into `.env.local` for direct in-app sync.
- **Phone Access on Same Wi-Fi** — Open the LAN address shown in **Settings** from your phone while the app runs on your laptop.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4 — custom **Field Manual / Swiss War-Board** aesthetic (`Instrument Serif`, `Space Grotesk`, `JetBrains Mono`)
- **Database:** Built-in `node:sqlite` (Node.js 24+, single local file at `data/hackathons.db`)
- **Tests:** Vitest (24 unit tests covering SQLite persistence, parser edge cases, enricher, conflict nudges, and `.ics` export)

---

## Quick Start (Local)

**Prerequisites:** [Node.js 24+](https://nodejs.org/) (required for built-in `node:sqlite`) and Git.

```bash
git clone https://github.com/anshux1098/Hack-Ready.git
cd Hack-Ready
npm install
npm run dev
```

Open **http://localhost:3000**.

> **Windows tip (if `nvm` defaults to an older Node):** run with your Node 24 binary:
> ```powershell
> $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
> npm run dev
> ```

### Optional: Standalone In-App Gmail OAuth + Gemini AI

Copy `.env.example` to `.env.local` and fill in your credentials:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GEMINI_API_KEY=your-gemini-api-key
```

Authorized redirect URI: `http://localhost:3000/api/auth/google/callback`.

*(You don't need `.env.local` if you sync via the Antigravity Gmail plugin or use manual / Smart Paste entry.)*

---

## Getting Updates

Your personal database (`data/hackathons.db`) and `.env.local` are gitignored, so pulling updates never overwrites your hackathons:

```bash
git pull
npm install   # only if dependencies changed
npm run dev
```

---

## Running Tests & Build

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

---

## License

MIT
