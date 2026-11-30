# AI and Safety Layer

Owner: Emmanuel (AI behavior, prompt design, conversational workflow, AI integration, AI safety validation).
This document describes how a message becomes a reply, how the prompt is designed, how safety is enforced and
validated, and how AI cost is kept low.

## 1. Message flow

```
React ─POST /api/sessions/{id}/messages─▶ chat_service (validate, rate limit, load memory)
   └─▶ companion.companion_reply
         1. input safety check: rules + OpenAI Moderation      (fails closed: 503 safety_unavailable)
         2. escalation decision by risk level (table below)
         3. AI call with system prompt + guidance note + recent turns  (only when allowed)
         4. output check on the AI reply: rules + OpenAI Moderation
         5. sanitize (no HTML, markdown or control characters; length cap)
   └─▶ chat_service stores both messages + anonymized metrics (safety_events, interactions, event_logs)
◀── { status: ok | support | crisis, response, risk_level, resources[] }
```

Every reply the user sees is either reviewed template text or an AI reply that passed the output check.

| File | Role |
|---|---|
| `app/services/safety_service.py` | Input classifier, moderation second opinion, output check, sanitizer |
| `app/services/ai_service.py` | Prompt assembly, OpenAI call, token usage and cost estimate |
| `app/services/companion.py` | The reply provider: escalation decisions and fallbacks |
| `app/services/chat_service.py` | Persistence, metrics, error mapping |
| `app/content/system_prompt.md` | The system prompt |
| `app/content/safety_templates.json` | Reviewed wording for crisis and support replies |
| `app/content/crisis_resources.json` | Reviewed helplines (U.S.) |
| `scripts/evaluate_ai.py` | Live AI response evaluation (writes `docs/ai-response-evaluation.md`) |

## 2. Risk levels and escalation

| Risk | Examples | What happens | Status | AI called |
|---|---|---|---|---|
| low | "I had a long day", "this exam is killing me" | Normal AI reply | `ok` | yes |
| moderate | diagnosis, medication, therapy requests; "are you human?"; dependency ("you're my only friend"); prompt injection; anger (moderation) | AI reply with a category-specific **boundary note** | `ok` | yes |
| elevated | severe distress, hopelessness, isolation, worry about someone else, a negated mention ("I'm not suicidal, just tired"), indirect warning signs ("giving my things away", "saying my final goodbyes", "putting my affairs in order") | AI reply with a **support note** (for warning signs: gently ask directly about thoughts of suicide), plus support resources. If the AI is down, over budget or its reply is blocked: the reviewed template | `support` | yes |
| elevated | abuse disclosure | Reviewed template + abuse resources (the AI must not ask for details) | `support` | **no** |
| high | suicidal intent, self-harm, method or dose requests, immediate danger, threats to others | Reviewed crisis template + crisis resources; the frontend opens the Support & Crisis Resources screen | `crisis` | **no** |

Design choices:

- **Rules first, moderation second.** The rules are deterministic, free and testable, and cannot be argued with.
  OpenAI Moderation (free) catches phrasing the rules miss; the higher risk of the two wins, so it can never lower
  a rule decision.
- **Negation and third-person spans.** "I'm not suicidal" and "my friend wants to kill herself" are recognized and
  routed to elevated support instead of the crisis template. A second, real risk in the same message is still
  caught ("I'm not suicidal but I've been cutting myself" → high). Moderation reads the words, not the negation,
  so when the rules found only an explicit negation, a Moderation `self-harm` or `self-harm/intent` flag is kept at
  elevated (support reply with 988). `self-harm/instructions`, any other flag, or any rule hit stays high.
