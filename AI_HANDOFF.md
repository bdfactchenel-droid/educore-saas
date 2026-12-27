# EduCore SaaS — Project Context for AI Handoff

Use this file as a snapshot of the repository, not as proof that every feature has been tested or is live. Re-check the relevant code and current Git state before making changes or describing progress.

## Project snapshot

- **Repository:** `bdfactchenel-droid/educore-saas`
- **Default branch:** `main`
- **Reviewed source snapshot:** commit `cd2a380` (2026-12-27)
- **Purpose:** Multi-tenant school and college management SaaS.
- **Configured deployment:** Cloudflare Worker `educore-saas`; public URL is configured as `https://educore-saas.bdfactchenel.workers.dev/app.html`.
- **Current evidence:** Features listed below have corresponding source/UI code in the repository. Runtime deployment and end-to-end behavior were not verified during this review.

## Technology and services

- **Backend/runtime:** TypeScript on Cloudflare Workers.
- **HTTP framework:** Hono (`hono` dependency).
- **Database:** Cloudflare D1, exposed to the Worker as `DB`; base schema is in `schema.sql`, and several modules create their own tables on first request.
- **AI:** Cloudflare Workers AI binding `AI`; AI route code also supports external provider configuration. Keep provider credentials in secrets/settings, never in this file.
- **Static frontend:** HTML, CSS and plain JavaScript served through the Cloudflare `ASSETS` binding from `public/public`.
- **Authentication:** Custom HS256 JWT and password hashing implemented with Web Crypto; uses the `JWT_SECRET` Worker binding.
- **Deployment/configuration:** Wrangler (`wrangler` dev dependency), configured in `wrangler.toml`. A daily cron is configured for 20:00 UTC.
- **Package scripts:** `npm run deploy` only. No automated test, lint, or build script is defined in `package.json`.

## Source map

### Backend

- `src/index.ts` — Hono app, authentication, super-admin and core school APIs, Bangladesh board exam APIs, academic hub APIs, and route mounting.
- `src/routes/public_site.ts` — public landing/school sites and public-facing pages.
- `src/routes/campus.ts` — library, transport, and hostel APIs; mounted at `/api/campus`.
- `src/routes/portals.ts` — student, parent, and teacher portal APIs; mounted at `/api/portals`.
- `src/routes/ai.ts` — AI assistant APIs; mounted at `/api/ai`.
- `src/routes/academic_pro.ts` — academic/student operations APIs; mounted at `/api/academic-pro`.
- `src/routes/exam_suite.ts` — exam reporting and grand-final APIs; mounted at `/api/exam-suite`.
- `src/routes/student_suite.ts` — student-suite and certificate APIs; mounted at `/api/student-suite`.

### Frontend

- `public/public/app.html` — main application shell, navigation, API helper, authentication UI, and integration point for feature modules. It exposes shared application state/helpers through the `EC`/`window.EC` interface.
- `public/public/mod_academics.js` — question bank, online exams, LMS, certificates.
- `public/public/mod_campus.js` — library, transport, hostel.
- `public/public/mod_portals.js` — portal UI.
- `public/public/mod_ai.js` — AI assistant UI.
- `public/public/mod_academic_pro.js` — academic-pro UI.
- `public/public/mod_exam_suite.js` — exam-suite UI.
- `public/public/mod_student_suite.js` — student-suite UI.
- `public/public/logo.svg` — logo asset.

Some additional tracked files are nested unusually deep under `public/public/public/...`, `src/src/routes/...`, or at `public/mod_campus.js`. Their intended role is unclear; inspect references and deployment behavior before moving or deleting them.

## Features represented in the code

- **SaaS administration:** tenant management, impersonation, feature flags, custom modules/web blocks, backups, deleted-student vault, support tickets, and audit logs.
- **School operations:** branches, students, admissions, attendance, diaries, fee invoices, ledger, routines, staff/payroll, notices, custom records, and data export.
- **Bangladesh board exams:** rule/grade profiles, mark structures, mark entry, tabulation, and a `/api/bd-exam/run-tests` endpoint.
- **Academic hub:** question bank, paper generation, online exams/attempts, LMS courses/materials/assignments/submissions, certificates, and public certificate verification at `/verify/:code`.
- **Campus operations:** library, transport, and hostel.
- **Role-based portals:** student, parent, and teacher APIs/UI.
- **AI assistant:** assistant/settings/chat APIs, with school data used by the AI feature.
- **Public school site:** public information, admission application, and published-result APIs.

## Data and implementation conventions

- Preserve tenant isolation: authenticated handlers should use the authenticated user's `tenantId` and existing auth middleware.
- Follow the existing modular pattern: backend route in `src/routes/*.ts`, related frontend module in `public/public/mod_*.js`, then mount/load it through the existing app entry points.
- D1 queries commonly use `ORDER BY rowid DESC` for newest-first ordering; follow the surrounding code, especially for legacy tables.
- Feature modules may initialize their own tables with `CREATE TABLE IF NOT EXISTS` on request. Review schema initialization before adding duplicate tables to `schema.sql`.
- `wrangler.toml` declares bindings/configuration names. Do not copy secret values into documentation or commits; use Cloudflare secrets/settings for credentials.
- Keep edits focused. Avoid rewriting the large `src/index.ts` or `public/public/app.html` when an existing module is the appropriate place.

## Current project status and next work

This repository snapshot already contains the core and modular feature areas listed above. There is no separate issue/roadmap file or test/lint script in the package configuration, so agree on the next feature or bug with the user and verify its scope against the current code before implementation. Record newly verified progress here when it materially changes.

## Useful commands

- `npm run deploy` — deploy with Wrangler.
- `npx wrangler dev` — run the Worker locally (requires configured Cloudflare bindings/local D1 setup).
- `/api/bd-exam/run-tests` — source-defined board-exam test endpoint; it is not a substitute for a full automated test suite.

## Prompt for the next AI

> I am working on EduCore SaaS, a multi-tenant school-management application using Cloudflare Workers, Hono, D1, Workers AI, and a vanilla HTML/JavaScript frontend. First read `AI_HANDOFF.md` and inspect the current source; this document is only a snapshot. I want to work on: [describe task]. Preserve tenant isolation and existing architecture, make the smallest focused change, and do not claim a feature is tested or deployed unless you verify it.
