---
name: test-impact
description: "Select and run only the tests a change can affect instead of the full suite: maps the git diff to owning packages, reverse dependents and tests referencing the changed symbols (cargo, python, jest/vitest); escalates to the full suite for manifests, lockfiles, proto and unsupported languages. Trigger: run affected tests, which tests does this change affect, test impact, run only impacted tests, did my change break dependents."
tags: [testing, impact-analysis, regression, ci, cargo, pytest, jest]
---

# test-impact

One shared planner so no skill hand-writes `cargo test -p <crate>` (which misses reverse
dependents: a `rust-core` change breaks `rust-server` tests that `-p rust-core` never runs).

```bash
TI="python3 $SKILL_DIR/scripts/impact.py"   # SKILL_DIR: .claude/skills/test-impact, else ~/.claude/skills/test-impact
$TI plan                       # what would run and why (working tree + index + untracked vs HEAD)
$TI run                        # run it; exit 1 if a test command fails, 2 if the planner itself fails
$TI plan --base origin/main    # everything on this branch
$TI plan --files a.rs b.py     # exactly these paths (e.g. the files a task will touch)
$TI run --full                 # skip selection
$TI plan --json                # machine-readable
$TI run --tier unit,integration   # keep only these tiers (default: every tier except e2e; `--tier all` includes e2e)
$TI hook install               # run affected tests before every push (see "Git hook")
$TI run --only cargo --cargo-args=--no-default-features   # CI-style: keep only cargo commands, add flags (note the `=`)
$TI run --compare-base         # re-run failing commands on a clean checkout of --base (or --compare-base REF); only NEW failures fail the run
```

Run from inside the repo (or `--root`). Python stdlib only; needs `git`, and `cargo` for Rust.

## How a change becomes a test list

**Full suite required** (the plan prints `FULL SUITE REQUIRED` and the full commands): root
`Cargo.toml`, `Cargo.lock`, `.github/workflows/*`, `*.proto`, JS without jest/vitest, or code in
a language with no adapter (Go, Java, ...). If it lists no command, run the project's own.

Read `references/details.md` §1 for the changed-file → selected-tests table (Rust src/tests/Cargo, Python, JS/TS, sql/prisma/migrations, feature e2e dirs, docs → nothing, no rule → `unmapped`) and how symbols are derived from the diff.

## Per-repo config: `.em-sdd/test-impact.json`

Undeclared dependencies (config, SQL, fixtures, generated files) land in `unmapped`. Read `references/details.md` §2 for the full `.em-sdd/test-impact.json` schema: `ignore`, `full`, `map` (glob, run, tier, name), `feature_dir`, `feature_run`, `baseline_copy`.

## Tiers: what runs where

Adapter-selected tests are tier `unit`; `e2e` steps are planned but run only with `--tier e2e|all` (they need a running app — set `BASE_URL`). Never turn exit code 2 into a skip.

Cadence table: `references/details.md` §3.

## Git hook

`$TI hook install [--hook pre-push|pre-commit] [--tier unit]`; failing tests block, planner failure only warns; `SKIP_TEST_IMPACT=1` bypasses once. Details (hook content handling, upstream diff base, `core.hooksPath` fix): `references/details.md` §3.

## Rules for agents

- Report scope exactly: "affected tests: 9 of 80 known targets passed", never "all tests pass".
- Run `plan` before `run`; if it says `unmapped` for a file that changes behavior, add a `map` rule
  or run the relevant tests by hand.
- Before declaring a feature done or opening a PR: `run --base <main branch>`. CI is the gate:
  pull requests run `run --base origin/<base> --only cargo` (`.github/workflows/ci.yml`); tags and
  manual runs run the full suite, and exit code 2 falls back to the full suite, never to a skip.
- A failure can be pre-existing. Use `run --compare-base` (replaces the manual baseline): it re-runs each
  failing command in a temporary worktree of the base ref and reports `NEW failures` separately from
  pre-existing ones. A failure whose test names cannot be read (compile error, base does not build) is
  never excused. The worktree reuses `target/`, so the first run recompiles the workspace crates once.
- Never install packages. A missing runner (`npx`, `cargo`) is reported as a failing step.

## Limits

- Selection is by text reference, not by call graph. It misses reflection, macros that generate
  names, dynamic dispatch through names that never appear in the test, and runtime config.
  `gitnexus-impact-analysis` gives symbol-level callers when a change is risky enough to check.
- Over-selects on common identifiers; that is the safe direction.
- E2E (`sdd-e2e`, Playwright) is never auto-selected; run it per feature slug.
- Package-level only for JS (delegates to jest/vitest). No Go or Java adapter.
- Rust test binaries are selected per target, so a `#[cfg(test)]` module in a dependent's `src/`
  runs as a whole (`--lib` / `--bin`), not per test.
