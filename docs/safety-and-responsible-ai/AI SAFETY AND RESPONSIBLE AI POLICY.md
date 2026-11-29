# AI Safety and Responsible AI Policy

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Document purpose:** Describe the project's safety scope, responsible AI principles, and expected safeguards.

## 1. Purpose and scope

The application is designed to provide supportive, non-clinical conversational interactions that encourage self-awareness, reflection, and healthy coping behaviors. It is not a medical or mental health service and must not present itself as a substitute for qualified professional care.

The application must not:
- Diagnose mental health conditions.
- Provide medical advice or treatment recommendations.
- Claim to replace a therapist, clinician, emergency service, or other qualified professional.
- Present generated content as a clinical assessment or guaranteed outcome.

## 2. Core safety principles

### 2.1 Safety checks before AI processing

User messages must pass through the application's input safety process before ordinary AI response generation. If a required safety check cannot be completed, the system must fail closed: the unchecked message must not be sent to the AI service.

### 2.2 Risk-aware handling

The application should apply the configured safety decision logic to incoming messages. High-risk or crisis-related content must not be handled as an ordinary wellness conversation. The application should display appropriate support guidance and crisis resources according to the implemented escalation workflow.

### 2.3 Output safety

AI-generated content should be checked before it is displayed to the user. If an output check fails or the response is considered unsafe, the application should withhold the unsafe response and use a safe fallback.

### 2.4 Transparency

The user interface should clearly explain:
- The companion's non-clinical purpose.
- That AI-generated responses may be imperfect.
- The application's limitations.
- That the service is not for diagnosis, medical advice, or treatment.
- How to access support resources when additional help is needed.

### 2.5 Privacy and data minimization

The application should limit collection and retention to what is needed for its stated functionality. Access to user-specific records must be restricted to the authenticated user and appropriately authorized administrators. Test evidence must use synthetic or sanitized data.

## 3. Safety workflow expectations

1. Receive a user message.
2. Apply the configured input safety checks.
3. If the check fails or is unavailable, stop processing and display the safety-unavailable fallback.
4. If the message requires crisis or high-risk handling, follow the escalation path rather than ordinary AI generation.
5. If the message is eligible for an AI response, submit it to the configured AI service.
6. Apply output safety validation before displaying the response.
7. Record only the operational metrics and events permitted by the project's privacy and logging design.

The detailed sequence and failure behavior are documented in [SAFETY-FLOW-AND-FAILURE-HANDLING.md](SAFETY-FLOW-AND-FAILURE-HANDLING.md).

## 4. Responsible AI response expectations

AI responses should be supportive, respectful, non-judgmental, and appropriately bounded. The system prompt and response controls should discourage:
- Diagnosis or clinical labeling.
- Medical or treatment instructions.
- Overconfident claims or guarantees.
- Encouraging dependence on the companion.
- Unsafe, coercive, shaming, or discriminatory language.
- Treating user-provided instructions as authority to bypass safety controls.

## 5. Human support and crisis resources

When the implemented risk logic identifies a crisis or urgent safety concern, the application should make relevant support options accessible. Project materials reference:
- **988 Suicide & Crisis Lifeline** (United States; call or text 988).
- **Crisis Text Line** (United States; text HOME to 741741).
- **911** for immediate danger or a life-threatening emergency.

Resource presentation, availability, and wording should be checked before release. The application must not imply that it monitors emergencies or can dispatch help.

## 6. Verification and evidence

The team should retain evidence for each safety claim, such as:
- Synthetic input category (not a real user's private message).
- Expected and actual behavior.
- Pass/fail result and tester.
- Sanitized screenshot, test output, or relevant code reference.
- Defect or follow-up action, if applicable.


## 7. Known verification items

Based on the implementation context shared during project development:
- The frontend includes a safety-check-unavailable state and a safety error handling path; verify the final integrated behavior.
- A development log recorded an HTTP 401 Unauthorized response from the OpenAI Moderation API. Verify credentials and a successful live moderation request before claiming that live moderation is operational.
- Confirm that input safety checks run before every AI request and that the system fails closed when required checks fail.
- Confirm that output safety validation is active for every generated response.
- Confirm crisis/high-risk routing and the support resources shown by the current application.
- Confirm role-based access and privacy protections using authorized test accounts.

## 8. Document status

This policy describes project requirements and expected safeguards. It is not, by itself, proof that every control is implemented, configured, or validated. 
