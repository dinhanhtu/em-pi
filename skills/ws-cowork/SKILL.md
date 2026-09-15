---
name: ws-cowork
description: Co-worker mode — persistent session context for informal work. Load when user says resume/continue/what are we doing, or checkpoint/wrap up/close session. Keeps a tiny briefing file so the agent re-orients after context clear without the human re-explaining everything.
---

# ws-cowork

Stateless co-worker mode. Human drives direction; agent maintains a compact session
file so any new context window can resume instantly.

## Session file

Location: `.cowork/session.md` in the project root (create the dir if absent).
Gitignore status: agent never modifies `.gitignore`; user decides whether to track it.

**Hard size limit: 30 lines.** When the file would grow past that, archive excess
decisions/log to `.cowork/log/YYYY-MM-DD.md` and trim the hot file. Never let it bloat.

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

## next
- <first thing to do when resuming>
- <second thing, if known>
```

Keep each bullet to one line. `decisions` holds only still-relevant facts;
drop entries once they are baked into code or docs.

---

## Operations

### resume (default)

Triggered by: "resume", "continue", "what are we working on", "pick up where we left off",
"load session", "start session"

1. Detect project root: `git rev-parse --show-toplevel` (fallback: cwd).
2. Load project rules — read whichever of these exist (all are optional):
   - `AGENTS.project.md` — project-specific agent rules (wins over AGENTS.md on conflict)
   - `.em-sdd/constitution.md` — core principles, code quality JSON
   - `.em-sdd/code-quality.md` — code quality rules
   Load silently; do not mention them in the briefing unless a rule directly affects the current focus.
3. Read `.cowork/session.md`.
   - If absent → run **init** below, then stop.
4. Read only the `refs` sections listed — targeted ranges, not full files.
5. Print a two-paragraph briefing:
   - Para 1: focus + any open blockers.
   - Para 2: what to do next.
6. Then wait for the human to continue. Do not ask questions unless there is an open blocker.

### init (no session file exists)

1. Ask the human: "No session file found. What are we working on, and which docs should I
   reference?" (one question, not a form).
2. Scan for project rules (`AGENTS.project.md`, `.em-sdd/constitution.md`,
   `.em-sdd/code-quality.md`) and load them silently.
3. From the answer, create `.cowork/session.md` with `focus`, `refs`, and empty
   `decisions`/`open`/`next` sections.
4. Confirm: "Session started. Say 'checkpoint' any time to save progress."

### checkpoint

Triggered by: "checkpoint", "save progress", "update session"

1. From the current conversation, extract:
   - Any new decisions made (fact only, one line each).
   - Any newly discovered open questions.
   - Updated next steps.
2. Merge into `.cowork/session.md` — update in place, do not append raw conversation.
3. If file would exceed 30 lines, archive oldest `decisions` entries to
   `.cowork/log/YYYY-MM-DD.md` first.
4. Confirm: "Checkpointed. <N> decisions saved, next: <first next item>."

### close (end of session)

Triggered by: "wrap up", "close session", "end session", "done for today"

1. Run checkpoint.
2. Write a short session log entry to `.cowork/log/YYYY-MM-DD.md`:
   ```
   ## <ISO datetime>
   focus: <what we worked on>
   done: <bullet list of what was completed>
   decisions: <new decisions made this session>
   ```
3. Confirm: "Session closed. Resume tomorrow with: /ws-cowork"


## Skill handoffs

Co-work is a wrapper mode. When the human's intent during a session matches a
specialized skill, invoke that skill directly — do not re-implement its logic here.

**Before every handoff:** run checkpoint silently (no confirmation noise).
**After every handoff:** update `session.md` — add outcome to `decisions` or
update `next`/`open` as appropriate. The session must reflect what happened.

| Human says | Invoke | Post-handoff session update |
|---|---|---|
| "spec this", "SDD this feature", "let's plan this", "run the pipeline" | `/sdd-feature <slug>` | Add spec path to `refs`; note lane in `decisions` |
| "implement <slug>", "run implement" | `/sdd-implement <slug>` | Update `next` with remaining tasks |
| "commit", "commit these changes" | `/ws-commit` | Note what was committed in log |
| "reflect", "save learnings", "end of session" | `/ws-reflect` | No session update needed |
| "daily summary" | `/ws-daily` | No session update needed |
| "write the SRS", "SRS for this" | `/srs-writer` | Add SRS path to `refs` |
| "fix this bug", "SDD fix" | `/sdd-fix` | Note fix summary in `decisions` |
| "review changes" | `/ws-review` | Note blockers found in `open` |
| "security scan" | `/ws-security-check` | Note critical findings in `open` |

If the invoked skill itself asks the human questions or runs multi-step work,
let it complete fully before returning to co-work context. Do not interrupt.

If no skill matches but the human is asking for something complex, ask one
clarifying question to determine whether to invoke a skill or handle inline.

## Rules

- **Never load full SRS/doc files.** Read only the sections listed in `refs`.
- **Never grow the hot file past 30 lines.** Archive first, then trim.
- **Decisions are facts, not discussion.** One line. Drop when no longer actionable.
- **The session file is the only memory.** Do not rely on conversation history to survive a context clear.
- **Project-portable.** This skill works in any project directory — no em pipeline required.
- **Checkpoint before every skill handoff.** Silent — no confirmation message.
- **Update session after every skill handoff.** The session must always reflect current state.
- **Load project rules on every resume.** `AGENTS.project.md`, constitution, code-quality — silent, always, before reading session context.
- **Project rules constrain all work, including skill handoffs.** If a handed-off skill would violate a project rule, surface it before invoking.
