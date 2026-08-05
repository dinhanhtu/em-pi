---
name: ws-commit
description: Create a well-formatted git commit with conventional commit message
---

Analyze staged changes and create a properly formatted conventional commit.

## Instructions

1. Run `git diff --staged` to see what's staged
2. Run `git log --oneline -5` for recent message style reference
3. Run `git status` to confirm nothing unexpected is included

## Commit message format

```
<type>(<scope>): <subject under 50 chars>

<body — wrap at 72 chars, explain WHY not WHAT>
```

Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `ci`

## Rules

- Subject line ≤ 50 characters
- Body lines ≤ 72 characters
- Present tense, imperative mood ("add X", not "added X" or "adds X")
- Body explains the motivation — what problem does this change solve?
- Do not include file lists in the body — the diff already shows that
- If nothing is staged, ask which files to stage first
