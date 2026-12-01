---
name: ws-lint
description: Run format check and lint for detected languages in the workspace
tags: [workspace, lint, format, quality]
---

Run formatting and lint checks for every language in the project with `em lint`.

## Run

```bash
em lint              # first 12 lines of output per failing step
em lint --verbose    # full tool output
```

Output starts with exactly one of `[PASS]` or `[FAIL]` and exits 1 on `[FAIL]`. It is then grouped by
language, each with its `fmt` and `lint` result:

```
### Rust [FAIL]
- fmt: OK  (cargo fmt --all -- --check)
- lint: FAIL  (cargo clippy --all -- -D warnings)
    <first lines of tool output>
```

## What it runs

| Manifest | Format check | Lint |
|---|---|---|
| `Cargo.toml` | `cargo fmt --all -- --check` | `cargo clippy --all -- -D warnings` (`--no-default-features` on macOS) |
| `package.json` | `npm run format:check` if that script exists, else `npx prettier --check .` | `npm run lint` if it exists, else `npx eslint .` |
| `pyproject.toml` / `setup.py` | `ruff format --check .` (else `black --check .`) | `ruff check .` (else `flake8 .`) |
| `go.mod` | `gofmt -l .` (any output = fail) | `golangci-lint run` |
| `flake.nix` / `*.nix` | `nixfmt --check .` (else `alejandra --check .`) | `statix check .` |
| `deno.json` | `deno fmt --check` | `deno lint` |

Every detected language runs, format before lint, and a failure never stops later steps. A tool that
is not installed prints `[SKIPPED] — tool not found: <tool>`; it does not fail the run.

## Rules

- Do not auto-fix: show what the tool reports and ask before running a formatter that rewrites files.
- For a failure, quote the file:line and message from the output rather than paraphrasing.

## Capture Learning (friction only)

Follow `.em-sdd/capture-learning.md` (friction-only variant) with `skill: "ws-lint"`.
