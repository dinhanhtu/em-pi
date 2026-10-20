---
name: ws-sync-skills
description: Sync .claude/skills/*.md (source of truth) to all agent command/skill directories. Run after adding, renaming, or editing any skill.
tags: [workspace, skills, sync, maintenance]
---

Sync skills from `.claude/skills/` (source of truth) to every agent target.

## How it works

The `sync_skills` MCP tool (Rust, cross-platform) handles all file writes and
removals. Call it, check the report, then rebuild the binary so updated
templates are embedded.

## Instructions

### Step 1 — Run the sync tool

```
sync_skills({})
```

This writes to all 9 targets in one call:

| Target | Format |
|---|---|
| `.claude/commands/` | direct copy of skills |
| `.gemini/commands/` | direct copy (no `model:` — loads with any model) |
| `.gemini/skills/<n>/SKILL.md` | `name:` + `tags:` only, no `model:`, no `required_tools:` |
| `.opencode/commands/` | direct copy |
| `.opencode/skills/<n>/SKILL.md` | `name:` prepended, rest preserved |
| `.cursor/commands/` | direct copy |
| `~/.gemini/skills/<n>/SKILL.md` | global Gemini skills (shared across projects) |
| `~/.gemini/antigravity-cli/skills/<n>/SKILL.md` | global Antigravity (agy) skills |
| `~/.config/opencode/skills/<n>/SKILL.md` | global OpenCode skills (shared across projects) |

Stale entries (in any target but not in `.claude/skills/`) are removed automatically.

### Step 2 — Rebuild the binary

```bash
cargo build
```

`build.rs` automatically copies the updated live dirs into
`rust-core/src/assets/templates/` so `em init` and `em install-global`
embed the latest skills on the next build. **No manual template editing needed.**

### Step 3 — Sync to em-pi

`/home/travis/Develop/em-pi/skills/` is the source for the `@em-ai/pi-skills` npm package
(installed at `~/.omp/plugins/node_modules/@em-ai/pi-skills/`). It uses the same format as
`.gemini/skills/` — `name:` + `tags:` in frontmatter, no `required_tools:`.

Copy every skill folder from the already-formatted `.gemini/skills/` into em-pi. Copy the whole folder, not
just `SKILL.md`: projects run scripts from this copy (for example a husky hook calling
`em-pi/skills/test-impact/scripts/impact.py`), and a stale `scripts/` fails there with errors like
`unrecognized arguments`.

```bash
for skill_dir in .gemini/skills/*/; do
  name=$(basename "$skill_dir")
  mkdir -p /home/travis/Develop/em-pi/skills/$name
  rsync -a --exclude __pycache__ "$skill_dir" /home/travis/Develop/em-pi/skills/$name/
done
```

Then commit in em-pi:

```bash
cd /home/travis/Develop/em-pi
git add skills/
git commit -m "chore(skills): sync from em main"
```

### Step 4 — Commit (em repo)

Stage and commit the changed files in this repo:
- `.claude/commands/`
- `.gemini/commands/`
- `.gemini/skills/`
- `.opencode/commands/`
- `.opencode/skills/`
- `.cursor/commands/`

Note: `~/.gemini/skills/`, `~/.gemini/antigravity-cli/skills/`, and `~/.config/opencode/skills/` are global (home dir) — they are synced but not committed to this repo.

## Rules

- `.claude/skills/` is ALWAYS the source of truth — never sync in reverse
- Run `em sync-skills` (or `sync_skills` MCP tool) after every skill edit
- After syncing, run `cargo build` to embed updated templates into the binary
- Always run Step 3 (em-pi sync) after Step 1 — em-pi must stay in lockstep with em
