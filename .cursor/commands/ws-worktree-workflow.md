---
name: ws-worktree-workflow
description: Use when implementing two or more features in parallel, isolating a feature to its own branch, creating or removing a git worktree, or checking for file overlap between features. Covers the full Isolate → Implement → Merge flow for this workspace. Use ONLY for ai-workspace parallel feature work via git worktrees.
license: MIT
compatibility: opencode
metadata:
  audience: agents
  workflow: worktrees
---

# Worktree Workflow — Parallel Feature Implementation

Git worktrees let you run two features simultaneously, each on its own branch
under `.worktrees/<slug>`, sharing one `.git` and one central `lifecycle.db`.

## Invariants

- Code is **isolated per worktree** (`.worktrees/<slug>/`)
- Task status, tokens, and time flow to the **one central `lifecycle.db`**
- `.worktrees/` is gitignored — never commit it
- The same feature cannot implement concurrently (409 guard in the server)
- A worktree branch **must carry committed specs** before isolation

## Step-by-step

### 1. Spec/plan/tasks on main

Run the SDD pipeline on the main branch first (see `sdd-workflow` skill):

```bash
just feature "<description>"
git add specs/<slug> && git commit -m "feat(<slug>): add spec/plan/tasks"
```

### 2. Isolate the feature

**Via MCP tool (preferred):**
```
worktree_create({ slug: "<slug>" })
```

**Via Task Board UI:** Select feature → click **Isolate** button.

> Fallback: the `worktree_create({ slug: "<slug>" })` MCP tool (shown above).

This calls `core/worktree.js → createWorktree(projectRoot, slug)` which:
- Creates branch `em-wt-<slug>`
- Creates `.worktrees/<slug>/` pointing to that branch
- Ensures `.worktrees/` is in `.gitignore`

### 3. Implement

```bash
/sdd-implement <slug>
```

The server auto-routes tool calls to the correct worktree path.

Or run the War Room for role-based parallel execution.

### 4. Check overlap

Before starting parallel features, check shared files:

```
# Task Board worktrees panel shows a pre-flight warning on shared files.
# Or query via MCP tool:
worktree_list({})
# Or via lifecycle_query:
lifecycle_query(mode="worktrees")
```

The overlap detector is in `core/worktree.js → detectOverlap()`.

### 5. Finish

```bash
# Merge the feature branch into main (or open a PR)
git checkout main
git merge em-wt-<slug>

# Remove the worktree (branch is preserved)
# Task Board → worktrees panel → Remove
# or:
git worktree remove .worktrees/<slug>
```

## Key modules

| File | Purpose |
|------|---------|
| `core/worktree.js` | Worktree manager: create, list, remove, detectOverlap |
| `em validate <slug> <phase>` | Artifact gate CLI (blocks empty/stub phases) |
| `rust-server/src/api/worktrees.rs` | Worktree endpoint handlers |
| `rust-core/src/worktree.rs` | Worktree manager + unit tests |

## Useful commands

```
# List active worktrees (preferred — MCP tool, no bash needed):
worktree_list({})

# Or use the lifecycle_query tool:
lifecycle_query(mode="worktrees")

# Or git directly:
git worktree list --porcelain
```

## Common errors

| Error | Cause | Fix |
|-------|-------|-----|
| 409 Conflict | Feature already has an active worktree | Remove existing worktree first |
| Branch already exists | Prior failed isolation | `git branch -D em-wt-<slug>` then retry |
| Specs not found | Specs not committed before isolation | Commit `specs/<slug>/` to the branch |
| Overlap warning | Two features touch the same file | Serialise those features or resolve conflict plan |
