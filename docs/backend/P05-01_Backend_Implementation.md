# Backend Implementation

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Project sponsor:** Capgemini America, Inc.  
**Document version:** 1.0  
**Implementation baseline:** `integration` branch, commit `9c4b239` (backend source last changed in `ef0427c`, 28 November 2026); verified 29 November 2026

## 1. Purpose and scope

This document describes the backend of the AI Companion for Emotional Wellness & Self-Reflection application: the FastAPI service, its data model, the services behind each feature, background jobs, configuration, and how the backend is built, tested and run.

The AI integration and the safety-check pipeline are summarized in section 6 and documented in full in [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md). The endpoint contract is in [P05-01_Backend_API_Reference.md](P05-01_Backend_API_Reference.md).

The application is non-clinical. It does not provide diagnosis, treatment, medical advice, or emergency intervention, and it is not a substitute for professional mental health care.

## 2. Technology stack

All versions are pinned in `backend/requirements.txt` and `backend/requirements-dev.txt` and were confirmed against the source on 29 November 2026.

| Layer | Technology | Evidence in the source |
|---|---|---|
| Language | Python 3.12+ (developed and tested on 3.13) | `backend/pyproject.toml` (`requires-python = ">=3.12"`) |
| Web framework | FastAPI 0.156.4 | `requirements.txt`, `app/main.py` |
| ASGI server | Uvicorn 0.54.0 (`uvicorn[standard]`) | `requirements.txt`, `docker-entrypoint.sh` |
| Data access | SQLAlchemy 2.1.5 (ORM, typed `Mapped[...]` models) | `app/db/models.py`, `app/db/session.py` |
| Schema migrations | Alembic 1.20.0, six revisions `0001`-`0006` | `backend/migrations/versions/` |
| Databases | SQLite by default (`sqlite:///./data/app.db`); MySQL 8 through PyMySQL 1.2.3 | `app/config.py`, `backend/.env.example` |
| Validation and settings | Pydantic 2.14.1, pydantic-settings 2.16.1 | `app/schemas/`, `app/config.py` |
| Authentication | PyJWT 2.15.1 (HS256 access tokens) | `app/services/security.py` |
| Password hashing | Argon2id via argon2-cffi 25.1.0 | `app/services/security.py` |
| AI and moderation | OpenAI Python SDK 3.37.0; model `gpt-4o-mini`; OpenAI Moderation API | `app/services/ai_service.py`, `app/services/safety_service.py` |
| Tests | pytest 8.4.2, HTTPX 0.28.1 (FastAPI `TestClient`) | `requirements-dev.txt`, `backend/tests/` |
| Lint | Ruff 0.17.1 (rule sets E, F, W, I, B, UP, S, SIM, RUF) | `pyproject.toml` |
| Container | Python 3.13-slim image, non-root user, built-in health check | `backend/Dockerfile`, `backend/docker-entrypoint.sh` |

The project plan lists SQLite with SQLAlchemy and Alembic as the database layer. MySQL 8 is supported by the same code and migrations, but no MySQL run has been recorded (see [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md), section 7).

## 3. Backend project structure

The backend lives in `backend/` at the repository root.

| File or directory | Responsibility |
|---|---|
| `app/main.py` | App factory `create_app()`: middleware order, CORS, routers, registration of the reply provider, and the startup tasks (retention and memory jobs) |
| `app/config.py` | Every setting, read from environment variables or `.env` through pydantic-settings |
| `app/errors.py` | The single error shape `{"code", "detail"}` and its handlers |
| `app/middleware.py` | Unexpected-error guard, 256 KB request-size limit, request IDs, security headers |
| `app/logging_config.py` | Console log format (`time LEVEL name message`) |
| `app/api/` | Routes: `auth`, `sessions` (messages, export), `memory`, `journal` (and draft), `coping`, `logs` (admin logs and analytics), `health`; `deps.py` holds the sign-in and admin dependencies |
| `app/services/` | Business logic (section 5) |
| `app/db/models.py` | Nine SQLAlchemy tables (section 4) |
| `app/db/session.py`, `app/db/types.py` | Engine and session factory; a `UTCDateTime` column type so every stored time is UTC |
| `app/schemas/` | Pydantic request and response models: the API contract |
| `app/content/` | Reviewed content: `system_prompt.md`, `summary_prompt.md`, `safety_templates.json`, `crisis_resources.json` |
| `migrations/` | Alembic environment and revisions `0001`-`0006` |
| `scripts/create_admin.py` | Creates an administrator or promotes an existing user |
| `scripts/evaluate_ai.py` | Live AI response evaluation against the real model; writes `backend/docs/ai-response-evaluation.md` |
| `tests/` | 12 test modules, 361 tests (section 9) |
| `docs/` | Working documents: handoffs, integration notes, AI and safety design, test plans and reports |
| `Dockerfile`, `docker-entrypoint.sh` | Container image; migrations then server on start |
| `.env.example` | Every setting with placeholder values only |

