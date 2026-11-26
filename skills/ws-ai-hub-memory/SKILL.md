---
name: ws-ai-hub-memory
description: Use when you need to save, search, or recall cross-agent project facts in this workspace. Covers when to call memory_add vs memory_search vs memory_recent, correct project slug derivation, source/type conventions, and trust-but-verify rules for stale memories. Use ONLY for the ai-hub MCP shared memory tools (not local ~/.claude memory).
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

One of: decision, gotcha, preference, bug-fix, architecture (architectural choice / non-obvious footgun / project-scoped user preference / root cause + fix / module boundary or data-flow). Table: `references/conventions.md` §1.

## When to call `memory_add`

Call it when you learn something that:
- A future session would need to re-discover without the call
- Is NOT derivable from `git log`, the code, or CLAUDE.md
- Is project-specific (cross-project preferences → local memory)

Skip: one-off task context, anything the user asked to forget, things already in CLAUDE.md/GEMINI.md. Worked good/skip examples: `references/conventions.md` §2.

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

Calls: `memory_add({content, project: "em", type, source: "claude"})`, `memory_search({query, project: "em", limit: 5})`. Full example: `references/conventions.md` §3.
