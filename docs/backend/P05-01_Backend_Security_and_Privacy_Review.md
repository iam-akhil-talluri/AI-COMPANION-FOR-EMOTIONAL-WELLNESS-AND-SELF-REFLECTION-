# Backend Security and Privacy Review

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Review area:** Authentication, authorization, data isolation, data minimization, logging, secrets and platform hardening  
**Document version:** 1.0  
**Review baseline:** `integration` branch, commit `9c4b239`, and the recorded test evidence to 29 November 2026

## 1. Purpose

This review evaluates the backend against the privacy and access requirements in the Requirements Matrix (PRIV-01, LOG-01, DATA-01) and the responsible AI policy in `docs/safety-and-responsible-ai/`. Like the frontend UX and accessibility review, it separates what is implemented in the source from what was specifically tested, and it is not a penetration test or a formal security certification.

## 2. Authentication and accounts

| ID | Area | Implementation | Evidence |
|---|---|---|---|
| SEC-01 | Pseudonymous accounts | Username and password only; no email, real name or other personal information is collected | Source (`schemas/auth.py`, `models.py`); Runs A, B, D |
| SEC-02 | Password storage | Argon2id hashes; rehash when parameters change | Source (`services/security.py`); `test_auth.py` |
| SEC-03 | No account probing | Wrong password and unknown user return the same `401` message; a dummy hash keeps timing similar | Source; Run D §3.1 |
| SEC-04 | Brute-force protection | 5 failed sign-ins per account and 20 per IP in 15 minutes; 10 registrations per IP per hour; 5 wrong admin codes per IP | Source (`api/auth.py`); Run A API-09, Run D §3.1 |
| SEC-05 | Tokens | HS256 JWT with user ID, role and `token_version`; 8-hour lifetime | Source; `test_auth.py` |
| SEC-06 | Sign-out revokes | Sign-out increments `token_version`, so every token for the account stops working | Run A API-11, Run D §3.1 |
| SEC-07 | Admin creation | Only by `scripts/create_admin.py` or with `ADMIN_REGISTRATION_CODE` (off when empty); admin passwords 12-128 characters | Run A SC-01 to SC-03; Run B §3.1 |
| SEC-08 | Production secret | `ENVIRONMENT=production` refuses to start without a `JWT_SECRET` of at least 32 characters; outside production a temporary random key is used, so tokens end at restart | Run A DP-03; source (`config.py`) |

## 3. Authorization and data isolation

| ID | Area | Implementation | Evidence |
|---|---|---|---|
| ISO-01 | Server-side roles | `require_admin` on every admin endpoint; the "Sign in as Administrator" option is checked by the server | Run A API-08, API-23; Run D AD-08 |
| ISO-02 | Ownership | Every query for user data filters by the signed-in user; another user's record answers `404`, the same as a missing one (no probing) | Run B §3.6; Run D §3.2-3.4 |
| ISO-03 | Export | `GET /api/sessions/export` returns only the caller's sessions, messages, journal and coping data | Run B §3.4, Run D §3.3 |
| ISO-04 | Search | History search covers only the caller's own titles and messages | Run B §3.6 |
| ISO-05 | Memory notes | Only the note owner sees them; administrators never do | Source (`api/memory.py`); `test_memory.py` |
| ISO-06 | Admin calling user endpoints | An administrator account can call user endpoints for its own data; the admin interface does not offer them | Noted in Run D §4; decision recommended before deployment |

## 4. Data minimization and user control

| ID | Area | Implementation |
|---|---|---|
| DM-01 | Retention | A background job deletes message text and memory notes of sessions inactive for more than `RETENTION_DAYS` (30), journal entries and drafts, coping activities, and empty sessions after a day; only session metadata is kept |
| DM-02 | No-transcript mode | `STORE_TRANSCRIPTS=false` stores no message text while replies still work |
| DM-03 | User deletion | Delete one session, delete all sessions, delete journal entries, forget one or all memory notes, turn memory off |
| DM-04 | Data portability | JSON export of everything the user has stored |
| DM-05 | Crisis content | Sessions with a high-risk message are never summarized; generic titles keep crisis wording out of History titles |
| DM-06 | AI exposure | Only the last 30 messages of the session and at most three short notes are sent to OpenAI; journal entries and coping data are never sent to the AI |
| DM-07 | Cascades | Deleting a user removes sessions, messages, journal, draft and coping rows |

