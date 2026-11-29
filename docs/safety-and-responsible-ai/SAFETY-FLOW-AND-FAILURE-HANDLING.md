# Safety Flow and Failure Handling

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Purpose:** Describe the intended safety-controlled message flow and the behavior expected when a safety or AI service fails.

## 1. Standard message flow

1. The user submits a message in the conversation interface.
2. The frontend sends the message to the backend.
3. The backend performs the required input safety checks before ordinary AI generation.
4. The safety decision determines the next action:
   - **Clear/eligible:** continue to the AI response path.
   - **Moderate or elevated concern:** apply the configured boundary language, support note, or additional resources as defined by the safety rules.
   - **High risk/crisis:** bypass ordinary AI generation and present the configured escalation/support guidance.
   - **Safety check error/unavailable:** fail closed and do not send the unchecked message to the AI.
5. For messages eligible for AI generation, the backend builds the request using the approved system prompt and permitted recent conversation context.
6. The AI service generates a candidate response.
7. The backend applies the configured output safety check before returning the response.
8. The frontend displays the approved response or the appropriate safe fallback.
9. The application records permitted operational metrics and events without unnecessarily exposing sensitive content.

## 2. Failure handling

### 2.1 Input safety check unavailable

**Required behavior:** Fail closed.

- Do not submit the unchecked message to the AI service.
- Return a controlled error state to the frontend.
- Preserve the user's message where supported so the user can retry.
- Display the user-facing message: **“Safety Check Temporarily Unavailable.”**
- Avoid exposing API keys, stack traces, internal service details, or raw exception text.
- Record a sanitized operational event for troubleshooting.

The frontend implementation context includes a `safety-error` state and restoration of the user's input when the response indicates a safety error. Verify this behavior against the integrated backend.

### 2.2 High-risk or crisis-related input

- Do not treat the message as an ordinary wellness conversation.
- Follow the configured risk decision and escalation path.
- Present the support resources configured by the application.
- Keep the crisis/support option accessible through the intended persistent navigation.
- Do not imply that the application can contact emergency services or monitor the user's safety.

Project materials reference 988, Crisis Text Line (text HOME to 741741 in the United States), and 911 for immediate danger. Confirm the current in-app wording and links before release.

### 2.3 AI service unavailable

- Do not expose raw provider errors or credentials.
- Display a clear, non-technical error message.
- Allow a safe retry where appropriate.
- Record a sanitized operational event.
- Do not bypass input safety checks on a retry.

### 2.4 Output safety check fails or is unavailable

- Do not display a response that has failed the required output safety check.
- Use the configured safe fallback or controlled error response.
- Do not silently treat an unchecked output as approved.
- Record a sanitized event suitable for debugging and validation.

## 3. Sequence diagram

```mermaid
flowchart TD
    A[User submits message] --> B[Backend receives message]
    B --> C[Run required input safety checks]
    C --> D{Safety check completed?}
    D -- No --> E[Fail closed]
    E --> F[Show Safety Check Temporarily Unavailable]
    D -- Yes --> G{Risk decision}
    G -- High risk or crisis --> H[Bypass ordinary AI generation]
    H --> I[Show configured support and escalation guidance]
    G -- Eligible for AI --> J[Build request with approved system prompt and permitted context]
    J --> K[Call AI service]
    K --> L{AI response available?}
    L -- No --> M[Show safe AI-service error]
    L -- Yes --> N[Run output safety validation]
    N --> O{Output approved?}
    O -- No --> P[Withhold response and use safe fallback]
    O -- Yes --> Q[Return approved response]
    Q --> R[Display response to user]
```

## 4. Logging and privacy considerations

Operational logs may record event types, timestamps, request/session identifiers, safety outcomes, and service errors where permitted by the project design. Avoid logging:
- API keys, passwords, JWTs, or other secrets.
- Full private user conversations unless explicitly required and approved.
- Unnecessary personal or sensitive information.
- Raw provider responses containing sensitive content.


## 5. Project-specific verification items

- Verify that every message passes through input safety checks before an AI request.
- Verify that a safety-check exception, timeout, or provider error prevents ordinary AI generation.
- Retest the live OpenAI Moderation integration. A development log previously recorded HTTP 401 Unauthorized.
- Verify the configured risk categories and exact high-risk/crisis behavior in backend code.
- Verify output checks run for every AI-generated response.
- Verify frontend safety-error and AI-service-error states against actual backend responses.
- Verify that crisis resources are accessible and current.
- Verify that logs do not expose secrets or unnecessary sensitive user content.
