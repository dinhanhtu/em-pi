---
name: ws-worktree-workflow
description: Use when implementing two or more features in parallel, isolating a feature to its own branch, creating or removing a git worktree, or checking for file overlap between features. Covers the full Isolate → Implement → Merge flow for this workspace. Use ONLY for em parallel feature work via git worktrees.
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

**Via CLI (preferred):** `bash em worktree create <slug>` — creates branch `em-wt-<slug>` and `.worktrees/<slug>/`.
**Via Task Board UI:** Select feature → click **Isolate** button.

### 3. Implement

```bash
/sdd-implement <slug>
```

Server auto-routes to the correct worktree. Or run the War Room for parallel execution.

### 4. Check overlap

Task Board worktrees panel shows a pre-flight warning on shared files, or run `bash em worktree list`.
Overlap detector: `core/worktree.js → detectOverlap()`.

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

Worktree manager: `core/worktree.js` (create/list/remove/detectOverlap), `rust-core/src/worktree.rs`; API handlers `rust-server/src/api/worktrees.rs`; gate CLI `em validate <slug> <phase>`. Table: `references/reference.md` §1.

## Useful commands

`bash em worktree list` (preferred) or `git worktree list --porcelain`. Details: `references/reference.md` §2.

## Common errors

409 Conflict → remove the existing worktree; Branch already exists → `git branch -D em-wt-<slug>` and retry; Specs not found → commit `specs/<slug>/` first; Overlap warning → serialise the features. Full table: `references/reference.md` §3.
