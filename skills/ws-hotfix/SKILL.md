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

### 1. Create the hotfix branch

```bash
em release hotfix start             # dry run: base tag, next patch, branch name
em release hotfix start --apply     # git checkout -b hotfix/vX.Y.(Z+1) <tag>
# --base vX.Y.Z   patch an older release line (takes that line's next free patch)
```

The base is the highest plain `vX.Y.Z` tag, never main. Refuses a dirty tree, an existing branch, or a repo with no release tag.

### 2. Apply the fix

Keep the change minimal and focused — one logical fix only.

Commit using `ws-commit` with type `fix`. (Read `references/hotfix-commands.md` §1 for the commit-message template with Root cause / Impact / Closes #N.)

### 3. Bump patch version

Run `em release bump patch --apply` (dry run without `--apply`), then commit with `chore(release): bump version to <X.Y.Z+1>`. `references/hotfix-commands.md` §2 has the non-standard cases.

### 4. Generate release notes

Use `ws-release-notes` with `FROM=<base tag> TO=HEAD`. Prepend a hotfix callout — template in `references/hotfix-commands.md` §3.

### 5. Tag and publish

Tag and push (`references/hotfix-commands.md` §4), then publish using `ws-release-tag` step 5 (GitHub CLI / GitLab script / npm / PyPI — whichever the project uses). Both stay explicit steps.

### 6. Merge back to main

```bash
em release hotfix finish            # dry run: branch, tag, merge target
em release hotfix finish --apply    # checkout main, merge --no-ff, delete the local branch
# --into <branch>   merge target (default: main, else master)
```

Refuses unless you are on a clean `hotfix/vX.Y.Z` branch whose tag already exists. On a merge conflict (usually the version file, since main moved on) it stops with the merge in progress and keeps the branch: resolve, commit, then `git branch -d hotfix/vX.Y.Z`. Pushing `main` and deleting the remote branch: `references/hotfix-commands.md` §4.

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
