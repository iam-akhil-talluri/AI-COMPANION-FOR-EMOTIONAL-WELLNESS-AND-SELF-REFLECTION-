# Backend Change Log and Work Summary

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Project sponsor:** Capgemini America, Inc.  
**Document version:** 1.0  
**Baseline:** `integration` branch, commit `9c4b239`, 29 November 2026

## 1. Purpose

This document gathers the backend, AI integration and safety-check work in the order it was done, with the commit, the features added, the tests and evaluations run, and the defects fixed at each step. It gives a reviewer one place to see how the backend reached its current state.

## 2. Roles

From the project plan (`docs/project-planning/P05-01_ProjectPlan (1).docx`):

| Member | Responsibility relevant to the backend |
|---|---|
| Akhil Sai Talluri (AT) | Backend, database, repository setup, session management and conversation memory, logging, deployment support, AI integration and AI-related safety validation |
| Emmanuel Kofi Mensah (EM) | AI behaviour, prompt design, conversational workflow |
| Shaheed Campbell (SC) | System architecture, escalation from the system side, API and service integration, deployment architecture |
| Korey Owens (KO) | Functional testing, moderation, QA and final validation |
| Cynthia Lakshminarayanan (CL) | Requirements, frontend and UX, error and safety messages, analytics dashboard |

The backend commits on the `integration` branch listed below were authored from Akhil's account.

## 3. Timeline

| Date | Commit | Change |
|---|---|---|
| 22 Oct 2026 | `0a40b1b` | **FastAPI backend.** Accounts (Argon2id, JWT, roles), sessions and messages, conversation memory window, operational event log, health check, rate and size limits, security headers, request IDs, one error format, retention job, Alembic migration `0001`, `create_admin` script, Dockerfile and start script, automated tests. 55 files |
| 22 Oct 2026 | `19ee562` | **Frontend connected to the API** (API client, auth and chat services, Vite proxy) |
| 22 Oct 2026 | `8c2d655` | Handoff documents for the frontend and AI owners, backend test plan and test report (Run A, 21 Oct: 76 cases run, 5 defects fixed, 82 tests passing) |
| 22 Oct 2026 | `9aba4d0` | **AI integration and safety layer.** Rule classifier with OpenAI Moderation, risk levels and escalation, fail closed (`503 safety_unavailable`), reviewed crisis and support templates and resources, OpenAI `gpt-4o-mini` replies with a static system prompt and guidance notes, output check and sanitizer, `support`/`crisis` statuses and `resources` in the API, `safety_events` and `interactions` tables (migration `0002`), admin analytics with AI usage and cost charts, Safety and AI health rows. 40 files |
| 29 Oct 2026 | `18a85a5` | **Cross-session memory and richer History API.** Safety-checked memory notes, memory settings and forget endpoints, History type filter, search, paging (`X-Total-Count`), export, delete all (migration `0003`) |
| 29 Oct 2026 | `80f2661` | Frontend: searchable History and memory panel |
| 29 Oct 2026 | `9f35b03` | Memory documentation and memory evaluation scenarios |
| 29 Oct 2026 | `351ca6b` | Companion picks up from the most recent memory note when a user greets it or says they are back |
| 30 Oct 2026 | `cab2f02` | **Journal and admin creation.** Journal entries with safety screening (migration `0004`), administrator sign-up with `ADMIN_REGISTRATION_CODE`, output-check refinements for false clinical-claim matches, risk-elsewhere guidance that keeps using memory notes (Run B D-2) and `NONE` for empty memory notes (Run B D-3), live evaluation script and report, end-to-end report (Run B) and conversation transcripts (Run C) |
| 28 Nov 2026 | `ef0427c` | **Analytics persistence, coping tools and fixes.** Coping-tool progress and journal drafts (migration `0005`), stored resource sets per message (migration `0006`), coping activity in admin analytics, viewer time zone for per-day figures, indirect warning-sign escalation, negation cap for Moderation, the 13 fixes from the full-application run (Run D), 27 new tests (361 total). 42 files |
| 29 Nov 2026 | — | Live AI evaluation re-run: **46/46 passed** (Run E) |
| 29 Nov 2026 | — | Backend documentation added under `docs/backend/`; suite re-run on the baseline: 361 passed, Ruff clean (Run F) |
| 29 Nov 2026 | — | Final code review against all documentation: feature reference for analytics, coping tools and memory added; 12 findings recorded in [P05-01_Backend_Code_Review.md](P05-01_Backend_Code_Review.md) |

