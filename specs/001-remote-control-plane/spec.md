---
artifact: spec
feature: 001-remote-control-plane
feat_code: RCP
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Feature Specification: Remote control plane for agent sessions

**Feature Branch**: `epi-rcp-remote-control-plane`

**Feature Code (FEAT)**: `RCP`

**Created**: 2026-12-03

**Status**: Implemented (slice 1)

**Input**: User description: "A phone-reachable control plane linked with em: see em tasks, access and interact with omp/agy agent sessions, and get a notification when an agent finishes."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Know when an agent finished (Priority: P1)

As the machine owner away from my desk, I want my phone to notify me when an agent run finishes, so that I can come back or reply without watching the terminal.

**Why this priority**: It is the reason to carry the dashboard on a phone; without it the owner must poll.

**Independent Test**: Subscribe a device, then post a finish event for an agent pane; the subscribed device receives one push whose title names the agent and whose tap opens that pane.

**Acceptance Scenarios**:

1. **Given** a subscribed device and an omp pane, **When** omp finishes a run (`agent_end`), **Then** one push arrives within 5 seconds naming the project folder and the first line of the final answer.
2. **Given** an agy or claude pane that was producing output for at least 10 seconds, **When** its output stays unchanged for the idle threshold, **Then** one "looks idle" push arrives and no second push for the same quiet period.
3. **Given** an omp pane covered by the hook, **When** both the hook and the idle heuristic fire for the same run, **Then** only one push is sent.
4. **Given** a subscription the push service reports as gone, **When** a push is sent, **Then** that subscription is removed.

---

### User Story 2 - Talk to an agent from the phone (Priority: P1)

As the machine owner, I want to see an agent pane's current screen and type to it, so that I can answer a question or approve a step from the phone.

**Why this priority**: Notifications are only useful if the owner can act on them.

**Independent Test**: Open an agent pane, send the line `hello`, and observe the pane receiving `hello` and the screen text refreshing.

**Acceptance Scenarios**:

1. **Given** a pane running omp, agy or claude, **When** I open it, **Then** I see its last 60 lines refreshed at least every 2 seconds while open.
2. **Given** an agent pane, **When** I send a line, **Then** it is typed literally (a leading `/` is not reinterpreted) and submitted with Enter.
3. **Given** an agent pane, **When** I press Enter, Esc, Ctrl-C, Tab, Up, Down, `y` or `n`, **Then** that key is delivered; any other key name is rejected.
4. **Given** a pane running a plain shell, **When** I try to send input, **Then** the request is refused and nothing is delivered.
5. **Given** no access token is configured, **When** I try to send input, **Then** the request is refused.

---

### User Story 3 - See em tasks next to the sessions (Priority: P2)

As the machine owner, I want the em task board on the same phone page, so that I can see what is open or in progress without opening `aven` or the em dashboard.

**Why this priority**: Links the control plane to em; useful but not blocking US1/US2.

**Independent Test**: Open the Tasks tab and see the same tasks `em tasks --status all --json` prints.

**Acceptance Scenarios**:

1. **Given** em tasks exist, **When** I open the Tasks tab, **Then** tasks are grouped by feature with ID, description and status, filterable by status (default: todo and in-progress).
2. **Given** the `em` binary fails or is missing, **When** I open the tab, **Then** I see the error text and the other tabs keep working.

### Edge Cases

- Two agent panes finish at the same time: one push each, distinguishable by project folder.
- The pane is closed between notification and tap: the page shows "pane no longer exists".
- The browser denies notification permission: the enable button reports it and nothing is subscribed.
- A push is sent while no device is subscribed: no error, nothing sent.
- A burst of `agent_end` events (retries): at most one push per pane per 30 seconds.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-RCP-FR-001**: System MUST send a Web Push notification to every subscribed device when an omp main agent finishes a run.
- **EPI-RCP-FR-002**: System MUST send a Web Push notification when an agent pane that was active for at least 10 seconds has produced no new output for the idle threshold (default 20 seconds).
- **EPI-RCP-FR-003**: System MUST send at most one notification per pane per 30 seconds.
- **EPI-RCP-FR-004**: System MUST remove a push subscription the push service reports as expired (HTTP 404 or 410).
- **EPI-RCP-FR-005**: Tapping a notification MUST open the dashboard on that pane's view.
- **EPI-RCP-FR-006**: Users MUST be able to view the last 60 lines of an agent pane, refreshed at least every 2 seconds.
- **EPI-RCP-FR-007**: Users MUST be able to send one literal line plus Enter to an agent pane.
- **EPI-RCP-FR-008**: Users MUST be able to send only these keys: Enter, Escape, C-c, Tab, Up, Down, y, n.
- **EPI-RCP-FR-009**: System MUST refuse input to panes not running omp (directly or nested in an nvim terminal), agy, claude, opencode, gemini or codex.
- **EPI-RCP-FR-010**: System MUST refuse every write endpoint (send, notify, subscribe) when no access token is configured.
- **EPI-RCP-FR-011**: System MUST accept finish events only with a valid token and without proxy headers (`cf-connecting-ip`, `x-forwarded-for`).
- **EPI-RCP-FR-012**: System MUST list em tasks from the task board with ID, feature, description, status and phase, filterable by status.
- **EPI-RCP-FR-013**: System MUST keep VAPID keys and subscriptions in `~/.config/em-pi/`, readable only by the owner (mode 0600).
- **EPI-RCP-FR-014**: A failure of the em task list MUST NOT affect the pane or notification features.

### Key Entities

- **Agent pane**: a tmux pane identified by pane id whose foreground command is a known agent.
- **Push subscription**: browser endpoint plus keys, one per installed PWA.
- **Finish event**: pane id, agent kind, project folder, one-line summary, source (`hook` or `idle`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-RCP-SC-001**: From omp `agent_end` to push delivery to the push service takes under 5 seconds.
- **EPI-RCP-SC-002**: A sent line appears in the pane within 1 second and on the phone screen within 3 seconds.
- **EPI-RCP-SC-003**: 0 pushes are sent for the same pane within 30 seconds of the previous one.
- **EPI-RCP-SC-004**: 100% of write requests without a configured token are refused.
- **EPI-RCP-SC-005**: The Tasks tab lists the same task IDs as `em tasks --status all --json`.

## Assumptions

- The phone reaches the server over HTTPS (Cloudflare tunnel `em-pi.ninosh.us`); service workers and push need a secure context.
- iOS delivers web push only to a PWA added to the home screen (iOS 16.4+).
- Agents run inside tmux panes; sessions outside tmux are out of scope.
- The em task list is read through the `em` CLI, because the em HTTP server is not always running.
- Session transcript history, an `em` command runner, `aven` sync and a colour terminal are out of scope for this slice.
