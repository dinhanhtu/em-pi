# Hotfix Command Reference

## §1 — Commit message template

```bash
git commit -m "$(cat <<'EOF'
fix(scope): concise description of the fix

Root cause: what was wrong.
Impact: who/what was affected.

Closes #N
EOF
)"
```

## §2 — Per-ecosystem version bump

Update the project's version declaration to `$NEXT_PATCH`:

| Ecosystem | Command |
|---|---|
| Rust | `sed -i "s/^version = \".*\"/version = \"$NEXT_PATCH\"/" Cargo.toml && cargo check` |
| Node.js | `npm version $NEXT_PATCH --no-git-tag-version` |
| Python | `sed -i "s/^version = .*/version = $NEXT_PATCH/" pyproject.toml` |
| Other | edit the canonical version file manually |

Commit the bump:
```bash
git add <version file(s)>
git commit -m "chore(release): bump version to $NEXT_PATCH"
```

## §3 — Release notes hotfix callout template

```markdown
## [vX.Y.Z+1] — YYYY-MM-DD  ⚠️ Hotfix

### Bug Fixes
- <fix description>

> Patch release — targeted bug fix only.
> Upgrade recommended for all users on vX.Y.Z.
```

## §4 — Tag, push, merge-back and branch deletion

Tag and push:
```bash
git tag -a "v$NEXT_PATCH" -m "Hotfix v$NEXT_PATCH"
git push origin "v$NEXT_PATCH"
```

Merge back to main:
```bash
git checkout main
git merge --no-ff "hotfix/v$NEXT_PATCH" -m "chore: merge hotfix/v$NEXT_PATCH back to main"
git push origin main
```

Delete the hotfix branch:
```bash
git branch -d "hotfix/v$NEXT_PATCH"
git push origin --delete "hotfix/v$NEXT_PATCH"
```
