---
name: ws-sync-skills
description: Sync .claude/skills/*.md (source of truth) to all agent command/skill directories. Run after adding, renaming, or editing any skill.
tags: [workspace, skills, sync, maintenance]
---

Sync skills from `.claude/skills/` (source of truth) to every agent target.

## How it works

`em sync-skills` (Rust, cross-platform) writes every target and removes stale ones; the
`sync_skills` MCP tool is the same code. It runs the skill lint first and refuses to write when
the lint reports errors. Then rebuild the binary so the updated templates are embedded.

## Instructions

### Step 1 — Run the sync, including em-pi

```bash
em sync-skills --pi /home/travis/Develop/em-pi/skills   # or: export EM_PI_SKILLS=… once
```

Without `--pi` the last target is skipped. The command writes these targets in one pass:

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
| `<--pi dir>/<n>/` | em-pi (`@em-ai/pi-skills`): same layout as `.gemini/skills/` |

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

Stage and commit the changed files in this repo:
- `.claude/commands/`
- `.gemini/commands/`
- `.gemini/skills/`
- `.opencode/commands/`
- `.opencode/skills/`
- `.cursor/commands/`
- `rust-core/src/assets/templates/` (refreshed by the rebuild in Step 2)

Note: `~/.gemini/skills/`, `~/.gemini/antigravity-cli/skills/`, and `~/.config/opencode/skills/` are global (home dir) — they are synced but not committed to this repo.

## Rules

- `.claude/skills/` is ALWAYS the source of truth — never sync in reverse
- Run `em sync-skills --pi <em-pi skills dir>` after every skill edit
- After syncing, run `cargo build` to embed updated templates into the binary
- Always pass `--pi` (Step 1) so em-pi stays in lockstep with em
