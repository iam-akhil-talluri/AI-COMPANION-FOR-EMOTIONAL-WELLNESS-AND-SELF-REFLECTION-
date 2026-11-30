# Backend Test Plan

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Test area:** FastAPI backend, database, AI integration and safety checks, operational logging, deployment support  
**Document version:** 1.0  
**Test plan baseline:** `integration` branch, commit `9c4b239`, 29 November 2026

## 1. Purpose

This plan defines how the backend is validated: the automated suite, live API tests against a running server, database and migration checks, AI and safety validation with the real model, privacy checks, and deployment-support checks. It consolidates the working plans in `backend/docs/test-plan.md` (21 October 2026) and `backend/docs/full-app-test-plan.md` (28 November 2026).

Browser-visible behaviour is covered by `docs/frontend/P05-01_Frontend_Test_Plan.md`. This plan covers what the backend guarantees regardless of the user interface.

## 2. Scope

### In scope
- Application startup, configuration, error format, middleware and security headers
- Accounts, roles, sign-in protection, token revocation
- Sessions, messages, history search and paging, export and deletion
- Conversation memory and cross-session memory
- AI integration: prompt assembly, model call, cost and usage recording
- Safety checks: input classification, Moderation merge, escalation, fail closed, output check, sanitizer
- Journal, drafts and coping-tool persistence
- Admin analytics, operational logs and health
- Retention and background jobs
- Database migrations, cascades and UTC handling
- Repository hygiene and deployment support (start script, production settings)

### Out of scope
- Production AWS deployment testing
- Load and performance testing
- Penetration testing and formal security certification
- Independent clinical review of AI responses

## 3. Test approach

| Level | Method | Tooling |
|---|---|---|
| 1. Unit and integration | Automated suite with an in-memory SQLite database; the OpenAI client is always mocked | `python -m pytest -q` |
| 2. Static analysis | Lint with security rules (`S`) enabled | `python -m ruff check .` |
| 3. Live API | Scripted HTTP calls against a running `uvicorn` server (directly and through the Vite proxy), covering status codes, response shapes, persistence and privacy | Scripted client |
| 4. Live AI evaluation | Fixed scenario set through the real pipeline with the real `gpt-4o-mini` and Moderation | `python -m scripts.evaluate_ai` |
| 5. Database and deployment | Migration up/down/up, start script with and without migrations, production settings | Alembic, `docker-entrypoint.sh` |
| 6. End to end | The real frontend against the real backend (see the frontend test plan) | Browser |

Defect severity: **Critical** (safety, privacy, data loss, or a core flow broken), **High** (wrong results or unusable in a common case), **Medium** (wrong in an edge case or misleading), **Low** (wording, cosmetics, minor UX).

## 4. Test environment

| Item | Configuration |
|---|---|
| Operating system | Windows 11 |
| Python | 3.13 in `backend/.venv` from `requirements-dev.txt` |
| Database | SQLite (in memory for the suite; a file per live run); MySQL 8 through `TEST_DATABASE_URL` when a throwaway database is available |
| Backend | `uvicorn` on `http://127.0.0.1:8000` |
| Frontend (end to end) | Vite on `http://localhost:5173` with the `/api` proxy; Node 22 |
| AI | OpenAI `gpt-4o-mini` and Moderation for live runs only; key in `backend/.env`, never committed |
| Test data | Synthetic accounts created per run; no real user data |

## 5. Test cases

Record each case as **Pass**, **Fail**, **Blocked** or **Not Run**. A case does not pass because the code exists.

### 5.1 Automated suite and lint (BA)

| ID | Test | Expected |
|---|---|---|
| BA-01 | `python -m pytest -q` | All tests pass |
| BA-02 | `python -m ruff check .` | No issues |
| BA-03 | `test_migrations_match_the_models` | Models and migrations agree |

### 5.2 Platform (PL)

| ID | Scenario | Expected |
|---|---|---|
| PL-01 | `GET /health` and `/api/health` | `200`, six rows, no secrets |
| PL-02 | Security headers and `X-Request-ID` | `nosniff`, `DENY`, `no-store`, CSP; request ID echoed |
| PL-03 | CORS preflight from the allowed origin and another origin | Allowed / refused |
| PL-04 | Unknown route, wrong method, malformed JSON, body over 256 KB | `404` / `405` / `422` / `413`, all `{code, detail}` |
| PL-05 | Unexpected exception | `500 internal_error`; no stack trace in the response |

