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

```bash
em release bump patch --apply        # Cargo.toml / package.json / pyproject.toml / VERSION
cargo check                          # Rust only: refreshes Cargo.lock
```
Other ecosystems (`setup.cfg`, Go embed) and workspace members with their own literal `version`: edit by hand.

Commit the bump:
```bash
git add <version file(s)>
git commit -m "chore(release): bump version to $NEXT_PATCH"   # NEXT_PATCH = the version `em release hotfix start` printed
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

Merge back and delete the local branch: `em release hotfix finish --apply` (see the skill, step 6).

Then push main and delete the remote branch:
```bash
git push origin main
git push origin --delete "hotfix/v$NEXT_PATCH"
```
