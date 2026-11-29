# LinkedAI — Autonomous Multi-Agent Career & Job Automation Platform

LinkedAI is an autonomous, multi-agent career acceleration platform organized across **`client/`** (React 18 + Vite + TailwindCSS) and **`server/`** (Node.js + Express + Playwright + Firebase Admin + Google Gemini). It automates LinkedIn job scouting and Easy Apply submissions, personalized recruiter connections, LinkedIn post creation & publishing, ATS resume parsing & tailored cover letters, and **proctored face-to-face AI mock interviews**.

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Client["React 18 + Vite SPA (Port 5173)"]
        Dash["Executive Dashboard"]
        Scout["AI Job Scout"]
        Kanban["Applications Kanban"]
        Interview["AI Mock Interview (Proctored Face-to-Face)"]
        Resume["Resume & Cover Letter Studio"]
        Conn["Connections (Outreach CRM)"]
        Post["Post (LinkedIn Publisher)"]
        Setup["Answer Bank & Setup"]
    end

    subgraph Firebase["Google Cloud Firestore & Rules"]
        Tasks["tasks"]
        Jobs["jobs / applications / feedback"]
        Leads["leads"]
        Sessions["interview_sessions / interview_question_history"]
        Quotas["daily_quotas / settings"]
    end

    subgraph Server["Unified Backend Engine (Port 5000)"]
        API["Express REST API + Rate Limiter + Firebase Auth"]
        Orch["AgentOrchestrator (Leases, Heartbeats & Quotas)"]
        Vault["CryptoVault (AES-256-GCM Session Encryption)"]
        Agents["Playwright Agents (JobScout, EasyApply, Networking, Publisher)"]
        AI["GeminiService + ScoringEngine + VisualGenerator"]
    end

    Client -->|apiFetch + Firestore Realtime| Firebase
    Client -->|REST API| API
    API --> AI
    API --> Orch
    Orch --> Agents
    Vault -->|In-Memory Cookie Decryption| Agents
