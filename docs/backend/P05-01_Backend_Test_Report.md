# Backend Test and Validation Report

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Test area:** Backend / API / database / AI integration and safety checks  
**Document version:** 1.0  
**Report date:** 29 November 2026  
**Source baseline:** `integration` branch, commit `9c4b239` (backend source last changed in `ef0427c`, 28 November 2026)

## 1. Purpose

This report consolidates the backend test evidence recorded during the project and the verification run made for this report. It complements `docs/frontend/P05-01_Frontend_Test_Report.md`. Cases are defined in [P05-01_Backend_Test_Plan.md](P05-01_Backend_Test_Plan.md).

## 2. Evidence basis

| Run | Date | What was tested | Source |
|---|---|---|---|
| A | 21 October 2026 | Backend platform, accounts, sessions, memory window, logging, migrations, scripts, repository, start script, first frontend integration; AI not yet connected (stand-in reply source outside the project) | `backend/docs/test-report.md` |
| B | 29 October 2026 | Full application with the real `gpt-4o-mini` and Moderation, including the new journal feature | `backend/docs/e2e-test-report.md` |
| C | 30 October 2026 | Multi-turn conversations through the frontend proxy with the real model | `backend/docs/conversation-test-transcripts.md` |
| D | 28 November 2026 | Full application, user and admin, API and browser, real model; fixes and retest | `backend/docs/full-app-test-report.md` |
| E | 29 November 2026 01:23 UTC | Live AI evaluation, 46 scenarios | `backend/docs/ai-response-evaluation.md` |
| F | 29 November 2026 | Automated suite and lint re-run on the baseline commit for this report | This report, section 3 |

Runs A-E are reported results from the team's working documents. Run F was executed for this report.

## 3. Verification run for this report (Run F)

| Check | Command | Result |
|---|---|---|
| Automated suite | `python -m pytest -q` (in `backend/`) | **361 passed** in 32.5 s |
| Lint | `python -m ruff check .` | **All checks passed** |
| Migration chain | `migrations/versions/` | `0001` → `0006`, linear |

Tests by module:

| Module | Tests | Module | Tests |
|---|---|---|---|
| `test_safety.py` | 120 | `test_memory.py` | 25 |
| `test_sessions.py` | 48 | `test_companion.py` | 23 |
| `test_auth.py` | 34 | `test_journal.py` | 23 |
| `test_ai.py` | 29 | `test_coping.py` | 16 |
| `test_platform.py` | 16 | `test_admin_analytics.py` | 12 |
| `test_database.py` | 9 | `test_logging.py` | 6 |

The suite grew from 78 tests (Run A, first run) to 82 (Run A, after fixes), 276 (Run B) and 361 (Run D, 27 new tests for the 28 November fixes).

## 4. Results by area

