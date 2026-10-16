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
| `*.sql`, `*.prisma`, anything under `migrations/` | the tables it creates/alters/drops/references, then every source and test file that mentions one of them, routed as if it had changed (rows above). No table found: full suite. Table nobody mentions (new table): nothing, with a note |
| A file named by a feature's `specs/<slug>/tasks.md` (backticked path or directory) | that feature's e2e directory (tier `e2e`; `feature_dir`, default `specs/<slug>/e2e`, or `<testDir>/<slug>` when the root has a `playwright.config.*`), in addition to the rows above. Only features that already have that directory (from `sdd-e2e`) take part |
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
  "map":    [{"glob": "rust-core/src/assets/templates/*", "run": "cargo test -p rust-core --lib"},
             {"name": "billing screens", "glob": ["web/billing/*", "api/billing/*"], "run": "npx playwright test e2e/billing", "tier": "e2e"}],
  "feature_dir": "e2e/{slug}",                 // optional; default follows playwright.config testDir
  "feature_run": "npx playwright test {dir}",  // optional; default is this when playwright.config.* exists, else pytest
  "baseline_copy": [".sqlx", "rust-core/.sqlx"]
}
```

A `map` rule takes `glob` (string or list), `run`, optional `tier` (default `unit`; use `integration`,
`regression`, `e2e`) and `name`. It beats the adapters, so a rule on `*/migrations/*` replaces the table lookup.
`feature_dir` and `feature_run` locate and run a feature's e2e suite (`{slug}`, `{dir}` are substituted). With a `playwright.config.*` at the repo root they default to `<testDir>/{slug}` and `npx playwright test {dir}`; otherwise to `specs/{slug}/e2e` and pytest. A Playwright config in a subfolder (monorepo) needs both set explicitly.
This is how features, screens, services and DB areas map to the heavy suites: list their paths in `map` rules.

`ignore` beats adapters (use it for synced copies that contain their own tests). `map` runs the
listed command instead of any adapter. `full` forces the whole suite. `baseline_copy` lists
gitignored build inputs (e.g. sqlx offline caches) to copy into the `--compare-base` checkout; if
a clean checkout of the repo does not compile, the baseline cannot name its failures and nothing is excused.

## Tiers: what runs where

A plan step has a tier. Adapter-selected cargo/python/jest tests are `unit`. `e2e` steps are always planned
but run only with `--tier e2e` or `--tier all`, because they need a running app (set `BASE_URL`, or wrap
`feature_run` with `with_server.py`). Suggested cadence for a large suite:

| Where | Command | Cost |
|---|---|---|
| pre-commit / pre-push | `run --tier unit` | seconds to minutes: only the diff's tests |
| pull request | `run --base origin/$BASE --tier unit,integration,regression` | diff-scoped |
| merge to main | `run --base <previous main> --tier all` | diff-scoped, includes affected e2e |
| nightly / release tag | `run --full` | the whole suite, the only place a multi-week suite should run |

Selection is the gate, so keep `full` globs honest (lockfiles, CI, proto) and never turn exit code 2 into a skip.

## Git hook

`$TI hook install [--hook pre-push|pre-commit] [--tier unit]` appends a marked block to the hook (existing
hook content stays; running it again replaces only its own block; `hook uninstall` removes it). pre-push
diffs against `@{upstream}`, else `origin/main`/`origin/master`; pre-commit against `HEAD`. Failing tests
block (exit 1); a planner failure only warns, because CI is the gate. `SKIP_TEST_IMPACT=1` bypasses it once.
Hooks are local to each clone and are not versioned.

If `git config core.hooksPath` points at a shared or read-only directory (a Nix store, a dotfiles repo),
`hook install` fails with that path in the message and git never runs the repo's own `.git/hooks`. Set
`git config core.hooksPath .git/hooks` in the repo first.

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