## 4. Work by area

### 4.1 Platform and data

- FastAPI app factory with ordered middleware, a single error shape and production safeguards.
- Nine tables across six migrations, user-owned data cascading from `users`, UTC timestamps.
- Retention job for text older than 30 days and for empty sessions.
- Health endpoint that reports "Not migrated" until the schema exists.

### 4.2 Accounts and access

- Pseudonymous registration and sign-in, administrator path enforced by the server, revocable tokens.
- Sign-in, registration and admin-code rate limits.
- Administrator creation by script or by a secret registration code.

### 4.3 Sessions, history and memory

- Conversation and reflection sessions, titles from the first six words, empty sessions hidden.
- Search, filter, paging, export and delete-all for History.
- A 30-message conversation context and safety-checked cross-session memory notes with user controls.

### 4.4 AI integration

- Companion reply provider registered at startup; OpenAI `gpt-4o-mini` with timeouts, retries, output cap and temperature settings.
- Short static system prompt with per-reply guidance only when needed; memory notes in a delimited background message.
- Token, latency and cost recording; optional monthly budget; admin Cost & AI Usage figures.
- Live evaluation script with 46 scenarios.

### 4.5 Safety checks

- Input check: rules plus Moderation, higher risk wins, negation and third-person spans, indirect warning signs, prompt-injection detection.
- Escalation: crisis and abuse answered with reviewed templates and no AI call; elevated and moderate answered by the AI with support or boundary notes.
- Fail closed when the check cannot run; crisis support independent of the AI.
- Output check on every AI reply and memory note; sanitizer.
- Same screening for journal entries, without any AI reply.

### 4.6 Journal and coping tools

- Private journal entries and drafts, screened on save, excluded from the AI and from memory.
- Breathing and grounding progress, resumable, counted in My Insights and admin analytics.

### 4.7 Logging and analytics

- 27 operational event types without user text.
- Anonymized `safety_events` and `interactions` tables.
- Admin analytics: overview, session frequency, safety decisions, escalations, AI usage and cost, coping activity, in the viewer's time zone.

## 5. Testing and evaluation history

| Run | Date | Scope | Result |
|---|---|---|---|
| A | 21 Oct 2026 | Backend and first frontend integration | 76 of 78 cases run and passed; 5 defects fixed; 82 tests |
| B | 29 Oct 2026 | Full application with the real model, journal | 276 tests; 45/45 live scenarios; 7 defects, 6 fixed (the seventh fixed in Run D) |
| C | 30 Oct 2026 | Multi-turn conversations with the real model | 61/61 checks |
| D | 28 Nov 2026 | Full application, user and admin, API and browser | 88 API checks (80 passed, 4 failed, 4 informational); 13 defects, all fixed and retested; 361 tests |
| E | 29 Nov 2026 | Live AI evaluation | 46/46 |
| F | 29 Nov 2026 | Suite and lint on the baseline commit | 361 passed; Ruff clean |

Details are in [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md).

## 6. Open items

| Item | Status |
|---|---|
| MySQL 8 test run | Not run |
| Docker image build | Not run |
| AWS deployment test | Not covered by these runs |
| Crisis resource numbers | Re-verify with the team before the demo |
| Shared rate-limit store for several instances | Not implemented (in-memory limiter) |
| Administrator access to user endpoints | Decision pending |
| RAG / knowledge base | Not part of the `integration` backend |
| `backend/docs/ai-and-safety.md` figures (34/34, 8-message context) | **Fixed** 29 November 2026 (CR-03): now 46/46 and 30 messages |
| Requirements Matrix DEP-01 and SCOPE-01 | Marked passed / implemented without matching evidence in `integration` (CR-01) |
| Old filenames in docs READMEs; empty deployment and testing READMEs | Links broken on GitHub (CR-11, CR-12) |