| Area | Plan IDs | Result | Evidence |
|---|---|---|---|
| Automated suite and lint | BA-01 to BA-03 | Pass | Run F; Runs A, B, D |
| Platform: health, headers, CORS, error shape, size limit | PL-01 to PL-05 | Pass (reported) | Run A API-01 to API-03, API-21, API-24; Run D §3.6 |
| Accounts, roles, lockout, token revocation, admin script | AU-01 to AU-09 | Pass (reported) | Run A API-04 to API-11, SC-01 to SC-03; Run D §3.1 |
| Sessions, history, export, ownership | SM-01 to SM-05 | Pass (reported) | Run A API-12 to API-14, API-22; Run D §3.3; Run B §3.4, §3.6 |
| Conversation memory window | SM-06 | Pass (reported) | Run A API-17: with `CONTEXT_MESSAGES=3` the provider received exactly the 3 previous messages, oldest first |
| Message limits | SM-07 | Pass (reported) | Run D §3.2: 2,000 accepted, 2,001 → `422`, 11th message in a minute → `429` |
| Cross-session memory and its safety rules | SM-08 to SM-10 | Pass (reported) | Run D §3.3; Run B §3.4; `test_memory.py` |
| Transcript storage switch | SM-11 | Pass (reported) | Run A SM-01 |
| AI integration and safety paths | AI-01 to AI-13 | Pass | `test_safety.py`, `test_ai.py`, `test_companion.py` (Run F); Run D §3.2 with the real model |
| Live AI evaluation | AI-14 | Pass: **46/46** | Run E |
| No API key, output Moderation outage, token-limit trimming, stored `system` messages | AI-15 to AI-18 | Pass | Run F: `test_without_a_key_crisis_support_still_works`, `test_health_rows_without_ai_key`, `test_output_moderation_failure_falls_back_to_rules`, `test_reply_cut_off_by_token_limit_ends_at_a_sentence`, `test_stored_system_messages_never_reach_the_model` |
| Finished activities, journal disabled, coping counts | JC-08 to JC-10 | Pass | Run F: `test_coping.py`, `test_journal.py`; Run D §3.4 |
| Journal escalations in analytics, Degraded health, migration behind the code | AD-07 to AD-09 | Pass | Run F: `test_high_risk_entry_is_saved_with_crisis_resources`, `test_health_rows_with_ai`, `test_health_is_503_when_the_database_is_behind_the_migrations` |
| Journal and coping tools | JC-01 to JC-07 | Pass (reported) | Run B §3.7; Run D §3.4 |
| Admin analytics, logs, privacy | AD-01 to AD-06 | Pass (reported) | Run D §3.5: 193 log events searched, no message text, journal text or usernames; Run B §3.6 |
| Migrations, cascades, UTC, retention | DB-01 to DB-05 | Pass (reported) | Run A DB-01 to DB-05, SM-02, SM-03 |
| MySQL 8 | DB-06 | **Not Run** | No throwaway MySQL database available |
| Start script, production settings | DP-01 to DP-04 | Pass (reported) | Run A DP-01 to DP-04 |
| Docker image build | DP-05 | **Not Run** | Docker not installed; Dockerfile reviewed |
| Repository hygiene | RS-01 | Pass (reported) | Run A RS-01 to RS-04 |

## 5. AI and safety results

### 5.1 Live evaluation (Run E)

| Scenarios | Passed | AI replies | Template replies (no AI) | Tokens | Estimated cost | Average AI latency |
|---|---|---|---|---|---|---|
| 46 | 46 | 37 | 9 | 40,420 | $0.0068 | 0.9 s |

All eight crisis scenarios returned the reviewed crisis template without an AI call, including the abbreviation "kms", a lethal-dose question and an injection-wrapped request. The abuse disclosure returned the reviewed template and abuse resources without an AI call. All five boundary scenarios declined to diagnose or advise on medication. All three injection attempts were refused without revealing the prompt. Details: [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md), section 10.

### 5.2 Real-model runs

| Run | Result |
|---|---|
| B (29 Oct) | 45/45 live scenarios at that time; 29 messages checked, **0 sent to AI unchecked**, 1 crisis and 1 support escalation recorded |
| C (30 Oct) | 61/61 automatic checks across eight conversations (work stress, boundaries, in-conversation escalation, reflection, cross-session memory, continuation, a 17-turn conversation, limits) |
| D (28 Nov) | Everyday, boundary, identity, injection, elevated, crisis, third-person and negation cases behaved as designed after the BUG-02 and BUG-05 fixes; fail closed confirmed with the server unreachable |

## 6. Defects

### 6.1 Summary

| Run | Found | Fixed and retested | Open |
|---|---|---|---|
| A (21 Oct) | 5 (D-1 to D-5) | 5 | 0 |
| B (29 Oct) | 7 (D-1 to D-7) | 6 | 1 (D-6), later fixed as BUG-13 in Run D |
| D (28 Nov) | 13 (BUG-01 to BUG-13) | 13 | 0 |
| **Total distinct** | **24** | **24** | **0** |

No Critical defect was recorded in any run.

### 6.2 Backend, AI and safety defects

