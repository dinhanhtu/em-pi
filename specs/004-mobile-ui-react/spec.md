---
artifact: spec
feature: 004-mobile-ui-react
feat_code: UIX
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Feature Specification: Mobile dashboard UI rewrite (React)

**Feature Branch**: `main` (em-pi)

**Feature Code (FEAT)**: `UIX`

**Created**: 2026-12-03

**Status**: Implemented

**Input**: User description: "Improve the em-pi page UI/UX: status per pane, bottom nav, pinned quick keys, last prompt, sorting and search, colour output, light theme. React is fine."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See what needs me at a glance (Priority: P1)

As a machine owner on a phone, I want each agent pane to show a status and its last prompt, sorted so the ones that need me come first, so that I act on the right pane without opening each.

**Why this priority**: The main use of the phone is "what is waiting for me".

**Independent Test**: With one pane asking for permission, one working and one idle, the list shows them in that order with distinct chips.

**Acceptance Scenarios**:

1. **Given** a pane whose last lines ask for permission or a y/n answer, **When** the list loads, **Then** it shows a "needs you" chip and sorts first.
2. **Given** a pane whose output changed in the last 4 seconds, **When** the list loads, **Then** it shows "working".
3. **Given** an omp pane with a session, **Then** its card shows the last user prompt (one line).
4. **Given** the default view, **Then** only agent panes are listed, with a toggle to show every pane.

---

### User Story 2 - Drive a pane with thumbs (Priority: P1)

As a machine owner, I want quick keys pinned above the keyboard, coloured output, and a composer, so that I can answer prompts on a phone.

**Why this priority**: The pane view is where I act.

**Independent Test**: On a 390x844 viewport the keys and composer stay visible with the screen scrolled and the keyboard open; Esc, Tab, arrows, Ctrl-C, y, n and Enter are one tap each.

**Acceptance Scenarios**:

1. **Given** the pane view, **Then** the key bar and composer are pinned at the bottom and never hidden by the home indicator or keyboard.
2. **Given** tmux colour output, **Then** the screen renders ANSI colours and bold; unknown sequences are dropped, never shown as text.
3. **Given** I scrolled up, **When** new output arrives, **Then** the view does not jump and a "Latest" button appears.
4. **Given** the composer has text, **When** I tap Send, **Then** the text is sent and the field is cleared.

---

### User Story 3 - Find and read sessions (Priority: P2)

As a machine owner, I want to filter sessions by agent and search them, so that I find the right transcript fast.

**Why this priority**: Navigation polish over the existing transcript feature.

**Independent Test**: Typing part of a title filters the list; the agent chips filter omp and agy.

**Acceptance Scenarios**:

1. **Given** sessions of several agents, **When** I choose an agent chip, **Then** only that agent's sessions show.
2. **Given** a search term, **Then** matching titles, projects and paths show.
3. **Given** a transcript, **Then** it keeps Load earlier, Latest, collapsed tool results and a pinned header.

---

### User Story 4 - Comfortable on a phone (Priority: P2)

As a machine owner, I want a bottom navigation bar, large touch targets, and a theme that follows my phone, so that the page is usable one-handed.

**Why this priority**: Overall ergonomics.

**Independent Test**: At 390x844 every interactive control is at least 44x44 CSS px and nothing scrolls horizontally.

**Acceptance Scenarios**:

1. **Given** any view, **Then** a bottom bar switches between Panes, Sessions and Tasks.
2. **Given** the phone is in light or dark mode, **Then** the page follows it, with a manual override remembered on the device.
3. **Given** the page is loaded from a notification link `/?pane=%12`, **Then** it opens that pane's view.

### Edge Cases

- Old bookmarks `/?pane=` keep working; the login flow and cookie are unchanged.
- The API returns an error: the view shows it and keeps the previous data.
- Reduced-motion users get no animations.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-UIX-FR-001**: Pane snapshot MUST include `status` (`attention`, `working`, `idle`) inferred from output, and `lastPrompt` for omp panes.
- **EPI-UIX-FR-002**: The pane list MUST sort attention first, then working, then idle, ties by most recent change.
- **EPI-UIX-FR-003**: The screen endpoint MUST return ANSI-coloured text on request for direct tmux panes; the client MUST render only SGR colour, bold, dim, underline and reverse.
- **EPI-UIX-FR-004**: Quick keys and composer MUST be pinned to the bottom of the pane view and respect safe-area insets.
- **EPI-UIX-FR-005**: The pane view MUST NOT auto-scroll when the user has scrolled up.
- **EPI-UIX-FR-006**: Sessions MUST be filterable by agent and searchable by title, project and path.
- **EPI-UIX-FR-007**: Every interactive control MUST be at least 44x44 CSS px.
- **EPI-UIX-FR-008**: Theme MUST follow `prefers-color-scheme` with a stored override.
- **EPI-UIX-FR-009**: The client MUST be a React single-page app built to static files and served by the existing Bun server; API, auth, push and notification links are unchanged.
- **EPI-UIX-FR-010**: Respect `prefers-reduced-motion`.

### Key Entities

- **Pane card**: pane id, project, agent, status, last prompt, last change time.
- **Session row**: id, agent, project, title, updated, size.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-UIX-SC-001**: At 390x844 no control is smaller than 44x44 px and there is no horizontal scroll.
- **EPI-UIX-SC-002**: Pane list first paint after data under 100 ms for 10 panes.
- **EPI-UIX-SC-003**: The built bundle (gzip) stays under 150 KB.
- **EPI-UIX-SC-004**: All existing API tests still pass.

## Assumptions

- "Needs you" is a heuristic over the last lines of output (y/n prompts, permission wording); it can miss or over-trigger.
- Next.js is not used: the page needs no server rendering and the Bun server already owns auth and API, so a Vite static build avoids a second server.
- agy sessions arrive through the sessions API (spec 003); this UI only shows them.
