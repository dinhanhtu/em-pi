---
name: ws-release-notes
description: Use when generating release notes, a changelog entry, or a version summary from git history between two refs. Triggers on "release notes", "changelog", "what changed in this release", "summarize changes since".
---

# Release Notes Generator

Produces structured release notes from the git log between two refs.

## Inputs

| Field | Default | Example |
|---|---|---|
| `FROM` | previous tag | `v1.0.9` |
| `TO` | `HEAD` or current tag | `v1.0.10` |
| Audience | technical | `technical` / `user-facing` |

If `FROM` is unknown: `git describe --tags --abbrev=0 HEAD^` finds the previous tag.

## Step-by-step

1. **Collect commits**
   ```bash
   git log v1.0.9..v1.0.10 --oneline --no-merges
   ```
2. **For each commit** — expand body if needed:
   ```bash
   git log v1.0.9..v1.0.10 --pretty=format:"%h %s%n%b" --no-merges
   ```
3. **Group by type** from the conventional commit prefix:
   - `feat` → Features
   - `fix` → Bug Fixes
   - `perf` → Performance
   - `refactor` + `style` → Internal Changes (omit from user-facing notes)
   - `docs` → Documentation
   - `chore` + `ci` + `test` → Maintenance (omit from user-facing notes)
   - `BREAKING CHANGE` footer → Breaking Changes (always first, always shown)
4. **Write the note**

## Output Template

```markdown
## [VERSION] — YYYY-MM-DD

### Breaking Changes
- description (commit abc1234)

### Features
- description (commit abc1234)

### Bug Fixes
- description

### Performance
- description

### Documentation
- description

### Maintenance
- description
```

- Omit empty sections.
- User-facing notes: omit Maintenance and Internal Changes; rewrite descriptions in plain language.
- Technical notes: keep all sections; include commit hash references.

## Rules

- One bullet per commit; do not merge unrelated commits.
- Bullet starts with a capital letter, ends without a period.
- Breaking changes always appear first regardless of commit order.
- If a commit body contains `BREAKING CHANGE:`, extract that text as the bullet.
- Scope in parentheses is optional in the bullet: include when it aids clarity.

## Example

```markdown
## [v1.0.10] — 2025-08-20

### Features
- Add RAG search fallback for blocked task implementation (core)
- Add `em metrics` command for ledger calibration

### Bug Fixes
- Resolve stuck "Running…" button in batch task modal (taskboard)

### Maintenance
- Bump rust-core to edition 2024
- Update GitHub Actions to use ubuntu-24.04
```
