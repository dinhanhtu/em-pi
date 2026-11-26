---
name: ws-submodule-sync
description: Use when starting work on a ticket that touches submodules, or when you need to check/sync submodule branches. Surfaces which submodules need source changes, pulls latest from the upstream integration branch (develop/dev/main), and creates a feature branch per submodule based on the ticket ID.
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

`ticket-id` is the branch name suffix (e.g. `EM-123`, `feature/my-feature`). If omitted, you will be prompted.

## Step-by-step procedure

### 0. Resolve ticket ID

If `ticket-id` was not supplied, ask:

> What is the ticket / branch ID for this work? (e.g. `EM-123`)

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

Read `references/branch-procedure.md` §1 for the full fetch → integration-branch → feature-branch bash sequence, and the already-exists warning.

### 5. Verify final state

After processing all submodules, run:

```bash
git submodule status
```

And show the updated table. Every submodule that needed a branch should now show `feature/<ticket-id>` as its current branch.

### 6. Notify the user

Read `references/branch-procedure.md` §2 for the exact summary format (✓/— lines, submodule-pointer commit instruction).

## Dirty submodule guard

If a submodule has uncommitted changes at step 3, **do not pull or branch**. Instead warn:

> `<submodule>` has uncommitted changes. Stash or commit them first, then re-run `/ws-submodule-sync`.

## Integration with worktree workflow

Read `submodule-reference.md` for the worktree integration sequence, key git commands reference, and common errors table.
