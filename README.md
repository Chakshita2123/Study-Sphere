# StudySphere

[![CI](https://github.com/Chakshita2123/Study-Sphere/actions/workflows/ci.yml/badge.svg)](https://github.com/Chakshita2123/Study-Sphere/actions/workflows/ci.yml)

**One Campus. One Dashboard. One Smarter Student Life.**

StudySphere is a full-stack academic command center built for university students. Instead of scattering attendance spreadsheets, assignment deadlines, class timetables, exam dates, and AI study tools across five disconnected apps, StudySphere unifies them into a single workspace—and uses a **hybrid deterministic + Gemini AI scheduler ("Plan My Day")** to decide *what* you should study right now and *why*.

---

## Problem Statement

College students rarely fail from a lack of study apps—they struggle with **fragmented priority decisions**:
- Attendance portals only show raw percentages, not *"how many classes can I safely skip?"* or *"how many consecutive classes must I attend to recover 75%?"*
- To-do lists treat an overdue lab and a low-priority reading equally, ignoring upcoming exam weightage or how tired you feel today.
- Pure LLM planners hallucinate fake tasks, double-book over lectures, or schedule blocks in the past.

StudySphere solves this by linking **Attendance, Assignments, Timetable, Exams, Productivity, and AI Study Tools** together behind a deterministic scheduling core.

---

## Key Features

- **Today Dashboard**: Live greeting, Top 3 Priorities Today, color-coded Subject Attendance Orbit rings, Weekly Study Hours bar chart, upcoming deadlines, today's classes, and exam countdowns.
- **Attendance Guardrails**: Per-subject attendance targets with exact *"Can miss X"* and *"Must attend next Y"* recovery math, quick-mark buttons, and an interactive calendar history.
- **Assignments & Kanban Board**: List and Board views, search/subject/priority/overdue filters, optimistic completion toggles, and a side-sheet editor.
- **Timetable & Exams**: Monday–Saturday lecture/lab grid with overlap detection, exam countdowns with weightage, and weekly study-hour targets per subject.
- **Plan My Day (Signature Hybrid Feature)**: Deterministic multi-factor scoring + timetable-aware time-block packing paired with a strict-JSON Gemini refinement layer and instant fallback.
- **Productivity Tracker**: Weekly study hours bar chart, per-subject donut distribution, daily & weekly target rings, active study streak counter, best day metric, manual session side sheet, and automatic logging from completed Plan My Day blocks.
- **AI Study Assistant**: Concept Explainer (`simple` / `detailed`), Notes Summariser (`short` / `bullets` / `exam-notes`), and an interactive one-question-at-a-time Quiz Mode with instant feedback, answer reveal, retry, deep links from subjects and revision blocks, and **in-memory study-material upload** (PDF, PNG, JPG/JPEG, WEBP, PPTX, DOCX, TXT).

### Study-Material Upload (AI Assistant)
- **Supported formats**: `PDF`, `PNG`, `JPG/JPEG`, `WEBP`, `PPTX` (with slide numbers preserved), `DOCX`, and `TXT`.
- **Limits & security**: `10 MB` max per file, 1 file per request, `60`-page cap on PDFs, `45,000`-character cap on extracted Office/text content, and strict **magic-byte validation** (not extension/MIME alone).
- **Privacy**: Uploaded files are buffered in memory via `multer.memoryStorage()`, sent directly to Gemini or extracted on the fly, and immediately discarded—**files are never written to disk or stored in MongoDB**.

---

## Screenshots

<img src="studysphere/docs/screenshots/01-dashboard.png" alt="StudySphere dashboard">
<p align="center"><sub><b>Today Dashboard</b></sub></p>

<table>
<tr>
<td width="50%"><img src="studysphere/docs/screenshots/02-plan-my-day.png" alt="Plan My Day — hybrid scheduler"><br><sub><b>Plan My Day — hybrid scheduler</b></sub></td>
<td width="50%"><img src="studysphere/docs/screenshots/03-attendance.png" alt="Attendance guardrails"><br><sub><b>Attendance guardrails</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="studysphere/docs/screenshots/04-attendance-calendar.png" alt="Attendance calendar history"><br><sub><b>Attendance calendar history</b></sub></td>
<td width="50%"><img src="studysphere/docs/screenshots/05-assignments.png" alt="Assignments (list / board)"><br><sub><b>Assignments (list / board)</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="studysphere/docs/screenshots/06-timetable-exams.png" alt="Timetable, exams & weekly targets"><br><sub><b>Timetable, exams & weekly targets</b></sub></td>
<td width="50%"><img src="studysphere/docs/screenshots/07-productivity-focus.png" alt="Pomodoro focus timer"><br><sub><b>Pomodoro focus timer</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="studysphere/docs/screenshots/08-productivity-analytics.png" alt="Productivity analytics & subject targets"><br><sub><b>Productivity analytics & subject targets</b></sub></td>
<td width="50%"><img src="studysphere/docs/screenshots/09-ai-assistant.png" alt="AI Study Assistant"><br><sub><b>AI Study Assistant</b></sub></td>
</tr>
<tr>
<td width="50%"><img src="studysphere/docs/screenshots/10-notes-library.png" alt="Notes Library"><br><sub><b>Notes Library</b></sub></td>
<td width="50%"><img src="studysphere/docs/screenshots/11-profile-settings.png" alt="Profile, targets & theme"><br><sub><b>Profile, targets & theme</b></sub></td>
</tr>
</table>

--- | :--- |
| Dashboard (Light — Warm Paper) | `![Dashboard Light](docs/screenshots/01-dashboard-light.png)` |
| Dashboard (Dark — Deep Orbit) | `![Dashboard Dark](docs/screenshots/02-dashboard-dark.png)` |
| Attendance Guardrails & Rings | `![Attendance](docs/screenshots/03-attendance.png)` |
| Plan My Day Timeline & "Why this?" | `![Plan My Day](docs/screenshots/04-plan-my-day.png)` |
| Productivity Analytics & Targets | `![Productivity](docs/screenshots/05-productivity.png)` |
| AI Assistant Interactive Quiz | `![AI Quiz](docs/screenshots/06-ai-quiz.png)` |

---

## Architecture & Tech Stack

```mermaid
flowchart LR
  Client["React 18 + Vite + Tailwind (Orbit UI)\nReact Query · Zod · Recharts"]
  API["Express REST API (/api/v1)\nHelmet · CORS · Rate Limit · JWT Auth · Zod"]
  Engine["Deterministic Planner Engine\nScorer (0-100) + Window Packer"]
  Gemini["Google Gemini API (@google/genai)\nStrict JSON Refiner & Study Assistant"]
  DB["MongoDB Atlas + Mongoose\nIndexed Per-User Collections"]

  Client -->|HTTPS + Bearer JWT| API
  API --> DB
  API --> Engine
  Engine -->|Structured Blocks + Breakdown| Gemini
  Gemini -->|Zod-Validated Rationales & Swaps| API
  API -->|Explain / Summarize / Quiz| Gemini
```

### Tech Stack
- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS (Orbit design system), TanStack React Query, React Hook Form + Zod, Recharts, Lucide Icons
- **Backend**: Node.js, Express, TypeScript, Mongoose (MongoDB), Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`
- **AI**: Google Gemini SDK (`@google/genai`) configured server-side via `GEMINI_MODEL`
- **Testing**: Vitest (`server/src/__tests__/`)
- **Shared Contracts**: `shared/types/` consumed by both client and server

---

## How Plan My Day Works

Plan My Day uses a **two-stage hybrid architecture** so AI improves clarity and pacing without ever hallucinating tasks or breaking schedule constraints:

### Stage 1: Deterministic Candidate Builder & Scoring Engine (`0–100`)
Candidate tasks are built from pending/in-progress assignments (tasks `> 2h` are split into `<= 90 min` chunks) and exam revision blocks for subjects with upcoming exams (sized from `weeklyStudyTargetHours`, defaulting to `60 min`). Each candidate is scored from `0–100` using configurable weights in `SCORING_WEIGHTS`:

| Factor | Weight | How It Is Computed |
| :--- | :---: | :--- |
| **Deadline Urgency** | **35** | Overdue = max (`1.0`), due today = `0.95`, due tomorrow = `0.85`, monotonic decay over 14 days |
| **Exam Proximity & Weight** | **25** | Closer exam date + higher percentage weightage boosts both revision blocks and assignments of that subject |
| **Priority** | **15** | Assignment priority (`high` / `medium` / `low`) or exam type (`endsem` / `midsem` / `quiz`) |
| **Subject Difficulty** | **10** | Scaled from `Subject.difficulty` (`1–5`) |
| **Attendance Risk** | **10** | Subjects currently below their attendance target receive an automatic urgency boost |
| **Remaining Effort** | **5** | Small tie-breaker boost for larger remaining workloads |

### Stage 2: Constraint-Safe Time-Window Scheduler
- Computes free windows in `Asia/Kolkata` between the current rounded 15-minute slot (never in the past) and `PLANNER_END_OF_DAY` (default `23:00`), subtracting today's timetable lectures and labs.
- Packs blocks (`25–90 min`) with a **10-minute recharge break** after `60+` minutes of continuous study, strictly honoring `availableHours`.
- Adapts to **Mood**:
  - `energetic`: up to `90 min` blocks, harder subjects prioritized first
  - `normal`: balanced `60 min` blocks in pure score order
  - `tired`: capped at `45 min` sprints, lighter subjects first
- Overflow tasks appear in **Unscheduled Tasks** with an explicit reason.

### Stage 3: Gemini Refinement Layer + Deterministic Fallback
- Sends only anonymized academic context (subject names, task titles, score breakdowns, mood, sanitized note) to Gemini with a 9-second timeout.
- Expects **strict JSON** containing a 1-sentence summary, per-block `"Why this?"` rationales referencing the score breakdown, and optional `swap` / `shorten` adjustments referencing existing `blockId`s only.
- Every adjustment is validated with Zod and re-checked against free windows and `availableHours`. Invalid or constraint-breaking suggestions are ignored.
- On timeout, invalid key, or malformed JSON, StudySphere falls back automatically to deterministic template rationales with `aiStatus: "fallback"` and displays a clear banner in the UI.

---

## Setup Instructions

### Prerequisites
- Node.js `>= 20` and npm `>= 10`
- MongoDB Atlas URI (or local MongoDB instance)
- Google Gemini API key (optional—Plan My Day falls back gracefully without it)

### 1. Environment Variables
Copy the example files and fill in your values:
```powershell
cd studysphere
cp server/.env.example server/.env
cp client/.env.example client/.env
```

**`server/.env`**
| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `PORT` | API server port | `5000` |
| `NODE_ENV` | `development` \| `production` \| `test` | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb+srv://...` |
| `JWT_SECRET` | Random secret (`>= 16` chars) | 64-char hex string |
| `JWT_EXPIRES_IN` | JWT lifetime | `7d` |
| `GEMINI_API_KEY` | Google Gemini API key (server-side only) | `AIza...` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `GOOGLE_CLIENT_ID` | Google OAuth Web Client ID for verifying ID tokens (optional) | `...apps.googleusercontent.com` |
| `CLIENT_URL` | Comma-separated allowed CORS origin(s) (required in `production`) | `http://localhost:5173` |
| `DEFAULT_TIMEZONE` | Default IANA timezone | `Asia/Kolkata` |
| `PLANNER_END_OF_DAY` | Scheduler end-of-day cutoff (`HH:mm`) | `23:00` |
| `SERVE_CLIENT` | Serve `client/dist` (`auto` \| `true` \| `false`) | `auto` |

**`client/.env`** (required for both local development and production builds; Vite bakes `VITE_*` values in at build time)
| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Full backend REST API base URL including `/api/v1` (`http://` or `https://` in dev, `https://` required in production, no trailing slash; `VITE_API_BASE_URL` also supported as fallback) | Dev: `http://localhost:5000/api/v1`<br>Prod: `https://study-sphere-ztyg.onrender.com/api/v1` |
| `VITE_GOOGLE_CLIENT_ID` | Same Google OAuth Web Client ID (if omitted, Google button is hidden) | `...apps.googleusercontent.com` |

### Google Sign-In Setup (Optional — Google Identity Services)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** (or Internal for Workspace domains), enter app name **StudySphere**, support email, and developer contact email.
   - Add scopes `email`, `profile`, and `openid`.
   - **Test users note**: While the app publishing status is **Testing**, add every Google email address you plan to demo or test with under **Test users**—otherwise Google will block those accounts with `Access blocked`.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorised JavaScript origins**: add `http://localhost:5173` (for local Vite dev) and your production URL (e.g., `https://studysphere.onrender.com`).
   - Authorised redirect URIs: not required because StudySphere uses Google Identity Services (ID token flow, no redirects).
4. Copy the generated **Client ID** into both `server/.env` (`GOOGLE_CLIENT_ID`) and `client/.env` (`VITE_GOOGLE_CLIENT_ID`).

### 2. Install, Seed, Run & Test
From `studysphere/`:
```powershell
# Install dependencies for server and client
npm run install:all

# Seed the idempotent Chitkara demo account
npm run seed

# Run both backend (port 5000) and frontend (port 5173)
npm run dev

# Run backend tests, client lint, and full typechecks
npm test
npm run lint
npm run typecheck
```

### 3. Deploy on Render (Single Web Service)
StudySphere builds and runs as a single Node Web Service on Render: Express serves the compiled React app from `client/dist` on the same origin, routes `/api/v1/*` and `/health` to the backend (with JSON 404s for unknown `/api/*` paths), and sends all non-`/api` `GET` requests to `index.html`.

- **Root Directory**: `studysphere` (or `.` if `studysphere/` is your Git repository root)
- **Runtime**: `Node` (`>= 20`)
- **Build Command**: `npm run build` *(installs and builds `client/`, then installs and builds `server/`)*
- **Start Command**: `npm start` *(runs `node dist/server/src/index.js`)*
- **Health Check Path**: `/health` *(both `/health` and `/api/v1/health` return `200` JSON)*

#### Render Environment Variables
| Variable | Required | Value / Notes |
| :--- | :---: | :--- |
| `NODE_ENV` | Yes | `production` |
| `CLIENT_URL` | Yes | Comma-separated allowed frontend origin(s), e.g. `https://study-sphere-1-b02b.onrender.com` |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | Random secret (`>= 16` chars) |
| `JWT_EXPIRES_IN` | No | `7d` (default) |
| `GEMINI_MODEL` | Yes | `gemini-2.5-flash` (or your configured Gemini model ID) |
| `GEMINI_API_KEY` | Recommended | Google Gemini API key (server-side only; Plan My Day falls back locally if omitted) |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth Web Client ID for verifying ID tokens |
| `VITE_API_URL` | Yes | Full backend API base URL including `/api/v1` (`https://study-sphere-ztyg.onrender.com/api/v1`; `https://` required in production, inlined during `vite build`) |
| `VITE_GOOGLE_CLIENT_ID` | Optional | Same Google OAuth Client ID (inlined during `vite build`) |
| `DEFAULT_TIMEZONE` | No | `Asia/Kolkata` (default) |
| `PLANNER_END_OF_DAY` | No | `23:00` (default) |
| `SERVE_CLIENT` | No | `auto` (default; automatically serves `client/dist` when `NODE_ENV=production`) |

> Note: `PORT` is injected automatically by Render. Set `CLIENT_URL` on the backend service to your frontend origin(s) (comma-separated, e.g. `https://study-sphere-1-b02b.onrender.com`) so browser requests and `OPTIONS` preflights succeed in production.

---

## API Overview (`/api/v1`)

| Module | Endpoints | Auth & Protection |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Public |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile` | Rate-limited auth; JWT required on `/me`, `/profile`, `/logout` |
| **Dashboard** | `GET /dashboard` | JWT required; scoped to `req.user.id` |
| **Subjects** | `GET /subjects`, `POST /subjects`, `PATCH /subjects/:id`, `DELETE /subjects/:id` | JWT + Zod |
| **Attendance** | `GET /attendance/summary`, `GET /attendance`, `POST /attendance`, `PATCH /attendance/:id`, `DELETE /attendance/:id` | JWT + Zod |
| **Assignments** | `GET /assignments`, `POST /assignments`, `PATCH /assignments/:id`, `DELETE /assignments/:id` | JWT + Zod |
| **Timetable & Exams** | `GET /timetable/today`, `GET /timetable`, `POST /timetable`, `PATCH /timetable/:id`, `DELETE /timetable/:id`, `GET/POST/PATCH/DELETE /exams` | JWT + Zod + overlap check |
| **Plan My Day** | `GET /plans/today`, `GET /plans`, `POST /plans/generate`, `POST /plans/:id/replan`, `PATCH /plans/:id/blocks/:blockId` | JWT + Zod + AI rate limit on generate/replan |
| **Productivity** | `GET /sessions/analytics`, `GET /sessions`, `POST /sessions`, `DELETE /sessions/:id` | JWT + Zod |
| **AI Assistant** | `POST /ai/explain`, `POST /ai/summarize`, `POST /ai/quiz` | JWT + Zod + AI rate limit |
| **Notes (Bonus)** | `GET /notes`, `POST /notes`, `GET /notes/:id/download`, `DELETE /notes/:id` | JWT + PDF magic-byte check |

---

## Folder Structure

```text
studysphere/
├── client/                  # React + Vite + Tailwind (Orbit UI)
│   ├── src/api/             # Typed fetch wrappers & query keys
│   ├── src/components/      # Orbit UI primitives & layout shell
│   ├── src/context/         # AuthContext & ThemeContext
│   └── src/pages/           # Lazy-loaded route pages + 404
├── server/                  # Express + Mongoose API
│   ├── src/config/          # Env validation, DB, Gemini client
│   ├── src/controllers/     # Route handlers
│   ├── src/middlewares/     # Auth, rate limits, Zod validation, errors
│   ├── src/models/          # Mongoose schemas & indexes
│   ├── src/routes/          # Express routers
│   ├── src/services/        # Planner engine, Gemini layer, business logic
│   ├── src/scripts/seed.ts  # Idempotent demo seeder
│   └── src/__tests__/       # Vitest unit suites
├── shared/                  # Shared TypeScript DTOs & API response types
├── scripts/dev.mjs          # Cross-platform concurrent dev runner
├── docs/DEMO_SCRIPT.md      # 3-minute live demo walkthrough
└── package.json             # Root orchestration scripts
```

---

## Demo Credentials & 3-Minute Demo Flow

- **Email**: `demo@studysphere.app`
- **Password**: `Demo@1234`
- **Profile**: Chakshita · Chitkara University · Semester 5 (`Asia/Kolkata`)

See [docs/DEMO_SCRIPT.md](studysphere/docs/DEMO_SCRIPT.md) for the step-by-step 3-minute judge walkthrough covering the Dashboard story, Attendance math sentences, Plan My Day (`tired` mood + `"Why this?"`), Re-planning after a missed block, and the AI Quiz flow.

---

## Future Improvements

- **Notes Library Expansion**: Full-text PDF search and one-click "Summarise this PDF" directly from uploaded notes.
- **Smart Notifications**: Push/email reminders before safe-bunk thresholds drop or upcoming exam revision windows start.
- **Calendar Sync**: Two-way Google Calendar / `.ics` export for generated Plan My Day timelines and exam dates.
- **Mobile Companion**: React Native / PWA offline mode with Pomodoro focus timer sync.
