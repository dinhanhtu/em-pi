---
name: ws-update-help
description: Update all skill/command reference sections in the dashboard (CLI Mirror ? panel, Help page CLI Skills, .claude/rules/skill-triggers.md and GEMINI.md trigger tables) to match the current .claude/skills/ files. Only for the ai-workspace source project.
tags: [workspace, help, skills, maintenance]
---

Sync the hardcoded skill reference sections with the actual installed skills.

## When to use

Run this after adding, removing, or renaming any skill in `.claude/skills/` or `.gemini/skills/`.

## Instructions

### Step 1 — Discover current skills

```bash
ls .claude/skills/*.md | sort
```

For each file read the frontmatter (`description:`, `tags:`) and build a complete skill inventory.

### Step 2 — Group by category

Assign each skill to a group using these rules:

| Group | Skills |
|---|---|
| SDD Pipeline | `sdd-feature`, `sdd-specify`, `sdd-plan`, `sdd-tasks`, `sdd-import`, `sdd-implement`, `sdd-track` |
| Project Planning | `sdd-project-plan`, `sdd-constitution`, `sdd-architecture`, `sdd-sketch-to-spec` |
| Fix / Analyse / Review | `sdd-fix`, `sdd-refactor`, `sdd-review`, `sdd-test`, `sdd-security-scan`, `sdd-migrate`, `sdd-assess`, `sdd-audit` |
| Docs / CI / Plugins | `sdd-document`, `sdd-cicd-setup`, `sdd-sonarqube-setup`, `sdd-new-plugin` |
| Workspace Utilities | all `ws-*` skills |
| Other | anything that doesn't fit above |

### Step 3 — Update `public/index.html`

Two sections to update:

**A) CLI Mirror `?` panel** (`id="terminal-help"`)
- One entry per skill: `/<name>` — first sentence of description
- Group by category with `<h4>` headers
- MCP tools section at bottom (read from `rust-core/src/mcp/tools/mod.rs`)

**B) Help page CLI Skills section** (`<!-- CLI Skills Reference -->`)
- Two-column grid, same grouping
- Each row: `<code>/skill-name</code>` + short description

### Step 4 — Update `.claude/rules/skill-triggers.md` and `GEMINI.md`

In `.claude/rules/skill-triggers.md` (imported by `.claude/CLAUDE.md`) and in
`GEMINI.md`'s `## SDD Skill Triggers` table, ensure every skill has a trigger row:
- Pattern: natural language phrase → `/skill-name`
- Add missing skills, remove deleted ones

### Step 5 — Sync embedded assets

```bash
cp public/index.html rust-core/src/assets/web/index.html
```

### Step 6 — Sync skills to Gemini + OpenCode

After updating references, run `/ws-sync-skills` to propagate the skill list to Gemini CLI and OpenCode so all three agents stay in sync.

### Step 7 — Report

List: skills added to reference, skills removed, files updated, sync status.

## Rules

- This skill is ONLY for the `ai-workspace` source project (check for `public/index.html`)
- For any other project, stop and say: "This skill only works in the ai-workspace source project. Other projects use the Skills Browser plugin at #/plugin/skills-browser"
- Keep descriptions short (max 8 words) in the reference panels — full descriptions live in the skill files
- Preserve existing HTML structure — only update the content inside the designated sections
- Run `cargo build -p rust-cli` after updating if you changed any Rust files
