---
name: ws-cowork
description: Co-worker hub with three modes — cowork (informal day-to-day work with session persistence), skills (BA/PM single-skill launcher for estimate, intake, SRS, behaviors, testcases, etc.), and plan (pipeline orchestration for sdd-feature, sdd-workflow, sdd-epic, and the spec→tasks chain). Load on resume/continue/what are we doing, or checkpoint/wrap up, or when the user asks for BA/PM skills, or wants to plan/spec a feature.
---

# ws-cowork

Three modes covering the full range of informal and structured work.
Invoke as `/ws-cowork [mode]`. Mode defaults to **cowork** when omitted.

```
/ws-cowork           → cowork mode (default)
/ws-cowork skills    → skills mode (BA/PM toolkit)
/ws-cowork plan      → plan mode (pipeline orchestration)
```

---

## Mode 1 — Cowork (default)

**Purpose:** Day-to-day informal work. Human drives direction; agent maintains a compact session
file so any new context window can resume instantly. Watches for scope signals and either handles
work inline or routes to the right specialized skill.

### Session file

Location: `.cowork/session.md` in the project root (create the dir if absent).
Gitignore status: agent never modifies `.gitignore`; user decides whether to track it.

**Hard size limit: 35 lines.** When the file would grow past that, archive excess
`decisions` entries to `.cowork/log/YYYY-MM-DD.md` first, then trim.

#### Format

```markdown
---
project: <basename of project dir>
updated: <ISO datetime>
mode: cowork
---

## focus
<one or two sentences — what we are working on right now>

## refs
- <relative path or URL> — <which section/what it covers>

## decisions
- <date short>: <fact, not discussion>

## open
- <question blocking progress> — <where in refs it lives, if known>

## captured
- <slug>: docs/input/<slug>.md — <one line> [ready|wip]

## next
- <first thing to do when resuming>
- <second thing, if known>
```

`captured` lists ideas/features/fixes the agent wrote to `docs/input/` during the
session, ready to feed into the pipeline. Drop entries once a pipeline has been run
for them. Keep each bullet one line.

### Operations

#### resume (default on `/ws-cowork`)

Triggered by: "resume", "continue", "what are we working on", "pick up where we left off",
"load session", "start session"

1. Detect project root: `git rev-parse --show-toplevel` (fallback: cwd).
2. Load project rules silently — read whichever exist:
   - `AGENTS.project.md` — wins over AGENTS.md on conflict
   - `.em-sdd/constitution.md`
   - `.em-sdd/code-quality.md`
   Do not mention them in the briefing unless a rule directly affects the current focus.
3. Read `.cowork/session.md`.
   - If absent → run **init** below, then stop.
4. Read only the `refs` sections listed — targeted ranges, not full files.
5. Print a two-paragraph briefing:
   - Para 1: focus + any open blockers.
   - Para 2: captured items pending pipeline (if any) + what to do next.
6. Wait for the human. Do not ask questions unless there is an open blocker.

#### init (no session file)

1. Ask: "No session file found. What are we working on, and which docs should I reference?" (one question only).
2. Load project rules silently.
3. Create `.cowork/session.md` with `focus`, `refs`, and empty sections.
4. Confirm: "Session started. Say 'checkpoint' any time to save progress."

#### checkpoint

Triggered by: "checkpoint", "save progress", "update session"

1. From the current conversation extract:
   - New decisions (fact, one line each).
   - New open questions.
   - Any newly captured input files.
   - Updated next steps.
2. Merge into `.cowork/session.md` — update in place, never append raw conversation.
3. If file would exceed 35 lines, archive oldest `decisions` to `.cowork/log/YYYY-MM-DD.md`.
4. Confirm: "Checkpointed. <N> decisions, next: <first next item>."

#### capture

Triggered by: "capture this", "write this up", "save this idea", "log this feature/bug",
or automatically when the agent detects the scope warrants pipeline routing (see Triage below).

1. Derive a slug from the topic (kebab-case, ≤5 words).
2. Write `docs/input/<slug>.md`:
   ```markdown
   # <title>

   **Problem:** <what is wrong or needed>
   **Goal:** <desired outcome>
   **Scope:** <rough files/components involved>
   **Constraints:** <project rules, SRS refs, known limits>
   **Notes:** <anything else from the conversation>
   ```
3. Add to `captured` section of `session.md`: `- <slug>: docs/input/<slug>.md — <one line> [ready]`
4. Tell the human: "Captured as `docs/input/<slug>.md`. Say `/sdd-feature <slug>` to run
   the full pipeline, or keep it as a note."

#### close (end of session)

Triggered by: "wrap up", "close session", "end session", "done for today"

