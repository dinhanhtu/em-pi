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
2. Read `.cowork/session.md`.
   - If absent → run **init** below, then stop.
3. Read only the `refs` sections listed — targeted ranges, not full files.
4. Print a two-paragraph briefing:
   - Para 1: focus + any open blockers.
   - Para 2: what to do next.
5. Then wait for the human to continue. Do not ask questions unless there is an open blocker.

### init (no session file exists)

1. Ask the human: "No session file found. What are we working on, and which docs should I
   reference?" (one question, not a form).
2. From the answer, create `.cowork/session.md` with `focus`, `refs`, and empty
   `decisions`/`open`/`next` sections.
3. Confirm: "Session started. Say 'checkpoint' any time to save progress."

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

---

## Rules

- **Never load full SRS/doc files.** Read only the sections listed in `refs`.
- **Never grow the hot file past 30 lines.** Archive first, then trim.
- **Decisions are facts, not discussion.** One line. Drop when no longer actionable.
- **The session file is the only memory.** Do not rely on conversation history to survive a context clear.
- **Project-portable.** This skill works in any project directory — no em pipeline required.
