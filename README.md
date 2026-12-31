# Hack-Ready (HackPulse)

**A local-first Hackathon Field Manual & Command Board** built to juggle 4–5+ simultaneous hackathons across **Unstop, Sarvam, HackerRank, Devfolio, Devpost, MLH, Luma**, and college portals — without losing track of multi-stage rounds, overlapping deadlines, or problem statements.

![CI](https://github.com/anshux1098/Hack-Ready/actions/workflows/ci.yml/badge.svg)
![Next.js](https://img.shields.io/badge/Next.js-16-141210?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19-1B4FD8?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-166534?style=flat-square&logo=node.js)
![SQLite](https://img.shields.io/badge/Database-node%3Asqlite-B45309?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-E03E2D?style=flat-square)

![Hack-Ready Command Center](docs/screenshots/command-center.png)

---

## Why I Built This

When you register for multiple hackathons at once, a single event isn't just one date — it's a chain of **registration edits, idea/PPT rounds, coding windows, prototype freezes, and final pitches**, with links and problem statements scattered across emails, Discord servers, and portals.

**Hack-Ready** puts everything on one calm, fast, high-contrast **Swiss War-Board** running locally on your machine with SQLite. **Your emails, links, and team details never leave your computer.**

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
- **Smart Offline Paste-Parser & Templates** — Paste an Unstop/HackerRank email or WhatsApp announcement to extract platform, rounds, Indian `DD/MM/YYYY` & natural dates, prize pools, and links completely offline.
- **RFC 5545 `.ics` Calendar Export** — Stable `UID`s, auto-incremented `SEQUENCE` numbers on reschedule (no duplicates on re-import), and configurable `VALARM` reminders (`48h`, `24h`, `3h`, etc.).
- **Zero-Setup Gmail Sync (via Antigravity)** — Click **`SYNC GMAIL`** to copy a ready-made sync prompt for Antigravity (no Google Cloud Console setup or API keys required).
- **Phone Access on Same Wi-Fi** — Open the LAN address shown in **Settings** from your phone while the app runs on your laptop.

---

## How Zero-Setup Gmail Sync Works (Antigravity)

You don't need to create a Google Cloud project or manage OAuth secrets to pull your registered hackathons automatically:

```text
Click "SYNC GMAIL" in Hack-Ready
        │  (copies ready-made prompt)
        ▼
Paste into Antigravity Chat (with Gmail plugin connected)
        │  (searches Unstop, Sarvam, HackerRank, Devfolio, etc. & skips promo blasts)
        ▼
POST http://localhost:3000/api/ingest/email
        │  (writes structured hackathons, rounds, tracks & source email links)
        ▼
Local SQLite (data/hackathons.db) ──► Refresh Hack-Ready & everything appears!
```

### Step-by-Step
1. Keep Hack-Ready running at **`http://localhost:3000`**.
2. In **Antigravity**, open the **Plugins Manager** and sign in to the **Gmail** plugin once.
3. Click **`SYNC GMAIL`** in Hack-Ready's top bar — it automatically copies the sync prompt.
4. Paste that prompt into Antigravity chat (or just say *"sync my Gmail into HackPulse"*).
5. Antigravity reads your confirmation/update emails, skips marketing newsletters, extracts deadlines/links/tracks, and sends them straight to your local Hack-Ready database.

### Optional: Standalone Direct OAuth (Without Antigravity)
If you want the **`SYNC GMAIL`** button inside Hack-Ready to call Gmail directly without Antigravity, copy `.env.example` to `.env.local` and fill in your own credentials:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GEMINI_API_KEY=your-gemini-api-key
```

Authorized redirect URI: `http://localhost:3000/api/auth/google/callback`.

*(Without `.env.local`, the button simply uses the zero-setup Antigravity prompt flow above.)*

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

### 1-Click Launchers (No Terminal Needed)
- **Windows:** Double-click **`start.bat`** (auto-selects `C:\Program Files\nodejs` Node 24 if `nvm` points to an older version, installs deps on first run, and opens `http://localhost:3000`). Run **`create-shortcut.bat`** once to pin a **"Hack-Ready"** icon straight to your Desktop (starts minimized & opens your browser automatically!).
- **macOS / Linux:** Run `./start.sh` once (or `chmod +x start.sh && ./start.sh`).

---

## Getting Updates

Your personal database (`data/hackathons.db`) and `.env.local` are gitignored, so pulling updates **never overwrites your hackathons**:

```bash
git pull
npm install   # only if dependencies changed
npm run dev
```

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4 — custom **Field Manual / Swiss War-Board** aesthetic (`Instrument Serif`, `Space Grotesk`, `JetBrains Mono`)
- **Database:** Built-in `node:sqlite` (Node.js 24+, single local file at `data/hackathons.db`)
- **Testing:** Vitest (24 unit tests covering SQLite persistence, parser edge cases, enricher, conflict nudges, and `.ics` export)

---

## FAQ

- **Does this upload my emails anywhere?** No. Everything runs locally on your computer and saves into `data/hackathons.db` (which is gitignored).
- **Why does Node.js 24+ matter?** Hack-Ready uses Node's built-in `node:sqlite` module so there are zero native C++ build errors on `npm install`.
- **What if an Unstop page doesn't auto-enrich from its URL?** Unstop is heavily JS-rendered — open the page in your browser, press `Ctrl+A` → `Ctrl+C`, and paste it into tab **04 // Emails & Enricher** for clean extraction.
- **How do I check it on my phone?** While the app runs on your laptop, open the local Wi-Fi URL shown inside **Settings → 03 // Phone Access (LAN)**.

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

[MIT](LICENSE)
