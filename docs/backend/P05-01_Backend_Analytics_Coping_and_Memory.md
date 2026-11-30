# Safety Analytics, Coping Tools, Memory and History: Feature Reference

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Project sponsor:** Capgemini America, Inc.  
**Document version:** 1.0  
**Baseline:** `integration` branch, commit `9c4b239`; reviewed against `backend/app/` and `src/` on 29 November 2026

## 1. Purpose

This document describes, end to end, the features built around the companion: the admin safety analytics and AI cost dashboard, the user's My Insights screen, the coping tools (breathing, grounding, journaling and drafts), reflection prompts, conversation history, cross-session memory, operational logging, health and retention. For each feature it records what the backend stores and computes and what the frontend shows, so the figures in a demo can be explained exactly.

The conversation pipeline itself is in [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md).

## 2. Admin Dashboard: safety analytics and AI cost

**Source:** `GET /api/admin/analytics?days=7&utc_offset_minutes=…` (`app/services/analytics_service.py`), shown on the Admin Dashboard (`src/App.jsx`). The dashboard sends the browser's UTC offset (`adminService.js`), so per-day figures follow the viewer's calendar days. Everything is built from anonymized metadata: no message text, journal text or usernames.

### 2.1 Overview: Last 7 Days

| Card | Definition |
|---|---|
| Active Users | Distinct users with a session that has at least one message and was active in the period |
| Total Sessions | Sessions created in the period that have at least one message |
| Sessions per Active User | Total sessions ÷ active users, one decimal ("Sessions per user in the last 7 days") |
| Messages Safety-Checked | Chat interactions in the period whose input passed through the safety check |
| Safety Check Errors | Chat interactions that failed closed (`status = safety_error`); highlighted when above 0 |
| Sent to AI Unchecked | Chat interactions that used the AI without a completed safety check; expected to be 0 and highlighted otherwise |

### 2.2 Safety Decisions

| Figure | Definition |
|---|---|
| Clear | Checked messages with risk `low` or `moderate` |
| Concern | Checked messages with risk `elevated` or `high` |
| Error | Same as Safety Check Errors |
| Boundary replies | Input safety events with action `ai_with_boundary_note` (moderate topics such as diagnosis or medication) |
| Replies blocked | Output safety events (AI replies replaced by the output check) |
| By category | Input safety events grouped by category (for example `severe_distress`, `diagnosis_request`), most frequent first |

### 2.3 Escalations

| Figure | Counted from |
|---|---|
| Crisis | Input events with action `crisis_template` (chat) or `journal_crisis_resources` (journal), plus output events at risk `high` (a harmful AI reply replaced with the crisis template). Shown as "Crisis screen and resources, no AI" |
| Support | Input events with action `support_template`, `ai_with_support_note` or `journal_support_resources`. Shown as "Reply shown with support resources" |
| Total | Crisis + support |

Journal escalations are counted because the journal is screened with the same rules, even though no AI reads it.

### 2.4 Cost & AI Usage

| Figure | Definition |
|---|---|
| Estimated AI Cost | Sum of `estimated_cost_usd` over AI calls in the period (chat replies and memory notes) |
| Total Tokens | Input + output tokens |
| AI Requests | Number of AI calls; average cost per request and average latency are shown with it |
| Replies Without AI (reviewed templates) | Checked chat messages answered without the AI (crisis, abuse, or support fallback) |
| Budget Utilization | Month-to-date cost ÷ `AI_MONTHLY_BUDGET_USD` (UTC calendar month); shown only when a budget is set |
| Memory summaries / memory cost | AI calls with purpose `summary`; counted in cost but excluded from chat and safety figures |
| Tokens per Day, Estimated Cost per Day | Daily series (input and output tokens; cost) in the viewer's days, zero-filled |
| Cost by AI Model | Requests, tokens and cost per model name returned by OpenAI |
| RAG and Embedding Usage | Shown as "Not used": the `integration` build has no retrieval or embeddings |

Costs are estimates from `PRICE_INPUT_PER_MILLION` and `PRICE_OUTPUT_PER_MILLION` (defaults $0.15 and $0.60 for `gpt-4o-mini`).

### 2.5 Session Frequency and Coping Tool Activity

- **Session Frequency:** sessions created per day (with at least one message), one bar per day of the period.
- **Coping Tool Activity:** completions in the period for Mindful Breathing and Grounding Exercise (completed coping activities), Reflection Prompt (reflection sessions with at least one message), and Journaling (journal entries saved).

### 2.6 Architecture Health and Recent Log Events

- **Architecture Health:** Frontend (the page loaded) plus the five backend rows from `GET /api/health` (section 8).
- **Recent Log Events:** the newest events from `GET /api/admin/logs`, with type, message, status (`OK`, `Warning`, `Error`) and local time (section 7).