## 4. Data model

The schema is created and changed only through Alembic. A test (`test_migrations_match_the_models`) fails if the models and the migrations disagree.

| Table | Purpose | Key columns | Added in |
|---|---|---|---|
| `users` | Pseudonymous accounts | `username`, `username_key` (lower-case, unique), `password_hash` (Argon2id), `role` (`user`/`admin`), `is_active`, `token_version` (sign-out revokes every token), `memory_enabled`, `last_login_at` | `0001`, `0003` |
| `sessions` | Conversation and reflection sessions | UUID `id`, `user_id` (cascade delete), `type`, `title`, `prompt`, `last_active`, `message_count`, `transcript_purged_at`, `summary` (memory note), `summary_updated_at`, `summarized_count` | `0001`, `0003` |
| `messages` | Messages of a session | `session_id` (cascade), `role` (`user`/`assistant`), `content`, `resource_kind` (the reviewed resource set shown with a reply) | `0001`, `0006` |
| `journal_entries` | Private journal entries from Coping Tools | `user_id` (cascade), `prompt`, `content` | `0004` |
| `journal_drafts` | One unsaved journal draft per user | `user_id` (unique, cascade), `prompt`, `content`, `updated_at` | `0005` |
| `coping_activities` | Breathing and grounding progress | `user_id` (cascade), `tool`, `status` (`in_progress`/`completed`), `progress` (breathing cycles), `completed_at` | `0005` |
| `safety_events` | Anonymized safety decisions | `session_id`, `stage` (`input`/`output`), `risk_level`, `category`, `action`, `source` (`rules`/`moderation`). No user ID, no text | `0002` |
| `interactions` | Anonymized per-reply metrics | `purpose` (`chat`/`summary`), `safety_checked`, `risk_level`, `status`, `used_ai`, `model`, token counts, `estimated_cost_usd`, `latency_ms`. No user ID, no text | `0002`, `0003` |
| `event_logs` | Operational event log | `event_type` (27 allowed types), `session_id`, `level` (`info`/`warning`/`error`), `detail` (max 200 characters, never user text), `environment` | `0001` |

Design points:

- **Ownership.** Every user-owned table references `users.id` with `ON DELETE CASCADE`. Every query for user data filters by the signed-in user, and another user's record answers `404 not_found`, the same as a record that does not exist.
- **Anonymized metrics.** `safety_events` and `interactions` hold no user ID and no text, so they survive session deletion and still feed the admin dashboard without exposing anyone.
- **UTC.** All times are stored in UTC and returned as ISO strings ending in `Z`.

## 5. Services

| Service | Responsibility |
|---|---|
| `user_service.py` | Registration and lookup; username rules (3-32 characters, case-insensitive); password length 8-128 (12-128 for administrators) |
| `security.py` | Argon2id hashing (with a dummy hash so unknown users take as long as wrong passwords); HS256 JWTs carrying user ID, role and `token_version` |
| `conversation_service.py` | Create, list, search, page, open and delete sessions; default titles from the first six words; recent context for the AI; empty sessions hidden from History |
| `chat_service.py` | The message endpoint: validation, rate limits, conversation limit, loading memory notes and prior-risk flags, calling the reply provider, storing both messages and the anonymized metrics. Nothing is stored unless a reply is returned |
| `reply_provider.py` | The integration point between the platform and the AI layer: the `Reply`, `ReplyContext`, `Usage` and `SafetyEventRecord` types and the `ReplyUnavailableError` / `SafetyUnavailableError` errors |
| `companion.py` | The registered reply provider: safety check, escalation, AI reply, output check (section 6) |
| `safety_service.py` | Rule-based input classifier, OpenAI Moderation merge, output check, output sanitizer |
| `ai_service.py` | Prompt assembly, OpenAI chat call, token usage and cost estimate, memory and guidance messages |
| `memory_service.py` | Cross-session memory notes: when to write them, safety checks on every note, user controls |
| `journal_service.py` | Journal entries and drafts; safety screening on save; 30 entries per hour per user |
| `coping_service.py` | Breathing and grounding start, progress, complete (breathing needs at least one full cycle), discard |
| `analytics_service.py` | Admin analytics: overview, session frequency, safety decisions, escalations, AI usage and cost, coping activity; per-day figures in the viewer's time zone |
| `event_log.py` | Writes operational events (27 allowed types) and formats them for the admin log view |
| `health_service.py` | Six health rows; database "Not migrated" when tables are missing; Safety and AI rows judged from recent requests without calling OpenAI |
| `rate_limiter.py` | In-memory sliding-window limiter (per process) |
| `retention.py` | Deletes text older than `RETENTION_DAYS` and empty sessions older than one day |

