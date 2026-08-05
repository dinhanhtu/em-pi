---
name: ws-reflect
description: End-of-session reflection — extract non-obvious decisions, gotchas, and preferences learned this session and save them to both local auto-memory and ai-hub shared memory. Run when a session was substantive.
---

## Step 1 — Gather session context

Recent commits:
!`git log --since="4 hours ago" --oneline 2>/dev/null || git log --oneline -5`

Files touched this session:
!`git diff --name-only HEAD~3 HEAD 2>/dev/null || git status --short`

Project slug:
!`basename "$(git rev-parse --show-toplevel)"`

## Step 2 — Extract learnings

From the conversation history and changes above, identify **3–5 non-obvious findings** worth
persisting across sessions. Use these types:

| type        | When to use                                              |
|-------------|----------------------------------------------------------|
| `gotcha`    | Surprising behavior, env quirk, non-obvious constraint   |
| `decision`  | Architectural/design choice made and the reason          |
| `preference`| User expressed a preference for how things should work   |
| `bug-fix`   | Root cause + fix that isn't obvious from the code alone  |
| `architecture` | System boundary, data-flow, or module relationship    |

**Skip** anything derivable from `git log`, the code, or CLAUDE.md. Skip ephemeral task
context that won't matter next session. If nothing non-obvious was learned, say so explicitly —
do NOT manufacture memories.

## Step 3 — Save each finding to both memory systems

### a) Local auto-memory (Claude-only, persists across Claude Code sessions)

Memory dir: `/home/travis/.claude/projects/-home-travis-Develop-ai-workspace/memory/`

For each finding, write a new file (or update an existing one if the slug already exists):

```
---
name: <short-kebab-slug>
description: <one-line summary — used to decide relevance in future conversations>
metadata:
  type: <feedback | project | user | reference>
---

<finding body>
For feedback/project types: lead with the rule/fact, then **Why:** line and **How to apply:** line.
```

Then add (or update) a pointer line in `MEMORY.md`:
```
- [Title](filename.md) — one-line hook (under 150 chars)
```

Keep MEMORY.md under 200 lines total. If it's getting long, consolidate stale entries.

### b) AI-hub shared memory (cross-agent — visible to Gemini too)

Call `memory_add` for each finding:
```
memory_add({
  content: "<finding — lead with the fact, include why it matters>",
  project: "<basename of git root>",
  type: "<gotcha|decision|preference|bug-fix|architecture>",
  source: "claude"
})
```

## Step 4 — Report

List each saved entry: `[type] slug — one-line summary`. Note which went to local memory only
vs both systems. If you skipped anything, briefly say why.
