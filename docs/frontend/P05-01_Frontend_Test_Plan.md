# Frontend Test Plan

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Test area:** React frontend, user interface, and browser workflows  
**Document version:** 1.0  
**Test plan baseline:** Integrated `integration` branch source archive, 29 November 2026

## 1. Purpose

This plan defines the frontend scenarios used to validate the application's browser-visible behavior. It covers authentication screens, navigation, conversation and reflection workflows, coping tools, history, personal insights, administrator views, safety states, error handling, responsive presentation, and accessibility-oriented checks.

This plan complements `backend/docs/full-app-test-plan.md`. Backend API, database, AI evaluation, and safety-rule tests are covered by the backend test plan and associated reports. This document focuses on the frontend experience and the way it presents backend outcomes.

## 2. Scope

### In scope
- Loading, registration, sign-in, and sign-out screens
- Standard-user and administrator navigation
- Home and support access
- Conversation, reflection prompt, reflection chat, and continued sessions
- Coping Tools: breathing, grounding, and journaling
- Conversation History, search, filters, continuation, deletion, export, and memory controls
- My Insights / personal analytics
- Admin Dashboard, analytics, logs, and health display
- Support & Crisis Resources and Safety Check Unavailable screens
- Loading, empty, disabled, success, and error states
- Responsive layout and keyboard-focus presentation
- Transparency and non-clinical messaging

### Out of scope
- Backend unit and database migration testing
- Independent measurement of AI model quality or moderation accuracy
- Penetration testing and formal security certification
- Production AWS deployment testing

## 3. Test approach

Frontend validation uses the following methods:

1. **Static analysis:** execute `npm run lint` (oxlint).
2. **Production build:** execute `npm run build`.
3. **Manual functional testing:** run the frontend with the backend configured and exercise user and administrator workflows.
4. **API failure-state testing:** test the visible behavior when the backend is unavailable, returns an error, or rejects an expired sign-in.
5. **Responsive review:** inspect desktop and narrow viewport layouts. The integrated application test report includes 1024 px and 375 px browser checks.
6. **Accessibility-oriented review:** inspect keyboard focus, labels, semantics, visible status changes, contrast, reduced motion, and touch target size. These checks are not a substitute for formal accessibility conformance testing.

The repository's `package.json` defines development, build, preview, and lint scripts. It does not define a dedicated frontend unit-test or component-test script.

## 4. Test environment

| Item | Test configuration |
|---|---|
| Frontend framework | React 19.2.8 |
| Build/development tool | Vite 8.3.0 |
| Frontend URL | Normally `http://localhost:5173` |
| Backend framework | FastAPI 0.156.4 |
| Backend URL | Normally `http://127.0.0.1:8000` |
| API routing | Vite `/api` proxy or configured `VITE_API_URL` |
| Desktop viewport in integrated test | 1024 px |
| Narrow viewport in integrated test | 375 px |
| Test accounts | Separate synthetic standard-user and administrator accounts |
| AI integration | OpenAI `gpt-4o-mini`; OpenAI Moderation when configured |
| Test data | Synthetic accounts, sessions, journal entries, and messages |

The integrated test report records a live OpenAI model and Moderation run on 28 November 2026. Live AI scenarios require a valid backend API key and service availability.

## 5. Test cases

Record each executed case as **Pass**, **Fail**, **Blocked**, or **Not Run** in the test execution evidence. A test is not considered passed solely because its corresponding code exists.

### 5.1 Application launch and authentication

| ID | Scenario | Expected result |
|---|---|---|
| FE-001 | Open the application without an active sign-in | Loading check completes and the login screen is displayed |
| FE-002 | Sign in with valid standard-user credentials | User reaches Home and sees the standard-user experience |
| FE-003 | Sign in with invalid credentials | An understandable error appears and the user remains unauthenticated |
| FE-004 | Use the administrator sign-in path with a standard-user account | Administrator access is refused |
| FE-005 | Sign in with valid administrator credentials | Administrator reaches the administrator experience |
| FE-006 | Register a valid pseudonymous account | Account is created and the authenticated experience opens |
| FE-007 | Submit invalid or duplicate registration details | Validation or server error is displayed without a false success state |
| FE-008 | Reload while signed in with a valid token | Application checks and restores the sign-in |
| FE-009 | Sign out | Login screen appears and active user-specific screen data is cleared |
| FE-010 | Use an expired or invalid token | User is returned to login with an expiration message |

### 5.2 Home and navigation

| ID | Scenario | Expected result |
|---|---|---|
| FE-011 | Review Home as a standard user | User features are visible and can be opened |
| FE-012 | Select Start a Conversation | A new conversation experience opens |
| FE-013 | Open Reflection Prompt | Guided reflection prompts are displayed |
| FE-014 | Open Coping Tools | Breathing, grounding, and journaling activities are available |
| FE-015 | Open Conversation History | The history screen opens |
| FE-016 | Open My Insights | The signed-in user's analytics screen opens |
| FE-017 | Review administrator navigation | Admin Dashboard is available through the administrator experience |
| FE-018 | Use Home and back navigation | Navigation returns to the intended screen |
| FE-019 | Locate and activate the support bar | Support access is visible and opens the support experience |

### 5.3 Conversation and reflection