## 3. My Insights (user analytics)

**Source:** computed in the browser from the signed-in user's own sessions (`GET /api/sessions`, up to 200) and coping counts from `GET /api/coping`. Only the user's own data is ever returned, so there is no cross-user exposure.

| Figure | Definition |
|---|---|
| Total sessions | The user's sessions with at least one message |
| This week | Sessions created since Monday 00:00 local time |
| This month | Sessions created since the first of the month, local time |
| Your Visits (last visit) | Most recent session activity, as a local date |
| Session Frequency | Sessions by weekday (Monday to Sunday), local time |
| Coping Tool Activity | Completed Mindful Breathing and Grounding exercises and saved journal entries, from the server |

The empty state ("No sessions yet") appears only when the user has no sessions **and** no coping activity (fix D-7, 29 October 2026).

## 4. Coping tools

All coping content is static and reviewed; **no coping tool calls the AI**. Progress is stored per user (`coping_activities`, migration `0005`), so it survives sign-out and server restarts. Activities belong to their user (others get `404`), are included in the export, and are removed by retention. Events are logged with the tool name only.

### 4.1 Mindful Breathing (box breathing)

| Aspect | Behaviour |
|---|---|
| Pattern | Inhale 4 s → Hold 4 s → Exhale 4 s → Hold 4 s; one full cycle is 16 seconds |
| Start | `POST /api/coping/breathing/start` returns the unfinished exercise if one exists (resume, with its cycle count) or starts a new one |
| Progress | Each completed cycle is saved (`PATCH /api/coping/activities/{id}`) |
| Stop | With at least one full cycle (`MIN_BREATHING_CYCLES = 1`) the exercise is completed and counted ("Breathing exercise completed: N cycles"); stopped earlier, it is discarded ("not counted") |
| Pause | Leaving the screen pauses it; the unfinished exercise stays saved and Home shows "Continue where you left off" |
| Server rules | Completing breathing with fewer than one cycle → `409 activity_not_ready`; changing a finished activity → `409 activity_finished`; progress 0-10,000 |

### 4.2 Grounding (5-4-3-2-1)

The screen guides the user through 5 things they can see, 4 they can touch, 3 they can hear, 2 they can smell, and 1 thing they notice about their breathing. "Start Grounding" creates (or resumes) an activity, "Complete Grounding" completes it, and "Discard" removes an unfinished one. An unfinished grounding exercise appears on Home.

### 4.3 Journaling