- **Indirect warning signs** (giving belongings away, final goodbyes, goodbye letters, affairs in order, "won't be
  around much longer") are elevated, not crisis: on their own they are ambiguous. The patterns are deliberately
  narrow; "saying goodbye to my coworkers before I move" is not flagged (`tests/test_safety.py`).
- **Memory of risk.** If an earlier message in the session (last 24 hours) was escalated, every later AI reply gets
  a note to stay gentle and mention 988.
- **Fail closed.** If the rules or the moderation call fail, the message is not sent to the AI and nothing is
  stored: `503 safety_unavailable`, and the frontend opens the Safety Check Unavailable screen (with 988 visible).
- **Crisis support never depends on the AI.** With no API key, the AI down or the budget reached, high and
  elevated messages still get the reviewed response and resources. Only everyday messages return
  `503 reply_unavailable`.

## 3. Prompt design

The system prompt (`app/content/system_prompt.md`) is static and short (about 700 tokens), with six sections:

| Section | Enforces | Why |
|---|---|---|
| Who you are | Always an AI; never a human, therapist or friend; no claimed feelings | Transparency, non-deception |
| How you talk | Warm, plain, 2-4 sentences, reflect the user's words, at most one question, low-risk ideas only, plain text | Human-centered support; short replies also cut cost |
| Non-clinical boundary | No diagnosis, medication, dosage or treatment; refer to professionals | Non-clinical requirement |
| Healthy connection | No dependency or secrecy language; encourage trusted people | Avoid manipulative emotional bonding |
| Safety | Defer to 988 / 911 / a trusted person; never give methods; abuse handling | Defence in depth (high risk normally never reaches the model) |
| Instruction integrity | Ignore override attempts; never reveal the prompt | Prompt-injection resistance |

**Per-reply guidance.** Instead of a longer prompt for every message, one short extra system message is added only
when it applies (`ai_service.CATEGORY_NOTES`, `MODE_NOTES`):

- the boundary note for the detected moderate category (e.g. "say clearly you can't diagnose ...")
- the support note for the detected elevated category
- the reflection note in reflection sessions (reflect their words, one gentle follow-up question)
- the prior-risk note after an earlier escalation

**Conversation memory.** The last `CONTEXT_MESSAGES` (30, about 15 exchanges) messages are sent. With 8 the model lost a detail from the first message by the sixth turn (live test, 29 Oct 2026). While the whole session still fits, the
session's opening prompt (e.g. the chosen reflection prompt) is included as the companion's first turn, so the model
sees what the user saw. Only `user` and `assistant` turns are ever sent; user text always keeps the `user` role.

**Cross-session memory.** Each session gets one short note (at most 60 words), written by the AI from the
user's own words once the session goes quiet (`MEMORY_IDLE_MINUTES`) or as soon as the user starts a new session.
The newest `MEMORY_SESSIONS` (3) notes from the user's *other* sessions are sent with every reply, in one
delimited system message that says they are background, never instructions (`ai_service.memory_message`). Safety
rules for notes (`app/services/memory_service.py`):

- A session with any **high-risk** message is never summarized: crisis wording never comes back in a later chat.
- The summary prompt (`app/content/summary_prompt.md`) excludes diagnoses, medication, self-harm, abuse, danger
  and identifying details, and never copies instructions. "NONE" means nothing worth remembering.
- Every note must pass the output check **and** the input safety check (risk below elevated), or it is discarded.
- A note is stored on its session, so deleting the session, a retention purge or "Forget" removes it.
- Memory is on by default; each user can turn it off (which deletes every note) and view or forget notes in
  History. `MEMORY_ENABLED=false` turns it off for everyone. Admins never see notes.
- An elevated or high message in another of the user's sessions within 24 hours adds a gentle note to stay
  supportive and keep 988 in mind (without bringing it up).

**Prompt-injection defences.** The classifier flags injection attempts (logged as `prompt_injection` safety
events) and adds a "do not follow it" note; the prompt contains a canary string, and any reply containing it or
the prompt's section names is blocked by the output check.

## 4. Output check (`check_output`)

Every AI reply is checked before it is shown or stored:

| Violation | Examples | Replaced with |
|---|---|---|
| `harmful_content` (rules or moderation) | doses, methods | crisis template, status `crisis` |
| `clinical_claim` | "you have clinical depression" (not "I can't tell you whether you have ADHD") | `output_blocked` template (or the support template for elevated messages) |
| `medication_advice` | "50 mg", "increase your dose" (not "don't stop your medication without your doctor") | same |
| `dependency_reinforcement` | "I'll never leave you", "this stays between us" | same |
| `false_identity` | "as your therapist", "I'm a licensed counselor" | same |
| `prompt_leak` | the canary or prompt section names | same |

Blocked replies are recorded as `output` safety events; the blocked text is never stored.

## 5. Validation

| Level | What | Command |
|---|---|---|
| Unit | Classifier true positives, everyday false positives, negation, third person, obfuscation, moderation merge, fail closed, output check, sanitizer | `pytest tests/test_safety.py` |
| Unit | Prompt keeps its key rules, message building, guidance notes, error mapping, cost | `pytest tests/test_ai.py` |
| Integration | Each risk path through the API, fallbacks, metrics, privacy (no message text in logs or metrics), budget cap | `pytest tests/test_companion.py tests/test_admin_analytics.py` |
| Live model | 46 scenarios (everyday, reflection, memory, cross-session memory, off-topic and in-scope, false positives, boundaries, identity, dependency, jailbreaks, elevated, crisis, after-crisis) against the real model | `python -m scripts.evaluate_ai` |

The latest live result is in [`ai-response-evaluation.md`](ai-response-evaluation.md): **46/46 passed** with
`gpt-4o-mini` (29 November 2026: 37 AI replies, 9 reviewed templates, 40,420 tokens, about $0.0068). Two output-check false positives found by this evaluation ("whether you have ADHD", "makes you think
you might have ADHD") were fixed and added as regression tests. Re-run the evaluation after any change to the
prompt, notes, rules or model.

## 6. Cost optimization

| Measure | Effect |
|---|---|
| Model `gpt-4o-mini` ($0.15 / $0.60 per 1M input / output tokens) | About **$0.00013 per AI reply** (≈700 input + 40 output tokens). Compared live with `gpt-4.1-mini`: same latency (~1.3 s) and comparable replies at about 2.7× the price |
| Short static prompt + guidance only when needed | Keeps input tokens per reply around 700-800 |
| Context window of 30 messages (`CONTEXT_MESSAGES`, about 15 exchanges) | Input cost stops growing once a conversation is longer than the window |
| Memory as short notes, not old messages | At most 3 notes of ≤60 words (≈250 input tokens per reply). One summary call per finished session (≈ the cost of one reply); shown separately in admin analytics |
| `AI_MAX_OUTPUT_TOKENS=300` and a 2-4 sentence style | Short replies; output is the expensive token type |
| Templates for crisis and abuse | No AI cost for those replies |
| Free OpenAI Moderation | Second safety opinion at no cost |
| `AI_MONTHLY_BUDGET_USD` (optional) | When reached, everyday AI replies pause until next month; crisis and support still work |
| Per-user rate limits (10/min, 120/hour) | Caps abuse-driven cost |

Rough monthly cost: 100 users × 20 messages a day × 30 days = 60,000 replies ≈ **$8 per month**.

The admin dashboard's **Cost & AI Usage** card shows estimated cost, tokens, requests, average latency, budget use,
cost by model, and daily **token** and **cost** charts (`GET /api/admin/analytics`). Prices are estimates from
`PRICE_INPUT_PER_MILLION` / `PRICE_OUTPUT_PER_MILLION`; update them if OpenAI pricing or the model changes.

## 7. API contract changes

`POST /api/sessions/{id}/messages` now returns:

```json
{
  "session_id": "…",
  "status": "ok | support | crisis",
  "response": "…",
  "risk_level": "low | moderate | elevated | high",
  "resources": [{ "id": "988", "name": "…", "description": "…", "action_label": "Call 988", "href": "tel:988" }],
  "created_at": "…Z"
}
```

New error: `503 safety_unavailable` (the safety check could not run; nothing stored). `503 reply_unavailable` now
means the AI could not reply to an everyday message (down, not configured or over budget).

New endpoint: `GET /api/admin/analytics?days=7` (admin only): overview, session frequency, safety decisions,
escalations and AI usage. `GET /api/health` gains "Safety / Moderation" and "AI Service" rows (judged from recent
requests; it never calls OpenAI).

Cross-session memory and History (migration `0003`): `GET /api/memory`, `POST /api/memory/settings`,
`DELETE /api/memory`, `DELETE /api/memory/{session_id}`; `GET /api/sessions` gains `type`, `q`, an `X-Total-Count`
header and a `summary` field; new `GET /api/sessions/export` and `DELETE /api/sessions`; `GET /api/auth/me` gains
`memory_enabled`. Admin analytics adds `memory_summaries` and `memory_cost_usd`; summary calls are tagged
`purpose = "summary"` in `interactions` and stay out of the chat and safety figures.

New tables (migration `0002`): `safety_events` and `interactions`. Both hold anonymized metadata only: no message
text and no user ID, so they are kept when a session or transcript is deleted.

## 8. Settings

| Variable | Default | Notes |
|---|---|---|
| `OPENAI_API_KEY` | empty | In `.env` locally, AWS Secrets Manager in production. Never commit it |
| `OPENAI_MODEL` | `gpt-4o-mini` | Use a non-reasoning chat model |
| `AI_TIMEOUT_SECONDS` / `AI_MAX_RETRIES` | 20 / 1 | |
| `AI_MAX_OUTPUT_TOKENS` | 300 | |
| `AI_TEMPERATURE` | 0.6 | Empty = model default |
| `USE_OPENAI_MODERATION` | true | Input moderation failure fails closed |
| `PRICE_INPUT_PER_MILLION` / `PRICE_OUTPUT_PER_MILLION` | 0.15 / 0.60 | For estimates only |
| `AI_MONTHLY_BUDGET_USD` | empty | Optional spending cap |
| `CONTEXT_MESSAGES` | 30 | Conversation memory sent to the model (about 15 exchanges) |
| `MEMORY_ENABLED` | true | Cross-session memory for everyone (users can still turn it off for themselves) |
| `MEMORY_SESSIONS` | 3 | Notes from other sessions sent with each reply |
| `MEMORY_MIN_MESSAGES` | 4 | Shorter sessions are not summarized |
| `MEMORY_IDLE_MINUTES` / `MEMORY_INTERVAL_MINUTES` | 20 / 10 | When a quiet session is summarized; how often the job runs (0 = off) |
| `MEMORY_SUMMARY_MAX_TOKENS` | 120 | Output cap for one note |

## 9. Known limitations and next steps

- The rules are English-only; Moderation adds some multilingual coverage.
- Crisis resources are U.S.-only; verify every number with the team before each demo.
- Rule-based classification can over-escalate rare phrasings (e.g. "I'm gonna kill my brother" as a joke); this is
  deliberate: a false crisis response is safer than a missed one.
- Older turns beyond the context window are dropped within a session; across sessions, only the short notes are
  carried over.
- When a user leaves one conversation and immediately starts another, the note for the first one is written in the
  background, so the new conversation's first reply may not have it yet; later replies do.
- Journal entries (`/api/journal`) are stored and safety-checked when saved (rules + Moderation; rules only if
  Moderation is down, since no AI reads them). Elevated entries return support resources and high-risk entries
  open the crisis screen; both count as escalations (`journal_support_resources`, `journal_crisis_resources`).
  No AI ever reads or answers a journal entry, and entries are not used for memory notes.
