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
language, each with its `fmt` and `lint` result — see `references/output-and-languages.md` §1 (output block example).

## What it runs

Every detected manifest triggers its own format-before-lint pair; a tool absent prints `[SKIPPED] — tool not found: <tool>` and does not fail the run — see `references/output-and-languages.md` §2 (per-language commands table).

## Rules

- Do not auto-fix: show what the tool reports and ask before running a formatter that rewrites files.
- For a failure, quote the file:line and message from the output rather than paraphrasing.

## Capture Learning (friction only)

Follow `.em-sdd/capture-learning.md` (friction-only variant) with `skill: "ws-lint"`.
