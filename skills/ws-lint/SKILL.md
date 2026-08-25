---
name: ws-lint
description: Run format check and lint for detected languages in the workspace
tags: [workspace, lint, format, quality]
---

Run formatting and lint checks, auto-detecting languages by manifest files.

## Instructions

1. Detect languages by checking for manifest files in the project root:

| File | Language | Format check | Lint |
|------|----------|-------------|------|
| `Cargo.toml` | Rust | `cargo fmt --all -- --check` | `cargo clippy --all -- -D warnings` |
| `package.json` | JS/TS | `npx prettier --check .` or `npm run format:check` | `npx eslint .` or `npm run lint` |
| `pyproject.toml` / `setup.py` | Python | `ruff format --check .` | `ruff check .` |
| `go.mod` | Go | `gofmt -l .` (non-empty = fail) | `golangci-lint run` |
| `flake.nix` / `*.nix` | Nix | `nixfmt --check .` or `alejandra --check .` | `statix check .` |
| `deno.json` | Deno | `deno fmt --check` | `deno lint` |

2. For JS/TS: prefer scripts from `package.json` (`format:check`, `lint`) if they exist; fall back to direct tool invocation.
3. For Python: prefer `ruff` if available; fall back to `black --check .` + `flake8`.
4. For Nix: prefer `nixfmt` if available; fall back to `alejandra`.
5. Run all detected languages — don't stop at the first.

## Output Format

Start your response with exactly one of:
- `[PASS]` — All checks passed
- `[FAIL]` — Formatting or lint issues found

Group results by language:

```
### Rust [PASS/FAIL]
- fmt: OK
- clippy: 2 warnings (file:line — message)

### Python [PASS/FAIL]
- format: 3 files need reformatting
- lint: OK
```

## Rules

- Always run format first (cheaper, faster feedback)
- If format fails, still run lint to surface all issues in one pass
- On macOS or when ort feature is unavailable, use `--no-default-features` for Rust clippy
- Do not auto-fix without user confirmation — show what would change and ask
- Skip a language's lint tool if not installed (note it as `[SKIPPED] — tool not found`)

## Capture Learning (friction only)

If this run revealed a **recurring pattern** (same error type across multiple runs or a non-obvious fix):

Call `record_learning`:

```
record_learning({
  skill: "ws-lint",
  outcome: "friction",
  signal_type: "gotcha",
  content: "Pattern: [what triggers the error] → [how to fix/avoid]",
  context: "error message and file patterns",
  agent: "claude"
})
```

Do NOT record on clean passes — only on friction that future runs should learn from.
