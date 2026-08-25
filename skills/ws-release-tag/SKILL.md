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

Locate the project's version declaration and update it. Common patterns:

| Ecosystem | File | Command |
|---|---|---|
| Rust | `Cargo.toml` | `sed -i "s/^version = \".*\"/version = \"$VERSION\"/" Cargo.toml` then `cargo check` |
| Node.js | `package.json` | `npm version $VERSION --no-git-tag-version` |
| Python | `pyproject.toml` / `setup.cfg` | `sed -i "s/^version = .*/version = $VERSION/" pyproject.toml` |
| Go | `VERSION` file or embed | edit manually |
| Other | whatever the project uses | edit the canonical version source |

Commit the bump:
```bash
git add <version file(s)>
git commit -m "chore(release): bump version to $VERSION"
```

### 3. Generate release notes

Use `ws-release-notes` from `$(git describe --tags --abbrev=0 HEAD^)..HEAD`.
Save to `release-notes.md` for use in the next step.

### 4. Create and push tag

```bash
git tag -a "v$VERSION" -m "Release v$VERSION"
git push origin "v$VERSION"
```

### 5. Publish the release

Use whichever platform the project targets:

**GitHub CLI:**
```bash
gh release create "v$VERSION" \
  --title "v$VERSION" \
  --notes-file release-notes.md
# attach build artifacts if any: gh release upload "v$VERSION" dist/*
```

**GitLab (if a release script exists):**
```bash
bash scripts/release-gitlab.sh "$VERSION"
```

**npm:**
```bash
npm publish
```

**PyPI:**
```bash
python -m build && twine upload dist/*
```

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