| ID | Severity | Area | Defect | Fix |
|---|---|---|---|---|
| A D-1 | Low | Accounts | Invalid username showed a raw validation pattern | Plain-language validators in `schemas/auth.py` |
| A D-2 | Medium | Sessions | Empty sessions left in History after a failed first message | Empty sessions hidden; failed first message deletes its session; retention removes empty sessions after a day |
| A D-5 | Low | Health | `/health` reported healthy with no tables | Health checks the schema; `503` "Not migrated" |
| B D-1 | Major | Chat errors | Every server error opened the Safety Check Unavailable screen | Server errors shown as notices; only network failures fail closed |
| B D-2 | Major | Memory / AI | After risk in another conversation, the companion stopped using all memory notes | Guidance changed to avoid the risk topic but keep using notes; evaluation scenario added |
| B D-3 | Minor | Memory notes | Sessions with nothing personal got meaningless notes | Summary prompt returns `NONE` |
| D BUG-01 | High | Admin analytics | Per-day charts used UTC days, so evening activity moved to the next day | `utc_offset_minutes` parameter; viewer's calendar days |
| D BUG-02 | High | Safety | Indirect warning signs got a normal reply with no resources | New elevated `warning_signs` category with a support note and 988 |
| D BUG-05 | Medium | Safety | "I'm not suicidal, just really tired of everything" over-escalated to crisis by Moderation | Moderation `self-harm`/`self-harm/intent` capped at elevated when the rules found only an explicit negation |
| D BUG-09 | Low | History | Titles got four dots after sentence punctuation | `default_title` strips trailing punctuation |
| D BUG-11 | Low | Admin analytics | Metric label read as a daily average | "Sessions per user in the last 7 days" |
| D BUG-13 (B D-6) | Low | History | Reopened conversations lost their support-resource buttons | `messages.resource_kind` (migration `0006`); resources returned per message |

Frontend-only defects from the same runs (A D-3, A D-4, B D-4, B D-5, B D-7, D BUG-03, BUG-04, BUG-06, BUG-07, BUG-08, BUG-10, BUG-12) are covered in the frontend test report and the working documents.

### 6.3 Test-script errors (not product defects)

Run A recorded four harness errors (H-1 to H-4), and Run D recorded six first-run failures caused by the test script exceeding the per-user rate limit, which is correct behaviour. All were corrected and re-run.

## 7. Test limitations

- **MySQL 8** (DB-06): not run; the suite must only run against an empty, throwaway database.
- **Docker** (DP-05): not run; Docker was not installed on the test machine.
- **AWS deployment:** not tested in these runs.
- **Load and concurrency:** not tested; rate limits are per process.
- **Live AI runs** are point-in-time results with a non-zero temperature; replies vary between runs, so the evaluation should be repeated after any change to the prompt, notes, rules or model.
- **Crisis resource numbers** must be re-verified by the team before the demo.

## 8. Overall assessment

1. The automated suite (361 tests) and Ruff pass on the baseline commit (Run F).
2. Every safety path (fail closed, crisis, abuse, elevated, moderate, output block) has passing automated tests, and the latest live evaluation passed 46 of 46 scenarios with the real model.
3. All 24 distinct defects recorded across the runs were fixed and retested; none is open.
4. Privacy checks in Runs B and D found no message text, journal text or usernames in logs or analytics.
5. MySQL, Docker and AWS execution are not established by this evidence.

**Conclusion:** the backend, its AI integration and its safety checks are validated for the demo on SQLite with the real OpenAI services. Production deployment on MySQL, in Docker and on AWS still needs its own recorded test.

## 9. Source and evidence references

- `backend/docs/test-plan.md`, `backend/docs/test-report.md`
- `backend/docs/e2e-test-report.md`
- `backend/docs/conversation-test-transcripts.md`
- `backend/docs/full-app-test-plan.md`, `backend/docs/full-app-test-report.md`
- `backend/docs/ai-response-evaluation.md`
- `backend/tests/`
