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
$TI run --only cargo --cargo-args=--no-default-features   # CI-style: keep only cargo commands, add flags (note the `=`)
$TI run --compare-base         # re-run failing commands on a clean checkout of --base (or --compare-base REF); only NEW failures fail the run
```

Run from inside the repo (or `--root`). Python stdlib only; needs `git`, and `cargo` for Rust.

## How a change becomes a test list

| Changed file | Selected |
|---|---|
| `tests/x.rs` (a test target) | that target only |
| Rust `src/**.rs` | the package's unit tests, plus every test target (own and dependent packages') whose text mentions a changed symbol or module; dependents' unit tests only if their `src/` mentions it |
| Rust comment/blank-only edit | nothing |
| Rust edit with no identifiable symbol (e.g. only `use` lines) | whole package and its dependents (unnarrowed, safe) |
| `Cargo.toml`, `build.rs`, non-`.rs` file under `src/` (SQL, templates) | whole package and all reverse dependents |
| `tests/` helper or fixture | all tests of that package |
| Python `*.py` | tests named for the module or importing it, in the nearest ancestor that owns tests; none match: all tests in that scope |
| JS/TS | `vitest related` / `jest --findRelatedTests` in the nearest `package.json` |
| `*.md`, `docs/`, `specs/`, `*.db` | nothing |
| Anything else (no rule) | nothing, but listed as `unmapped` so it is never silently dropped |

Symbols come from the diff: definitions on changed lines plus the enclosing definition in the
hunk header (so a new struct field maps to its struct). Generic method names (`new`, `run`, ...)
are dropped when the enclosing type is known.

**Full suite required** (the plan prints `FULL SUITE REQUIRED` and the full commands): root
`Cargo.toml`, `Cargo.lock`, `.github/workflows/*`, `*.proto`, JS without jest/vitest, or code in
a language with no adapter (Go, Java, ...). If it lists no command, run the project's own.

## Per-repo config: `.em-sdd/test-impact.json`

Dependencies that are not in the code graph (config, SQL, fixtures, generated files) must be
declared, otherwise they land in `unmapped`. Globs are `fnmatch`: `*` also crosses `/`.

```json
{
  "ignore": [".gemini/*"],
  "full":   ["deploy/*"],
  "map":    [{"glob": "rust-core/src/assets/templates/*", "run": "cargo test -p rust-core --lib"}],
  "baseline_copy": [".sqlx", "rust-core/.sqlx"]
}
```

`ignore` beats adapters (use it for synced copies that contain their own tests). `map` runs the
listed command instead of any adapter. `full` forces the whole suite. `baseline_copy` lists
gitignored build inputs (e.g. sqlx offline caches) to copy into the `--compare-base` checkout; if
a clean checkout of the repo does not compile, the baseline cannot name its failures and nothing is excused.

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
