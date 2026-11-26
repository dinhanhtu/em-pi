# Phase 0: Submodule Gate

**Run this before authoring any artifacts.** Every submodule must be current before any work begins.

For every submodule in the repo:

```bash
git submodule status
```

Then for each submodule:

```bash
cd <submodule-path>

# Abort if dirty — uncommitted changes must be resolved first
git status --short   # must be empty; if not → BLOCKED

# Determine integration branch (prefer develop > dev > main > master)
INTEGRATION=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)

git fetch origin
git checkout $INTEGRATION
git pull origin $INTEGRATION

# Create feature branch for this refactor
git checkout -b feature/<slug>
```

**BLOCKED** if any submodule has uncommitted changes — do not pull or continue. Instruct the user to stash or commit changes in `<submodule-path>` first, then re-run.

If `feature/<slug>` already exists, check it out and warn that it may need rebasing onto the just-pulled integration branch.

Report after setup:

```
Submodules updated:
  ✓ <submodule-1>  →  <integration-branch> @ <short-sha> → feature/<slug>
  ✓ <submodule-2>  →  <integration-branch> @ <short-sha> → feature/<slug>
```
