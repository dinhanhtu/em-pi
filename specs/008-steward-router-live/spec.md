---
artifact: spec
feature: 008-steward-router-live
feat_code: ROUTE
status: draft
spec_version: 2
created: 2026-12-25
updated: 2026-12-25
pipeline_version: 1.0.12
model: alibaba-token-plan/qwen3.8-flash
---
# Feature Specification: Route a phone message with the trained steward model

**Feature Branch**: `epi-route-008-steward-router-live`

**Feature Code (FEAT)**: `ROUTE`

**Created**: 2026-12-25

**Status**: Draft

**Input**: `docs/input/steward-router-live.md` + `docs/input/steward-model.md` + `specs/008-steward-router-live/clarifications-resolved.md` — the trained 135 M router only runs in the offline harness; the phone picks panes, projects and docs by hand. Wire one live slice: a paneless message gets a grammar-checked routing proposal from llama-server on :11436, confirmed once by the person, with every exchange collected as training rows.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A typed message proposes where it goes (Priority: P1)

As a person typing into the phone's global send box (no pane picked), I want the trained router to propose which pane, project, document or tool my message belongs to, so that I confirm one suggestion instead of hunting through the pane list.

**Why this priority**: This is the whole point of the slice — without the proposal path the model never leaves the harness.

**Independent Test**: With `llama-router.service` up and two or more agent panes, type "ask the em-pi pane to run the tests" in the send box and tap Route; a proposal card names the right pane, and Confirm sends exactly what the manual picker would have sent. Delivers value on its own even before the collection file matters.

**Acceptance Scenarios**:

1. **Given** the send box with no pane chosen and a running router server, **When** the person taps Route on a typed message, **Then** within 1.5 s the phone shows a proposal card naming one decision of the schema — forward to a listed pane, start an agent in a listed project, call a listed tool, or show a listed doc — with its target spelled out in words.
2. **Given** a shown proposal to forward to a pane, **When** the person taps Confirm, **Then** the message reaches that pane through the same send path the manual picker uses, including the addressing-word skip the model counted, and nothing else happens.
3. **Given** a shown proposal to start an agent, **When** the person taps Confirm, **Then** the existing start-pane action runs for the named project and agent, with the message handed to it as its first prompt.
4. **Given** the model answered `ask` (it needs which pane/project/what-to-do, or did not understand), **When** the reply lands, **Then** no proposal card appears and the send box behaves exactly as today — the person picks by hand.
5. **Given** a proposal whose pane was closed between proposal and Confirm, **When** Confirm runs, **Then** the server refuses with a visible "that pane is gone" note and nothing is typed anywhere.

---

### User Story 2 - Every exchange becomes a training row (Priority: P2)

As the model's owner, I want each routed message and my final choice appended to a local collection file, so that the next fine-tune trains on real phrasings instead of templated ones — the known fix for the 35 % hand-written-seed score.

**Why this priority**: The proposal loop can ship without the file, but the file is why the loop is worth shipping now.

**Independent Test**: Route three messages, confirm one, edit one (pick another pane by hand), discard one; `model/data/live.jsonl` gains exactly three rows with `{ts, text, shown, proposed, accepted, edited}` shaped as the harness case file expects, and git status stays clean (the file is ignored).

**Acceptance Scenarios**:

1. **Given** a confirmed proposal, **When** the action runs, **Then** one row is appended recording the text, the ids shown to the model, the proposed decision and `accepted` equal to it.
2. **Given** a discarded proposal where the person then sends by hand, **When** that send happens, **Then** the row records `accepted` as the manual choice (or null if none follows within the session window) and `edited: true`.
3. **Given** the collection directory missing or unwritable, **When** routes happen, **Then** proposals still work and the failure is reported once, not per row.
4. **Given** the file growing past its cap, **When** a row would be appended, **Then** the oldest rows are trimmed so the file stays bounded, and the trim is counted.

---

### User Story 3 - Router off never breaks the box (Priority: P3)

As a phone user, I want the send box to be exactly what it is today whenever the model server is down, slow or wrong, so that this feature can never take the dashboard with it.

**Why this priority**: Resilience is a stated invariant of the steward model design; the slice is unusable if a dead model port confuses the UI.