| Aspect | Behaviour |
|---|---|
| Prompt | "What has been taking up most of your energy lately?" |
| Save | `POST /api/journal`; up to 5,000 characters; 30 entries per hour per user |
| Safety | Screened with the same rules and Moderation as chat; if Moderation is unavailable the rules alone screen it. The entry is always saved (it is the user's own writing). Elevated → support message and resources under the form; high → the Support & Crisis Resources screen opens, and Go Back returns to Coping Tools |
| Privacy | Only the author can see entries; no AI reads them; they are never used for memory notes; deleted after `RETENTION_DAYS` |
| List | Newest first, 5 per page with "Show more"; delete with confirmation |
| Draft | Saved automatically 800 ms after typing pauses (`PUT /api/journal/draft`), so it survives sign-out and restarts; restored when Coping Tools opens; removed when the entry is saved or the box is emptied. Drafts are not safety-screened because nothing is done with them until they are saved |
| Disabled mode | With `STORE_TRANSCRIPTS=false`, saving answers `403 journal_disabled` |

### 4.4 Offline behaviour

If the server cannot be reached, breathing and grounding still run with the notice "We could not reach the server, so this exercise is not being saved. You can still use it.", and the journal keeps the unsaved text in the box.

## 5. Reflection prompts

Eight predefined prompts are offered on the Reflection Prompt screen ("Give Me Another Prompt" picks a different one):

1. What has been on your mind most today?
2. What has felt difficult recently?
3. What is one thing that went better than you expected?
4. What would you like to understand more clearly about how you are feeling?
5. What has been taking up most of your energy lately?
6. Is there something you have been putting off that you would like to think through?
7. What is something you would like to make a little more space for today?
8. What is one thing you wish you could pause and give yourself time to consider?

"Use This Prompt" creates a `reflection` session with the prompt and the title "Reflection: <prompt>". The backend adds the reflection guidance note (reflect the user's words, one gentle question, no advice unless asked) and sends the prompt to the model as the companion's first turn.

## 6. Conversation history and cross-session memory

### 6.1 History

| Feature | Behaviour |
|---|---|
| List | Own sessions with at least one message, newest activity first; grouped as Today / Past 7 days / Earlier (local time); 20 per page with "Show more" (`X-Total-Count`) |
| Filters and search | All / Conversations / Reflections; search titles and the user's own message text (case-insensitive, `%` and `_` matched literally, up to 100 characters) |
| Titles | First six words of the first everyday message (trailing punctuation removed before "..."). Greetings ("hi", "I'm back") and escalated messages never become titles, so crisis wording is never shown in History |
| Continue | Loads messages in order, including the support resources shown with each reply (migration `0006`) |
| Delete / Delete all | With confirmation; also removes the session's memory note |
| Download my history | JSON with sessions, messages, journal entries, draft and coping activities (10 exports per hour) |

### 6.2 Cross-session memory lifecycle

| Step | Behaviour |
|---|---|
| When a note is written | When a session has been quiet for `MEMORY_IDLE_MINUTES` (20; background job every 10 minutes), or immediately in the background when the user starts a new session |
| Skipped | Memory off (server or user), transcripts not stored, AI not configured or over budget, fewer than 4 messages, or any high-risk message in the session (logged as `memory_summary_skipped`, reason `high_risk`) |
| Writing | The AI summarizes the last 40 messages (inside delimiters, never as instructions) into at most 60 words, third person; `NONE` when nothing personal was shared |
| Checks | The note must pass the output check and the input check below elevated; otherwise it is discarded (`failed_safety_check`). If the AI or Moderation is down, the session stays pending and is retried |
| Use | The newest 3 notes from the user's other sessions are sent with each reply in one delimited system message (angle brackets in notes are neutralized so a note cannot close its delimiter) |
| User controls | "What the Companion Remembers" panel in History: switch (on by default; off deletes every note), Forget one, Forget everything. A forgotten note is not rewritten unless the session gets new messages |
| Visibility | Users see their own notes (also as History previews); administrators never see them |

## 7. Operational logging

Every event is stored in `event_logs` with a level and a short `detail` (categories, risk levels, counts; never user text). The admin view shows these labels:

| Event | Type | Message |
|---|---|---|
| `chat_request` | Session | Message received |
| `response_generated` | Session | Reply saved |
| `history_cleared` | Session | User deleted all conversations |
| `history_exported` | Session | User downloaded their history |
| `safety_check` | Safety Check | Safety check completed |
| `risk_detected` | Safety | Sensitive topic answered with a boundary |
| `escalation_triggered` | Safety | Safety concern routed to support resources |
| `response_blocked` | Safety | AI reply blocked by the output check |
| `safety_unavailable` | Error | Safety check failed; message not sent |
| `api_error` | Error | Service request failed |
| `rate_limit_triggered` | System | Rate limit reached |
| `retention_purge` | System | Expired transcripts removed |
| `user_registered` | Account | New account created |
| `admin_registered` | Account | New administrator account created |
| `admin_registration_failed` | Account | Administrator sign-up refused: wrong code |
| `user_login` / `admin_login` | Account | User / Administrator signed in |
| `login_failed` | Account | Sign-in attempt failed |
| `memory_summarized` / `memory_summary_skipped` | Memory | Session note saved / not saved |
| `memory_cleared` / `memory_setting_changed` | Memory | User cleared memory notes / changed the memory setting |
| `journal_saved` / `journal_deleted` | Journal | Journal entry saved / deleted |
| `coping_started` / `coping_completed` / `coping_discarded` | Coping Tool | Coping exercise started / completed / discarded |

Console log lines use the format `time LEVEL name message`.

## 8. Health

| Row | States |
|---|---|
| Backend / API | Healthy |
| Database | Healthy, Not migrated (tables missing or the database behind the code's newest migration), Unavailable |
| Logging | Healthy, Unavailable (schema not ready) |
| Safety / Moderation | Healthy or Degraded (a safety check failed in the last 15 minutes); detail "rules + OpenAI Moderation" or "rules only" |
| AI Service | Healthy, Degraded (an AI request failed in the last 15 minutes), Not configured (no API key); detail is the model name |

The overall status (and `200`/`503`) depends on the database only, because crisis support works without the AI. The health check never calls OpenAI. At startup the backend logs clearly when the database needs `alembic upgrade head`.

## 9. Retention

A background job runs at startup and every `RETENTION_INTERVAL_HOURS` (24). With `RETENTION_DAYS` (30) it deletes:

- messages of sessions inactive for more than 30 days, together with the session's memory note (the session metadata is kept for analytics and hidden from History);
- journal entries older than 30 days and drafts not updated for 30 days;
- coping activities completed (or, if unfinished, last updated) more than 30 days ago;
- empty sessions older than one day.

Each run that removes something logs one `retention_purge` event with counts only.

## 10. Related documentation

- [P05-01_Backend_Implementation.md](P05-01_Backend_Implementation.md)
- [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md)
- [P05-01_Backend_API_Reference.md](P05-01_Backend_API_Reference.md)
- `docs/frontend/P05-01_Frontend_Implementation.md`
