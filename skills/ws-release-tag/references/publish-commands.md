## §1 — Version bump by ecosystem

`em release bump <patch|minor|major|X.Y.Z> --apply` covers the root `Cargo.toml` (`[package]` / `[workspace.package]`), `package.json`, `pyproject.toml` (`[project]` / `[tool.poetry]`) and a `VERSION` file. Do not use `sed 's/^version = .../'`: it also rewrites `version =` lines under `[dependencies.*]`.

| Case | What to do |
|---|---|
| Rust | after the bump run `cargo check` to refresh `Cargo.lock`; commit both |
| Workspace members with their own literal `version` | not touched by `em release bump`; edit them by hand |
| `setup.cfg`, Go embed, other | edit the canonical version source by hand |

## §2 — Publish platform commands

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
