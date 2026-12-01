---
name: ws-release-tag
description: Use when publishing a versioned release — bumps the project version, creates a git tag, and publishes a release. Triggers on "release", "tag a release", "publish version", "ship v1.x", "create release".
---

# Release on Tag

Creates a semver tag, bumps the project version, and publishes a release. Adapt each step to the project's language and platform.

## Semver Rules

Tags follow `vMAJOR.MINOR.PATCH`:
- `PATCH` — bug fixes only
- `MINOR` — new backwards-compatible features
- `MAJOR` — breaking changes

## Execution Steps

### 1. Confirm version

```bash
git describe --tags --abbrev=0   # current tag
VERSION=X.Y.Z                    # next version (no 'v' prefix)
```

### 2. Bump project version

```bash
em release bump $VERSION           # or patch|minor|major; dry run, shows every file it would touch
em release bump $VERSION --apply
```
Handles root `Cargo.toml`, `package.json`, `pyproject.toml` and `VERSION`; refuses disagreeing files or a version not greater than the current one. Edits are line-local, so dependency `version =` lines are never touched. Other ecosystems and Cargo.lock refresh: `references/publish-commands.md` §1.

Commit the bump:
```bash
git add <version file(s)>
git commit -m "chore(release): bump version to $VERSION"
```

### 3. Generate release notes

Run `em release-notes --version "v$VERSION" --out release-notes.md` (previous tag..HEAD). Use `--user-facing` for a public changelog.

### 4. Create and push tag

```bash
git tag -a "v$VERSION" -m "Release v$VERSION"
git push origin "v$VERSION"
```

### 5. Publish the release

Use whichever platform the project targets:
GitHub (`gh release create "v$VERSION" --title "v$VERSION" --notes-file release-notes.md`), GitLab (`bash scripts/release-gitlab.sh "$VERSION"`), npm (`npm publish`), PyPI (`python -m build && twine upload dist/*`). Full blocks incl. artifact upload: `references/publish-commands.md` §2.

If the project has a `Makefile`, `justfile`, or `scripts/release*`, prefer those over manual commands.

### 6. Verify

```bash
git log -1 --oneline
git tag --sort=-v:refname | head -3
```
Confirm the release appears on the platform (GitHub Releases page, registry, etc.).

## Checklist

- [ ] `git status` is clean before starting
- [ ] Tests pass (run the project's test/CI command)
- [ ] Version bumped in the project's version file and committed
- [ ] Release notes generated
- [ ] Tag created and pushed
- [ ] Release published on the target platform
- [ ] Temporary artifacts cleaned up
