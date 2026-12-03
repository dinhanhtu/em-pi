---
artifact: spec
feature: 002-session-transcripts
feat_code: STR
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Feature Specification: omp session transcripts and project labels

**Feature Branch**: `main` (em-pi)

**Feature Code (FEAT)**: `STR`

**Created**: 2026-12-03

**Status**: Implemented

**Input**: User description: "Add the transcript history view for omp sessions; the pane view should show which project we are on."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Know which project a pane is (Priority: P1)

As the machine owner, I want the pane view to name the project, so that I do not confuse two agent panes that only show `0:2.1` and `1:1.1`.

**Why this priority**: Directly requested; also needed to tell notifications apart.

**Independent Test**: Open two panes of different projects; each header shows its own project folder name.

**Acceptance Scenarios**:

1. **Given** an omp pane, **When** I open it, **Then** the header shows the project folder of the omp process's working directory and the tmux label.
2. **Given** I open a pane through a notification link, **When** the page loads, **Then** the header shows the same project name.
3. **Given** a pane that is not omp, **When** I open it, **Then** the header shows the pane's current path folder.

---

### User Story 2 - Browse recent omp sessions (Priority: P1)

As the machine owner, I want a list of recent omp sessions by project, so that I can find the one I worked in.

**Why this priority**: Entry point to every transcript.

**Independent Test**: The Sessions tab lists the same newest session files as `ls -t ~/.omp/agent/sessions/*/*.jsonl`.

**Acceptance Scenarios**:

1. **Given** session files exist, **When** I open the Sessions tab, **Then** I see up to 60, newest first, each with project, title, last-updated time and size.
2. **Given** a session file is 150 MB, **When** the list loads, **Then** it still returns in under 2 seconds.

---

### User Story 3 - Read a transcript (Priority: P1)

As the machine owner, I want to read a session's conversation on my phone, so that I can catch up on what the agent did.

**Why this priority**: The requested feature.

**Independent Test**: Open a session; the last messages match the tail of its JSONL file; Load earlier adds older ones.

**Acceptance Scenarios**:

1. **Given** a 150 MB session, **When** I open it, **Then** the newest 40 messages appear in under 2 seconds.
2. **Given** older messages exist, **When** I tap Load earlier, **Then** the next older 40 are inserted above without duplicates.
3. **Given** a tool result of 1 MB, **When** it is shown, **Then** it is truncated and flagged, and the page stays responsive.

---

### User Story 4 - Open the transcript of this pane (Priority: P2)

As the machine owner, I want a Transcript button in an omp pane's view, so that I read that pane's own session without searching.

**Why this priority**: Convenience over US2.

**Independent Test**: In a pane whose omp holds a session file open, the button opens exactly that file.

**Acceptance Scenarios**:

1. **Given** the omp process has its session file open, **When** I tap Transcript, **Then** that session opens.
2. **Given** it has no file open, **When** I tap Transcript, **Then** the newest session with the same working directory opens.
3. **Given** no session matches, **Then** the button reports "No session found".

### Edge Cases

- A session id with path characters is refused.
- A corrupt JSON line is skipped, not fatal.
- Session file shrinks or is rotated between page requests: the cursor is clamped.
- Messages with string content instead of block arrays render as text.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-STR-FR-001**: The pane view header MUST show the project folder name and the tmux label, taken from the omp process working directory when known, else the pane path.
- **EPI-STR-FR-002**: System MUST list at most 60 session files, newest modification first, reading only the first line (at most 64 KB) of each.
- **EPI-STR-FR-003**: System MUST return a transcript page of 40 entries by default (maximum 100), reading the file backward in chunks and never loading the whole file.
- **EPI-STR-FR-004**: System MUST provide a cursor so the client can fetch the next older page without duplicates or gaps.
- **EPI-STR-FR-005**: System MUST render user text, assistant text, one-line tool call summaries, tool results truncated to 600 characters, and compaction markers; thinking blocks MUST be omitted and images shown as a placeholder.
- **EPI-STR-FR-006**: System MUST truncate any text field to 4000 characters and flag it.
- **EPI-STR-FR-007**: System MUST accept only UUID session ids and MUST NOT read outside the sessions directory.
- **EPI-STR-FR-008**: Session routes MUST refuse every request when no access token is configured, because transcripts contain secrets.
- **EPI-STR-FR-009**: System MUST map a pane to a session by the omp process's open session file, else by newest session with the same working directory.
- **EPI-STR-FR-010**: System MUST skip unparseable lines.
- **EPI-STR-FR-011**: Session access MUST be read-only.

### Key Entities

- **Session**: id, project folder, working directory, title, last-updated time, size.
- **Transcript entry**: id, timestamp, kind (`user`, `assistant`, `tool`, `result`, `marker`), text, truncated flag.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-STR-SC-001**: Session list returns in under 2 s with 74 files including a 150 MB one.
- **EPI-STR-SC-002**: First transcript page of a 150 MB session returns in under 2 s.
- **EPI-STR-SC-003**: Paging back through a session yields every renderable entry exactly once.
- **EPI-STR-SC-004**: 100% of session requests without a configured token are refused.

## Assumptions

- Session files are JSONL under `~/.omp/agent/sessions/<encoded-cwd>/<timestamp>_<uuid>.jsonl`; the first line is a `session` header with `id`, `cwd`, `title`.
- Message entries have `type: "message"` and a `message` object with `role` and `content` (blocks or string); this format was read from current files and is not a documented contract.
- Transcript search, agy/claude histories and sending from a transcript are out of scope.
