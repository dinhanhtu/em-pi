---
type: S
lane: S
slug: gitnexus-pr-review
created: 2026-08-14
---

# Change: add gitnexus-pr-review skill

## What

Add `skills/gitnexus-pr-review/SKILL.md` — a skill that routes to GitNexus
for PR review workflows (reviewing what a PR changes, assessing merge risk,
checking for missing test coverage).

Referenced as `gitnexus-pr-review` in the main AGENTS.md skill list and the
system prompt's `<skills>` block but the file doesn't exist in this repo.

## Files

- `skills/gitnexus-pr-review/SKILL.md` — create
- `.claude/skills/gitnexus-pr-review/SKILL.md` — create (mirror, identical)

## Acceptance

- `em sim skills lint` passes with 65 skills, 0 errors
- `just check` passes (typecheck + pipeline + skills)
- The SKILL.md follows frontmatter conventions matching sibling gitnexus skills
