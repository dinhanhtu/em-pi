---
name: ws-submodule-sync
description: Use when starting work on a ticket that touches submodules, or when you need to check/sync submodule branches. Surfaces which submodules need source changes, pulls latest from the upstream integration branch (develop/dev/main), and creates a feature branch per submodule based on the ticket ID.
license: MIT
compatibility: opencode
metadata:
  audience: agents
  workflow: submodules
---

# Submodule Sync — Pre-Implementation Branch Setup

When a project has submodules, each submodule that needs code changes must be on its own feature branch derived from the latest upstream integration branch. This skill automates the audit, pull, and branch-creation steps before implementation begins.

## When to run

- Before implementing any ticket that touches a submodule's source files
- When you notice a submodule is on the wrong branch or detached HEAD
- To get a status overview of all submodules in the repo

## Usage

```
/ws-submodule-sync [ticket-id]
```

`ticket-id` is the branch name suffix (e.g. `AIW-123`, `feature/my-feature`). If omitted, you will be prompted.

---

## Step-by-step procedure

### 0. Resolve ticket ID

If `ticket-id` was not supplied, ask:

> What is the ticket / branch ID for this work? (e.g. `AIW-123`)

### 1. List all submodules and their current state

```bash
git submodule status
```

Report each submodule's:
- Path
- Current commit SHA (short)
- Current branch (`git -C <path> branch --show-current` — empty means detached HEAD)
- Whether it has uncommitted changes (`git -C <path> status --short`)

Present as a table:

| Submodule | Branch | Dirty? | Action needed |
|-----------|--------|--------|---------------|
| ai-w-releases | v2.x (detached) | No | Sync + branch |
| … | … | … | … |

### 2. Identify submodules that need source changes

For each submodule, determine if the current ticket requires changes inside it:
- Check if any planned file modifications fall under the submodule path
- If yes → mark as **needs branch**
- If no → mark as **read-only / skip**

> If it is unclear which submodules need changes, ask the user before proceeding.

### 3. Pull latest on ALL submodules (mandatory regardless of scope)

For **every** submodule — even ones that won't be modified — pull the integration branch so the entire repo starts from a clean baseline:

```bash
cd <submodule-path>

# Abort if dirty
git status --short   # must be empty; if not → BLOCKED

INTEGRATION=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)
git fetch origin
git checkout $INTEGRATION
git pull origin $INTEGRATION
```

Report each update before moving on to branch creation.

### 4. For each submodule that needs a branch

Run this sequence inside the submodule directory:

```bash
# Step into submodule
cd <submodule-path>

# Fetch latest from origin
git fetch origin

# Determine integration branch (prefer develop > dev > main > master)
INTEGRATION=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)

# Check out integration branch and pull
git checkout $INTEGRATION
git pull origin $INTEGRATION

# Create feature branch named after ticket
BRANCH="feature/<ticket-id>"
git checkout -b $BRANCH

# Report result
echo "Submodule <name>: created branch $BRANCH from $INTEGRATION @ $(git rev-parse --short HEAD)"
```

If the feature branch already exists in the submodule, check it out instead and warn:

> Branch `feature/<ticket-id>` already exists in `<submodule>`. Checked out existing branch — verify it is up-to-date with `$INTEGRATION`.

### 5. Verify final state

After processing all submodules, run:

```bash
git submodule status
```

And show the updated table. Every submodule that needed a branch should now show `feature/<ticket-id>` as its current branch.

### 6. Notify the user

Print a summary:

```
Submodule sync complete for ticket: <ticket-id>

  ✓ <submodule-1>  →  feature/<ticket-id>  (from develop @ abc1234)
  ✓ <submodule-2>  →  feature/<ticket-id>  (from main @ def5678)
  — <submodule-3>  →  skipped (no changes needed)

You can now implement changes inside each submodule on its feature branch.
After implementation, commit the submodule pointer in the parent repo:
  git add <submodule-1> <submodule-2>
  git commit -m "chore(submodules): bump to feature/<ticket-id>"
```

---

## Dirty submodule guard

If a submodule has uncommitted changes at step 3, **do not pull or branch**. Instead warn:

> `<submodule>` has uncommitted changes. Stash or commit them first, then re-run `/ws-submodule-sync`.

---

## Integration with worktree workflow

When used alongside `/ws-worktree-workflow`, run this skill **after** creating the worktree but **before** `sdd-implement`:

1. `worktree_create({ slug: "<slug>" })`
2. `/ws-submodule-sync <ticket-id>`  ← this skill
3. `/sdd-implement <slug>`

The submodule feature branches are created inside the checked-out worktree path, keeping the main working tree clean.

---

## Key commands reference

```bash
# Full status of all submodules (shows +/- drift from recorded SHA)
git submodule status

# Initialize & clone missing submodules
git submodule update --init --recursive

# Pull latest for ALL submodules (no branch creation)
git submodule foreach git pull

# Check branch inside a single submodule
git -C <path> branch --show-current

# View remote branches available in a submodule
git -C <path> branch -r
```

## Common errors

| Error | Cause | Fix |
|-------|-------|-----|
| `fatal: not a git repository` inside submodule | Submodule not initialized | `git submodule update --init <path>` |
| Detached HEAD after worktree checkout | Worktrees check out commits, not branches | Run this skill after worktree creation to re-attach |
| `Branch already exists` | Prior partial run | Checkout existing branch and verify it is current |
| Dirty working tree blocks pull | Uncommitted changes in submodule | Stash/commit changes first |
| Wrong integration branch chosen | Repo uses non-standard branch names | Override `$INTEGRATION` manually |
