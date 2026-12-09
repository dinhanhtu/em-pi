## §2 — Memory write formats

### Local auto-memory file format

Each finding is a new file (or updated file if slug exists) in the memory dir:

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

### MEMORY.md pointer line format

```
- [Title](filename.md) — one-line hook (under 150 chars)
```

Keep MEMORY.md under 200 lines total. If it's getting long, consolidate stale entries.

### AI-hub shared memory call format

```
memory_add({
  content: "<finding — lead with the fact, include why it matters>",
  project: "<basename of git root>",
  type: "<gotcha|decision|preference|bug-fix|architecture>",
  source: "claude"
})
```
