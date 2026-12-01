# Phase 3 Command Reference

## §1 — `em bugs fix` (Phase 3 step 5)

```bash
em bugs fix BUG-AIW-NNN --fix-commit HEAD --guard-file <test file> --guard-name <test name> \
  --cmd "<runner that prints test names>"
```

`em bugs fix` re-runs `--cmd` in two throwaway git worktrees: it must fail with the fix reverted (guard file kept)
and pass at the fix commit while printing the guard name. Only then is a `fix` line appended to the ledger; your working
tree is never touched. Options: `--base <rev>` when the fix commit is a merge or the fix spans several commits,
`--keep <path>` for support files that must not be reverted, `--timeout <s>` (default 600).

Use a runner that prints passing test names, e.g. `cargo test <name> -- --nocapture` or `pytest -v`. For Rust, prefix
`CARGO_TARGET_DIR=$PWD/target` in `--cmd` to reuse compiled dependencies (workspace crates still rebuild).

The worktrees contain tracked files only: gitignored build inputs (e.g. sqlx `.sqlx` offline caches, `.env`) are absent,
so copy them in at the start of `--cmd` (`cp -r $ROOT/rust-core/.sqlx rust-core/; ...`) or the build fails and the guard
is reported as failing for the wrong reason.

**A non-zero exit blocks marking the task done.** Fix the guard and re-run. If no automated guard is feasible, record
the decision instead: `em bugs waive BUG-AIW-NNN --reason "<why>" --owner "<who>"`.

## §2 — `em record-learning` (Capture Learning)

After the fix is applied, run:
```bash
bash em record-learning --skill sdd-fix --slug {slug} --outcome success --signal gotcha --content "Root cause: [one sentence]. Fix: [one sentence]. Non-obvious because: [why]" --context "file paths and error messages involved" --agent claude
```

Use `--signal friction` if the bug was caused by a recurring anti-pattern worth avoiding.
Use `--outcome friction` if multiple diagnostic attempts were needed before finding root cause.
