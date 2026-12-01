## §1 — Key modules

| File | Purpose |
|------|---------|
| `rust-cli/src/commands/worktree.rs` | `em worktree create / list / delete / overlap` |
| `em validate <slug> <phase>` | Artifact gate CLI (blocks empty/stub phases) |
| `rust-server/src/api/worktrees.rs` | Worktree endpoint handlers |
| `rust-core/src/worktree.rs` | Worktree manager (create, list, remove, overlap, specs-committed check) + unit tests |

## §2 — Useful commands

```bash
em worktree list                 # active worktrees; [STALE] = directory missing
em worktree create <slug>        # .worktrees/<slug> on branch feature/<slug>
em worktree overlap              # files touched by more than one feature branch; exit 1 on overlap
em worktree overlap --json
em worktree delete <slug>        # removes the directory and DB row, keeps the branch

git worktree list --porcelain    # git's own view
```

## §3 — Common errors

| Error | Cause | Fix |
|-------|-------|-----|
| 409 Conflict | Feature already has an active worktree | Remove existing worktree first |
| Branch already exists | Prior failed isolation | `git branch -D feature/<slug>` then retry |
| `specs/<slug>/ has uncommitted changes` | Specs untracked, edited or ignored | `git add specs/<slug> && git commit`, then retry |
| Overlap warning | Two features touch the same file | Serialise those features or resolve conflict plan |
