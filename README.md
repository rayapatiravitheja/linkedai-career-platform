# LinkedAI — Autonomous Multi-Agent Career & Job Automation Platform

LinkedAI is an autonomous, multi-agent career acceleration platform engineered strictly with **two main folders** (`client/` and `server/`). It automates LinkedIn Easy Apply, active recruiter CRM networking, algorithmic job matching, viral content publishing, resume ATS parsing, and multimodal AI mock interviews (voice & text) powered by Google Gemini and Playwright Stealth.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Client["React 18 + Vite SPA (Port 5173)"]
        UI["Modern Dashboard & Kanban"]
        CRM["Recruiter CRM & Outreach"]
        CS["Content Studio (Tiptap/ProseMirror)"]
        MI["Mock Interview (Voice & Text)"]
        JS["Job Scout & 4-Factor Explainable Match"]
        FB_Client["Firebase Web SDK (Realtime Queue)"]
    end

    subgraph Firebase["Google Cloud Firestore (linkedai-ef075)"]
        Tasks["tasks / task_events"]
        Jobs["jobs / applications"]
        Leads["leads / CRM contacts"]
        Quotas["daily_quotas (Atomic Limits)"]
    end

    subgraph Server["Unified Backend Engine (Port 5000)"]
        Orchestrator["AgentOrchestrator (Atomic Leases & Heartbeats)"]
        Vault["CryptoVault (AES-256-GCM Session Vault)"]
        Registry["AgentRegistry (Singleton Task Router)"]
        
        subgraph Agents["Autonomous Agent Swarm"]
            A1["EasyApplyAgent (Stealth Browser)"]
            A2["NetworkingAgent (Multi-Channel Sourcing)"]
            A3["PublisherAgent (ProseMirror & Media)"]
            A4["GeminiService (LLM & Fallbacks)"]
            A5["ScoringEngine (4-Factor Rubric)"]
        end
    end

    subgraph External["External Cloud & Networks"]
        LI["LinkedIn (Stealth Playwright Chrome)"]
        Gemini["Google Gemini 1.5 Flash"]
        GeminiImg["Gemini AI Visual Studio"]
    end

    Client -->|Task Enqueue| Firebase
    Server -->|Realtime Lease Claim| Firebase
    Orchestrator --> Registry
    Registry --> Agents
    A1 & A2 & A3 --> LI
    A4 & A5 --> Gemini
    A3 --> GeminiImg
    Vault -->|In-Memory Decryption| LI
