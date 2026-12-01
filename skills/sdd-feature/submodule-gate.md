### Step 0b — SUBMODULE GATE

**Run this before authoring any artifact (all lanes, including XS/S).** Every submodule must be current before any work begins. `em submodule-sync` does the git work; the only judgment is which submodules need source changes.

#### Part A — Pull latest on ALL submodules (mandatory, no exceptions)

```bash
em submodule-sync                      # table: path, commit, branch, dirty
em submodule-sync <slug> --apply       # fetch + fast-forward every submodule's base branch
```

The base branch is `origin/production` if the submodule has one (feature branches must base off production, not integration), else `develop`, `dev`, `main`, `master`. A submodule with uncommitted changes is never touched and reported `BLOCKED` (untracked `.em-sdd/`, `.mcp.json`, `AGENTS.md`, `AGENTS.project.md` and `docs/` do not count). The command exits 1 on any blocked or failed submodule: instruct the user to stash or commit in `<submodule-path>`, then re-run. Do not continue.

Report the command's summary (`✓` branched, `-` pulled only, `✗` blocked).

#### Part B — Create feature branch in affected submodules (M/L only)

Skip for XS/S — no feature branch needed.

For M/L: from the triage scope, list the submodules that will need source changes, preview, then apply both parts in one run:

```bash
em submodule-sync <slug> --needs <submodule-path> [--needs <other-path>]          # dry run
em submodule-sync <slug> --needs <submodule-path> [--needs <other-path>] --apply
```

It creates `feature/<slug>` in each `--needs` submodule, or checks out the existing one and warns that it may need rebasing onto the just-pulled base. `/ws-submodule-sync <slug>` is the same procedure with the ticket-ID prompt.

**BLOCKED** if a feature branch cannot be created. Fix and re-run before proceeding to Step 1.
