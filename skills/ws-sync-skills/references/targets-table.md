## §1 — Sync targets written by `em sync-skills`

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
