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
| `.gemini/skills/<n>/SKILL.md` | `name:` only, no `model:`, no `required_tools` |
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

### Step 3 — Commit

Stage and commit the changed files:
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
