# Submodule Reference

## Integration with worktree workflow

When used alongside `/ws-worktree-workflow`, run this skill **after** creating the worktree but **before** `sdd-implement`:

1. `worktree_create({ slug: "<slug>" })`
2. `/ws-submodule-sync <ticket-id>`  ← this skill
3. `/sdd-implement <slug>`

The submodule feature branches are created inside the checked-out worktree path, keeping the main working tree clean.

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
