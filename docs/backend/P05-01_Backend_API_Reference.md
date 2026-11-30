# Backend API Reference

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Project sponsor:** Capgemini America, Inc.  
**Document version:** 1.0  
**API baseline:** `integration` branch, commit `9c4b239`; route list taken from `backend/app/api/` on 29 November 2026

## 1. Purpose

This document lists every endpoint of the FastAPI backend, the request and response shapes the frontend relies on, and the error codes it must handle. Outside production, the live, machine-generated contract is available at `http://127.0.0.1:8000/docs` (OpenAPI).

## 2. General rules

| Rule | Detail |
|---|---|
| Base path | All application endpoints start with `/api`. `/health` is also served at the root for load balancers |
| Format | JSON in and out (`Content-Type: application/json`) |
| Authentication | `Authorization: Bearer <token>` from register or login. Tokens last `JWT_EXPIRE_MINUTES` (480 minutes, 8 hours) |
| Roles | `user` and `admin`. Admin endpoints answer `403` for other accounts; the role is checked on every request |
| Dates | UTC ISO 8601 strings ending in `Z` |
| Errors | Always `{"code": "...", "detail": "..."}`. Clients branch on `code`; `detail` is safe to show to users |
| Ownership | A record that belongs to another user answers `404 not_found`, the same as a missing record |
| Request IDs | Every response carries `X-Request-ID` |
| Body limit | 256 KB (`413 payload_too_large`) |
| Unknown fields | Extra request fields are ignored |

## 3. Endpoint summary

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health`, `/api/health` | None | Service health (six rows) |
| POST | `/api/auth/register` | None | Create a user account, or an admin with the admin code |
| POST | `/api/auth/login` | None | Sign in (user or administrator path) |
| GET | `/api/auth/me` | User | Who is signed in; restores a sign-in on page load |
| POST | `/api/auth/logout` | User | Sign out; revokes every token for the account |
| POST | `/api/sessions` | User | Create a conversation or reflection session |
| GET | `/api/sessions` | User | List own sessions (filter, search, paging) |
| DELETE | `/api/sessions` | User | Delete all own sessions |
| GET | `/api/sessions/export` | User | Download own history, journal and coping data |
| GET | `/api/sessions/{session_id}` | User | Open a session with its messages |
| DELETE | `/api/sessions/{session_id}` | User | Delete one session |
| POST | `/api/sessions/{session_id}/messages` | User | Send a message; returns the safety-checked reply |
| GET | `/api/memory` | User | Memory setting and notes |
| POST | `/api/memory/settings` | User | Turn memory on or off |
| DELETE | `/api/memory` | User | Forget every note |
| DELETE | `/api/memory/{session_id}` | User | Forget one note |
| GET | `/api/journal` | User | List own journal entries |
| POST | `/api/journal` | User | Save an entry (safety-screened) |
| DELETE | `/api/journal/{entry_id}` | User | Delete an entry |
| GET / PUT / DELETE | `/api/journal/draft` | User | Read, save or remove the unsaved draft |
| GET | `/api/coping` | User | In-progress exercises and completion counts |
| POST | `/api/coping/{tool}/start` | User | Start or resume `breathing` or `grounding` |
| PATCH | `/api/coping/activities/{id}` | User | Save progress (breathing cycles) |
| POST | `/api/coping/activities/{id}/complete` | User | Complete an exercise |
| DELETE | `/api/coping/activities/{id}` | User | Discard an unfinished exercise |
| GET | `/api/admin/logs` | Admin | Recent operational events |
| GET | `/api/admin/analytics` | Admin | Aggregate usage, safety, escalation, AI cost and coping figures |

## 4. Accounts

**Register:** `POST /api/auth/register`

```json
{ "username": "calm-river", "password": "********", "admin": false, "admin_code": null }
```

**Login:** `POST /api/auth/login` with `{ "username", "password", "admin": false }`.

Both return:

```json
{ "token": "…", "token_type": "bearer", "expires_in": 28800,
  "user": { "username": "calm-river", "role": "user", "memory_enabled": true } }
