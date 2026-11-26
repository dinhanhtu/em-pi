## §1 — Version bump by ecosystem

| Ecosystem | File | Command |
|---|---|---|
| Rust | `Cargo.toml` | `sed -i "s/^version = \".*\"/version = \"$VERSION\"/" Cargo.toml` then `cargo check` |
| Node.js | `package.json` | `npm version $VERSION --no-git-tag-version` |
| Python | `pyproject.toml` / `setup.cfg` | `sed -i "s/^version = .*/version = $VERSION/" pyproject.toml` |
| Go | `VERSION` file or embed | edit manually |
| Other | whatever the project uses | edit the canonical version source |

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
