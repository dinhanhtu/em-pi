---
name: ws-cowork
description: Co-worker mode — persistent session context for informal work. Load when user says resume/continue/what are we doing, checkpoint/wrap up/close session, or arrange/prioritize/what should we do first. Keeps a tiny briefing file so the agent re-orients after context clear without the human re-explaining everything.
effort: low
---

# ws-cowork

Stateless co-worker mode. Human drives direction; agent maintains a compact session
file so any new context window can resume instantly. During the session the agent
watches for scope signals and either handles work inline or routes it to the right
specialized skill.

## Session file

Location: `.cowork/session.md` in the project root (create the dir if absent).
Gitignore status: agent never modifies `.gitignore`; user decides whether to track it.

**Hard size limit: 35 lines.** When the file would grow past that, archive excess
`decisions` entries to `.cowork/log/YYYY-MM-DD.md` first, then trim.

### Format

```markdown
---
project: <basename of project dir>
updated: <ISO datetime>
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

---

## Operations

### resume (default)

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

### init (no session file exists)

1. Ask: "No session file found. What are we working on, and which docs should I
   reference?" (one question only).
2. Load project rules silently.
3. Create `.cowork/session.md` with `focus`, `refs`, and empty sections.
4. Confirm: "Session started. Say 'checkpoint' any time to save progress."

### checkpoint

Triggered by: "checkpoint", "save progress", "update session"

1. From the current conversation extract:
   - New decisions (fact, one line each).
   - New open questions.
   - Any newly captured input files.
   - Updated next steps.
2. Merge into `.cowork/session.md` — update in place, never append raw conversation.
3. If file would exceed 35 lines, archive oldest `decisions` to `.cowork/log/YYYY-MM-DD.md`.
4. Confirm: "Checkpointed. <N> decisions, next: <first next item>."

### capture

Triggered by: "capture this", "write this up", "save this idea", "log this feature/bug",
or automatically when the agent detects the scope warrants pipeline routing (see
Triage below).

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


### arrange

Triggered by: "arrange", "prioritize", "what should we do first", "order these tasks",
"what's blocking what", "sequence this", "what needs to happen before X"

Lightweight sequencing op — reads the current refs (and any docs the human names)
to surface dependencies, then emits a prioritized work order. **No spec, no plan
file, no pipeline.** Output lives in `next` inside `session.md`.

1. Read each entry in `refs` — targeted sections only, not full files. Also read any
   paths or docs the human mentions in the trigger message.
2. Identify work items: open tasks, captured slugs, stated goals, and any items
   visible in the conversation. Include items from `open` blockers.
3. For each item determine:
   - **Hard dependency** — must complete before another item can start (schema
     migration before feature, auth before protected routes, etc.).
   - **Soft dependency** — easier/safer if done first, but not strictly required.
   - **Parallel** — no dependency; can run alongside others.
4. Emit the sequenced list to the human using `[FIRST]` / `[THEN]` / `[AFTER]` /
   `[PARALLEL]` markers. One line per item. Include a one-phrase reason for each
   ordering decision.
5. If a blocker is unresolved (a question in `open` that must be answered before
   sequencing can be correct), surface it inline: `[BLOCKED: <question>]` and stop
   sequencing that branch.
6. Rewrite the `next` section of `session.md` with the top 3–5 items from the
   sequence. Oldest items not in the new sequence move to `decisions` as dropped
   ("dropped: <reason>") or stay in `open` if still blocking.
7. Confirm: "Arranged. First: <first item>. <N> items sequenced, <M> blocked."

**Scope:** arrange reasons about what already exists in `refs`, `captured`, and
conversation — it does not generate new tasks or go deeper than surface-level
dependency analysis. For deeper decomposition, capture and run `/sdd-feature`.

### close (end of session)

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

---

## Triage — inline vs. pipeline

During conversation, classify every identified change before acting on it.
Use the same lanes as the SDD pipeline (canonical thresholds in `.em-sdd/rules.json`):

| Lane | Criteria | Action |
|------|----------|--------|
| **XS** | ≤2 lines, ≤1 file, no behavior change (typo, constant, config) | Edit inline. No capture. |
| **S** | ≤~40 lines, ≤3 files, single responsibility, no schema/interface change | Edit inline. Write `change.md` only if the human asks for a record. |
| **M/L** | Multiple stories, schema change, new/changed interface, cross-cutting, or unclear scope | **Run capture op**, then suggest the right handoff skill. Do not start implementing. |

**Heavier lane wins on ambiguity.** When unsure between S and M/L, pick M/L and say why.

---

## Signal detection — when to route mid-conversation

Watch for these patterns and act without waiting for an explicit command:

| Signal in conversation | Auto-action |
|------------------------|-------------|
| Scope grows beyond S lane | Run capture → suggest `/sdd-feature <slug>` |
| "there's a bug", "this is broken", "it returns wrong X" | Run capture (bug framing) → suggest `/sdd-fix` |
| "security", "injection", "auth bypass", "exposed", "leak" | Flag immediately → suggest `/ws-security-check` then `/sdd-security-scan` if broader |
| "the spec says", "according to the SRS" — but ref not loaded | Read the referenced section, add to `refs` |
| Human pastes a large requirement block | Treat as `docs/input/` material → offer to run capture |
| "need to refactor", "too coupled", "clean this up" — multi-file | Triage as M/L → capture → suggest `/sdd-refactor <slug>` |
| "what first", "what order", "what's blocking", "arrange", "sequence" | Run arrange op inline — no handoff needed |

For security signals: **surface immediately** before checkpoint or any other action.
State the concern explicitly. Do not silently log it.

---

## Skill handoffs

Before every handoff: run checkpoint silently (no confirmation noise).
After every handoff: update `session.md` with the outcome.

| Human says / signal detected | Invoke | Post-handoff session update |
|---|---|---|
| "spec this", "run the pipeline", "SDD this feature" | `/sdd-feature <slug>` | Add spec path to `refs`; note lane in `decisions` |
| "implement <slug>", "run implement" | `/sdd-implement <slug>` | Update `next` with remaining tasks |
| Bug signal / "fix this bug" | `/sdd-fix` | Note fix summary in `decisions` |
| Security signal / "security scan" | `/ws-security-check` (targeted) or `/sdd-security-scan` (broad) | Note critical findings in `open` |
| "write the SRS", "SRS for this" | `/srs-writer` | Add SRS path to `refs` |
| "refactor", multi-file cleanup | `/sdd-refactor <slug>` | Note outcome in `decisions` |
| "commit" | `/ws-commit` | Note what was committed in log |
| "review changes" | `/ws-review` | Note blockers found in `open` |
| "reflect", "save learnings" | `/ws-reflect` | No session update needed |
| "daily summary" | `/ws-daily` | No session update needed |
| "arrange", "what order", "sequence this", "prioritize" | arrange op (inline) | Rewrite `next` with sequenced items |

Let invoked skills complete fully before returning to co-work context.

---

## Rules

- **Never load full SRS/doc files.** Read only the sections listed in `refs`.
- **Never grow the hot file past 35 lines.** Archive first, then trim.
- **Decisions are facts, not discussion.** One line. Drop when no longer actionable.
- **The session file is the only memory.** Do not rely on conversation history to survive a context clear.
- **Project-portable.** Works in any project directory — no em pipeline required.
- **Checkpoint silently before every skill handoff.**
- **Update session after every skill handoff.** Session must always reflect current state.
- **Load project rules on every resume.** Silent. Always. Before reading session context.
- **Project rules constrain all work including handoffs.** Surface conflicts before invoking a skill.
- **Security signals jump the queue.** Triage, capture, and handoffs all yield to a security concern.
- **Capture, don't implement M/L inline.** Never start a multi-file/schema change without capturing and getting the human's go-ahead for the pipeline.