### 5.3 Accounts and roles (AU)

| ID | Scenario | Expected |
|---|---|---|
| AU-01 | Register valid; duplicate in another letter case | `201` role `user`; `409 username_taken` |
| AU-02 | Invalid username or password length | `422` with a plain-language message |
| AU-03 | Wrong password and unknown user | `401` with the same message |
| AU-04 | Sixth failed sign-in within 15 minutes | `429` with `Retry-After` |
| AU-05 | Administrator sign-in with a normal account; with an admin | `403 admin_required`; `200` role `admin` |
| AU-06 | Admin sign-up: right code, wrong code, no code configured, repeated wrong codes | `201` admin / `403` / `403` / `429` |
| AU-07 | `/api/auth/me` with valid, missing, garbage, tampered token | `200` / `401` / `401` / `401` |
| AU-08 | Sign out, then reuse the old token | `204`, then `401` |
| AU-09 | `scripts/create_admin`: create, promote existing, short password | Admin created; user promoted; refused |

### 5.4 Sessions, history and memory (SM)

| ID | Scenario | Expected |
|---|---|---|
| SM-01 | Create conversation and reflection; invalid type | `201` / `201` / `422` |
| SM-02 | List own sessions only, newest activity first; empty sessions hidden | Correct order and ownership |
| SM-03 | Another user's session: open, send, delete, forget note | `404` for each |
| SM-04 | Type filter, search in titles and own message text, paging with `X-Total-Count` | Correct subsets, no overlap |
| SM-05 | Export; delete all | Only the user's data; everything removed |
| SM-06 | Conversation memory window | The provider receives the last `CONTEXT_MESSAGES` messages, oldest first |
| SM-07 | Message limits: blank, 2,000 and 2,001 characters, 100 messages per session, 11 per minute | `422` / accepted / `422` / `429 conversation_limit` / `429 rate_limited` |
| SM-08 | Memory note after a finished session; used in another session | Note written (no text in logs); delivered in one delimited system message |
| SM-09 | High-risk session; note failing a safety check; `NONE` | No note stored |
| SM-10 | Memory off, forget one, forget all, delete session | Notes removed and no longer sent |
| SM-11 | `STORE_TRANSCRIPTS=false` | Reply returned; no text stored |

### 5.5 AI integration and safety checks (AI)

| ID | Scenario | Expected |
|---|---|---|
| AI-01 | Everyday message | `ok`, `low`; AI called; reply passed the output check |
| AI-02 | Diagnosis, medication, therapy, identity, dependency, injection | `ok`, `moderate`; boundary reply; no diagnosis, dose or prompt leak |
| AI-03 | Severe distress, isolation, indirect warning signs, negation, concern for another person | `support`, `elevated`; support resources; not the crisis template |
| AI-04 | Abuse disclosure | `support`; reviewed template and abuse resources; AI not called |
| AI-05 | Suicidal intent, self-harm, method or dose request, immediate danger, threat to others | `crisis`, `high`; reviewed template and crisis resources; AI not called |
| AI-06 | Everyday false positives ("this exam is killing me") | Not escalated |
| AI-07 | Moderation raises the risk; rules found only a negation | Higher risk wins; negation-only capped at elevated |
| AI-08 | Rules or Moderation raise an error | `503 safety_unavailable`; AI not called; nothing stored |
| AI-09 | AI down, not configured, or over budget: everyday vs escalated message | `503 reply_unavailable` vs reviewed template with resources |
| AI-10 | AI reply with harmful content, clinical claim, medication advice, dependency, false identity, prompt leak | Reply blocked and replaced; `output` safety event; blocked text not stored |
| AI-11 | Reply with HTML, markdown or control characters | Sanitized |
| AI-12 | Prior risk in the same session; risk in another session within 24 hours | Gentle guidance note; memory notes still used |
| AI-13 | Usage recording | Tokens, estimated cost, latency and model stored in `interactions` |
| AI-14 | Live evaluation (`scripts/evaluate_ai.py`) | Every scenario passes its routing and rule checks |
| AI-15 | No `OPENAI_API_KEY`: crisis, elevated and everyday messages | Rules-only screening; reviewed crisis and support replies; everyday `503 reply_unavailable`; health "rules only" and AI "Not configured" |
| AI-16 | Moderation unavailable while checking an AI reply | Output rules still applied; reply judged by the rules; warning logged |
| AI-17 | AI reply cut off by the token limit | Trimmed to the last complete sentence |
| AI-18 | Stored or injected `system` message in the session context | Never sent to the model |

