## §1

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

## §2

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

## §3

| Where | Command | Cost |
|---|---|---|
| pre-commit / pre-push | `run --tier unit` | seconds to minutes: only the diff's tests |
| pull request | `run --base origin/$BASE --tier unit,integration,regression` | diff-scoped |
| merge to main | `run --base <previous main> --tier all` | diff-scoped, includes affected e2e |
| nightly / release tag | `run --full` | the whole suite, the only place a multi-week suite should run |

Selection is the gate, so keep `full` globs honest (lockfiles, CI, proto) and never turn exit code 2 into a skip.

`$TI hook install [--hook pre-push|pre-commit] [--tier unit]` appends a marked block to the hook (existing
hook content stays; running it again replaces only its own block; `hook uninstall` removes it). pre-push
diffs against `@{upstream}`, else `origin/main`/`origin/master`; pre-commit against `HEAD`. Failing tests
block (exit 1); a planner failure only warns, because CI is the gate. `SKIP_TEST_IMPACT=1` bypasses it once.
The hook calls the `em` binary that installed it (falling back to `em` on PATH; if neither exists it warns and
does not block). A hook block written by the former Python script is replaced by the next `hook install`.
Hooks are local to each clone and are not versioned.

If `git config core.hooksPath` points at a shared or read-only directory (a Nix store, a dotfiles repo),
`hook install` fails with that path in the message and git never runs the repo's own `.git/hooks`. Set
`git config core.hooksPath .git/hooks` in the repo first.
