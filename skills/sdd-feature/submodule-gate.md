### Step 0b — SUBMODULE GATE

**Run this before authoring any artifact (all lanes, including XS/S).** Every submodule must be current before any work begins.

#### Part A — Pull latest on ALL submodules (mandatory, no exceptions)

For every submodule in the repo:

```bash
git submodule status
```

Then for each submodule:

```bash
cd <submodule-path>

# Abort if dirty — uncommitted changes must be resolved first
# Exclude workspace metadata: .em-sdd/, .mcp.json, AGENTS.md, docs/
DIRTY=$(git status --short | grep -vE '^\?\? (\.em-sdd/|\.mcp\.json|AGENTS\.md|AGENTS\.project\.md|docs/)')
if [ -n "$DIRTY" ]; then
  echo "BLOCKED: uncommitted changes in $submodule-path"
  echo "$DIRTY"
  exit 1
fi

# Determine base branch:
# 1. Use production if it exists — feature branches must base off production, not integration
# 2. Fall back to integration branch (develop > dev > main > master)
BASE=$(git branch -r | grep -E 'origin/production$' | head -1 | sed 's|origin/||' | xargs)
if [ -z "$BASE" ]; then
  BASE=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)
fi

git fetch origin
git checkout $BASE
git pull origin $BASE
```

**BLOCKED** if any submodule has uncommitted changes — do not pull or continue. Instruct the user to stash or commit changes in `<submodule-path>` first, then re-run.

Report after Part A:

```
Submodules updated:
  ✓ <submodule-1>  →  <base-branch> @ <short-sha>   # production if exists, else develop/main
  ✓ <submodule-2>  →  <base-branch> @ <short-sha>
```

#### Part B — Create feature branch in affected submodules (M/L only)

Skip for XS/S — no feature branch needed.

For M/L: based on the triage scope, determine which submodules will need source changes, then:

```bash
cd <submodule-path>
git checkout -b feature/<slug>
```

If `feature/<slug>` already exists, check it out and warn that it may need rebasing onto the just-pulled integration branch.

Invoke `/ws-submodule-sync <slug>` to run both parts in one step if preferred.

**BLOCKED** if a feature branch cannot be created. Fix and re-run before proceeding to Step 1.