```

---

## Core Modules

1. **Executive Dashboard** (`client/src/pages/Dashboard.jsx`)
   - Live metrics for scouted jobs, applications filed, outreach leads, and published posts.
   - **Career Pipeline Conversion Funnel** and **Interview Readiness** scorecard sourced from `/api/interview/sessions`.
   - Dynamic **Anti-Ban Safety Shield** progress bars synced with `/api/quotas/warmup` tiers and a live LinkedIn session expiration warning banner (`/api/session/health`).
   - Filterable Recent Pipeline Activity feed (`All`, `Applied`, `Interviewing`, `Awaiting Approval`).

2. **AI Job Scout** (`client/src/pages/JobSearch.jsx`, `server/agents/jobApplier.js`, `server/agents/aiService.js`)
   - Scrapes LinkedIn Easy Apply listings with **Date Posted** (`24h`, `7d`, `30d`) and **Workplace** (`Remote`, `Hybrid`, `On-site`) filters.
   - Scores roles via an explainable 4-factor rubric (**Skills 40%**, **Experience 30%**, **Workplace 15%**, **Title Alignment 15%**) tuned continuously by saved `feedback` signals (thumbs up / down + rejection tags).
   - Supports score filtering (`All`, `75%+`, `85%+`) and batch **"Queue Top Matches"**.

3. **Applications Kanban** (`client/src/pages/Applications.jsx`)
   - Drag-and-drop Kanban columns (`Wishlist`, `Queued`, `Awaiting Approval`, `Applied`, `Interviewing`, `Offer`, `Rejected`) and sortable table view.
   - Duplicate-submission guard, screenshot proof viewer (`/screenshots`), editable notes and follow-up/interview dates, and one-click **"Practice Mock Interview"** / **"Tailor Cover Letter"** handoffs.

4. **AI Mock Interview Studio** (`client/src/pages/MockInterview.jsx`, `server/agents/geminiService.js`)
   - **Strict Proctored Face-to-Face Mode:** Native browser Fullscreen activates on interview launch (not during Setup) with mandatory live **Camera & Microphone** hardware verification. Pressing `Esc` or `F11`, turning off or muting the camera/microphone, or switching tabs (`visibilitychange` / `blur`) immediately ends the interview and records a `TERMINATED_VIOLATION` audit entry.
   - **5 Interview Types:** *Technical*, *Behavioral*, *HR / Screening*, *Project Deep-Dive*, and *Company-Specific*.
   - **Resume-Driven Personalization & Anti-Repeat Engine:** Requires an uploaded resume (`.pdf`, `.docx`, `.txt`, `.md`) with optional job description (or one-click role/JD import from Scout/Kanban). Cross-session history persisted in Firestore `interview_question_history` prevents repeating questions.
   - **Live Speech & Reporting:** Read-only speech transcript via browser Web Speech API with `/api/interview/transcribe` (Gemini multimodal fallback + immediate audio purge), dynamic live AI follow-up questions, STAR answer coaching, 7-day practice drills, Markdown export, Print/PDF export, and user-scoped History & Replay.

5. **Resume & Cover Letter Studio** (`client/src/pages/ResumeStudio.jsx`)
   - Parses PDF (`pdf-parse`), DOCX (`mammoth`), TXT/MD uploads or pasted resume text and syncs the extracted profile to Answer Bank and AI Mock Interview.
   - Compares resume skills against pasted JD keywords (**ATS JD Keyword Match**) and generates tailored letters across 8 tone personas and 4 formats with inline-editable letterhead preview, `.txt`/`.md` download, and styled PDF print export.

6. **Connections** (`client/src/pages/Networking.jsx`, `server/agents/networking.js`)
   - Multi-channel recruiter and hiring manager sourcing (`SCOUT_LEADS`) with resume-aware `<200`-character AI connection notes, batch sending (`BATCH_CONNECT`), live daily quota counter, and stage tracking (`DISCOVERED`, `INVITED`, `ACCEPTED`, `FOLLOWED_UP`).

7. **Post** (`client/src/pages/ContentStudio.jsx`, `server/agents/publisher.js`, `server/agents/visualGenerator.js`)
   - LinkedIn thought-leadership copywriter with `"Prepend Hook"`, `~210`-character `...see more` fold preview, `3,000`-character limit counter, editable Gemini visual prompts + `1200x628` banner generation, Playwright feed publishing (`PUBLISH_POST`), local draft saving, and published post **Remix**.

8. **Answer Bank & Setup** (`client/src/pages/Settings.jsx`)
   - Configures Easy Apply screening defaults, Human-in-the-Loop approval toggle (`require_approval`), and user-defined **Custom Easy Apply Q&A Rules** (`custom_qa`) checked before LLM fallback.
   - Includes **LinkedIn Cookie & Stealth Session Manager**, **Progressive Account Warm-Up & Safety Schedule**, and **Instant Mobile & Desktop Push Alerts** (Discord / Telegram webhook tester).

9. **Task Terminal** (`client/src/components/TaskTerminal.jsx`)
   - Real-time execution log viewer with task-type filters, auto-scroll toggle, **Cancel** (`/api/tasks/:id/cancel`) & **Retry** controls, and inline diagnostic/proof screenshot previews.

---

## Codebase Structure

```text
Job Automation System/
├── client/                              # React 18 + Vite + TailwindCSS SPA (Port 5173)
│   ├── .env.example                     # Frontend env template (VITE_API_BASE_URL, Firebase Web SDK)
│   ├── package.json
│   ├── vite.config.js                   # Code-split Rollup chunks (react, firebase, lazy pages)
│   └── src/
│       ├── components/                  # Sidebar, Topbar, TaskTerminal
│       ├── firebase/                    # Firebase config & Firestore task queue helpers
│       ├── pages/                       # Dashboard, JobSearch, Applications, MockInterview,
│       │                                # ResumeStudio, Networking, ContentStudio, Settings
│       ├── utils/api.js                 # Centralized API_BASE_URL & Firebase token fetch wrapper
│       ├── App.jsx                      # React.lazy route container & cross-module handoffs
│       └── main.jsx
├── server/                              # Node.js + Express + Playwright Backend (Port 5000)
│   ├── .dockerignore                    # Excludes node_modules, .env, keys & runtime storage
│   ├── .env.example                     # Backend env template (Gemini, Firebase, CORS, Vault, Quotas)
│   ├── Dockerfile                       # Debian bookworm image + Playwright Chromium & HEALTHCHECK
│   ├── config.js                        # Workspace paths & environment loader
│   ├── server.js                        # Express REST API, CORS guard, Multer uploads & listener
│   ├── agents/                          # aiService, geminiService, jobApplier, linkedinAuth,
│   │                                    # networking, publisher, visualGenerator
│   ├── benchmarks/                      # evaluator.js & golden_dataset.json
│   ├── firebase/admin.js                # Firebase Admin SDK & atomic quota transactions
│   ├── middleware/                      # auth.js, validate.js (Zod), rateLimit.js
│   ├── orchestrator/                    # AgentOrchestrator, AgentRegistry, BaseAgent, ExecutionContext
│   └── utils/                           # cryptoVault.js, logger.js, notifier.js, warmupSchedule.js
├── firestore.rules                      # Owner-scoped interview_sessions + explicit auth rules
├── .gitignore
├── login_linkedin.bat
├── run_client.bat
├── run_server.bat
└── start_all.bat
```

---

## Security & Privacy Highlights

- **AES-256-GCM Session Encryption** (`server/utils/cryptoVault.js`): LinkedIn cookies are encrypted on disk (`linkedin_state.enc`) using `[Version][IV][Auth Tag][Ciphertext]` and decrypted only in memory.
- **API Auth & Rate Limiting** (`server/middleware/auth.js`, `server/middleware/rateLimit.js`): Express routes verify Firebase Bearer ID tokens (`ENABLE_AUTH_BYPASS=true` applies strictly to local `development` mode) with sliding-window rate limiting on `/api/*` and env-driven `CORS_ORIGIN` validation.
- **Zod Boundary Validation** (`server/middleware/validate.js`): Validates task queue payloads, HTTP inputs, and Gemini JSON outputs with bounded fallbacks.
- **Audio & Video Privacy:** Webcam video in Mock Interview remains strictly in browser memory; temporary audio files sent for transcription are deleted immediately from `server/storage/audio/` in `finally` blocks.

---

## Quick Start (Local Development)

### 1. Prerequisites
- **Node.js 18+** (tested on Node `v24.12.0` / npm `11.12.1`)
- **Google Chrome** or **Microsoft Edge** installed (or Playwright Chromium)
- **Firebase Project** with Cloud Firestore enabled and `server/serviceAccountKey.json` placed locally

### 2. Environment Configuration
```powershell
copy server\.env.example server\.env
copy client\.env.example client\.env
```
Fill in:
- **`server/.env`**:
  - `GEMINI_API_KEY`: Valid Google AI Studio key starting with `AIzaSy...`
  - `FIREBASE_PROJECT_ID` & `FIREBASE_SERVICE_ACCOUNT_PATH`
  - `SESSION_SECRET_KEY`: 64-char hex string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
  - `CORS_ORIGIN`: `http://localhost:5173,http://127.0.0.1:5173`
- **`client/.env`**:
  - `VITE_API_BASE_URL=http://localhost:5000`
  - `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`

### 3. Install & Launch
```powershell
npm --prefix server install
npm --prefix client install
.\start_all.bat
```
Or launch individually via `.\run_server.bat` (port `5000`) and `.\run_client.bat` (port `5173`).

---

## Production & Docker Notes

1. **Backend Container (`server/Dockerfile`):**
   - Excludes secrets via `server/.dockerignore`, installs production dependencies plus Playwright Chromium (`npx playwright install chromium --with-deps`), runs headless (`HEADLESS=true`, `NODE_ENV=production`), and configures a `/api/health` Docker `HEALTHCHECK`.
   - Pass `GEMINI_API_KEY`, `SESSION_SECRET_KEY`, `FIREBASE_PROJECT_ID`, `CORS_ORIGIN`, and Firebase service account credentials securely via container runtime secrets.
2. **Pre-Deployment Verification Commands:**
   ```powershell
   npm --prefix client run build
   node -e "console.log(require('./server/utils/cryptoVault').runSelfTest())"
   node server/benchmarks/evaluator.js
   ```
