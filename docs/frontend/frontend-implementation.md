**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Project sponsor:** Capgemini America, Inc.  
**Document version:** 1.0  
**Implementation baseline:** Integrated `integration` branch source archive, 29 November 2026

## 1. Purpose and scope

This document describes the frontend implementation of the AI Companion for Emotional Wellness & Self-Reflection application. It covers the browser interface, screen workflows, frontend service modules, communication with the backend API, and the user-facing handling of safety and application states.

The application is designed to support emotional wellness and self-reflection. It is non-clinical and does not provide diagnosis, treatment, medical advice, or emergency intervention. It is not a substitute for professional mental health care.

The frontend is implemented in JavaScript using React. The browser communicates with the Python FastAPI backend for authentication, AI conversations, saved sessions, journal entries, coping activity progress, memory preferences, analytics, and administrative information.

## 2. Technology stack

The following technologies are verified against the submitted source archive and its dependency manifests.

| Layer | Technology used | Evidence in the source |
|---|---|---|
| Frontend UI | React 19.2.8 and React DOM 19.2.8 | `package.json`, `src/main.jsx` |
| Frontend language | JavaScript ES modules (JSX) | `src/main.jsx`, `src/App.jsx`, `src/services/` |
| Development server and build | Vite 8.3.0 with `@vitejs/plugin-react` 6.1.1 | `package.json`, `vite.config.js` |
| Styling | CSS3 in `src/App.css` and `src/index.css` | Frontend stylesheets |
| Typography | Figtree imported from Google Fonts, with system fallbacks in the application theme | `src/App.css` |
| Frontend linting | oxlint 1.81.0 | `package.json`, `.oxlintrc.json` |
| Browser-to-API communication | Fetch API with JSON requests | `src/services/apiClient.js` |
| Backend framework | Python 3.12+ and FastAPI 0.156.4 | `backend/pyproject.toml`, `backend/requirements.txt` |
| Backend server | Uvicorn 0.54.0 | `backend/requirements.txt` |
| Data access and migrations | SQLAlchemy 2.1.5 and Alembic 1.20.0 | `backend/requirements.txt`, `backend/migrations/` |
| Database options | SQLite by default when `DATABASE_URL` is unset; MySQL through the configured PyMySQL driver | `backend/app/config.py`, `backend/app/db/session.py`, `backend/.env.example` |
| Request and settings validation | Pydantic 2.14.1 and pydantic-settings 2.16.1 | `backend/requirements.txt`, `backend/app/config.py` |
| AI integration | OpenAI Python SDK 3.37.0 using the configured `gpt-4o-mini` model | `backend/requirements.txt`, `backend/app/services/ai_service.py`, `backend/.env.example` |
| Safety moderation | Application safety rules and OpenAI Moderation API | `backend/app/services/safety_service.py`, `backend/app/services/companion.py` |
| Authentication and password security | PyJWT 2.15.1 using HS256 JWTs; Argon2id password hashing | `backend/app/services/security.py`, `backend/requirements.txt` |
| Backend tests and linting | pytest 8.4.2, HTTPX 0.28.1, Ruff 0.17.1 | `backend/requirements-dev.txt`, `backend/pyproject.toml` |

The frontend dependency manifest does not include a separate UI component framework, frontend routing library, charting package, or frontend automated-test framework. Screen navigation is managed through application state in `src/App.jsx`; styling is implemented in CSS. The backend has a pytest test suite.

## 3. Frontend project structure

The frontend is located at the repository root. It is not nested in a separate `frontend/` directory.