## 6. AI integration and safety pipeline (summary)

Every message sent to `POST /api/sessions/{id}/messages` passes through `chat_service` and then the companion reply provider:

1. **Input safety check:** deterministic rules plus OpenAI Moderation; the higher risk of the two wins.
2. **Fail closed:** if the check cannot run, the API answers `503 safety_unavailable`; the AI is not called and nothing is stored.
3. **Escalation by risk level:** `high` → reviewed crisis template and crisis resources, no AI call; abuse disclosure → reviewed template and abuse resources, no AI call; `elevated` → AI reply with a support note and support resources; `moderate` → AI reply with a boundary note; `low` → normal AI reply.
4. **AI reply:** OpenAI `gpt-4o-mini` with a short static system prompt, the last 30 messages of the session, at most three memory notes from the user's other sessions, and a one-line guidance note only when needed.
5. **Output check** on every AI reply (rules plus Moderation); a failing reply is replaced by reviewed text and recorded as a blocked output.
6. **Sanitize** (no HTML, markdown or control characters; length cap) and return `{status, response, risk_level, resources}`.

Crisis support never depends on the AI: with no API key, the AI unavailable, or the monthly budget reached, elevated and high-risk messages still receive the reviewed response and resources. The full design, prompt strategy, cost controls, and the live evaluation (46/46 scenarios passed on 29 November 2026) are in [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md).

## 7. Feature implementation

| Feature | Backend implementation |
|---|---|
| Accounts | Pseudonymous username and password only; no email or real name. Roles `user` and `admin`. The "Sign in as Administrator" option is enforced by the server (`403 admin_required`). Administrators are created with `scripts/create_admin.py` or from the sign-in page with `ADMIN_REGISTRATION_CODE` (off when empty) |
| Sign-in protection | 5 failed sign-ins per account and 20 per IP in 15 minutes; 10 registrations per IP per hour; 5 wrong administrator codes per IP |
| Sign-out | Increments `token_version`, so every token issued to that account stops working |
| Sessions | Conversation and reflection sessions; a reflection keeps its prompt and title. Conversation titles come from the first six words of the first everyday message; greetings and escalated messages never become titles. History search covers titles and the user's own message text; paging with `X-Total-Count`; type filter |
| Conversation memory | The last `CONTEXT_MESSAGES` (30) messages of the session go to the AI with each new message |
| Cross-session memory | A short safety-checked note (at most 60 words) per finished session; the newest 3 notes from the user's other sessions go with each reply. On by default; users can view notes, forget one, forget all, or turn memory off. Sessions with a high-risk message are never summarized |
| Journal | Private entries (5,000 characters, 30 per hour), safety-screened on save (rules only if Moderation is down); the entry is always saved; elevated entries return support resources and high-risk entries return crisis resources. No AI reads journal entries. Drafts autosave, survive sign-out and restarts, and are deleted when the entry is saved. With `STORE_TRANSCRIPTS=false` the journal answers `403 journal_disabled` |
| Coping tools | Box breathing (4-second phases, 16-second cycles; at least one full cycle to complete) and 5-4-3-2-1 grounding. Progress per user, resumable from Home ("Continue where you left off"); finished activities cannot be changed (`409 activity_finished`); breathing completed too early answers `409 activity_not_ready`. Completion counts feed My Insights and the admin Coping Tool Activity card. No text and no AI |
| History export and delete | `GET /api/sessions/export` (10 per hour) returns the user's sessions, messages, journal entries and coping data as JSON; `DELETE /api/sessions` removes all sessions |
| Admin analytics | Overview, session frequency, safety decisions, escalations (chat and journal), AI usage and cost (with daily token and cost series, cost by model, month-to-date budget use), memory summary cost, coping activity; `days` 1-90 and the viewer's `utc_offset_minutes`. Figure definitions: [P05-01_Backend_Analytics_Coping_and_Memory.md](P05-01_Backend_Analytics_Coping_and_Memory.md) |
| My Insights | Computed in the browser from the user's own sessions plus coping counts from `GET /api/coping` |
| Operational logging | 27 event types (for example `chat_request`, `escalation_triggered`, `safety_unavailable`, `response_blocked`, `journal_saved`); never message text, journal text or usernames |
| Health | `/health` and `/api/health`: Backend / API, Database (Healthy, Not migrated, Unavailable), Logging, Safety / Moderation and AI Service (Healthy, Degraded after a failure in the last 15 minutes, Not configured). Status `503` while the database is unreachable, missing tables, or behind the newest migration; the AI does not affect readiness. The startup log says when `alembic upgrade head` is needed |
| Retention | Background job at startup and every `RETENTION_INTERVAL_HOURS` (24). With `RETENTION_DAYS` (30) it deletes old message text and the session's memory note (session metadata is kept), old journal entries and drafts, old coping activities, and empty sessions older than one day |
| Without an API key | Safety runs on the rules alone; crisis and support replies still work; everyday messages answer `503 reply_unavailable`; memory notes are not written |
| Transcript storage switch | `STORE_TRANSCRIPTS=false` keeps no message text at all while replies still work |