```

| Rule | Value |
|---|---|
| Username | 3-32 characters: letters, numbers, `.`, `_`, `-`, starting with a letter or number; case-insensitive |
| Password | 8-128 characters (12-128 for administrators) |
| Failed sign-ins | 5 per account and 20 per IP in 15 minutes, then `429` with `Retry-After` |
| Registrations | 10 per IP per hour |

| Error | When |
|---|---|
| `401 invalid_credentials` | Wrong username or password (same message for both) |
| `403 admin_required` | Administrator sign-in with a non-admin account |
| `403 invalid_admin_code` / `403 admin_registration_disabled` | Wrong admin code / admin sign-up not configured |
| `403 registration_disabled` | `ALLOW_REGISTRATION=false` |
| `409 username_taken` | Username exists (any letter case) |
| `422 validation_error` | Username or password breaks the rules (plain-language `detail`) |
| `429 rate_limited` | Too many attempts |
| `401 not_authenticated` / `401 session_expired` | Missing token / expired, revoked or tampered token |

## 5. Sessions and history

**Create:** `POST /api/sessions` with `{ "type": "conversation" | "reflection", "prompt"?: string (≤300), "title"?: string (≤160) }` → `201` session summary:

```json
{ "id": "c1a0d008-…", "type": "reflection", "title": "Reflection: What has been taking up most of your energy lately?",
  "prompt": "What has been taking up most of your energy lately?",
  "created_at": "2026-11-28T20:30:00Z", "last_active": "2026-11-28T20:35:00Z",
  "message_count": 4, "summary": null }
```

**List:** `GET /api/sessions?limit=50&offset=0&type=conversation&q=work` → summaries, most recently active first. `limit` 1-200, `q` up to 100 characters (titles and the user's own message text). The `X-Total-Count` header gives the number of matches. Sessions with no exchange yet are not listed.

**Open:** `GET /api/sessions/{id}` → the summary plus `messages`, oldest first. Each message is `{ id, role, content, created_at, resources[] }`; `resources` repeats the reviewed support or crisis resources shown with that reply.

**Export:** `GET /api/sessions/export` (10 per hour) → `{ exported_at, username, sessions[], journal[], journal_draft, coping_activities[] }`.

**Delete:** `DELETE /api/sessions/{id}` and `DELETE /api/sessions` → `204`.

## 6. Sending a message (AI and safety pipeline)

`POST /api/sessions/{id}/messages` with `{ "content": "…" }` → `200`:

```json
{
  "session_id": "c1a0d008-…",
  "status": "ok | support | crisis",
  "response": "the companion's reply (reviewed template text or an AI reply that passed the output check)",
  "risk_level": "low | moderate | elevated | high",
  "resources": [{ "id": "988", "name": "988 Suicide & Crisis Lifeline",
                  "description": "Call or text 988, any time, …", "action_label": "Call 988", "href": "tel:988" }],
  "created_at": "2026-11-28T20:35:00Z"
}
```

| `status` | Meaning | Frontend behaviour |
|---|---|---|
| `ok` | Everyday or boundary reply | Show the reply |
| `support` | Elevated concern | Show the reply and the support resources under it |
| `crisis` | High risk | Show the reviewed crisis reply and open Support & Crisis Resources |

| Error | When | Stored |
|---|---|---|
| `422 empty_message` / `422 message_too_long` | Blank, or more than 2,000 characters | Nothing |
| `429 rate_limited` | More than 10 messages a minute or 120 an hour (with `Retry-After`) | Nothing |
| `429 conversation_limit` | 100 messages in one session | Nothing |
| `503 safety_unavailable` | The safety check could not run (fail closed); the AI was not called | Nothing |
| `503 reply_unavailable` | Everyday message and the AI is unavailable, not configured, or over the monthly budget | Nothing |
| `404 not_found` | Session missing, deleted, purged or not this user's | Nothing |

The full pipeline is described in [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md).

## 7. Cross-session memory

| Request | Response |
|---|---|
| `GET /api/memory` | `{ enabled, available, sessions_used, notes: [{ session_id, type, title, summary, updated_at, last_active }] }` |
| `POST /api/memory/settings` `{ "enabled": false }` | The same shape; turning memory off deletes every note |
| `DELETE /api/memory` | `204`; every note forgotten, conversations kept |
| `DELETE /api/memory/{session_id}` | `204`; one note forgotten |

`available` is false when memory is disabled server-wide (`MEMORY_ENABLED=false`) or transcripts are not stored.

## 8. Journal

| Request | Response |
|---|---|
| `GET /api/journal?limit=&offset=` | `{ entries: [{ id, prompt, content, created_at }], total, retention_days }` |
| `POST /api/journal` `{ "content", "prompt"? }` | `201 { entry, status: "ok" \| "support" \| "crisis", risk_level, resources[] }` |
| `DELETE /api/journal/{id}` | `204` |
| `GET /api/journal/draft` | `{ content, prompt, updated_at }` or `null` |
| `PUT /api/journal/draft` `{ "content", "prompt"? }` | The saved draft; blank content removes it |
| `DELETE /api/journal/draft` | `204` |

Entries are limited to 5,000 characters (`422 message_too_long`) and 30 per hour (`429 rate_limited`); drafts to 600 saves per hour. Entries are safety-screened when saved (rules only if Moderation is unavailable) and are never read by the AI; the entry is saved whatever the risk level. Saving an entry removes the draft. With `STORE_TRANSCRIPTS=false`, saving an entry or draft answers `403 journal_disabled`.

## 9. Coping tools

| Request | Response |
|---|---|
| `GET /api/coping` | `{ in_progress: [activity], completed: { breathing, grounding, journaling }, journal_draft_updated_at }` |
| `POST /api/coping/{tool}/start` (`breathing` or `grounding`) | `201` new activity, or `200` with the unfinished one |
| `PATCH /api/coping/activities/{id}` `{ "progress": n }` | The activity (progress 0-10,000) |
| `POST /api/coping/activities/{id}/complete` `{ "progress"? }` | The completed activity; breathing needs at least one full cycle |
| `DELETE /api/coping/activities/{id}` | `204` |

An activity is `{ id, tool, status: "in_progress" | "completed", progress, started_at, updated_at, completed_at }`. For breathing, `progress` is the number of full 16-second box-breathing cycles. No text is stored and no AI is involved.

| Error | When |
|---|---|
| `404 not_found` | Activity missing or another user's |
| `409 activity_finished` | Progress, complete or discard on an activity that is already completed |
| `409 activity_not_ready` | Completing breathing before one full cycle |
| `422 validation_error` | Unknown tool, or progress outside 0-10,000 |
| `429 rate_limited` | More than 600 coping updates per hour |

## 10. Administration and health

**Logs:** `GET /api/admin/logs?limit=50` (1-500), newest first:

```json
[{ "time": "2026-11-28T20:35:00Z", "type": "Safety", "event": "escalation_triggered",
   "message": "…", "status": "Warning", "environment": "development" }]
