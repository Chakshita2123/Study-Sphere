# StudySphere

> **One Campus. One Dashboard. One Smarter Student Life.**

StudySphere is an AI-powered academic productivity platform built for college students to manage attendance targets, assignments, weekly timetables, upcoming exams, focused study sessions, and daily AI-assisted study planning from one unified workspace.

---

## Key Features

- **Dashboard Overview**: Live attendance summary, upcoming & overdue deadlines, today's classes in your local timezone, today's study plan with inline completion, and a 7-day Recharts study-hours bar chart.
- **Plan My Day (Hybrid Deterministic + Gemini Engine)**:
  1. **Deterministic Scoring Engine** ranks pending assignments, upcoming exams, and catch-up work using deadline proximity, assignment priority, exam proximity & weightage, subject difficulty, and low-attendance urgency.
  2. **Time-Block Packer** packs top tasks into focused 25–60 min study blocks with 10-min recharge breaks within your available hours.
  3. **Gemini Refinement Layer** (server-only via `@google/genai`) explains why each block was chosen and adjusts phrasing/ordering based on your free-text note (e.g., *"I'm tired today"*), validated against strict Zod JSON schemas with automatic deterministic fallback.
  4. **Adaptive Re-planning & Tracking**: Mark any block as **Missed** to regenerate the rest of the day, or mark it **Done** to automatically log the minutes into the Productivity Tracker.
- **Subjects & Attendance Manager**: Configurable attendance target per subject (default `75%`), exact **"classes you can still miss"** and **"classes you must attend"** calculator, quick-mark buttons, and paginated attendance logs.
- **Assignment Manager**: Full CRUD with `estimatedHours`, priority, status, search, filters (subject, status, priority, overdue-only), sorting, pagination, and overdue highlighting.
- **Timetable, Exams & Study Targets**: Weekly Mon–Sun class timetable with "Today" highlight, separate `Exam` tracking (`quiz`, `midsem`, `endsem`, weightage), and weekly study-hour targets.
- **Productivity Tracker & Analytics**: Manual session logging, study streak tracking, 7/14/30-day Recharts daily and per-subject analytics, and unified history of manual + Plan My Day sessions.
- **AI Study Assistant**: Topic explainer (Beginner / Intermediate / Exam Prep), lecture-note summarizer, and interactive MCQ + Short-Answer practice quiz generator.
- **Notes Library**: Upload PDFs (10 MB limit, MIME + `%PDF-` magic-bytes verified), attach tags, search by title/tag/subject, and securely preview/download PDFs.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui-style primitives, React Router, TanStack Query, React Hook Form + Zod, Recharts, Lucide Icons
- **Backend**: Node.js, Express, TypeScript, Zod, Helmet, CORS, `express-rate-limit`
- **Database**: MongoDB Atlas with Mongoose
- **Auth**: JWT access tokens + `bcryptjs` password hashing, protected routes on client & server
- **AI**: Google Gemini API (`@google/genai`) called exclusively from the backend
- **Testing**: Vitest (unit tests for timezone helpers, attendance calculator, and planner scorer/packer)

---

## Monorepo Structure

```text
studysphere/
├── shared/                # Shared TypeScript domain & API response types (@shared/*)
├── server/                # Express + Mongoose + Gemini API + Vitest tests + seed script
│   ├── src/
│   │   ├── config/        # Zod env validation, MongoDB connection, Gemini client
│   │   ├── controllers/   # Thin HTTP request/response handlers
│   │   ├── middlewares/   # Auth, Zod validation, rate limiting, centralized errors
│   │   ├── models/        # Mongoose schemas with indexes & timestamps
│   │   ├── routes/        # /api/v1/* Express routers
│   │   ├── services/      # Business logic & hybrid Plan My Day engine
│   │   ├── utils/         # ApiError, response envelope, timezone & attendance math
│   │   ├── validators/    # Zod input & Gemini output schemas
│   │   ├── scripts/       # `npm run seed` demo data generator
│   │   └── __tests__/     # Vitest unit tests
│   └── .env.example
└── client/                # React + Vite + Tailwind + Recharts frontend
    ├── src/
    │   ├── api/           # Typed fetch wrapper & endpoint modules
    │   ├── components/    # Reusable UI primitives, AppShell, feature dialogs
    │   ├── context/       # AuthContext & ThemeContext (dark mode toggle)
    │   ├── lib/           # Navigation config & class utilities
    │   └── pages/         # Route pages
    └── .env.example
```

