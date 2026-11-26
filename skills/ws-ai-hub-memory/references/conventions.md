## §1 — type values

| type | When to use |
|------|-------------|
| `decision` | Architectural or design choice made in this session |
| `gotcha` | Non-obvious constraint, footgun, or env-specific quirk |
| `preference` | User preference scoped to this project |
| `bug-fix` | Root cause + fix for a non-obvious bug |
| `architecture` | System/module boundary or data-flow fact |

## §2 — Good examples / Skip list

**Good examples:**
- "LiteLLM gateway binds 127.0.0.1:4000; dashboard talks to it via that address"
- "lifecycle.db lives at .em-sdd/data/lifecycle.db, not project root"
- "Worktree branches must carry specs before isolation — the gate blocks empty phases"

**Skip it for:**
- One-off task context that won't matter next session
- Anything the user explicitly asked to forget
- Things already in CLAUDE.md or GEMINI.md

## §3 — Example block

```
// Save a decision
memory_add({
  content: "The sdd-validate.js gate checks for non-empty phase outputs. An empty spec.md blocks plan generation.",
  project: "em",
  type: "architecture",
  source: "claude"
})

// Search before starting work
memory_search({
  query: "how does the artifact gate work",
  project: "em",
  limit: 5
})
```
