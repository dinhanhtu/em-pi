---
name: ws-submodule-sync
description: Use when starting work on a ticket that touches submodules, or when you need to check/sync submodule branches. Surfaces which submodules need source changes, pulls latest from the upstream integration branch (develop/dev/main), and creates a feature branch per submodule based on the ticket ID.
---

# Submodule Sync — Pre-Implementation Branch Setup

When a project has submodules, each submodule that needs code changes must be on its own feature
branch cut from the latest upstream integration branch. `em submodule-sync` does the git work.

## When to run

- Before implementing any ticket that touches a submodule's source files
- When a submodule is on the wrong branch or detached HEAD
- To get a status overview of all submodules

## Usage

```bash
em submodule-sync                                   # table: path, commit, branch, dirty
em submodule-sync EM-123 --needs libs/a --needs libs/b            # dry run: print the plan
em submodule-sync EM-123 --needs libs/a --needs libs/b --apply    # do it
```

The base branch is `origin/production` when the submodule has one, else `develop`, `dev`, `main`, `master`. `TICKET` is the branch suffix (`EM-123` → `feature/EM-123`; a value starting with `feature/` is used as is).

## Procedure

1. **Status** — run `em submodule-sync` with no arguments and show the table.
2. **Decide which submodules need source changes** — this is the one judgment step. A submodule needs a
   branch if a planned file change falls under its path. If it is unclear, ask the user before
   continuing. If no ticket ID was given, ask: "What is the ticket / branch ID for this work?"
3. **Dry run** — `em submodule-sync <ticket> --needs <path>...` prints, per submodule, what it would do.
4. **Apply** — rerun with `--apply`. For **every** submodule, including read-only ones, it fetches and
   pulls its base branch with `--ff-only`. For each
   `--needs` submodule it then creates `feature/<ticket>`, or checks the existing one out and warns.
5. **Report** the command's summary: `✓` branched, `-` pulled only, `✗` blocked, and the follow-up
   command to commit the submodule pointer(s) in the parent repo.

Exit code is 1 if any submodule was blocked or failed.

## Guards

- A submodule with uncommitted changes is **never** pulled or branched; it is reported `BLOCKED`. Untracked `.em-sdd/`, `.mcp.json`, `AGENTS.md`, `AGENTS.project.md` and `docs/` are not counted. Tell the
  user to stash or commit, then re-run.
- A submodule that is not initialized is reported with `git submodule update --init <path>`.
- `--needs` naming a path that is not a submodule is an error before anything runs.
- A submodule with none of `origin/production|develop|dev|main|master` is reported, not guessed.

## Integration with worktree workflow

Read `submodule-reference.md` for the worktree integration sequence, key git commands and common errors.
