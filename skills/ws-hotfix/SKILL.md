---
name: ws-hotfix
description: Use when applying an urgent fix to a released version without merging unreleased work from main. Triggers on "hotfix", "urgent fix", "patch release", "fix in production", "cherry-pick to release".
---

# Hotfix Workflow

A hotfix branches from a release tag, applies a focused fix, tags a new patch release, and merges back to main. Adapt the version-bump step to the project's language.

## When to Use

- A bug is live in a tagged release
- `main` has unreleased work that must NOT be included in the patch
- The fix must ship before the next regular release

## Step-by-step

### 1. Identify base

```bash
BASE_TAG=$(git describe --tags --abbrev=0)   # e.g. v2.0.0
NEXT_PATCH=X.Y.Z+1                           # increment patch only
```

### 2. Create hotfix branch

```bash
git checkout -b "hotfix/v$NEXT_PATCH" "$BASE_TAG"
```

Branch from the **tag**, not from main.

### 3. Apply the fix

Keep the change minimal and focused — one logical fix only.

Commit using `ws-commit` with type `fix`. (Read `references/hotfix-commands.md` §1 for the commit-message template with Root cause / Impact / Closes #N.)

### 4. Bump patch version

Update the project's version declaration to `$NEXT_PATCH`.

Read `references/hotfix-commands.md` §2 for the per-ecosystem bump commands (Rust, Node.js, Python, other) and the `chore(release): bump version to $NEXT_PATCH` commit.

### 5. Generate release notes

Use `ws-release-notes` with `FROM=$BASE_TAG TO=HEAD`. Prepend a hotfix callout — template in `references/hotfix-commands.md` §3.

### 6. Tag and publish

Then publish using `ws-release-tag` step 5 (GitHub CLI / GitLab script / npm / PyPI — whichever the project uses).

Read `references/hotfix-commands.md` §4 for `git tag -a` + push.

### 7. Merge back to main

Read `references/hotfix-commands.md` §4 for `git merge --no-ff` back to main and hotfix-branch deletion (local + remote).

## Checklist

- [ ] Branch created from the release tag, NOT from main
- [ ] Fix is a single focused `fix(scope):` commit
- [ ] Version file bumped (patch digit only) and committed
- [ ] Release notes clearly marked as hotfix
- [ ] Tag created and release published
- [ ] Branch merged back to main
- [ ] Hotfix branch deleted

## Rules

- Never branch from main when main has unreleased features
- Hotfix commits: `fix(scope):` only — no features, no refactors
- Patch version only (`x.y.Z`) — never bump minor or major in a hotfix
- Always merge back; skipping causes the fix to vanish in the next release