## 8. Platform protections

| Protection | Implementation |
|---|---|
| Error format | Every error is `{"code", "detail"}`; `detail` is written for users; stack traces are never returned (`500 internal_error`) |
| Request size | Bodies over 256 KB are refused with `413 payload_too_large` |
| Security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and on API responses `Cache-Control: no-store` and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` |
| Request IDs | Every response carries `X-Request-ID` (echoed when the client sends one) |
| CORS | Only the origins in `CORS_ORIGINS` (default `http://localhost:5173`) |
| Message limits | 2,000 characters per message, 100 messages per session, 10 messages per minute and 120 per hour per user |
| Production mode | `ENVIRONMENT=production` refuses to start without a `JWT_SECRET` of at least 32 characters and turns off the interactive API docs. Outside production, a missing secret is replaced by a temporary random key, so sign-ins end when the server restarts |
| Secrets | Database credentials, `JWT_SECRET` and `OPENAI_API_KEY` come only from the environment and are never returned by any endpoint; `.env` is git-ignored |

## 9. Build, test and execution

### 9.1 Local setup

From `backend/`:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
copy .env.example .env
python -m alembic upgrade head
python -m scripts.create_admin --username admin
python -m uvicorn app.main:app --reload
```

The API runs at `http://127.0.0.1:8000`, with interactive documentation at `/docs` outside production and health at `/health`. If `DATABASE_URL` is empty, a SQLite file at `backend/data/app.db` is used. `OPENAI_API_KEY` is needed for everyday AI replies; without it, everyday messages answer `503 reply_unavailable` while support and crisis messages still get the reviewed response.

### 9.2 Tests and lint

```powershell
python -m pytest -q
python -m ruff check .
```

The suite runs against an in-memory SQLite database and never calls the real OpenAI service (the client is mocked). On 29 November 2026 it gave **361 passed** and Ruff reported no issues. Setting `TEST_DATABASE_URL` runs the same suite against an empty, throwaway MySQL database.

The live evaluation against the real model is a separate, paid run:

```powershell
python -m scripts.evaluate_ai
```

### 9.3 Container

```powershell
docker build -t wellness-backend .
docker run --env-file .env -p 8000:8000 wellness-backend
```

The image runs as a non-root user, applies migrations on start (`RUN_MIGRATIONS=false` turns that off when several instances start together), and checks `/health` every 30 seconds. The Docker build has not been run in a recorded test (Docker was not available on the test machine).

## 10. Known limitations

- **Rate limits are per process.** The limiter is in memory; with several backend instances, limits apply per instance unless a shared store such as Redis is added.
- **English-only rules.** The safety rules are English; OpenAI Moderation adds some multilingual coverage.
- **U.S.-only resources.** Crisis and support resources are U.S. numbers and must be re-verified before each demo.
- **Context window.** Within a session, turns older than the last 30 messages are not sent to the AI.
- **Not yet recorded:** MySQL 8 test run, Docker image build, and AWS deployment testing.
- **Administrator accounts can call user endpoints.** The admin interface does not offer them; a decision is recommended before deployment.
- **RAG.** No retrieval or knowledge-base code is part of the `integration` backend.

## 11. Related documentation

- [P05-01_Backend_API_Reference.md](P05-01_Backend_API_Reference.md)
- [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md)
- [P05-01_Backend_Analytics_Coping_and_Memory.md](P05-01_Backend_Analytics_Coping_and_Memory.md)
- [P05-01_Backend_Code_Review.md](P05-01_Backend_Code_Review.md)
- [P05-01_Backend_Test_Plan.md](P05-01_Backend_Test_Plan.md)
- [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md)
- [P05-01_Backend_Security_and_Privacy_Review.md](P05-01_Backend_Security_and_Privacy_Review.md)
- [P05-01_Backend_Change_Log.md](P05-01_Backend_Change_Log.md)
- `backend/README.md` and `backend/docs/`
- `docs/frontend/`, `docs/process-flows/`, `docs/safety-and-responsible-ai/`
