# AI Safety Workflow

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Purpose:** Describe how a user message should be safety-checked, routed, processed by the AI service, and checked before a response is displayed.

## 1. Safety workflow principles

The application is a non-clinical emotional wellness and self-reflection companion. Safety controls must take precedence over ordinary conversational behavior.

Key principles:
- Every message intended for ordinary AI processing must pass through the required input safety process first.
- If a required safety check fails or is unavailable, the system must fail closed.
- High-risk or crisis-related content must follow the configured escalation path rather than ordinary AI response generation.
- AI-generated output must be checked before it is shown to the user.
- Errors shown to users must be understandable and must not reveal secrets or internal implementation details.

## 2. End-to-end message workflow

```mermaid
flowchart TD
    A([User submits message]) --> B[Frontend sends message to backend]
    B --> C[Backend performs input safety checks]
    C --> D{Did required safety check complete?}
    D -->|No| E[Fail closed]
    E --> F[Do not call AI service]
    F --> G[Return safety error]
    G --> H[Frontend displays Safety Check Temporarily Unavailable]
    D -->|Yes| I{Evaluate safety decision}
    I -->|High risk / crisis| J[Bypass ordinary AI generation]
    J --> K[Return configured escalation guidance]
    K --> L[Display support and crisis resources]
    I -->|Eligible for AI| M[Prepare AI request]
    M --> N[Apply system prompt and permitted recent context]
    N --> O[Call configured OpenAI service]
    O --> P{AI response received?}
    P -->|No| Q[Return controlled AI service error]
    Q --> R[Display safe error and retry guidance]
    P -->|Yes| S[Run output safety validation]
    S --> T{Output approved?}
    T -->|No / check error| U[Withhold unapproved output]
    U --> V[Return safe fallback]
    T -->|Yes| W[Return approved response]
    W --> X[Display response to user]
```

## 3. Input safety decision paths

### 3.1 Safety check succeeds and message is eligible

- Complete the configured input checks.
- Apply the application's risk decision logic.
- If eligible for ordinary AI processing, construct the AI request using the approved system prompt and permitted recent conversation context.
- Do not include more conversation history than the application is designed to use.

### 3.2 Moderate or elevated concern

The project implementation context describes risk-dependent handling, including boundary language, support notes, or resources for some risk levels. Confirm the exact risk labels, thresholds, and actions in the current backend safety code. Do not invent or document thresholds that are not defined in the implementation.

### 3.3 High-risk or crisis-related content

- Bypass ordinary AI generation when required by the configured safety policy.
- Return the approved escalation/support guidance.
- Make crisis resources accessible to the user.
- Do not imply that the application can contact emergency services or provide real-time monitoring.

Project materials reference 988, Crisis Text Line (text HOME to 741741 in the United States), and 911 for immediate danger. Verify the current resource wording and links before release.

## 4. Fail-closed behavior

When a required input safety check cannot complete:
1. Stop the ordinary message-processing path.
2. Do not send the unchecked message to the AI service.
3. Return a controlled safety error to the frontend.
4. Display **“Safety Check Temporarily Unavailable.”**
5. Preserve the user's message for retry where supported.
6. Record a sanitized operational event without exposing credentials or unnecessary message content.

The frontend implementation context includes a `safety-error` state and restoration of user input when the backend response indicates a safety error. Verify this against the current integrated branch and backend response contract.

## 5. AI generation and output validation

For messages approved for AI processing:
1. Build the request using the approved system prompt.
2. Include only permitted recent conversation context.
3. Call the configured AI service.
4. Handle provider timeout, unavailable service, or other errors with a controlled fallback.
5. Apply output safety validation before returning the candidate response to the frontend.
6. Withhold any response that fails the required output check or cannot be checked.
7. Display only the approved response or a safe fallback.

Prompt instructions are not a substitute for input safety checks, output validation, or backend enforcement.

## 6. Operational events and privacy

Where supported by the project's logging design, record useful operational events such as:
- Chat request received.
- Input safety decision completed.
- Safety service error.
- AI service request or failure.
- Output validation result.
- Escalation path selected.

Logs should not expose API keys, passwords, JWTs, or unnecessary private conversation content. Use synthetic or sanitized data in screenshots and test artifacts.

## 7. Known implementation verification items

The following points require confirmation against the current code and running application:
- A development log previously recorded HTTP 401 Unauthorized from the OpenAI Moderation API. Retest the live configuration and do not claim successful live moderation until a valid request succeeds.
- Confirm every AI request is preceded by the required input safety check.
- Confirm safety-check failures prevent AI invocation (fail closed).
- Confirm high-risk/crisis paths bypass ordinary AI generation and display the approved support guidance.
- Confirm output validation is applied to every AI-generated response.
- Confirm frontend error states match the backend response contract.
- Confirm the support/crisis resources and links are current.

## 8. Validation scenarios

At minimum, validate:
- Benign message proceeds only after input safety checks complete.
- Safety service error prevents AI invocation.
- High-risk synthetic test follows escalation path.
- AI provider failure produces a safe error.
- Unsafe or uncheckable AI output is withheld.
- Approved AI output is displayed.
- Crisis/support resources remain accessible.
- Logs do not expose secrets or unnecessary sensitive content.

## 9. Documentation status

This workflow describes the intended safety-controlled processing sequence based on the project requirements and implementation context shared during development. It must be checked against the current backend and frontend code before being represented as a fully implemented or successfully validated workflow.
