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

**Via CLI (preferred):** `em worktree create <slug>` — creates branch `feature/<slug>` and `.worktrees/<slug>/`.
It refuses when `specs/<slug>/` has uncommitted changes (the branch would not carry them); commit first.
With no `specs/<slug>/` directory it prints a note and proceeds. Re-running on an existing worktree is a no-op.
**Via Task Board UI:** Select feature → click **Isolate** button.

### 3. Implement

```bash
/sdd-implement <slug>
```

Server auto-routes to the correct worktree. Or run the War Room for parallel execution.

### 4. Check overlap

`em worktree overlap` diffs every worktree's branch against `main` and lists files touched by more than one feature
(`--json` for scripts). Exit 1 when any overlap exists, so serialise those features or plan the conflict resolution.
The Task Board worktrees panel shows the same pre-flight warning.

### 5. Finish

```bash
# Merge the feature branch into main (or open a PR)
git checkout main
git merge feature/<slug>

# Remove the worktree (the branch is preserved)
em worktree delete <slug>
```

## Key modules

`rust-core/src/worktree.rs` (create/list/remove/overlap), `rust-server/src/api/worktrees.rs` (API handlers), gate CLI `em validate <slug> <phase>`. Table: `references/reference.md` §1.

## Useful commands

`em worktree list` (`[STALE]` marks a worktree whose directory is gone; `em worktree create <slug>` recreates it) or `git worktree list --porcelain`. Details: `references/reference.md` §2.

## Common errors

409 Conflict → remove the existing worktree; Branch already exists → `git branch -D feature/<slug>` and retry; `specs/<slug>/ has uncommitted changes` → commit `specs/<slug>/` first; Overlap warning → serialise the features. Full table: `references/reference.md` §3.
