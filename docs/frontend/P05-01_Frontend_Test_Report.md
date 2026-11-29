# Frontend Test and Validation Report

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Test area:** Frontend / UI / UX  
**Document version:** 1.0  
**Integrated test date:** 28 November 2026  
**Source baseline reviewed:** Integrated `integration` branch archive supplied for final documentation

## 1. Purpose

This report summarizes frontend validation evidence recorded in the integrated application's full test report and verifies the relevant implementation files in the submitted source archive.

The report is frontend-focused and complements `backend/docs/full-app-test-report.md`. It does not replace the team's integrated API, database, AI, safety, or backend test evidence.

## 2. Test environment and evidence basis

The integrated test report records browser testing at 1024 px and 375 px, with the server available and unavailable, and with expired sign-in scenarios. The report also records API checks performed through the Vite proxy and a live OpenAI `gpt-4o-mini` and Moderation test run.

The frontend source archive contains:
- React 19.2.8 and React DOM 19.2.8.
- Vite 8.3.0 and `@vitejs/plugin-react` 6.1.1.
- JavaScript/JSX application source and CSS stylesheets.
- Frontend service modules for authentication, chat, administration, coping activities, journaling, and memory.
- `npm` scripts for development, build, preview, and oxlint.
- No dedicated frontend automated unit/component test script in `package.json`.

The integrated test report describes its initial test baseline as the `integration` branch plus uncommitted coping and journal-draft work. The supplied ZIP archive does not contain Git metadata or a commit hash. Accordingly, the results below are attributed to the integrated working-tree test evidence and are not represented as a commit-specific test certification.

## 3. Frontend validation results recorded in the integrated test report

| ID | Validation area | Recorded evidence | Result |
|---|---|---|---|
| FVR-01 | Frontend static analysis | `npm run lint` (oxlint) completed cleanly after the 28 November fixes | Pass (reported) |
| FVR-02 | Production build | `npm run build` succeeded after the 28 November fixes | Pass (reported) |
| FVR-03 | Admin Dashboard mobile layout | At 375 px, health and usage badges wrapped without horizontal page scrolling after the responsive fix | Pass (reported) |
| FVR-04 | History touch target sizing | 26 History filter and Delete/Forget buttons were checked; smallest reported target was 44 px | Pass (reported) |
| FVR-05 | Support access on Admin Dashboard | Support bar was added to the Admin Dashboard and retested | Pass (reported) |
| FVR-06 | Expired sign-in during session creation | Expired sign-in returned the user to Login with an expiration message rather than showing the safety-error screen over Login | Pass (reported) |
| FVR-07 | Reflection start failure | Server-unavailable case displayed an error on Reflection; retry returned to Reflection | Pass (reported) |
| FVR-08 | Continue Session opening text | Session without a saved prompt displayed the companion's standard opening text | Pass (reported) |
| FVR-09 | End Session visibility and navigation | End Session was limited to an active conversation or reflection; non-session screens provided Go Back | Pass (reported) |
| FVR-10 | Support resources in reopened sessions | Reopened support/crisis replies displayed their persisted resource actions after the resource persistence fix | Pass (reported) |
| FVR-11 | Mobile Admin Dashboard layout | No horizontal scrolling was observed at the tested 375 px viewport after the badge wrapping fix | Pass (reported) |
| FVR-12 | History mobile controls | History filters and Delete/Forget controls met the reported 44 px minimum target in the 26-control check | Pass (reported) |

These are results reported in `backend/docs/full-app-test-report.md`, particularly its 28 November 2026 fixes-and-retest section. They are not presented as a separate, independently repeated frontend-only test run.

## 4. Integrated workflow coverage relevant to the frontend

The integrated report records successful end-to-end coverage for the following areas:

| Area | Frontend behavior covered by the integrated test report |
|---|---|
| Accounts | Registration, sign-in, administrator role handling, session restoration, sign-out, and expired/invalid token behavior |
| Conversation | Message entry and display, live AI response, loading/checking state, message length validation, error recovery, and rate-limit feedback |
| Safety outcomes | Support and crisis responses, resource links, fail-closed behavior when safety service is unavailable, and retry/return navigation |
| Reflection | Prompt selection, reflection session creation, reflection messaging, history filtering, and recovery from a server-down start failure |
| History and memory | Search, filters, paging, continuation, deletion, export, memory note creation, forgetting notes, and disabling memory |
| Coping and journal | Breathing and grounding progress, journal entry save/delete, draft persistence, length validation, and coping behavior during backend unavailability |
| My Insights | User-specific totals, activity summaries, date handling, and empty-user values |
| Admin Dashboard | Administrative analytics, session frequency, escalations, safety decisions, AI usage, coping activity, recent logs, and health information |
| Responsive and support access | Browser checks at 1024 px and 375 px, support bar visibility, resource actions, and return navigation |

