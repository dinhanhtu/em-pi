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
persisting across sessions. Choose a type for each — see §1 (`references/memory-types-table.md`)
for the full table (gotcha · decision · preference · bug-fix · architecture).

**Skip** anything derivable from `git log`, the code, or CLAUDE.md. Skip ephemeral task
context that won't matter next session. If nothing non-obvious was learned, say so explicitly —
do NOT manufacture memories.

## Step 3 — Save each finding to both memory systems

### a) Local auto-memory (Claude-only, persists across Claude Code sessions)

Memory dir: `/home/travis/.claude/projects/-home-travis-Develop-em/memory/`

For each finding, write/update a file using the format in §2 (`references/memory-formats.md`,
§2 "Local auto-memory file format"; fields: name, description, metadata.type, finding body).
Then add/update a pointer line in `MEMORY.md` (§2 "MEMORY.md pointer line format"; keep under 200 lines).

### b) AI-hub shared memory (cross-agent — visible to Gemini too)

Call `memory_add` for each finding using the format in §2 (`references/memory-formats.md`,
§2 "AI-hub shared memory call format"; fields: content, project, type, source).

## Step 4 — Report

List each saved entry: `[type] slug — one-line summary`. Note which went to local memory only
vs both systems. If you skipped anything, briefly say why.