| File or directory | Responsibility |
|---|---|
| `src/main.jsx` | Creates the React root and renders the application in `StrictMode` |
| `src/App.jsx` | Main application component, screen state, navigation, user interactions, and coordination of frontend services |
| `src/App.css` | Application layout, screen and component styling, design tokens, responsive rules, focus styles, and reduced-motion styling |
| `src/index.css` | Global browser and page styles |
| `src/services/apiClient.js` | Shared API request handling, authentication header, request timeout, error normalization, and unauthorized-response handling |
| `src/services/authService.js` | Registration, sign-in, session restoration, and sign-out |
| `src/services/chatService.js` | Conversation creation, message submission, session retrieval, history, deletion, and export |
| `src/services/adminService.js` | Administrative analytics, recent logs, health information, and display-formatting helpers |
| `src/services/copingService.js` | Breathing and grounding activity progress and completion |
| `src/services/journalService.js` | Journal entries and journal draft operations |
| `src/services/memoryService.js` | Companion memory settings and note-management operations |
| `public/` | Public static assets, including application icons |
| `index.html` | Browser document entry point |
| `vite.config.js` | React plugin and local `/api` development proxy |
| `package.json` and `package-lock.json` | Frontend scripts and dependency definitions |
| `.env.example` | Frontend API base URL configuration example |

## 4. Application screens and workflows

The application manages screen navigation through the `currentScreen` state in `src/App.jsx`. The implemented screen states are:

| Screen state | User-facing purpose |
|---|---|
| `loading` | Checks whether a saved sign-in can be restored |
| `login` | Provides standard-user sign-in, registration, and a separate administrator sign-in path |
| `home` | Main navigation for the authenticated user or administrator |
| `conversation` | Starts and displays a general AI companion conversation |
| `reflection` | Presents guided reflection prompts |
| `reflection-chat` | Provides a chat experience for a selected reflection prompt |
| `coping-tools` | Provides guided breathing, grounding, and journaling activities |
| `history` | Displays saved conversations and reflections, with search, filters, continuation, deletion, export, and memory controls |
| `analytics` | Displays the signed-in user's personal insights and activity information |
| `admin` | Displays administrator analytics, operational logs, and system health |
| `continue-session` | Reopens a saved conversation or reflection and loads its messages |
| `support-resources` | Displays support and crisis resources |
| `safety-error` | Explains that the safety check could not be completed and provides a return/retry path |

The application includes a support bar for access to support resources. The integrated test report records that it was added to the Admin Dashboard and retested on 28 November 2026.

## 5. Frontend service architecture and API integration

Frontend service modules separate HTTP communication from screen rendering. `src/services/apiClient.js` provides the shared request mechanism.

The API client:
- Reads the backend base URL from `VITE_API_URL` when configured.
- Uses relative `/api` requests during local development, which are proxied by Vite.
- Adds the authenticated user's bearer token to authenticated requests.
- Uses a 30-second request timeout.
- Sends and receives JSON for the application's API operations.
- Normalizes API errors into an `ApiError` containing status, code, message, and optional response data.
- Clears the saved token and invokes the registered unauthorized handler when an authenticated request returns HTTP 401.

### 5.1 Feature integration

| Frontend feature | Frontend service | Backend integration |
|---|---|---|
| Registration and sign-in | `authService.js` | `/api/auth/register`, `/api/auth/login` |
| Restore sign-in and sign-out | `authService.js` | `/api/auth/me`, `/api/auth/logout` |
| Conversation and reflection sessions | `chatService.js` | `/api/sessions` |
| Send companion messages | `chatService.js` | `/api/sessions/{session_id}/messages` |
| Session history and continuation | `chatService.js` | `/api/sessions`, `/api/sessions/{session_id}` |
| Session deletion and export | `chatService.js` | Session delete and export endpoints |
| Companion memory | `memoryService.js` | `/api/memory` and related memory settings and note endpoints |
| Journal entries and drafts | `journalService.js` | `/api/journal` and `/api/journal/draft` |
| Breathing and grounding progress | `copingService.js` | `/api/coping` and activity endpoints |
| Administrative analytics | `adminService.js` | `/api/admin/analytics` |
| Administrative event logs | `adminService.js` | `/api/admin/logs` |
| Application health | `adminService.js` | `/api/health` |

The backend is responsible for authentication, role authorization, session ownership, data access, AI invocation, and safety decisions. Hiding a screen in the frontend is not a substitute for backend authorization.

## 6. AI and safety-aware interface behavior

The frontend sends conversation messages to the FastAPI backend. The OpenAI API key is configured on the backend and is not included in browser code.

The backend companion workflow checks user input before an AI call, applies risk-based response handling, and checks AI output before returning it. The frontend displays the resulting status:

- **Normal response:** displays the companion response in the conversation.
- **Support response:** displays the response and associated support resources.
- **Crisis response:** displays the reviewed crisis response and routes the user to Support & Crisis Resources.
- **Safety service unavailable:** the backend returns a fail-closed error; the frontend displays the Safety Check Unavailable screen rather than presenting the request as a successful AI interaction.

The backend also applies safety checks when journal entries are saved. Journal content is not sent to the conversational AI. Breathing and grounding exercises use reviewed frontend content and do not call the AI.

Detailed safety rules, escalation decisions, prompt strategy, and AI evaluation are documented in `backend/docs/ai-and-safety.md` and `backend/docs/ai-response-evaluation.md`.

## 7. Authentication, privacy, and user data controls

The integrated implementation uses pseudonymous usernames and passwords. It does not require a user's real name or email address for the account flow described in the backend integration documentation.

The frontend stores the access token in browser `sessionStorage`, with an in-memory fallback if browser storage is unavailable. The backend issues and validates JWT access tokens. Passwords are hashed using Argon2id.

The interface provides user-facing controls for:
- Signing out and clearing active user data from the application state.
- Viewing, continuing, deleting, and exporting the signed-in user's sessions.
- Deleting all sessions.
- Enabling or disabling companion memory.
- Forgetting an individual memory note or all memory notes.
- Viewing and managing journal entries.

The backend enforces user ownership and authorization for protected data. The frontend does not independently establish data isolation.

## 8. Visual design and responsive behavior

The application styling is implemented in CSS. `src/App.css` defines the application theme, including the Figtree font import, color tokens, card and pill shapes, page layouts, and screen-specific styles.

The styles include:
- Shared visual patterns for cards, notices, navigation, forms, and message bubbles.
- Distinct presentation for user messages, companion messages, and notices.
- `:focus-visible` styling for interactive elements.
- Responsive media queries at several viewport widths, including 1024 px, 600 px, and 360 px breakpoints.
- A `prefers-reduced-motion` media query.
- Minimum 44 px sizing for selected interactive controls, including History filters and Delete/Forget controls after the reported mobile fix.

The integrated test report records a 375 px viewport check for the Admin Dashboard and a 44 px minimum target check for 26 History filter and Delete/Forget buttons. These checks do not establish that every control or screen meets a formal accessibility standard.

## 9. Build and execution

### 9.1 Frontend

The frontend requires Node.js and npm compatible with the Vite version specified in `package-lock.json`.

From the repository root:

```bash
npm install
npm run dev
```

The Vite development server normally runs at `http://localhost:5173`. The Vite configuration proxies `/api` requests to `http://127.0.0.1:8000` by default. The proxy target can be changed with `VITE_DEV_API_TARGET`.

Available frontend scripts:

```bash
npm run dev       # Start the Vite development server
npm run build     # Generate the production build in dist/
npm run preview   # Preview the production build
npm run lint      # Run oxlint
```

For a deployed backend, set `VITE_API_URL` in the frontend build environment. Frontend environment variables are public to the browser; private API keys and backend secrets must never be placed there.

### 9.2 Backend dependency and service requirements

The backend requires Python 3.12 or later. Install dependencies from the backend directory:

```bash
python -m pip install -r requirements-dev.txt
```

The backend configuration uses SQLite at `sqlite:///./data/app.db` when `DATABASE_URL` is not supplied. The provided `backend/.env.example` documents a MySQL 8 connection using the PyMySQL driver. The selected database must be configured before applying migrations and starting the backend.

The backend requires a valid `OPENAI_API_KEY` for ordinary live AI responses and OpenAI Moderation when that option is enabled. The key belongs only in the backend environment configuration and must not be committed.

## 10. Related project documentation

- `backend/docs/frontend-integration.md`
- `backend/docs/ai-and-safety.md`
- `backend/docs/ai-response-evaluation.md`
- `backend/docs/full-app-test-plan.md`
- `backend/docs/full-app-test-report.md`
- `docs/architecture/`
- `docs/process-flows/`
- `docs/safety-and-responsible-ai/`
- `docs/testing-and-validation/`