The integrated report states that the initial API run contained 88 checks: 80 passed, 4 failed, and 4 informational. It also records browser testing across the application screens and identifies defects that were subsequently fixed and retested. These initial counts are retained here for transparency and are not replaced by the later retest summary.

## 5. Defects and frontend-related fixes

The integrated test report identifies 13 defects overall and records that all 13 were fixed and retested. Frontend-related changes include:

| Defect | Area | Fix and recorded retest result |
|---|---|---|
| BUG-03 | Sign-in expiry | Session-creation errors with HTTP 401 leave the Login screen visible; expired sign-in displayed the expiration message on retest |
| BUG-04 | Reflection | Reflection-start failures display an error on the Reflection screen; retry returns to Reflection |
| BUG-06 | Admin Dashboard responsive layout | Health and usage badges wrap below 600 px; no horizontal scrolling at 375 px on retest |
| BUG-07 | Support access | Support bar added to Admin Dashboard and retested |
| BUG-08 | Continue Session | Default companion opening text is shown when a saved session has no opening prompt |
| BUG-09 | History title formatting | Trailing punctuation is removed before the ellipsis is added |
| BUG-10 | History touch targets | Filter and Delete/Forget controls meet the reported 44 px minimum target; 26 controls checked |
| BUG-11 | Admin metric description | Metric label clarified to “Sessions per user in the last 7 days” |
| BUG-12 | Support navigation | End Session is shown only when a conversation or reflection is active; other screens provide Go Back |
| BUG-13 | Reopened support/crisis messages | Resource kind is persisted with messages and resource actions are returned when sessions are reopened |

The integrated report also records two safety-related fixes: indirect warning signs were routed to elevated support, and explicit negation cases were adjusted to avoid the reported over-escalation. Those changes belong to the backend safety implementation and are covered in the backend safety documentation and integrated test report.

## 6. Build and backend test evidence

The integrated test report's 28 November fixes-and-retest section records:
- Backend test suite: 361 passed.
- Backend Ruff lint: clean.
- Frontend oxlint: clean.
- Frontend production build: successful.
- Each of the 13 recorded defects was retested against the running application with the real model.

The 361 passing tests are backend test-suite results, not frontend unit-test results. The frontend package does not include a dedicated automated component/unit test script. Frontend behavior was covered through the integrated browser test process described in the full application report.

## 7. Test limitations

The integrated report explicitly identifies the following items as not run:
- MySQL and Docker testing, because they were not installed in the reported test environment.
- AWS deployment testing, which was outside the scope of that test run.
- Testing on physical mobile phone hardware; the 375 px viewport was emulated.

The supplied archive also does not contain a separate frontend-only browser execution log, screenshot set, browser/version matrix, or formal accessibility conformance report. The reported 375 px responsive checks therefore should not be interpreted as physical-device testing or a formal WCAG assessment.

## 8. Overall assessment

The available integrated test evidence supports the following conclusions:

1. Frontend lint and production build checks were reported as successful after the 28 November 2026 fixes.
2. Key frontend workflows and error states were exercised as part of end-to-end application testing.
3. The integrated report records successful retesting of all 13 identified defects, including the frontend-related fixes listed in this report.
4. The test evidence includes responsive checks at 1024 px and 375 px, with specific 375 px results for the Admin Dashboard and selected History controls.
5. Formal accessibility conformance, physical-device behavior, MySQL/Docker execution, AWS deployment, and a dedicated frontend automated test suite are not established by the supplied evidence.

**Conclusion:** The integrated report documents successful build/lint checks and retesting of the identified frontend-related defects. The frontend was validated as part of the integrated application test process; this report does not claim a separate frontend-only automated test suite or formal accessibility certification.

## 9. Source and evidence references

- `backend/docs/full-app-test-plan.md`
- `backend/docs/full-app-test-report.md`
- `backend/docs/frontend-integration.md`
- `package.json`
- `src/App.jsx`
- `src/App.css`
- `src/services/`
