---
name: ws-ai-hub-memory
description: Use when you need to save, search, or recall cross-agent project facts in this workspace. Covers when to call memory_add vs memory_search vs memory_recent, correct project slug derivation, source/type conventions, and trust-but-verify rules for stale memories. Use ONLY for the ai-hub MCP shared memory tools (not local ~/.claude memory).
license: MIT
compatibility: opencode
metadata:
  audience: agents
  workflow: memory
---

# AI-Hub Shared Memory

The `ai-hub` MCP server (`project-hub` in `.mcp.json`) exposes three tools that
share memory **across Claude and Gemini sessions**. This is separate from
opencode's local session memory.

## Tools

| Tool | Signature | Purpose |
|------|-----------|---------|
| `memory_add` | `(content, project, type?, source)` | Save a finding worth keeping |
| `memory_search` | `(query, project, limit?)` | Hybrid semantic + exact search |
| `memory_recent` | `(project, limit?, type?)` | List latest entries |

## `project` slug

Always derive from the git repo name:

```bash
basename "$(git rev-parse --show-toplevel)"
```

For this workspace: **`em`**

For files in `.worktrees/<slug>`, the worktree root is different but the
`project` slug is still `em` (the parent repo).

## `source`

Always pass `"claude"` when writing from an OpenCode/Claude session.
Gemini sessions pass `"gemini"`. This lets the other agent see provenance.

## `type` values

| type | When to use |
|------|-------------|
| `decision` | Architectural or design choice made in this session |
| `gotcha` | Non-obvious constraint, footgun, or env-specific quirk |
| `preference` | User preference scoped to this project |
| `bug-fix` | Root cause + fix for a non-obvious bug |
| `architecture` | System/module boundary or data-flow fact |

## When to call `memory_add`

Call it when you learn something that:
- A future session would need to re-discover without the call
- Is NOT derivable from `git log`, the code, or CLAUDE.md
- Is project-specific (cross-project preferences → local memory)

**Good examples:**
- "LiteLLM gateway binds 127.0.0.1:4000; dashboard talks to it via that address"
- "lifecycle.db lives at .ai-workspace/data/lifecycle.db, not project root"
- "Worktree branches must carry specs before isolation — the gate blocks empty phases"

**Skip it for:**
- One-off task context that won't matter next session
- Anything the user explicitly asked to forget
- Things already in CLAUDE.md or GEMINI.md

## When to call `memory_search`

- **Before non-trivial work** — search the task topic first
- **Hitting an unfamiliar error** — search error keywords
- **User references a prior decision** ("we discussed this last week")

## Trust-but-verify

Memory is point-in-time. Before acting on a recalled memory that names a
file, flag, or function:
1. Verify the file/function still exists (`glob`, `grep`, or `read`)
2. If stale, update the memory with a new `memory_add` call referencing the old one

## Example

```
// Save a decision
memory_add({
  content: "The sdd-validate.js gate checks for non-empty phase outputs. An empty spec.md blocks plan generation.",
  project: "ai-workspace",
  type: "architecture",
  source: "claude"
})

// Search before starting work
memory_search({
  query: "how does the artifact gate work",
  project: "ai-workspace",
  limit: 5
})
```
