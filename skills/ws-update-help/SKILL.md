---
name: ws-update-help
description: Update the hand-written skill lists (Help page CLI Skills Reference in public/index.html, .claude/rules/skill-triggers.md, .gemini/GEMINI.md trigger table) to match the current .claude/skills/ files. Only for the em source project.
tags: [workspace, help, skills, maintenance]
---

Bring the hand-written skill lists back in line with the installed skills.

## When to use

After adding, removing, or renaming a skill in `.claude/skills/`, or when `em skills-help --check` fails.

## Instructions

### Step 1 — Find the drift

```bash
em skills-help
```

Read-only. For each list it prints the skills with no entry (with the first sentence of their
description) and the entries that name a skill that no longer exists:

- `public/index.html` — the **CLI Skills Reference** section only
- `.claude/rules/skill-triggers.md` and `.gemini/GEMINI.md` (when present) — trigger-table rows
- whether `public/index.html` and `rust-core/src/assets/web/index.html` differ

The `?` panel in the dashboard terminal is filled from the skill files at runtime
(`public/js/skills.js`), so it needs no edit.

### Step 2 — Group each missing skill

| Group | Skills |
|---|---|
| SDD Pipeline | `sdd-feature`, `sdd-specify`, `sdd-plan`, `sdd-tasks`, `sdd-import`, `sdd-implement`, `sdd-track` |
| Project Planning | `sdd-project-plan`, `sdd-constitution`, `sdd-architecture`, `sdd-sketch-to-spec` |
| Fix / Analyse / Review | `sdd-fix`, `sdd-refactor`, `sdd-review`, `sdd-test`, `sdd-security-scan`, `sdd-migrate`, `sdd-assess`, `sdd-audit` |
| Docs / CI / Plugins | `sdd-document`, `sdd-cicd-setup`, `sdd-sonarqube-setup`, `sdd-new-plugin` |
| Workspace Utilities | all `ws-*` skills |
| Other | anything that doesn't fit above |

Prefer an existing section in the HTML (e.g. Testing & Behaviors) over a new one.

### Step 3 — Update `public/index.html`

In the `<!-- CLI Skills Reference -->` section, add one row per missing skill and delete rows for
stale ones, copying the surrounding markup:
`<code>/skill-name</code>` + a short description (max 8 words; full text lives in the skill file).
Preserve the structure; touch only that section.

### Step 4 — Update the trigger tables

In `.claude/rules/skill-triggers.md` (and `.gemini/GEMINI.md` if it exists), add a row for each missing
skill — natural-language phrases in the left cell, `` `/skill-name` `` in the right — and remove rows
for stale ones. Do not reuse a phrase another row already claims; `em sim skills lint` flags collisions.

### Step 5 — Sync the embedded copy and skills

```bash
cp public/index.html rust-core/src/assets/web/index.html
em skills-help --check      # must exit 0
em sim skills lint          # must report 0 errors
```

Then run `/ws-sync-skills` to propagate to the other agents.

### Step 6 — Report

List: skills added to each list, entries removed, files updated, and the final `--check` result.

## Rules

- Only for the `em` source project (`public/index.html` exists). Elsewhere stop and say: "This skill only works in the em source project. Other projects use the Skills Browser plugin at #/plugin/skills-browser"
- `em skills-help` reports; it never edits. The wording of descriptions and trigger phrases is yours.
- Run `cargo build -p rust-cli` after the HTML copy so the dashboard embeds the new file.
