# Frontend UX and Accessibility Review

**Project:** AI Companion for Emotional Wellness & Self-Reflection  
**Team:** P05-01  
**Course:** IT 7993 Capstone – Fall 2026  
**Review area:** User experience, transparency, responsive design, and accessibility-oriented implementation  
**Document version:** 1.0  
**Review baseline:** Integrated `integration` branch source archive and 28 November 2026 integrated test evidence

## 1. Purpose

This review evaluates the frontend design and documented validation evidence for usability, transparency, responsive presentation, and accessibility-oriented implementation.

The review is based on the submitted React and CSS source and the frontend-related results recorded in `backend/docs/full-app-test-report.md`. It distinguishes source-level implementation features from behaviors that were specifically tested.


## 2. User experience and transparency

The application is presented as an emotional wellness and self-reflection companion. Its user experience includes general conversation, guided reflection, coping activities, session history, personal insights, and support resources.

| ID | Review area | Implementation and review finding |
|---|---|---|
| UX-01 | Purpose and scope | The application name, project documentation, and interface position the product as an emotional wellness and self-reflection companion. |
| UX-02 | Non-clinical boundary | Project safety documentation defines the application as non-clinical and states that it does not provide diagnosis, treatment, medical advice, or emergency intervention. The user-facing disclaimer should be retained as part of the application experience. |
| UX-03 | AI transparency | The companion is implemented through a backend OpenAI integration. The browser does not call OpenAI directly or contain the OpenAI API key. |
| UX-04 | AI limitations | The backend prompt and safety workflow define boundaries for diagnosis, medication questions, therapy requests, crisis situations, and other high-risk content. |
| UX-05 | User autonomy | Reflection prompts and coping activities are presented as user-selected application features. |
| UX-06 | Navigation | The application uses distinct screen states for Home, Conversation, Reflection, Coping Tools, History, My Insights, Admin Dashboard, support resources, and safety errors. |
| UX-07 | User feedback | The frontend includes loading, checking, notice, error, empty, and disabled states in its workflows. |
| UX-08 | Error recovery | The shared API client normalizes errors; the application handles expired sign-in and message/reflection failures with screen-appropriate feedback. These behaviors were included in the integrated retest evidence. |
| UX-09 | Support access | A support bar provides access to support resources. The integrated report records its addition to the Admin Dashboard and successful retest. |
| UX-10 | Crisis resources | The backend supplies reviewed resource information for support and crisis outcomes; the frontend displays the associated resource actions. |
| UX-11 | Privacy controls | The interface provides session history, export and deletion actions, companion memory settings, and memory-note deletion controls. Backend authorization enforces ownership. |
| UX-12 | Visual consistency | The application uses shared CSS theme variables, card styling, typography, button patterns, and notice/message styles. |

## 3. Visual design and responsive implementation

The frontend styling is implemented in `src/App.css` and `src/index.css`. The application stylesheet imports Figtree from Google Fonts and defines a calm, nature-inspired theme with color, typography, shape, and layout variables.

Source-level responsive and interaction features include:
- Media queries for viewport widths including 1024 px, 600 px, and 360 px.
- Focus-visible styling for buttons, links, inputs, and text areas.
- A reduced-motion media query using `prefers-reduced-motion`.
- Responsive rules for cards, navigation, dashboard content, and form layouts.
- Minimum 44 px sizing for selected interactive controls.

The integrated application test report records:
- Browser checks at 1024 px and 375 px.
- No horizontal scrolling on the Admin Dashboard at 375 px after the badge-wrapping fix.
- A 44 px minimum target check for 26 History filter and Delete/Forget controls.
- Support bar visibility on the Admin Dashboard after the related fix.

These results apply to the reported screens and controls; they do not establish that every screen and every interactive element has been measured at every viewport.

## 4. Accessibility-oriented implementation review

| ID | Area | Source-level observation | Evidence boundary |
|---|---|---|---|
| AX-01 | Keyboard focus visibility | `src/App.css` defines `:focus-visible` styling for buttons, links, inputs, and text areas. | Source feature verified; complete keyboard-only navigation is not documented as tested. |
| AX-02 | Semantic and accessible attributes | `src/App.jsx` uses attributes including `aria-label`, `aria-labelledby`, `aria-pressed`, `aria-hidden`, and a labeled `role="group"` for History filters. | Source feature verified; screen-reader behavior is not established by the supplied test evidence. |
| AX-03 | Responsive reflow | CSS media queries provide layout adjustments at multiple viewport widths. | Responsive behavior was tested at selected viewports; no formal reflow conformance assessment is included. |
| AX-04 | Touch target sizing | CSS includes 44 px minimum sizing for selected controls. | The integrated report records 26 History filter and Delete/Forget controls checked at a minimum of 44 px. This is not a measurement of every control. |
| AX-05 | Reduced motion | CSS includes a `prefers-reduced-motion` media query. | Source feature verified; user testing with reduced-motion settings is not recorded. |
| AX-06 | Form labeling | The frontend contains labeled authentication and journal controls and accessible naming on selected interactive controls. | Source feature verified; a complete assistive-technology review is not recorded. |
| AX-07 | Color contrast | The CSS defines foreground, background, muted, and safety color tokens. | No measured contrast ratios are included in the supplied evidence. |
| AX-08 | Status announcements | The interface includes loading, notice, error, and completion feedback. | The supplied evidence does not establish that every status change is announced correctly by screen readers. |
| AX-09 | Text resizing | The global stylesheet includes browser text sizing behavior and responsive layouts. | No formal text-resize test result is included in the supplied evidence. |

## 5. Ethical messaging and safety-related UX

The frontend presents the user-facing outcomes of the backend safety process:

- Normal AI responses are displayed in the conversation.
- Support outcomes display the response and associated resources.
- Crisis outcomes display reviewed crisis messaging and route the user to Support & Crisis Resources.
- When the safety service cannot complete its check, the backend fails closed and the frontend displays the Safety Check Unavailable state.
- The frontend does not expose the OpenAI API key.
- Coping exercises use reviewed content and do not use the conversational AI.
- Journal entries are safety-checked when saved and are not read by the conversational AI.

The integrated test report records retesting of support and crisis resource links, safety-unavailable handling, and the corrected routing for explicit negation and indirect warning-sign scenarios. The detailed policy and implementation are documented in `docs/safety-and-responsible-ai/` and `backend/docs/ai-and-safety.md`.

## 6. Review outcome

The submitted frontend source demonstrates responsive CSS, visible focus styling, selected ARIA attributes, reduced-motion styling, user-facing loading/error states, and safety/support navigation. The integrated test report provides additional evidence for selected responsive and touch-target checks.

The supplied evidence does not include measured color-contrast ratios, a complete keyboard-only test record, screen-reader testing, or a formal WCAG conformance assessment. Accordingly, the project documents accessibility-oriented implementation and selected responsive validation but does not claim formal WCAG compliance.

## 7. Related documentation

- `frontend-implementation.md`
- `frontend-test-plan.md`
- `frontend-test-report.md`
- `backend/docs/frontend-integration.md`
- `backend/docs/full-app-test-report.md`
- `backend/docs/ai-and-safety.md`
- `docs/safety-and-responsible-ai/`