1. Run checkpoint.
2. Write a session log entry to `.cowork/log/YYYY-MM-DD.md`:
   ```
   ## <ISO datetime>
   focus: <what we worked on>
   done: <bullet list of what was completed>
   decisions: <new decisions this session>
   captured: <slugs written to docs/input/ this session, or none>
   ```
3. Confirm: "Session closed. Resume with: /ws-cowork"

### Triage — inline vs. pipeline

During conversation, classify every identified change before acting on it.

| Lane | Criteria | Action |
|------|----------|--------|
| **XS** | ≤2 lines, ≤1 file, no behavior change (typo, constant, config) | Edit inline. No capture. |
| **S** | ≤~40 lines, ≤3 files, single responsibility, no schema/interface change | Edit inline. Write `change.md` only if asked. |
| **M/L** | Multiple stories, schema change, new/changed interface, cross-cutting | **Run capture op**, suggest handoff. Do not start implementing. |

**Heavier lane wins on ambiguity.** When unsure between S and M/L, pick M/L and say why.

### Signal detection

| Signal in conversation | Auto-action |
|------------------------|-------------|
| Scope grows beyond S lane | Run capture → suggest `/sdd-feature <slug>` |
| "there's a bug", "this is broken" | Run capture (bug framing) → suggest `/sdd-fix` |
| "security", "injection", "auth bypass", "exposed", "leak" | **Flag immediately** → suggest `/ws-security-check` then `/sdd-security-scan` if broader |
| "the spec says" — but ref not loaded | Read the section, add to `refs` |
| Human pastes a large requirement block | Offer to run capture |
| "need to refactor", multi-file cleanup | Triage as M/L → capture → suggest `/sdd-refactor <slug>` |

For security signals: surface immediately before checkpoint or any other action.

### Skill handoffs

Before every handoff: run checkpoint silently.
After every handoff: update `session.md` with the outcome.

| Human says / signal | Invoke | Session update |
|---|---|---|
| "spec this", "run the pipeline" | `/sdd-feature <slug>` | Add spec path to `refs`; note lane |
| "implement <slug>" | `/sdd-implement <slug>` | Update `next` with remaining tasks |
| Bug signal | `/sdd-fix` | Note fix summary in `decisions` |
| Security signal | `/ws-security-check` / `/sdd-security-scan` | Note findings in `open` |
| "write the SRS" | `/srs-writer` | Add SRS path to `refs` |
| "refactor", multi-file cleanup | `/sdd-refactor <slug>` | Note outcome in `decisions` |
| "commit" | `/ws-commit` | Note what was committed in log |
| "review changes" | `/ws-review` | Note blockers in `open` |
| "reflect", "save learnings" | `/ws-reflect` | No update needed |
| "daily summary" | `/ws-daily` | No update needed |

---

## Mode 2 — Skills (BA/PM toolkit)

**Purpose:** Direct launcher for targeted BA/PM and delivery skills. No session file needed.
The agent presents a curated menu of skills appropriate to the user's stated goal, then
invokes the chosen skill and returns.

Triggered by: `/ws-cowork skills`, "skills mode", "what skills are available", "BA tools",
"PM tools", "run an estimate", "write the SRS"

### Entry flow

1. If the user already named a task (e.g. "run an estimate for the auth feature"), route directly
   to the matching skill without showing the menu.
2. Otherwise, ask one question: "What do you need to do?" and map the answer to a skill below.
3. Load project rules silently before invoking any skill.

### Available skills by goal

**Requirements & readiness**

| Goal | Skill | When to use |
|------|-------|-------------|
| Check if a doc is ready for the pipeline | `/sdd-intake` | Before any spec/plan work; produces a Clarity Report |
| Resolve open requirements questions | `/sdd-clarify` | After intake; extracts every unclear item into `clarifications.md` |
| Feasibility + integration-risk check | `/sdd-assess` | Before spec when codebase impact is unknown |

**Documents & artifacts**

| Goal | Skill | When to use |
|------|-------|-------------|
| Write a formal SRS (.docx) for a client | `/srs-writer` | BA needs use cases, activity flows, business rules, permission matrix |
| Generate a Product Breakdown Structure workbook | `/product-structure-generator` | Client hands over a feature list; need Layer→Module→Function with man-day estimates |

**Estimation**

| Goal | Skill | When to use |
|------|-------|-------------|
| Effort estimate with role breakdown and token cost | `/sdd-estimate` | Stakeholder needs hours/cost before committing; produces per-function XLSX |

**Architecture**

| Goal | Skill | When to use |
|------|-------|-------------|
| Generate a C4 architecture diagram | `/sdd-architecture` | After plan; produces interactive HTML at all 4 levels |

**Behaviors & testing**

