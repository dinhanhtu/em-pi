---
artifact: spec
feature: 003-agy-sessions
feat_code: AGY
status: implemented
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-4-6
---
# Feature Specification: agy conversation history

**Feature Branch**: `main` (em-pi)

**Feature Code (FEAT)**: `AGY`

**Created**: 2026-12-03

**Status**: Implemented

**Input**: Add Google Antigravity CLI (`agy`) conversation history to the mobile dashboard backend, merged with the existing omp session list.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse recent agy conversations (Priority: P1)

As a machine owner, I want agy conversations to appear in the Sessions tab alongside omp sessions, so I can read what any agent did without switching tools.

**Why this priority**: Core feature parity with omp.

**Independent Test**: Sessions list includes items with `agent: "agy"` whose project, title, and updated time match `agy conversations list`.

**Acceptance Scenarios**:

1. **Given** agy conversation files exist, **When** I open the Sessions tab, **Then** I see omp and agy sessions merged newest-first, each with `agent`, project, title, updated, and size.
2. **Given** `?agent=agy`, **When** I fetch `/api/sessions`, **Then** only agy sessions are returned.
3. **Given** an agy conversation with no transcript file, **When** the list loads, **Then** that conversation is omitted silently.
4. **Given** an agy sub-agent conversation (non-empty `parent_conversation_id`), **When** the list loads, **Then** it is omitted from the list.
5. **Given** the agy directory is missing, **When** the list loads, **Then** only omp sessions are returned with no error.

---

### User Story 2 - Read an agy transcript (Priority: P1)

As a machine owner, I want to page through an agy conversation transcript on my phone, so I can review what was done in a session.

**Why this priority**: Without this, the session entry is useless.

**Independent Test**: Paging through the full transcript (via repeated `before=` cursor calls) collects exactly the same entries in the same order as forward-reading the JSONL.

**Acceptance Scenarios**:

1. **Given** an agy session id, **When** I GET `/api/sessions/:id`, **Then** I receive `{ok, agent:"agy", project, title, entries, cursor}` with entries oldest-to-newest on the page.
2. **Given** a large transcript (>1 MB), **When** I page through it, **Then** no entries are duplicated or missing across pages.
3. **Given** a sub-agent conversation id, **When** I GET `/api/sessions/:id`, **Then** it is readable (sub-agents excluded from list, not from reads).
4. **Given** a path-traversal string as id, **When** I GET `/api/sessions/:id`, **Then** I receive 404.

---

### User Story 3 - Pane view shows agy session (Priority: P2)

As a machine owner, I want the pane view to link to the agy conversation when a pane is running `agy`, so I can jump to the transcript from the pane card.

**Why this priority**: Consistent with the omp pane-to-session link.

**Independent Test**: The pane-to-session pure function maps a cwd to the correct agy session in a list; the route returns 404 for panes not running omp or agy.

**Acceptance Scenarios**:

1. **Given** a pane whose cwd matches an agy conversation workspace, **When** I GET `/api/panes/:id/session`, **Then** I receive `{ok, id, project, agent:"agy"}`.
2. **Given** a pane not running omp or agy, **When** I GET `/api/panes/:id/session`, **Then** I receive 404.

---


## Out of Scope

- Sending messages to an agy conversation.
- Real-time streaming of live agy transcripts.
- agy sub-agent list (they remain readable by id only).
- Parsing the `conversations/<id>.db` protobuf store.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-AGY-SC-001**: Session list merges agy and omp entries in under 2 s with up to 200 conversations in the DB.
- **EPI-AGY-SC-002**: First transcript page of a 4 MB agy transcript returns in under 2 s.
- **EPI-AGY-SC-003**: Paging back through an agy transcript yields every renderable entry exactly once, with no duplicates or gaps.
- **EPI-AGY-SC-004**: All session and transcript requests without a configured token are refused (403/401).
- **EPI-AGY-SC-005**: A missing or unreadable agy DB causes graceful degradation to omp-only results.