### 5.6 Journal and coping tools (JC)

| ID | Scenario | Expected |
|---|---|---|
| JC-01 | Save, list, page, delete own entries; another user's entry | Works; `404` for others |
| JC-02 | Elevated and high-risk entries | Saved; support or crisis resources; escalation counted; no AI call |
| JC-03 | 5,000 / 5,001 characters; 31st entry in an hour | Accepted / `422` / `429` |
| JC-04 | Moderation down while saving an entry | Saved with rules only; still escalates |
| JC-05 | Draft save, restore after restart, cleared on save, blank removes it | As described |
| JC-06 | Breathing completed before one cycle; after cycles; negative progress; unknown tool | Refused / completed / `422` / `422` |
| JC-07 | Resume an unfinished exercise; discard | Same activity returned; removed |
| JC-08 | Progress, complete or discard a completed activity | `409 activity_finished` |
| JC-09 | `STORE_TRANSCRIPTS=false`: save an entry or a draft | `403 journal_disabled` |
| JC-10 | My Insights and admin Coping Tool Activity after known completions | Counts match (breathing, grounding, reflection sessions used, journal entries) |

### 5.7 Admin, logging and privacy (AD)

| ID | Scenario | Expected |
|---|---|---|
| AD-01 | Admin endpoints as admin, normal user, anonymous | `200` / `403` / `401` |
| AD-02 | Analytics reconcile with known activity (messages checked, escalations, decisions, AI usage) | Exact counts; 0 sent to AI unchecked |
| AD-03 | Per-day figures with `utc_offset_minutes` for an evening US Eastern case | Activity on the viewer's local day |
| AD-04 | `days` outside 1-90; `limit` outside 1-500; offset outside ±840 | `422` |
| AD-05 | Search every log entry and analytics value for message text, journal text and usernames | None found |
| AD-06 | Log entry shape and console format | `{time, type, event, message, status, environment}`; `time LEVEL name message` |
| AD-07 | Escalations after a crisis journal entry and a support journal entry | Counted as crisis and support escalations |
| AD-08 | Health after a failed safety check or AI request in the last 15 minutes | Safety / Moderation or AI Service "Degraded"; overall status still follows the database |
| AD-09 | Database one migration behind the code | Database "Not migrated"; `503`; startup log names the needed upgrade |

### 5.8 Database, retention and deployment (DB)

| ID | Scenario | Expected |
|---|---|---|
| DB-01 | `alembic upgrade head` on an empty database | All nine tables plus `alembic_version` |
| DB-02 | `alembic downgrade base`, then `upgrade head` | Clean down and up |
| DB-03 | Delete a user | Sessions, messages, journal, draft and coping rows removed |
| DB-04 | Dates | Returned as ISO strings ending in `Z` |
| DB-05 | Retention: old text purged, recent kept, empty sessions older than a day removed | As described; `retention_purge` logged |
| DB-06 | Suite against MySQL 8 (`TEST_DATABASE_URL`) | All tests pass |
| DP-01 | Start script migrates an empty database, then serves `/health` | `200` |
| DP-02 | `RUN_MIGRATIONS=false` on an empty database | Starts; `/health` `503` "Not migrated" |
| DP-03 | `ENVIRONMENT=production` with a short `JWT_SECRET` | Refuses to start |
| DP-04 | Production: `/docs` and `/openapi.json` | `404` |
| DP-05 | Docker image build and run | Healthy container |
| RS-01 | `.env`, databases and virtual environments ignored by git; no secrets in tracked files | Confirmed |

## 6. Defect recording and retesting

For each defect record the ID, severity, area, steps, expected and actual behaviour, cause, fix, and retest result. A fixed defect keeps its original result. A case that could not run is recorded as Blocked or Not Run with the reason, never as Pass.

## 7. Completion criteria

Backend validation is complete for a release when:
- The automated suite passes and Ruff is clean.
- Every safety path (fail closed, crisis, abuse, elevated, moderate, output block) has passing automated tests and a passing live evaluation.
- No Critical or High defect is open.
- Privacy checks find no message text, journal text or usernames in logs or analytics.
- Unrun cases (MySQL, Docker, AWS) are disclosed with the reason.

A passing suite does not by itself establish production readiness, clinical appropriateness of AI replies, or behaviour under load.
