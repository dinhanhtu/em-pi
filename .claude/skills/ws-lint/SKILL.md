---
name: ws-lint
description: Run format check and lint for detected languages in the workspace
---

Run formatting and lint checks, auto-detecting languages by manifest files.

## Instructions

Detect languages by manifest files:

| File | Language | Format check | Lint |
|------|----------|-------------|------|
| `Cargo.toml` | Rust | `cargo fmt --all -- --check` | `cargo clippy --all -- -D warnings` |
| `package.json` | JS/TS | `npm run format:check` or `npx prettier --check .` | `npm run lint` or `npx eslint .` |
| `pyproject.toml` / `setup.py` | Python | `ruff format --check .` | `ruff check .` |
| `go.mod` | Go | `gofmt -l .` | `golangci-lint run` |
| `deno.json` | Deno | `deno fmt --check` | `deno lint` |

Run all detected languages — don't stop at the first.

## Output

Start with `[PASS]` or `[FAIL]`, grouped by language:

```
### Rust [PASS]
- fmt: OK
- clippy: OK

### TypeScript [FAIL]
- fmt: 2 files need reformatting (src/foo.ts, src/bar.ts)
- lint: 1 error — src/foo.ts:42 — 'x' is never used
```

## Rules

- Run format first, then lint (format is cheaper)
- If format fails, still run lint — show all issues in one pass
- Do not auto-fix without user confirmation — show what would change and ask
- Skip a language's lint tool if not installed (note as `[SKIPPED] — tool not found`)
