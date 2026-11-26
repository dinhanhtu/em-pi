# Mode 1 — Cowork (default)

**Purpose:** Day-to-day informal work. Human drives direction; agent maintains a compact session
file so any new context window can resume instantly. Watches for scope signals and either handles
work inline or routes to the right specialized skill.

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

## Operations

### resume (default on `/ws-cowork`)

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

### init (no session file)

1. Ask: "No session file found. What are we working on, and which docs should I reference?" (one question only).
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

## Triage — inline vs. pipeline

During conversation, classify every identified change before acting on it.

| Lane | Criteria | Action |
|------|----------|--------|
| **XS** | ≤2 lines, ≤1 file, no behavior change (typo, constant, config) | Edit inline. No capture. |
| **S** | ≤~40 lines, ≤3 files, single responsibility, no schema/interface change | Edit inline. Write `change.md` only if asked. |
| **M/L** | Multiple stories, schema change, new/changed interface, cross-cutting | **Run capture op**, suggest handoff. Do not start implementing. |

**Heavier lane wins on ambiguity.** When unsure between S and M/L, pick M/L and say why.

## Signal detection

| Signal in conversation | Auto-action |
|------------------------|-------------|
| Scope grows beyond S lane | Run capture → suggest `/sdd-feature <slug>` |
| "there's a bug", "this is broken" | Run capture (bug framing) → suggest `/sdd-fix` |
| "security", "injection", "auth bypass", "exposed", "leak" | **Flag immediately** → suggest `/ws-security-check` then `/sdd-security-scan` if broader |
| "the spec says" — but ref not loaded | Read the section, add to `refs` |
| Human pastes a large requirement block | Offer to run capture |
| "need to refactor", multi-file cleanup | Triage as M/L → capture → suggest `/sdd-refactor <slug>` |

For security signals: surface immediately before checkpoint or any other action.

## Skill handoffs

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
