# LinkedAI — Autonomous Career, Job Automation & Mock Interview Platform

An AI-powered career automation platform built strictly with **two main folders** (`client` and `server`), featuring **Firebase as client/cloud backend**, **Google Gemini LLM** for resume parsing, tailored cover letters, and real-time **voice & text mock interviews**.

---

## 🏛️ Codebase Structure (Strictly 2 Main Folders)

```
Job Automation System/
├── client/                     # Modern React 18 + Vite SPA Frontend
│   ├── src/
│   │   ├── components/         # Sidebar, Topbar, TaskTerminal
│   │   ├── firebase/           # Firebase Web SDK config & task queue helpers
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx        # Telemetry, safety limits, quick actions
│   │   │   ├── JobSearch.jsx        # LinkedIn Easy Apply scout & 1-click apply
│   │   │   ├── Applications.jsx     # Kanban Board (Wishlist -> Offer) & table
│   │   │   ├── MockInterview.jsx    # Voice Audio & Text Mock Interview with Gemini
│   │   │   ├── ResumeStudio.jsx     # Gemini Resume Parser & Tailored Cover Letter
│   │   │   ├── Networking.jsx       # Recruiter CRM with 300-char AI note editor
│   │   │   ├── ContentStudio.jsx    # Viral post copywriter + Flux AI banners
│   │   │   └── Settings.jsx         # Answer Bank, Firebase Project ID & Security
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── server/                     # Unified Cloud Backend Server
│   ├── agents/
│   │   ├── geminiService.js    # Gemini 1.5 Flash (Resume Parsing, Cover Letters, Mock Interview Evaluation)
│   │   ├── jobApplier.js       # Playwright LinkedIn Easy Apply form filler & scout
│   │   ├── linkedinAuth.js     # Stealth session manager & interactive auth
│   │   ├── networking.js       # Recruiter prospect finder & invitation sender
│   │   ├── publisher.js        # Post publisher
│   │   └── visualGenerator.js  # Flux AI banner visual creator
│   ├── firebase/
│   │   └── admin.js            # Firebase Admin SDK & real-time queue listener
│   ├── storage/
│   │   ├── audio/              # Voice interview recordings
│   │   ├── resumes/            # Local resume documents (PDF/DOCX)
│   │   ├── screenshots/        # Playwright submission proofs
│   │   └── sessions/           # Encrypted cookies (linkedin_state.json)
│   ├── config.js
│   ├── package.json
│   └── server.js               # Express REST API (port 5000) + Task Queue Consumer
│
├── run_client.bat              # Starts React frontend (http://localhost:5173)
├── run_server.bat              # Starts Express + Playwright + Gemini server (http://localhost:5000)
├── start_all.bat               # Concurrently launches both modules in separate windows
└── README.md
```

---

## 🔐 Strict Security Measures & Data Privacy Protocols

1. **Zero-Password Storage**:
   - LinkedIn user passwords are never stored in databases, logs, or plain text.
   - Authentication is performed via an interactive 1-time stealth browser session. Encrypted session cookies are preserved locally in `server/storage/sessions/linkedin_state.json`.
2. **Local Vault Isolation**:
   - Voice mock interview audio files and uploaded resume documents are isolated strictly within `server/storage/` with local filesystem access, preventing public bucket exposure.
3. **Logging Shield & Redaction**:
   - Backend logging middleware automatically filters out sensitive tokens, authorization headers, and personal credentials.
4. **CORS & Domain Hardening**:
   - Strict CORS restricts backend access to authorized client origins (`http://localhost:5173`).

---

## 🎙️ AI Mock Interview Studio (Voice & Text)

- **Input Modes**:
  - **Record Audio**: Built-in browser `MediaRecorder` captures candidate responses with timer and visual feedback.
  - **Type Text**: Candidate can type structured responses using the **STAR** framework (Situation, Task, Action, Result).
- **Gemini Evaluation**:
  - Scores answers on Overall Match (1-100%), STAR Framework adherence, Technical Depth, and Communication Clarity.
  - Generates specific strengths, actionable coaching improvements, and exemplary model answer angles.

---

## 📄 Gemini Resume Parser & Tailored Cover Letters

- **Resume Parsing**:
  - Extracts full name, headline, years of experience, technical skills, and ATS formatting score.
  - 1-click **"Sync to Answer Bank"** immediately loads skills into your Easy Apply automation profile.
- **Tailored Cover Letter**:
  - Enter Target Job Title, Company, and Job Description.
  - Gemini writes a persuasive, ATS-optimized cover letter matching your background to the company's needs.

---

## ⚙️ Firebase Project Setup (Update Later)

Your Firebase project configuration can be updated anytime without modifying code:
1. Open the UI at `http://localhost:5173` and click **"Answer Bank & Setup"** in the sidebar.
2. In the **Firebase Cloud Backend Project** section, paste your new Firebase Project ID and click **"Update Project ID"**.
3. Alternatively, update `FIREBASE_PROJECT_ID` in `server/.env`.

---

## 🚀 Quick Start

Double-click `start_all.bat` or run:
```cmd
.\start_all.bat
```
- **Client Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend API & Task Server:** [http://localhost:5000](http://localhost:5000)