---

## Environment Variables

### `server/.env` (copy from `server/.env.example`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP port | `5000` |
| `NODE_ENV` | Runtime environment | `development` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://...` |
| `JWT_SECRET` | Random secret (min 16 chars) for signing JWTs | `<64-char-hex>` |
| `JWT_EXPIRES_IN` | JWT expiration duration | `7d` |
| `GEMINI_API_KEY` | Google AI Studio API key (server-only) | `AIza...` |
| `GEMINI_MODEL` | Gemini model identifier | `gemini-2.5-flash` |
| `CLIENT_URL` | Frontend origin allowed by CORS | `http://localhost:5173` |
| `DEFAULT_TIMEZONE` | Default IANA timezone for dates/deadlines | `Asia/Kolkata` |

### `client/.env` (copy from `client/.env.example`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Backend API base URL | `http://localhost:5000/api/v1` |

---

## Local Setup & Running

### 1. Install Dependencies
```bash
cd server && npm install
cd ../client && npm install
```

### 2. Configure `.env` Files
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Fill in `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY` in `server/.env`.

### 3. Seed Demo Account & Data
Creates `demo@studysphere.app` / `Demo@1234` with 5 subjects, attendance history, assignments, upcoming exams, weekly timetable, study sessions, and today's starter study plan:
```bash
cd server
npm run seed
```

### 4. Run Tests & Typechecks
```bash
cd server
npm run typecheck
npm test

cd ../client
npm run typecheck
npm run build
```

### 5. Start Development Servers
```bash
# Terminal 1
cd server && npm run dev

# Terminal 2
cd client && npm run dev
```
Open `http://localhost:5173` and click **Fill demo** on the Sign In page (`demo@studysphere.app` / `Demo@1234`).

---

## API Overview (`/api/v1`)

- `GET /health` — Server & MongoDB readiness
- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile`
- `GET /dashboard` — Aggregated overview payload
- `GET|POST /subjects`, `PATCH|DELETE /subjects/:id`
- `GET /attendance/summary`, `GET|POST /attendance`, `PATCH|DELETE /attendance/:id`
- `GET|POST /assignments`, `PATCH|DELETE /assignments/:id`
- `GET|POST /timetable`, `PATCH|DELETE /timetable/:id`
- `GET|POST /exams`, `PATCH|DELETE /exams/:id`
- `GET /plans/today`, `GET /plans`, `POST /plans/generate`, `POST /plans/:id/replan`, `PATCH /plans/:id/blocks/:blockId`
- `GET /sessions/analytics`, `GET|POST /sessions`, `DELETE /sessions/:id`
- `POST /ai/explain`, `POST /ai/summarize`, `POST /ai/quiz`
- `GET|POST /notes`, `GET /notes/:id/download`, `DELETE /notes/:id`

---

## Screenshots

> *Add screenshots after running `npm run seed` and starting the app:*
> - **Dashboard**: `docs/screenshots/dashboard.png`
> - **Plan My Day (Hybrid AI Scheduler)**: `docs/screenshots/plan-my-day.png`
> - **Attendance & Safe-Bunk Calculator**: `docs/screenshots/attendance.png`
> - **Productivity Analytics (Recharts)**: `docs/screenshots/productivity.png`
> - **AI Study Assistant & Practice Quiz**: `docs/screenshots/ai-assistant.png`