**Independent Test**: Stop `llama-router.service`; the Route affordance hides, the send box behaves as today, the status endpoint says down, and no request storms the port; restart it and the affordance returns within the probe TTL.

**Acceptance Scenarios**:

1. **Given** :11436 refusing connections or answering `/health` not-ok, **When** the phone loads the send box, **Then** no Route affordance is offered and the status view shows "router off" with the last error.
2. **Given** a route request whose model call passes 1.5 s, **When** the budget expires, **Then** the request resolves as "no proposal", the late answer is discarded (clarification B-2), and a row is still collected marked as a timeout.
3. **Given** a second Route tap while one is in flight, **When** the first is still running, **Then** the second gets a busy answer immediately and the model sees exactly one request.
4. **Given** the model output that parses but names an id not in the shown snapshot, **When** validation runs, **Then** the proposal is refused like a timeout and recorded as a reject — never retargeted to a similar id.

---

### Edge Cases

- `llama-router.service` answers but is busy with a harness replay (single slot): the 1.5 s budget covers it — over-budget resolves as no-proposal; no queue builds in the dashboard.
- Message longer than the prompt budget (a paste): the existing prompt builder truncates as in the harness; the proposal is still valid for what the model saw, and the full text still sends on Confirm.
- Router asked from the tunnel (non-loopback): route accepts only with the write token like the steward's other model-call routes; without it, the same 401 shape as today.
- Two dashboards on one machine: both may route; the collection file is appended by whichever served the request, with the row's dashboard port recorded.
- The catalog (tools/skills shown) changes between proposal and Confirm (a skill renamed, a route removed): Confirm revalidates against the current catalog and refuses stale ones like a vanished pane.
- Model server up but serving a different model (preset changed): decisions still validate against ids in the shown set, so a wrong model degrades to rejects and timeouts, never to invented targets.
- Android app: untouched; it never sees Route (clarification C-3 of 007's scope applies — list/notification behavior unchanged).
- Person taps Route with an empty or whitespace box: refused locally before any request.
- Clock skew none relevant; rows carry server `ts` only.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-ROUTE-FR-001**: System MUST expose `POST /api/router {text}` gated as a model call (write access, same token shape as the steward ask routes), answering `{ok, state}` with state one of `proposed` (with the decision and a human-readable label), `none` (the model asked or was unhelpful), `off` (server down, busy, timed out, or failed validation), plus the took-in-ms for the client's honesty line.
- **EPI-ROUTE-FR-002**: On every route request the server MUST build the world snapshot at request time from the live stores the dashboard already reads: panes as `{id, project, agent, status, prompt}` with the focused pane's screen per the existing `focusPane` rule, startable project folders, openable doc titles, and the steward catalog (built once and cached like the harness's).
- **EPI-ROUTE-FR-003**: The decision MUST be produced by the existing serving path (`model/steward/llama.ts askModel` against the configured llama-server URL, default `http://127.0.0.1:11436`) with the per-message grammar and temperature 0, and the whole call MUST be abandoned at a 1.5 s budget (clarification B-2) leaving no pending work behind.
- **EPI-ROUTE-FR-004**: The raw answer MUST be validated by `parseDecision` against the request's own snapshot — panes, projects, docs, tools and skills it did not see are rejects — and a reject NEVER executes, NEVER retargets, and IS recorded (edge: different model served).
- **EPI-ROUTE-FR-005**: The server MUST NOT execute a decision at request time: `forward` and `start` proposals return the target and the counted skip; `call` proposals carry method, route id and filled args of the catalog entry, and a `danger: "confirm"` entry MUST be shown on the card with the exact args before Confirm (policy gate invariant, no bypass for any decision).
- **EPI-ROUTE-FR-006**: Confirming MUST reuse the existing execution paths only — send-to-pane, start-pane, dashboard fetch for a listed route, open-doc — and MUST revalidate that every named id still exists at confirm time; a vanished target answers with a visible refusal and types nothing.
- **EPI-ROUTE-FR-007**: The web client MUST offer Route (and only Route-driven proposals) on the paneless global send box (clarification B-1), render the proposal on the existing steward confirm-card component with a single Confirm and Cancel (clarification D-1), and hide the affordance while the router status is off.
- **EPI-ROUTE-FR-008**: System MUST append one row per route attempt to `model/data/live.jsonl` as `{ts, port, text, shown, proposed, accepted, edited}` where `shown` lists the ids the grammar allowed, `accepted` is filled at Confirm (or on the later manual send within the session window, else null), and the file is gitignored, capped, and trimmed oldest-first (clarification C-2).
- **EPI-ROUTE-FR-009**: System MUST expose `GET /api/router/status` returning `{up, lastError, p50Ms, lastAt}` from a short-TTL health probe of the model server (a `/health` request at most once per TTL), so the phone and the status views can show router health without touching the port per open.
- **EPI-ROUTE-FR-010**: Route requests MUST be single-flight per dashboard: an in-flight model call makes further POSTs answer `off(busy)` immediately; no retry loops, no background timers beyond the health probe's own TTL check.
- **EPI-ROUTE-FR-011**: With the router off, every existing send-box, pane-picker and TUI flow MUST behave byte-identically to today (feature is additive; the TUI is out of scope for v1 and keeps today's keys).

### Key Entities

- **RouterProposal**: one answered route request — `{decision, label, at, snapshotRev}`; lives only client-side (in the send box state) until Confirm or discard; dies when its pane/target vanishes.
- **LiveRow**: the collection record of one attempt (`FR-008`), harness-replayable: it reuses the harness case shape so `model/harness/run.ts` can score it later without conversion.
- **RouterStatus**: cached health view of `llama-router.service` — up/down, last error, recent latency.

## Non-Functional Requirements

- **Performance**: proposal round-trip p50 ≤ 0.5 s, hard budget 1.5 s on this PC's CPU (8 threads) as measured in the harness; the confirm path adds one local id check.
- **Load**: at most one concurrent llama-server request per dashboard; health probe ≤ 1 request per TTL per dashboard; no new per-pane timers.
- **Reliability**: model server stopped, wedged or upgraded mid-day changes nothing but the presence of the Route affordance; a wedged socket is treated as a timeout, not retried.
- **Security**: message text goes only to the loopback llama-server and into the local collection file; the route is write-token-gated like other model calls; proposals carry no secrets (catalog args are names, and values are shown as typed).
- **Privacy**: `live.jsonl` holds prompt-like text — it stays out of git and out of every client-visible endpoint (status shows counts, not rows).
- **Compatibility**: older web bundles and the Android app ignore the new endpoint and never see Route; the manual picker is unaffected.
- **Observability**: route attempts, proposes/rejects/timeouts/busy and confirms are counted with the existing usage-event machinery; the collection row count is visible on the status view.
- **Maintainability**: every touched and new file stays ≤ 200 lines; tests accompany each behavior below.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-ROUTE-SC-001**: On the first 200 collected live rows replayed through the harness, exact routing decisions reach ≥ 60 % proposed-and-confirmed (vs. 35 % on the hand-written seed set today) — the collection→retraining loop is proven to pay.
- **EPI-ROUTE-SC-002**: 95 % of route requests answer within 1.5 s (measured by the took-ms the endpoint returns and the usage log).
- **EPI-ROUTE-SC-003**: With `llama-router.service` stopped, every existing mobile test suite passes unchanged and the send box shows zero user-visible change (zero-regression fallback).
- **EPI-ROUTE-SC-004**: Confirmed proposals execute the intended action without a single unconfirmed write in the first week of use (audit: every `accepted` row has a matching usage-log action; no action exists without a confirm event).

## Assumptions

- PROJ is `EPI`; FEAT `ROUTE` follows the numbering style of `specs/006-agy-ghost-recap` and `specs/007-omp-push-pane-status` (no `specs/constitution.md` in this repo).
- No `requirements-inventory.json` exists (internal feature, no SRS): the Requirement Coverage Gate and trace audit report Hop 1 as N/A; FRs trace to the input document + resolved clarifications.
- The model server is host infrastructure (`llama-router.service`, systemd unit outside this repo, already running): this slice probes and degrades only; installing or restarting it is out of scope.
- This is a UI feature reusing existing components (confirm card, chips) — no new design reference needed; the visual gate is satisfied by the existing steward confirm card's look.
- The trained weights and `model/data/live.jsonl` stay out of git (per `docs/input/steward-model.md` open-decision defaults); only code and formats are committed.
- On-device inference and the TUI affordance are explicitly later phases (model doc defaults).
