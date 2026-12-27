# EduCore SaaS — Project Context & AI Handoff Guide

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