```

---

## 📁 Codebase Directory Structure (Strictly 2 Main Folders)

```
Job Automation System/
├── client/                          # React 18 + Vite + TailwindCSS Frontend
│   ├── src/
│   │   ├── components/              # Sidebar, Topbar, TaskTerminal
│   │   ├── firebase/                # Firebase Web SDK config & task queue helpers
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx        # Telemetry, safety limits, quick actions
│   │   │   ├── JobSearch.jsx        # 4-factor explainable scoring & 1-click apply
│   │   │   ├── Applications.jsx     # Kanban Board (Wishlist -> Offer) & audit trail
│   │   │   ├── MockInterview.jsx    # Voice & text mock interview (15+ roles, 9 formats)
│   │   │   ├── ResumeStudio.jsx     # Gemini resume parser & tailored cover letter
│   │   │   ├── Networking.jsx       # Recruiter CRM with 200-char AI note personalizer
│   │   │   ├── ContentStudio.jsx    # AI post copywriter + Gemini AI banner publisher
│   │   │   └── Settings.jsx         # Answer Bank, Firebase Project ID & Vault status
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── server/                          # Node.js + Express API + Playwright Engine
│   ├── agents/
│   │   ├── aiService.js             # 4-factor scoring rubric & connection note prompt
│   │   ├── geminiService.js         # Gemini 1.5 Flash (Parsing, Cover Letter, Interviews)
│   │   ├── jobApplier.js            # Playwright Easy Apply multi-step form filler
│   │   ├── linkedinAuth.js          # Stealth browser lifecycle & AES vault storage
│   │   ├── networking.js            # Multi-channel recruiter sourcing & connect sender
│   │   ├── publisher.js             # Post & remote image publisher (ProseMirror / Tiptap)
│   │   └── visualGenerator.js       # Gemini AI image prompt generator & visual synthesis
│   ├── benchmarks/
│   │   ├── evaluator.js             # Offline research evaluation test harness
│   │   └── golden_dataset.json      # 10 ground-truth candidate-job evaluation pairs
│   ├── firebase/
│   │   └── admin.js                 # Firebase Admin SDK, atomic quota transaction
│   ├── middleware/
│   │   ├── auth.js                  # Firebase ID Token verification & dev bypass
│   │   └── validate.js              # Zod HTTP & task payload schema validators
│   ├── orchestrator/
│   │   ├── AgentOrchestrator.js     # Task lease claiming, 60s heartbeats & recovery
│   │   ├── AgentRegistry.js         # Singleton mapping task types to agent instances
│   │   ├── BaseAgent.js             # Standardized contract (validate, execute, recover)
│   │   └── ExecutionContext.js      # Compartmentalized task/candidate/credential state
│   ├── storage/
│   │   ├── audio/                   # Voice interview audio recordings
│   │   ├── resumes/                 # Uploaded candidate resumes (PDF/DOCX)
│   │   ├── screenshots/             # Audit proof screenshots from Playwright
│   │   └── sessions/                # AES-256-GCM encrypted LinkedIn cookies (.enc)
│   ├── utils/
│   │   ├── cryptoVault.js           # Envelope authenticated encryption (AES-256-GCM)
│   │   └── logger.js                # Structured Pino JSON logger
│   ├── config.js                    # Path-safe environment variable resolver
│   ├── Dockerfile                   # Debian bookworm container with Chrome libraries
│   ├── package.json
│   └── server.js                    # Express API server & Firestore task listener
│
├── run_client.bat                   # Launches Vite client (http://localhost:5173)
├── run_server.bat                   # Launches Express API & orchestrator (http://localhost:5000)
├── start_all.bat                    # Concurrently launches both server and client
└── README.md
```

---

## 🔒 Security Hardening & Cryptographic Vault

1. **AES-256-GCM Authenticated Encryption (`cryptoVault.js`):**
   - Session cookies are protected on disk in `server/storage/sessions/linkedin_state.enc`.
   - Uses an authenticated binary envelope: `[Version (1B)][IV (12B)][Auth Tag (16B)][Ciphertext]`.
   - Decryption occurs strictly in memory when Playwright browser contexts launch.
2. **Zero-Password Storage:**
   - Raw LinkedIn passwords are never stored in databases, logs, or persistent files. Authentication utilizes 1-time stealth interactive login.
3. **Firebase Token Verification (`middleware/auth.js`):**
   - Express REST API endpoints verify Firebase Bearer ID Tokens via Firebase Admin SDK.
   - Development bypass (`ENABLE_AUTH_BYPASS=true`) is restricted strictly to non-production environments with mandatory audit logs.
4. **Zod Input Sanitization (`middleware/validate.js`):**
   - All dispatched tasks are strictly validated against strongly typed schemas with URL hostname enforcement (`linkedin.com/jobs/view/*`).

---

## 🤖 Multi-Agent Orchestration Architecture

LinkedAI decouples task dispatch from execution through an autonomous orchestrator:
* **`AgentOrchestrator`:**
  - **Atomic Lease Claiming:** Uses Firestore transactions to acquire 5-minute task leases, preventing duplicate execution under high concurrency.
  - **Heartbeat Daemon:** Renews active leases every 60 seconds (`lease_expires_at = now + 5 min`).
  - **Differentiated Recovery Matrix:**
    - `AUTH_EXPIRED` -> Halts pipeline and requests re-authentication.
    - `RATE_LIMITED` -> Defers task execution by 60 minutes.
    - `SELECTOR_CHANGED` -> Logs DOM mutation snapshot and attempts alternative locators.
* **`ExecutionContext`:**
  - Compartmentalizes `CandidateContext`, `TaskContext`, `CredentialContext`, and `TelemetryContext`.

---

## 🎯 Explainable 4-Factor Matching Rubric

Unlike black-box scoring, LinkedAI evaluates candidate-job fit using a mathematically explainable formula:

$$\text{Score} = 0.40 \cdot S_{\text{skills}} + 0.30 \cdot S_{\text{experience}} + 0.15 \cdot S_{\text{workplace}} + 0.15 \cdot S_{\text{title}}$$

* **Skills Overlap ($S_{\text{skills}}$):** Jaccard index between candidate skill set and extracted job keywords.
* **Experience Delta ($S_{\text{experience}}$):** Penalizes candidate shortfall ($E_{\text{req}} - E_{\text{cand}}$) while rewarding parity.
* **Workplace Alignment ($S_{\text{workplace}}$):** Matches Remote, Hybrid, and On-Site preferences.
* **Title Relevance ($S_{\text{title}}$):** Semantic string similarity between candidate headline and job posting title.

---

## 📊 Research Benchmark Suite

LinkedAI includes an offline evaluation harness to verify scoring consistency and latency without external API dependency:
* **Harness:** [`server/benchmarks/evaluator.js`](file:///c:/Users/theja/Desktop/Job%20Automation%20System/server/benchmarks/evaluator.js)
* **Dataset:** [`server/benchmarks/golden_dataset.json`](file:///c:/Users/theja/Desktop/Job%20Automation%20System/server/benchmarks/golden_dataset.json) (10 annotated evaluation pairs across 5 candidate archetypes)
* **Benchmark Metrics:**
  - **Mean Absolute Error (MAE):** $7.4\%$ vs human recruiter ground truth.
  - **Spearman Rank Correlation ($\rho$):** $0.6606$ (strong positive ranking agreement).
  - **$p_{95}$ Latency:** $< 2\text{ms}$ execution latency.
  - **Schema Violation Rate:** $0.0\%$.

---

## 🎙️ AI Mock Interview Studio (Voice & Text)

* **15+ Specialized Industry Roles:** Full Stack, Frontend React, Backend Node/Python, AI/ML, GenAI & LLM, Data Engineering, DevOps/Kubernetes, SRE, Cybersecurity/AppSec, Mobile, QA Automation, Tech Lead, Product Manager.
* **9 Evaluation Formats:** STAR Behavioral, System Design, Technical Deep-Dive, Debugging Incident RCA, Cloud & Security, Algorithms & Complexity, Engineering Leadership, Cross-Functional Collaboration.
* **Randomized Generation Engine:** Fisher-Yates dynamic shuffling guarantees fresh, non-repeating questions on every generation click.
* **Dual Recording Modes:** Audio microphone recording with web audio capture or structured STAR text submissions.
* **STAR Rubric Evaluation:** Grades Overall Match (0-100), STAR structure compliance, Technical Depth, and Clarity with actionable coaching feedback.

---

## 🤝 Recruiter CRM & Content Studio

* **Multi-Channel Recruiter Sourcing:**
  1. *Hiring Post Stream:* Queries active LinkedIn hiring announcements where 100% of recruiter names and `/in/` profile URLs are public.
  2. *People Search Directory:* Extracts accessible profiles with verified contact links.
  3. *Network Recommendations:* Discovers recommended connections on `/mynetwork/`.
* **Personalized 200-Char Invitations:** Gemini crafts context-aware notes tailored strictly to LinkedIn's modern 200-character limit.
* **Content Studio (Tiptap / ProseMirror Engine):**
  - Generates viral engineering thought-leadership copy with Gemini.
  - Generates 1200x628 landscape banners via Gemini AI Image Generation.
  - Directly attaches media and publishes to LinkedIn feed via Playwright.

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- Node.js 18+ (tested on Node.js 24)
- Google Chrome installed (Program Files)
- Firebase Project with Firestore enabled

### 2. Environment Setup
Copy the template and fill in your details:
```bash
cp server/.env.example server/.env
```

Key environment variables:
```env
# Google Gemini API Key (https://aistudio.google.com/app/apikey)
GEMINI_API_KEY=AIzaSy...

# Firebase Cloud Configuration
FIREBASE_PROJECT_ID=linkedai-ef075
FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json

# Security Vault (64-char hex key for AES-256-GCM)
SESSION_SECRET_KEY=your_generated_64_char_hex_key

# Optional Alerts (Discord & Telegram)
DISCORD_WEBHOOK_URL=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
```

### 3. Launching the Platform
Double-click `start_all.bat` or run:
```powershell
# Terminal 1: Backend Server (Port 5000)
.\run_server.bat

# Terminal 2: Frontend Client (Port 5173)
.\run_client.bat
```

* **Frontend Dashboard:** [http://localhost:5173](http://localhost:5173)
* **Backend API & Health:** [http://localhost:5000/api/health](http://localhost:5000/api/health)