| ID | Scenario | Expected result |
|---|---|---|
| FE-020 | Send a valid conversation message | User message and returned companion response appear |
| FE-021 | Submit an empty message | Empty content is not sent |
| FE-022 | Enter a message at the configured maximum length | Input respects the 2,000-character limit |
| FE-023 | Submit while a message request is pending | Duplicate submission is prevented and a checking/loading state is shown |
| FE-024 | Simulate a network or server error during message submission | Clear notice is displayed and the message text remains available for retry |
| FE-025 | Select a reflection prompt | A reflection session is created using the selected prompt |
| FE-026 | Send a reflection-chat message | Message and companion response appear in the reflection experience |
| FE-027 | Continue a saved session | Saved messages load in order and the session can be continued |
| FE-028 | Receive a support-level response | Support resources are displayed with the response |
| FE-029 | Receive a crisis outcome | Reviewed crisis messaging and Support & Crisis Resources are displayed |
| FE-030 | Safety service is unavailable | Safety Check Unavailable is displayed; the request is not presented as a normal successful AI response |
| FE-031 | Retry after a safety or connection error | User returns to the appropriate originating screen and can retry as designed |

### 5.4 Coping Tools and journaling

| ID | Scenario | Expected result |
|---|---|---|
| FE-032 | Open Coping Tools | Breathing, grounding, and journaling content is available |
| FE-033 | Start and stop the breathing guide | Breathing phases and controls respond as designed |
| FE-034 | Complete a breathing cycle | Completion and progress feedback are displayed |
| FE-035 | Start and complete a grounding activity | Grounding activity and completion feedback work as designed |
| FE-036 | Enter a journal draft | Draft text remains available while the user works in the screen |
| FE-037 | Save a journal entry | Success feedback is displayed and the entry appears in the journal list |
| FE-038 | Delete a journal entry | The selected entry is removed and the interface updates |
| FE-039 | Use guided coping activities while the backend is unavailable | Exercises remain usable where designed, and unsaved progress is not represented as persisted |
| FE-040 | Enter journal text at and beyond the configured limit | The 5,000-character limit is enforced |

### 5.5 History and companion memory

| ID | Scenario | Expected result |
|---|---|---|
| FE-041 | Open History with saved sessions | Sessions appear in the expected order and date groups |
| FE-042 | Open History with no saved sessions | A clear empty state is displayed |
| FE-043 | Search sessions | Results reflect the search term after the search pause |
| FE-044 | Switch All, Conversations, and Reflections filters | The list reflects the selected filter |
| FE-045 | Continue a saved session | Session content loads and can be continued |
| FE-046 | Delete one session | The action is confirmed and the selected session is removed |
| FE-047 | Export conversation history | A JSON export containing the signed-in user's data is downloaded |
| FE-048 | Delete all conversations | The action is confirmed and the user's sessions are removed |
| FE-049 | Turn companion memory off | The setting updates and memory notes are removed as defined by the application |
| FE-050 | Forget one or all memory notes | Selected notes are removed and the interface updates |
| FE-051 | Cause a history or memory request error | Clear error feedback appears without a false success state |

### 5.6 My Insights and Admin Dashboard

| ID | Scenario | Expected result |
|---|---|---|
| FE-052 | Open My Insights for a user with activity | Personal session and coping activity information is displayed |
| FE-053 | Open My Insights for a user with no activity | Empty or zero values are displayed without another user's data |
| FE-054 | Open Admin Dashboard as an administrator | Administrative information is displayed |
| FE-055 | Attempt to access administrator information as a standard user | Backend authorization prevents access to protected administrator data |
| FE-056 | Review administrator analytics and charts | Values, labels, and charts render legibly |
| FE-057 | Review recent operational log events | Events are readable and do not expose message or journal text |
| FE-058 | Review architecture health | Health states and unavailable services are distinguishable |
| FE-059 | Review Admin Dashboard at 375 px | Layout remains usable without unintended horizontal page scrolling |

### 5.7 Transparency, safety messaging, and accessibility-oriented checks

| ID | Scenario | Expected result |
|---|---|---|
| FE-060 | Review the non-clinical disclaimer | User can understand that the application is for emotional wellness and self-reflection, not diagnosis or treatment |
| FE-061 | Review AI capability and limitation messaging | Wording does not imply professional care, clinical diagnosis, or guaranteed outcomes |
| FE-062 | Review crisis support access | Support access is easy to locate and resource actions are understandable |
| FE-063 | Navigate using a keyboard | Interactive controls can be reached and focused controls are visibly indicated |
| FE-064 | Review form labels and error messages | Inputs and errors have understandable labels or instructions |
| FE-065 | Review text and controls at narrow widths | Content remains readable and controls do not overlap or become unusable |
| FE-066 | Review text and control contrast | Foreground and background information is distinguishable; measured contrast is recorded if a formal check is performed |
| FE-067 | Review loading, empty, disabled, and error states | State changes are communicated clearly and controls behave appropriately |

## 6. Defect recording and retesting

For each defect, record the test case, source version, browser and viewport, reproduction steps, expected behavior, observed behavior, severity, evidence, resolution, and retest outcome.

A failed test must remain traceable to its original result. A fix is recorded separately with its retest result. A test that could not be executed is recorded as Blocked or Not Run, not Pass.

## 7. Completion criteria

Frontend validation is considered complete for a release when:
- Core authentication, conversation, reflection, coping, history, and support workflows have been exercised.
- Critical safety-state and sign-in-expiry behavior is correct.
- The frontend lint and production build checks complete successfully.
- Responsive behavior has been reviewed at the selected desktop and narrow viewports.
- Defects and retest results are documented.
- Test limitations and unexecuted scenarios are disclosed.

A successful build or lint run does not independently establish functional correctness, formal accessibility conformance, production deployment readiness, or successful live AI operation.
