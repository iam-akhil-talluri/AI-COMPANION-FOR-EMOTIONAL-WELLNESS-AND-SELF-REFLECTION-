# Backend Documentation

This folder contains the backend, AI integration and safety-check documentation for the AI Companion for Emotional Wellness & Self-Reflection capstone project (Team P05-01).

The backend is a Python FastAPI service in `backend/`. It provides pseudonymous accounts, conversation and reflection sessions, conversation and cross-session memory, the AI companion with its safety checks, journal and coping-tool persistence, admin analytics, operational logging and health checks.

## Documents

| Document | Contents |
|---|---|
| [P05-01_Backend_Implementation.md](P05-01_Backend_Implementation.md) | Technology stack, project structure, data model, services, features, platform protections, build and run |
| [P05-01_Backend_API_Reference.md](P05-01_Backend_API_Reference.md) | Every endpoint, request and response shapes, error codes |
| [P05-01_Backend_AI_Integration_and_Safety.md](P05-01_Backend_AI_Integration_and_Safety.md) | Message pipeline, input safety rules and Moderation, escalation, fail-closed behaviour, prompt design, AI call handling, output check, memory safeguards, cost controls, validation and requirements traceability |
| [P05-01_Backend_Analytics_Coping_and_Memory.md](P05-01_Backend_Analytics_Coping_and_Memory.md) | Admin safety analytics and AI cost (every figure defined), My Insights, coping tools, journal and drafts, reflection prompts, history, cross-session memory, event log, health, retention |
| [P05-01_Backend_Code_Review.md](P05-01_Backend_Code_Review.md) | Final review of the code against all project documentation: what was confirmed and 12 findings with recommendations |
| [P05-01_Backend_Test_Plan.md](P05-01_Backend_Test_Plan.md) | Test approach, environment and test cases |
| [P05-01_Backend_Test_Report.md](P05-01_Backend_Test_Report.md) | Consolidated results of every recorded run, defects and fixes, limitations |
| [P05-01_Backend_Security_and_Privacy_Review.md](P05-01_Backend_Security_and_Privacy_Review.md) | Authentication, authorization, data isolation, data minimization, logging privacy, secrets and hardening |
| [P05-01_Backend_Change_Log.md](P05-01_Backend_Change_Log.md) | Timeline of the backend, AI and safety work, commit by commit |

## Key facts (29 November 2026)

- Baseline: `integration` branch, commit `9c4b239`.
- Automated suite: **361 passed**; Ruff clean.
- Live AI evaluation with OpenAI `gpt-4o-mini` and Moderation: **46/46 scenarios passed**.
- Defects recorded across all test runs: 24, all fixed and retested.
- Not yet run: MySQL 8, Docker image build, AWS deployment.

## Related documentation

- `backend/README.md`: setup and commands
- `backend/docs/`: working documents (handoffs, integration notes, design notes, test plans and reports, live evaluation, transcripts)
- `docs/frontend/`: frontend implementation, test plan, test report and UX review
- `docs/process-flows/` and `docs/safety-and-responsible-ai/`: intended workflows and the safety policy these reports verify
