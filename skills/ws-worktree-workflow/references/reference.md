## §1 — Key modules

| File | Purpose |
|------|---------|
| `core/worktree.js` | Worktree manager: create, list, remove, detectOverlap |
| `em validate <slug> <phase>` | Artifact gate CLI (blocks empty/stub phases) |
| `rust-server/src/api/worktrees.rs` | Worktree endpoint handlers |
| `rust-core/src/worktree.rs` | Worktree manager + unit tests |

## §2 — Useful commands

```bash
# List active worktrees (CLI preferred):
bash em worktree list

# Or git directly:
git worktree list --porcelain
```

## §3 — Common errors

| Error | Cause | Fix |
|-------|-------|-----|
| 409 Conflict | Feature already has an active worktree | Remove existing worktree first |
| Branch already exists | Prior failed isolation | `git branch -D em-wt-<slug>` then retry |
| Specs not found | Specs not committed before isolation | Commit `specs/<slug>/` to the branch |
| Overlap warning | Two features touch the same file | Serialise those features or resolve conflict plan |
