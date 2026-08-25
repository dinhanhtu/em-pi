---
name: ws-commit
description: Use when creating a git commit — stages relevant files, writes a conventional commit message, and verifies the result. Triggers on "commit", "make a commit", "commit my changes", "commit these changes".
---

# Commit — Conventional Commit Message

## Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types
| Type | Use for |
|---|---|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, whitespace |
| `refactor` | Neither fix nor feature |
| `perf` | Performance improvement |
| `test` | Tests |
| `chore` | Build, deps, tooling |
| `ci` | CI/CD configuration |

### Rules
- Subject ≤ 50 chars; hard limit 72
- Imperative mood: "add X" not "added X"
- No period at end; lowercase after colon
- Body: wrap at 72 chars; explain WHAT and WHY, not HOW
- Footer: `BREAKING CHANGE: …` or `Closes #N` / `Refs #N`
- Scope: short kebab-case component name (`core`, `api`, `cli`, `task-board`)

## Execution Steps

1. **Pre-flight** — if `justfile` has `ci-check`, run `just ci-check` and fix failures before continuing.
2. **Inspect** — `git status` + `git diff --cached` (and `git diff` for unstaged).
3. **Stage** — `git add <specific files>`. Never `git add .` or `git add -A`.
4. **Compose message** — choose type/scope; subject ≤ 50 chars; add body if non-trivial.
5. **Commit** via heredoc:
   ```bash
   git commit -m "$(cat <<'EOF'
   type(scope): subject

   Body line, wrapped at 72 chars.
   EOF
   )"
   ```
6. **Verify** — `git log -1 --pretty=format:"%B"` to confirm message.

## Single-Purpose Rule

Each commit does ONE thing. If `git diff --cached` spans multiple unrelated components, or mixes feature + refactor + docs, **split into separate commits** before proceeding.

## Examples

```
feat(task-implementer): add RAG search for blocked tasks

When a task blocks due to missing spec info, search the knowledge
base and retry with the additional context.

Closes #42
```

```
fix(taskboard): resolve stuck running button in batch modal

Polling only checked specific states instead of != 'in-progress'.
```

```
chore(deps): bump rust edition to 2024
```
