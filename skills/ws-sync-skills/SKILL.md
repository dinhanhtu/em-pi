---
name: ws-sync-skills
description: Sync .claude/skills/*.md (source of truth) to all agent command/skill directories. Run after adding, renaming, or editing any skill.
tags: [workspace, skills, sync, maintenance]
---

Sync skills from `.claude/skills/` (source of truth) to every agent target.

## How it works

`em sync-skills` (Rust, cross-platform) writes every target and removes the skills em wrote
earlier that no longer have a source; the `sync_skills` MCP tool is the same code. Each target
keeps a `.em-managed-skills.json` listing what em wrote there, and only those names are ever
pruned: foreign skills (for example a globally installed `archify`) are never touched, and a
target without a manifest prunes nothing on its first run, it only records the manifest. It runs the skill lint first and refuses to write when
the lint reports errors. Then rebuild the binary so the updated templates are embedded.

## Instructions

### Step 1 — Run the sync, including em-pi

```bash
em sync-skills --pi /home/travis/Develop/em-pi/skills   # or: export EM_PI_SKILLS=… once
```

Without `--pi` the last target is skipped. See `references/targets-table.md` §1 for the full target table (columns: Target path, Format/frontmatter rules).
Whole skill folders are copied, not just `SKILL.md`: projects run scripts from the em-pi copy
(for example a husky hook calling a script under `em-pi/skills/<skill>/scripts/`), and a stale
`scripts/` fails there. A file removed from a skill is removed from every mirror; skills that
exist only in em-pi are left alone, and `__pycache__` is never touched.

### Step 2 — Rebuild the binary

```bash
cargo build
```

`build.rs` copies the updated live dirs into `rust-core/src/assets/templates/` so `em init` and
`em install-global` embed the latest skills on the next build. No manual template editing.

### Step 3 — Commit em-pi

```bash
cd /home/travis/Develop/em-pi
git add skills/
git commit -m "chore(skills): sync from em main"
```

Do not `git add -A` there: the repo may also show a modified submodule pointer and untracked
caches that are not part of this sync.

### Step 4 — Commit (em repo)
Stage and commit the changed files in this repo — see `references/commit-files.md` §2 for the full list (7 dirs plus note on global home-dir targets not committed).

## Rules

- `.claude/skills/` is ALWAYS the source of truth — never sync in reverse
- Run `em sync-skills --pi <em-pi skills dir>` after every skill edit
- After syncing, run `cargo build` to embed updated templates into the binary
- Always pass `--pi` (Step 1) so em-pi stays in lockstep with em
