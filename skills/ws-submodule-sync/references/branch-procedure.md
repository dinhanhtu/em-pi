# Branch Procedure Reference

## §1 — Step 4: Per-submodule fetch → integration-branch → feature-branch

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

---

## §2 — Step 6: Summary format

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