| Goal | Skill | When to use |
|------|-------|-------------|
| Generate the behavior oracle / ledger | `/sdd-behaviors` | After spec; independent oracle for test gen and audits |
| Update individual behaviors manually | `/sdd-behaviors-update` | Correct rules after review |
| Generate manual test cases (Given/When/Then) | `/sdd-testcases` | After spec; QA needs structured scenarios |
| Export test cases to CSV for ITSM | `/sdd-export-tests` | After testcases; import to Jira, TestRail, etc. |

**Quality & metrics**

| Goal | Skill | When to use |
|------|-------|-------------|
| Reconcile task time and token tracking | `/sdd-track` | After an implementation batch; update metrics |
| Sync git timestamps and session tokens | `/sdd-sync-metrics` | After sessions to record actual vs estimated effort |
| Verify every AC maps to real code | `/sdd-ac-verify` | After implement; produces `ac-coverage.md` |
| Full SRS → tasks traceability chain | `/sdd-trace-audit` | Before closing a feature |

### Rules for skills mode

- Present options only when the user hasn't already named a goal.
- Invoke the skill; wait for it to finish; report the outcome.
- If the skill produces an artifact, offer to add it to a cowork session via `session.md`.

---

## Mode 3 — Plan (pipeline orchestration)

**Purpose:** Drive the full SDD planning pipeline — from raw idea to a reviewed task list
ready for implementation. Helps the user pick the right pipeline entry point, run each
phase, review artifacts, and track what's been done.

Triggered by: `/ws-cowork plan`, "plan mode", "spec this feature", "run the pipeline",
"plan this feature", "sdd-feature", "run sdd-workflow"

### Entry flow

1. Detect project root and load project rules silently.
2. Check for an existing idea file in `docs/input/` or an active spec under `specs/`.
   - If a slug or topic is named, locate or create the input file.
   - If nothing exists, run the **capture** op first (same as cowork mode).
3. Determine pipeline position: which phases are already done for this slug?
   - Look for `specs/<slug>/spec.md`, `plan.md`, `tasks.md`.
   - Report what exists and what's missing.
4. Recommend the correct entry point (see table below) and confirm with the user before
   running anything.

### Pipeline entry points

| Situation | Recommended skill | Notes |
|-----------|-------------------|-------|
| No spec yet, want full pipeline + review gate | `/sdd-feature <slug>` | Runs specify→plan→SA review→tasks; stops before implement for human review |
| No spec, want full pipeline including implement | `/sdd-workflow <slug>` | Full automated run; no review gate |
| Entire epic needs planning in one batch | `/sdd-epic` | Runs `sdd-feature` for every todo/planned epic feature |
| Multiple features need a prioritized backlog first | `/sdd-project-plan` | Generates epics + feature list from docs |
| Spec exists, needs plan only | `/sdd-plan <slug>` | Produces architecture + file structure + API design |
| Plan exists, needs SA review | `/sdd-sa-review <slug>` | Arch alignment, coupling risks, NFR check, ADR |
| SA review done, needs task list | `/sdd-tasks <slug>` | Granular task checklist with IDs and estimates |
| Task list done, needs board import | `/sdd-import <slug>` | Parses `tasks.md` into `lifecycle.db` |

### Phase tracking

After each phase completes, update plan state internally:

```
docs/input/<slug>.md   → captured
specs/<slug>/spec.md   → specified
specs/<slug>/plan.md   → planned
specs/<slug>/tasks.md  → tasks ready
lifecycle.db           → imported, ready for implement
```

Report the current position and next step after every skill completes.
Offer to run the next phase or hand off to implement.

### Artifact gate

Before advancing any phase, confirm the current artifact is not empty or stub-only.
Run `/sdd-validate <slug> <phase>` on demand. If validation fails, surface the errors
and help resolve them before moving forward.

### Rules for plan mode

- **Never skip the intake gate on a new idea.** Run `/sdd-intake` before any spec work if
  the input doc hasn't passed intake yet.
- **Never start implement from plan mode.** Hand off to `/sdd-implement` explicitly.
- **Offer `/sdd-feature` over individual phases.** It runs the full chain correctly; only
  suggest individual phase skills when the user is mid-pipeline or needs a targeted re-run.
- **Checkpoint to cowork session.** If a cowork session is active, update it with the
  spec path, lane, and next step after each phase.

---

## Cross-mode rules

- **Project rules load silently on every entry.** Always. Before any other action.
- **Security signals jump the queue in all modes.** Surface immediately; do not defer.
- **Session file is cowork-only.** Skills mode and plan mode do not write `session.md`
  unless a cowork session is already active, in which case they update it post-handoff.
- **Mode switching is allowed mid-conversation.** "Switch to plan mode" or "skills mode
  now" is a valid command; re-run entry flow for the new mode.
- **Do not invent scope.** Never start work that wasn't requested. Capture it and confirm.
