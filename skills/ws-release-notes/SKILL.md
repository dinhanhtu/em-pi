---
name: ws-release-notes
description: Use when generating release notes, a changelog entry, or a version summary from git history between two refs. Triggers on "release notes", "changelog", "what changed in this release", "summarize changes since".
---

# Release Notes Generator

Release notes from the conventional commits between two refs, produced by `em release-notes`.

## Run

```bash
em release-notes                          # previous tag..HEAD, technical, to stdout
em release-notes v1.0.9 v1.0.10           # or v1.0.9..v1.0.10
em release-notes v1.0.9 v1.0.10 --user-facing
em release-notes --out release-notes.md   # write a file instead of stdout
# --version <v>  heading version (default: TO if it is a tag, else "Unreleased")
# --date YYYY-MM-DD  heading date (default: committer date of TO)
```

With no FROM, the previous tag is used: the tag before TO when TO is itself a tag, otherwise the
latest tag. A repository with no earlier tag needs an explicit FROM.

## What it produces

`## [VERSION] — DATE`, then these sections in order, empty ones omitted:
Breaking Changes · Features · Bug Fixes · Performance · Documentation · Internal Changes · Maintenance · Other Changes.

- `feat`, `fix`, `perf`, `docs` map to their own sections; `refactor`/`style` → Internal Changes;
  `chore`/`ci`/`test`/`build`/`revert` → Maintenance; a subject that is not `type(scope): text` → Other Changes (never dropped).
- A `!` marker or a `BREAKING CHANGE:` footer puts the commit under Breaking Changes, using the footer text
  as the bullet. It appears only there.
- One bullet per commit, git order (newest first), first letter capitalised, trailing period removed.
  Technical bullets end `(scope, hash)`; `--user-facing` omits hashes and the Internal, Maintenance and Other sections.

## After running

The wording is the commit subjects verbatim. For user-facing notes, **rewrite the bullets in plain
language yourself** — the command filters, it does not rephrase. Do not add, merge or reorder commits.
