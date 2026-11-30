# Backend Code and Documentation Review

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Review type:** Final review of the implemented code against the project documentation  
**Document version:** 1.0  
**Review baseline:** `integration` branch, commit `9c4b239`, 29 November 2026

## 1. Purpose and method

This review re-read the implemented code after the final round of work and compared it with every report in `docs/` and `backend/docs/`. Its goal is that the project documentation describes exactly what the application does, and that any gap between the code, the reports and the requirements is recorded.

| Reviewed | Scope |
|---|---|
| Backend source | All of `backend/app/` (7 route modules and their dependencies, 16 services, 9 models, 7 schema modules, content files), `migrations/`, `scripts/`, `Dockerfile`, `docker-entrypoint.sh`, `.env.example` |
| Frontend integration | `src/App.jsx` screens that use the backend, and all of `src/services/` |
| Tests | `backend/tests/`: 361 tests run, all passed; Ruff clean |
| Documentation | `docs/` (planning, requirements matrix, architecture PDF, process flows, safety policy, frontend reports) and `backend/docs/` (12 working documents) |

## 2. Confirmed implementation

The review confirmed the following against the code; each is documented in the backend reports.

| Area | Confirmed |
|---|---|
| AI integration | One registered reply provider (`companion.py`); OpenAI `gpt-4o-mini` with timeout, retry, output cap and temperature; sentence-safe trimming; token, cost and latency recording; per-reply guidance notes; delimited memory notes; only `user` and `assistant` turns from storage |
| Input safety | 100 rule patterns in 15 categories plus 11 span patterns (111 in total); OpenAI Moderation (`omni-moderation-latest`) as a second opinion; higher risk wins; negation cap; fail closed with `503 safety_unavailable` and nothing stored |
| Escalation | Crisis and abuse answered only with reviewed templates (no AI); elevated with support notes and resources; moderate with boundary notes; reviewed fallback when the AI is down or over budget |
| Output safety | 30 output patterns in 6 categories plus Moderation block list on every AI reply and memory note; sanitizer |
| Safety analytics | Anonymized `safety_events` and `interactions`; dashboard figures for decisions, escalations (chat and journal), boundary replies, blocked replies, unchecked AI calls, errors; health rows judged from the last 15 minutes |
| AI cost | Per-call cost estimate, daily series, cost by model, memory-note cost, month-to-date budget and optional cap |
| Coping tools | Box breathing with saved cycles, grounding, resume and discard, `409` rules, counts in My Insights and admin analytics, offline use without saving |
| Journal | Screened entries (rules only if Moderation is down), always saved, never read by the AI, autosaved drafts, `403 journal_disabled` without transcripts |
| Memory and history | Note lifecycle and safety checks, user controls, search, filters, paging, titles that never show greetings or crisis wording, export, delete all |
| Platform | Error shape, headers, request IDs, CORS, size and rate limits, production safeguards, retention of text, notes, journal, drafts and coping data |

## 3. Findings

Severity: **Medium** could mislead a reviewer or affect a demo; **Low** wording, consistency or a documented trade-off.

| ID | Severity | Area | Finding | Recommendation |
|---|---|---|---|---|
| CR-01 | Medium | Requirements Matrix | DEP-01 (deployment) is marked "Implemented and verified / Passed", and SCOPE-01 (RAG) "Implemented". The recorded evidence has no AWS, Docker or MySQL run, and the `integration` backend has no retrieval code (the admin dashboard shows "RAG and Embedding Usage: Not used") | Update the matrix to match the evidence, or record the deployment and RAG evidence from their branches |
| CR-02 | Medium | Safety resources | The crisis numbers and links (`tel:988`, `sms:741741?body=HOME`, `tel:911`, hotlines) still need the team's pre-demo verification; the SMS link format should be checked on a real iPhone | Verify and record the check before the 3 December demo |
| CR-03 | Low | `backend/docs/ai-and-safety.md` | States the live evaluation as 34/34 (45 scenarios) and a context window of 8 messages in its cost table; current values are 46/46 and 30 | **Fixed 29 November 2026:** both figures updated (46 scenarios, 46/46 with run details; 30-message context) |
| CR-04 | Low | Output check | When OpenAI Moderation is unreachable, the output check uses its rules only and does not block the reply (the input check, by contrast, fails closed). This is deliberate and logged, but the safety policy does not mention it | Record the trade-off in `docs/safety-and-responsible-ai/` |
| CR-05 | Low | Admin analytics | "Active Users" counts users whose sessions were active in the period, while "Total Sessions" counts sessions created in the period, so "Sessions per Active User" mixes the two | Keep, and explain the definitions in the demo (now in the feature reference), or count both by the same date |
| CR-06 | Low | My Insights | Totals are computed in the browser from at most 200 sessions; a user with more would see an undercount | Acceptable for the capstone; a server-side summary endpoint would remove the limit |
| CR-07 | Low | Rate limits | The limiter is in memory per process; several backend instances would each apply their own limits | Use a shared store before scaling out |
| CR-08 | Low | Access | An administrator account can call user endpoints for its own data (the admin UI does not offer them) | Team decision before deployment |
| CR-09 | Low | Long conversations | Within one session only the last 30 messages reach the model; in the 17-turn transcript the companion could not recall turn 1 and said it only sees short notes, which is not quite accurate | Acceptable trade-off for cost; optionally adjust the prompt wording for this case |
| CR-10 | Low | Code comments | The integration map at the top of `src/App.jsx` says "MySQL stores sessions and messages"; `backend/README.md` describes a "FastAPI + MySQL" backend. The default database is SQLite, and MySQL is supported but untested | Say "SQLite by default; MySQL supported" |
| CR-11 | Low | Documentation links | Several READMEs and documents still use filenames from before the `P05-01_` renaming: `docs/process-flows/README.md` and `P05-01_Application_Workflow.md` (`APPLICATION-WORKFLOW.md`, `AI-SAFETY-WORKFLOW.md`), `docs/safety-and-responsible-ai/README.md` and the policy (`SAFETY-FLOW-AND-FAILURE-HANDLING.md`, `AI-SAFETY-AND-RESPONSIBLE-AI-POLICY.md`), `docs/requirements/README.md` (`P05-01_Requirements-Traceability-Matrix.xlsx`), `docs/project-planning/README.md` (`P05-01_ProjectPlan.docx`), and the frontend UX review section 7 | Update the names so the links work on GitHub |
| CR-12 | Low | Documentation gaps | `docs/deployment/README.md` and `docs/testing-and-validation/README.md` are empty, while other documents point to them | Add content or links (for example to `docs/backend/` test reports) |

No defect was found in the safety, privacy or data-isolation behaviour during this review.

## 4. Documentation added in this review

| Document | What it adds |
|---|---|
| [P05-01_Backend_Analytics_Coping_and_Memory.md](P05-01_Backend_Analytics_Coping_and_Memory.md) | Exact definitions of every admin dashboard and My Insights figure; coping tools, journal and drafts; reflection prompts; history and memory lifecycle; event catalogue; health states; retention scope |
| Updates to the AI and safety report | Rule inventory, Moderation mapping, behaviour without an API key, AI call handling, the output-check Moderation fallback, metrics written per reply |
| Updates to the implementation, API and security reports | Retention scope, health states, coping and journal error codes, temporary JWT key outside production |

## 5. Related documentation

- [README.md](README.md) (index of the backend reports)
- [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md)
- [P05-01_Backend_Change_Log.md](P05-01_Backend_Change_Log.md)
