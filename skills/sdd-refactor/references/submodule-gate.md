# Phase 0: Submodule Gate

**Run this before authoring any artifacts.** Every submodule must be current before any work begins. `em submodule-sync` does the git work.

List submodules and see which are dirty:

```bash
em submodule-sync
```

From the refactor scope, decide which submodules will have source changes, preview, then apply:

```bash
em submodule-sync <slug> --needs <submodule-path> [--needs <other-path>]          # dry run
em submodule-sync <slug> --needs <submodule-path> [--needs <other-path>] --apply
```

Every submodule is fetched and fast-forwarded to its base branch (`origin/production` if present, else `develop`, `dev`, `main`, `master`); each `--needs` submodule also gets `feature/<slug>`, or has the existing branch checked out with a warning that it may need rebasing.

**BLOCKED** if any submodule has uncommitted changes (untracked `.em-sdd/`, `.mcp.json`, `AGENTS.md`, `AGENTS.project.md` and `docs/` do not count): nothing is pulled in it, the command exits 1. Instruct the user to stash or commit changes in `<submodule-path>`, then re-run.

Report the command's summary:

```
Submodules updated:
  ✓ <submodule-1>  →  <base-branch> @ <short-sha> → feature/<slug>
  - <submodule-2>  →  <base-branch> @ <short-sha>   (pulled only)
```
