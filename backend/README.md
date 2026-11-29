# Backend: AI Companion for Emotional Wellness & Self-Reflection

FastAPI + MySQL backend: accounts, conversation sessions and their memory,
operational logging, health checks and the Docker image for deployment.

> This system is not therapy, medical care, diagnosis, or crisis intervention.

IT 7993 Capstone, Fall 2026. Sponsor: Capgemini America, Inc. Team P05-01.

## What it does

- **Pseudonymous accounts**: username + password only (Argon2id hashes, JWT sign-in). No email, real name or other personal information. Roles `user` and `admin`; the login screen's "Sign in as Administrator" checkbox is enforced by the server. Administrators are created with `scripts/create_admin.py`, or from the sign-in page ("Create an administrator account") with the secret `ADMIN_REGISTRATION_CODE` (off when empty; wrong codes are rate-limited and logged). Administrator passwords need at least 12 characters either way.
- **Conversation and reflection sessions**: create, list (own sessions only), open, delete, and send messages.
- **Conversation memory**: messages are stored per session; the last `CONTEXT_MESSAGES` (default 30, about 15 exchanges) messages are passed to the reply provider with each new message. A retention job removes old text after `RETENTION_DAYS`.
- **Cross-session memory**: a short, safety-checked note per finished session; the newest notes from a user's other sessions go with each reply. On by default; users can turn it off and view or forget notes (`/api/memory`). Crisis sessions are never remembered.
- **Journal**: private journal entries from Coping Tools (`/api/journal`), safety-checked when saved (support or crisis resources for risky writing), never read by the AI, included in the export and removed after `RETENTION_DAYS`. The unsaved text is kept as a draft (`/api/journal/draft`), so it survives sign-out and restarts; saving the entry removes it.
- **Coping tools**: breathing and grounding progress per user (`/api/coping`): start or resume, save progress (full breathing cycles), complete (breathing needs one full cycle) or discard. Unfinished exercises show on Home ("Continue where you left off"); completed counts feed My Insights and the admin Coping Tool Activity card (breathing, grounding, reflection sessions used, journal entries). No text and no AI; own data only, included in the export, removed after `RETENTION_DAYS`.
- **History**: filter by type, search titles and message text, paging (`X-Total-Count`), export as JSON (`GET /api/sessions/export`) and delete all (`DELETE /api/sessions`).
- **Operational logging**: what happened (event type, level), never what anyone wrote. Admins read it at `GET /api/admin/logs`.
- Rate limits, length limits, one error format, security headers, request IDs, Alembic migrations, health check, Docker image.

## Safety and AI layer

Every message goes through `app/services/companion.py`, registered as the reply provider in `create_app()`:
input safety check (rules + OpenAI Moderation) → escalation decision → AI reply (OpenAI `gpt-4o-mini`) or a
reviewed crisis/support template → output check. If the safety check cannot run, the API **fails closed** with
`503 safety_unavailable` and nothing reaches the AI or the database. Set `OPENAI_API_KEY` in `.env` (never commit
it). Design, escalation table, prompt strategy, cost and validation: [`docs/ai-and-safety.md`](docs/ai-and-safety.md).
Live evaluation against the real model: `python -m scripts.evaluate_ai`.

## Quick start (local)

Requirements: Python 3.12+ (tested on 3.13) and MySQL 8.

```powershell
cd backend
python -m venv .venv                          # macOS / Linux: python3 -m venv .venv
.venv\Scripts\Activate.ps1                    # macOS / Linux: source .venv/bin/activate
python -m pip install -r requirements-dev.txt
copy .env.example .env                        # macOS / Linux: cp .env.example .env
```

Create an empty database once (MySQL Workbench or `mysql -u root -p`):

```sql
CREATE DATABASE wellness_companion CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'wellness_app'@'localhost' IDENTIFIED BY 'choose-a-password';
GRANT ALL PRIVILEGES ON wellness_companion.* TO 'wellness_app'@'localhost';
```

Edit `.env`:

```text
DATABASE_URL=mysql+pymysql://wellness_app:choose-a-password@localhost:3306/wellness_companion
JWT_SECRET=<output of: python -c "import secrets; print(secrets.token_urlsafe(48))">
```

Create the tables and an administrator, then run the API:

```powershell
python -m alembic upgrade head
python -m scripts.create_admin --username admin      # prompts for a password (12-128 characters)
python -m uvicorn app.main:app --reload
```

- API: http://127.0.0.1:8000, interactive docs: http://127.0.0.1:8000/docs
- Health: http://127.0.0.1:8000/health

After pulling new code, run `python -m alembic upgrade head` again. If you forget, the backend logs which migration the
database is at and which one the code needs, and `/health` reports the database as "Not migrated".

## Tests and lint

```powershell
python -m pytest -q          # SQLite in memory
python -m ruff check .
```

Run the same suite against a real, **empty, throwaway** MySQL database (all tables are dropped and recreated):

```powershell
$env:TEST_DATABASE_URL="mysql+pymysql://user:pass@localhost:3306/wellness_test"   # macOS / Linux: export TEST_DATABASE_URL=...
python -m pytest -q
```

## Docker

```powershell
docker build -t wellness-backend .
docker run --env-file .env -p 8000:8000 wellness-backend
```

The container applies migrations on start (`RUN_MIGRATIONS=false` turns that off when several instances start at
once) and reports health at `/health`.

## Project layout

```text
backend/
  app/
    main.py            app factory, middleware order, routers
    config.py          every setting (environment variables / .env)
    errors.py          one error shape: {"code", "detail"}
    middleware.py      unexpected-error guard, request size limit, request IDs, security headers
    api/               routes: auth, sessions (+ messages, export), memory, journal (+ draft), coping, logs (admin), health
    services/          conversation_service, chat_service, memory_service, journal_service, coping_service,
                       analytics_service, reply_provider, user_service, security,
                       rate_limiter, event_log, retention, health_service
    db/                SQLAlchemy models, UTC datetime type, engine/session
    schemas/           request and response models (the API contract)
  migrations/          Alembic migrations (MySQL schema history)
  scripts/             create_admin.py
  tests/
  Dockerfile, docker-entrypoint.sh
```

## Security

Never commit `.env`. Database credentials and the JWT secret are read from environment variables only and are
never returned by any endpoint. In production (`ENVIRONMENT=production`) the server refuses to start without a
strong `JWT_SECRET`, and the interactive API docs are turned off.
