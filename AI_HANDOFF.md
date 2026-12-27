# EduCore SaaS — Project Context & AI Handoff Guide

## 1. Tech Stack & File Map
- **Repo:** `github.com/bdfactchenel-droid/educore-saas`
- **Live URL:** `https://educore-saas.bdfactchenel.workers.dev/app.html`
- **Config:** `wrangler.toml` (`[assets] directory = "./public/public"`, `DB` = D1 database, `AI` = Workers AI binding, `JWT_SECRET` var)
- **Backend Entry:** `src/index.ts` (Hono app; mounts modular routes before `app.all('/api/*')`)
  - `src/routes/campus.ts` -> `/api/campus/*` (Library, Transport, Hostel)
  - `src/routes/portals.ts` -> `/api/portals/*` (Student, Parent, Teacher Portals + Login linking)
  - `src/routes/ai.ts` -> `/api/ai/*` (Hybrid Workers AI + Gemini/Groq/OpenRouter + Live D1 RAG + Direct Question Bank/Notice/Diary save)
- **Frontend Root (`public/public/`):**
  - `public/public/app.html` (Core shell, role-based navigation, exposes `window.EC = { S, api, esc, refreshData, renderApp }`)
  - `public/public/mod_academics.js` -> `window.EduCoreAcademics`
  - `public/public/mod_campus.js` -> `window.EduCoreCampus`
  - `public/public/mod_portals.js` -> `window.EduCorePortals`
  - `public/public/mod_ai.js` -> `window.EduCoreAI`

## 2. Database & Architecture Rules (Important!)
- Always use `ORDER BY rowid DESC` instead of `ORDER BY created_at DESC` on D1 tables to prevent schema mismatch errors.
- New modules must auto-create their tables via `CREATE TABLE IF NOT EXISTS ...` (`ensure*Tables`) on first request.
- Keep new features modular (separate `src/routes/*.ts` + `public/public/mod_*.js`) instead of bloating `src/index.ts` or `app.html`.

## 3. Prompt to Continue in ANY AI
> "I am updating EduCore SaaS (Cloudflare Workers + Hono + D1 + Workers AI + Vanilla HTML/JS). Read the project architecture above. I want to add/improve [DESCRIBE FEATURE]. Do not rewrite unrelated files; build a modular route/script or give minimal edits compatible with `window.EC`."# EduCore SaaS — Project Context & AI Handoff Guide

## 1. Tech Stack & Deployment
- **Repo:** `github.com/bdfactchenel-droid/educore-saas`
- **Live URL:** `https://educore-saas.bdfactchenel.workers.dev/app.html`
- **Backend:** Cloudflare Workers + Hono (`src/index.ts`)
- **Database:** Cloudflare D1 (`DB` binding)
- **Frontend:** Static HTML/JS via `ASSETS` (`public/app.html`)
- **Auth:** Custom HS256 JWT (`JWT_SECRET`) + SHA-256 password hashing

## 2. Completed Modules (Verified Working)
1. **Multi-tenant SaaS & Super Admin:** Tenants, impersonation, feature flags, custom modules/web blocks, master backups, deleted student vault, tickets.
2. **School Core:** Branches, Academic Sessions, Students, Admissions, Attendance, Diaries, Fee Invoices, Ledger, Routines, Staff, Notices, Audit Logs.
3. **BD Board Examination & Result Engine:** Rule profiles, Grade profiles, Mark structures (1-paper & 2-paper combined), Component pass rules (CQ/MCQ/Practical), Mark entry & audit history, Tabulation & Merit generation, Automated engine tests (`/api/bd-exam/run-tests`).
4. **Academic Hub:** Question Bank, Question Paper Generator, Online Exams & Auto-grading, LMS (Courses, Materials, Assignments, Submissions), Certificates & Public Verification (`/verify/:code`).
   - *Note on D1 compatibility:* Tables use `ORDER BY rowid DESC` instead of `created_at` to avoid schema mismatch errors on older tables, with `ensureAcademicTables()` auto-fallback.

## 3. Pending Roadmap (Next Steps)
- [ ] **Step A: Modular Refactor Prep** (Mount new routes via `app.route()` without bloating `src/index.ts`)
- [ ] **Step B: Campus Operations** (`Library`, `Transport`, `Hostel` — DB auto-init + API + UI)
- [ ] **Step C: Role-Based Portals** (`Student Portal`, `Parent Portal`, `Teacher Portal` — restricted views & dedicated actions)
- [ ] **Step D: Built-in AI Assistant** (Exam/Lesson/Notice/Result helper using Workers AI or external API key + offline rule-based fallback)

## 4. Prompt to Continue in ANY Other AI (If Rate Limit Occurs)
> "I am building EduCore SaaS (Hono + Cloudflare Workers + D1 + Vanilla HTML/JS). Read the project context above. Right now I am working on [WRITE CURRENT STEP]. Attached is ONLY the specific route/UI file I want to update. Do not rewrite unrelated code; give me only the clean updated file or minimal diff."