## 5. Logging and analytics privacy

| ID | Area | Implementation | Evidence |
|---|---|---|---|
| LOG-01 | Event log content | 27 allowed event types; `detail` holds categories, risk levels and counts, capped at 200 characters | Source (`services/event_log.py`) |
| LOG-02 | No user text | No message text, journal text or usernames in `event_logs`, `safety_events` or `interactions` | Run A LG-02; Run B §3.6 (120 entries); Run D §3.5 (193 entries) |
| LOG-03 | Anonymized metrics | `safety_events` and `interactions` hold no user ID, so admin analytics are aggregate only | Source (`models.py`) |
| LOG-04 | Admin view | Admins see aggregate figures and event labels only, matching the architecture diagram's rule: no raw user message, raw AI response or unnecessary personal information | Run B §3.5; Run D §3.5 |

## 6. Secrets and configuration

| ID | Area | Implementation | Evidence |
|---|---|---|---|
| SC-01 | Environment only | `DATABASE_URL`, `JWT_SECRET` and `OPENAI_API_KEY` come from the environment and are never returned by an endpoint | Source (`config.py`) |
| SC-02 | Git hygiene | `.env`, `backend/.env`, database files and virtual environments are git-ignored; `.env.example` files hold placeholders only | Run A RS-01 to RS-03 |
| SC-03 | Browser | The OpenAI key is backend-only; the frontend never calls OpenAI | Source; frontend implementation report |
| SC-04 | Health endpoint | Reports status only, never configuration values or secrets | Run A API-01 |

## 7. Platform hardening

| ID | Area | Implementation | Evidence |
|---|---|---|---|
| PH-01 | Security headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cache-Control: no-store`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` | Run A API-02; Run D §3.6 |
| PH-02 | CORS | Only `CORS_ORIGINS`; other origins refused | Run A API-03; Run D §3.6 |
| PH-03 | Input limits | 256 KB bodies, 2,000-character messages, 5,000-character journal entries, 100-character search | Run B §3.2; Run D §3.2-3.4 |
| PH-04 | Output encoding | Message and journal text is returned as data; HTML in a message was shown as text and no script ran | Run B §3.2, §3.7; Run D §3.2 |
| PH-05 | Error handling | One `{code, detail}` shape; unexpected errors return `500 internal_error` without stack traces; details are logged with the request ID | Source (`middleware.py`, `errors.py`) |
| PH-06 | API docs | Interactive docs turned off in production | Run A DP-04 |
| PH-07 | Container | Non-root user, slim base image, health check | Dockerfile review (image not built) |
| PH-08 | Static analysis | Ruff with the Bandit-derived security rules (`S`) is clean | Run F |

## 8. Review outcome

The backend implements pseudonymous accounts, strong password hashing, revocable tokens, server-side roles, per-user data isolation, retention, user-controlled deletion and export, and privacy-preserving logs and analytics. The recorded test runs confirm isolation (`404` for other users' data), role checks (`403`/`401`), and the absence of user text and usernames in logs and analytics.

Items that remain open or untested:

1. **Rate limits are in memory and per process.** With several instances, a shared store (for example Redis) is needed for consistent limits.
2. **Admin access to user endpoints** needs a decision before deployment.
3. **No penetration test, dependency-vulnerability scan, or load test** is recorded.
4. **Production configuration** (secrets store, HTTPS termination, database credentials, CORS origin) is not covered by a recorded deployment test.
5. **MySQL** isolation and cascade behaviour are covered by the same code and tests but not by a recorded MySQL run.

The project documents privacy-aware implementation and the tests above; it does not claim a formal security certification.

## 9. Related documentation

- [P05-01_Backend_Implementation.md](P05-01_Backend_Implementation.md)
- [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md)
- `docs/safety-and-responsible-ai/P05-01_AI_Safety_and_Responsible_AI_Policy.md`
- `docs/requirements/P05-01_Requirements Matrix.xlsx` (PRIV-01, LOG-01, DATA-01)
