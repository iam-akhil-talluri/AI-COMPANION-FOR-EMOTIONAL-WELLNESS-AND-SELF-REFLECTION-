# Application Workflow

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Purpose:** Describe the principal user journey and application areas.

## 1. Overview

The application provides a non-clinical environment for supportive conversation, guided self-reflection, and access to general coping activities and support resources.

The user-facing areas described in the project implementation context include:
- User login and authentication.
- Home/dashboard navigation.
- AI companion conversation.
- Guided reflection prompts and reflection chat.
- Static coping tools.
- Conversation history and session continuation.
- Support and crisis resources.
- Personal analytics.
- A separate administrator login path and administrative dashboard.


## 2. Main user journey

```mermaid
flowchart TD
    A([Start]) --> B[Open application]
    B --> C{Choose access path}
    C -->|User| D[User login]
    C -->|Administrator| E[Separate admin login]
    D --> F{Authentication successful?}
    E --> G{Admin authentication successful?}
    F -->|No| H[Show login error]
    H --> D
    F -->|Yes| I[User home]
    G -->|No| J[Show admin login error]
    J --> E
    G -->|Yes| K[Admin dashboard]
    I --> L{Select feature}
    L -->|AI conversation| M[Conversation screen]
    L -->|Reflection| N[Reflection prompts]
    L -->|Coping tools| O[Static coping tools]
    L -->|History| P[Conversation history]
    L -->|My Analytics| Q[Personal analytics]
    L -->|Support| R[Support and crisis resources]
    M --> S[Return to home or continue session]
    N --> T[Select prompt]
    T --> U[Reflection chat]
    U --> S
    O --> S
    P --> V[Select prior session]
    V --> W[Continue selected session]
    W --> S
    Q --> S
    R --> S
    K --> X[Review administrative information]
    X --> Y[Sign out]
    S --> Z[Sign out]
```

## 3. User workflow by feature

### 3.1 Authentication and access

1. The user opens the application.
2. The user follows the user login path.
3. The application validates the submitted credentials through the authentication service.
4. If authentication succeeds, the user is directed to the user-facing home screen.
5. If authentication fails, the application displays an appropriate login error and allows another attempt.

Administrator access follows a separate admin login path. Administrative authorization must be enforced by the backend, not only by hiding frontend navigation. Verify the final admin account provisioning and authorization behavior before release.

### 3.2 Home and navigation

The home screen acts as the main navigation point for the user-facing features. The user can open the companion conversation, reflection prompts, coping tools, conversation history, personal analytics, or support resources.

### 3.3 AI companion conversation

1. The user opens the conversation screen.
2. The user enters and submits a message.
3. The backend safety workflow evaluates the message before ordinary AI processing.
4. If the message is eligible for an AI response, the backend requests a response from the configured AI service.
5. The response is checked according to the configured output-safety process before it is displayed.
6. The user can continue the conversation or return to another application area.

See [AI Safety Workflow](AI-SAFETY-WORKFLOW.md) for the detailed message-control sequence.

### 3.4 Guided reflection

1. The user opens the reflection area.
2. The application displays available predefined reflection prompts.
3. The user selects a prompt.
4. The application opens the reflection interaction screen.
5. The user completes the reflection activity and can return to the home screen.

The project implementation context describes a small predefined prompt library. Do not describe this feature as AI-powered unless the current implementation confirms that behavior.

### 3.5 Coping tools

1. The user opens the coping-tools area.
2. The application displays available coping exercises.
3. The user selects an exercise and follows its instructions.
4. The user returns to the application when finished.

The coping tools described in the implementation context are static and are not connected to AI generation. Any usage analytics should be described as implemented only after confirming backend integration.

### 3.6 Conversation history

1. The user opens conversation history.
2. The application displays sessions available to that authenticated user.
3. The user selects a session.
4. The application opens the selected session for review or continuation, according to the implemented feature.

Automatic restoration of the latest conversation after a browser refresh is not part of the currently agreed implementation scope.

### 3.7 Personal analytics

1. The user opens My Analytics.
2. The application requests analytics for the authenticated user.
3. The backend should return only data the user is authorized to access.
4. The application displays the available personal analytics.

Confirm that the frontend is connected to the live personal analytics endpoint and that user isolation is enforced before describing this workflow as fully integrated.

### 3.8 Support and crisis resources

The user can access the support area to view relevant support information. The crisis/support option should remain easy to reach from the application interface. Confirm the exact placement and resource wording in the final build.

### 3.9 Administrative workflow

1. An administrator opens the separate admin login path.
2. The backend authenticates the account and verifies its administrator role.
3. Authorized administrators can access the administrative dashboard.
4. The dashboard may present aggregated operational metrics, safety events, service health, and activity summaries that are available through the implemented backend endpoints.
5. Unauthorized users must be denied access by server-side authorization.

Do not expose individual users' private conversations through administrative analytics unless specifically authorized, necessary, and approved by the project's privacy design.

## 4. Data and access boundaries

- Users should access only their own sessions and personal analytics.
- Administrative endpoints must enforce role checks server-side.
- Authentication secrets and API keys must never be committed to the repository.
- Screenshots and sample records used in project evidence should be synthetic or sanitized.

## 5. Validation points

Validate the workflow with test cases covering:
- Successful and unsuccessful user login.
- Successful and unsuccessful administrator login.
- User access to each navigation area.
- Reflection prompt selection and completion.
- Static coping-tool interaction.
- History access and session ownership.
- Personal analytics endpoint and user isolation.
- Support/crisis resource accessibility.
- Server-side denial of unauthorized admin access.
- Sign-out and session handling.