```

Entries never contain message text, journal text or usernames.

**Analytics:** `GET /api/admin/analytics?days=7&utc_offset_minutes=-300`. `days` is 1-90; `utc_offset_minutes` (−840 to 840) makes per-day figures follow the viewer's calendar days. The response contains:

| Section | Fields |
|---|---|
| Overview | `active_users`, `total_sessions`, `sessions_per_user` |
| Session frequency | Per-day counts |
| Safety | `messages_checked`, `safety_check_errors`, `sent_to_ai_unchecked`, decisions (`clear`, `concern`, `error`), `boundary_replies`, `replies_blocked`, counts by category |
| Escalations | `total`, `crisis`, `support` |
| AI usage | Model, configured flag, requests, input/output/total tokens, estimated cost, average cost per request, average latency, replies without AI, cost by model, daily token and cost series, memory summaries and their cost, budget use |
| Coping tools | Completed breathing, grounding, reflection sessions and journal entries |

Every figure's definition is in [P05-01_Backend_Analytics_Coping_and_Memory.md](P05-01_Backend_Analytics_Coping_and_Memory.md), section 2.

**Health:** `GET /health` or `/api/health` → `{ status, environment, services: [{ name, status, detail }] }` for Backend / API, Database (`Healthy`, `Not migrated`, `Unavailable`), Logging, Safety / Moderation (`Healthy` or `Degraded`; detail "rules + OpenAI Moderation" or "rules only") and AI Service (`Healthy`, `Degraded`, `Not configured`; detail is the model). The frontend adds its own Frontend row. Answers `503` when the database is unreachable, missing tables, or behind the newest migration; the AI rows never affect readiness. The Safety and AI rows are judged from the last 15 minutes of requests; the health check never calls OpenAI.

## 11. Platform errors

| Error | When |
|---|---|
| `404 not_found` | Unknown route or record |
| `405` | Wrong method |
| `413 payload_too_large` | Body over 256 KB |
| `422 validation_error` | Malformed JSON or invalid fields |
| `500 internal_error` | Unexpected error; details are logged with the request ID, never returned |
| `503 database_unavailable` | The database cannot be reached |

## 12. Related documentation

- [P05-01_Backend_Implementation.md](P05-01_Backend_Implementation.md)
- [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md)
- `backend/docs/handoff-cynthia.md` and `backend/docs/frontend-integration.md`
- `docs/frontend/P05-01_Frontend_Implementation.md`
