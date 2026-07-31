---
name: ws-skill-improve
description: Improve an existing skill — reads the current SKILL.md, takes a description of observed friction or a proposed change, shows a before/after diff, then applies it to both the skill file and its command mirror on confirmation.
---

## Usage

`/ws-skill-improve <skill-name> [description of the improvement]`

Arguments: **$ARGUMENTS**

## Step 1 — Read the current skill

!`SKILL=$(echo "$ARGUMENTS" | awk '{print $1}'); echo "=== skills/$SKILL/SKILL.md ==="; cat ".claude/skills/$SKILL/SKILL.md" 2>/dev/null || echo "SKILL NOT FOUND: .claude/skills/$SKILL/SKILL.md"`

Command mirror:
!`SKILL=$(echo "$ARGUMENTS" | awk '{print $1}'); echo "=== commands/$SKILL.md ==="; cat ".claude/commands/$SKILL.md" 2>/dev/null || echo "(no command mirror at .claude/commands/$SKILL.md)"`

## Step 2 — Clarify the improvement

If `$ARGUMENTS` contains only the skill name (no description after it), ask:
> "What friction did you hit with `<skill-name>`? What should it do differently?"

Otherwise use everything after the skill name in `$ARGUMENTS` as the improvement brief.

## Step 3 — Propose the minimal change

Rules:
- Make the **smallest targeted edit** that resolves the friction — no scope creep
- Do NOT restructure unrelated sections or reformat untouched lines
- Comments explain WHY, not WHAT — only add one if the reason is non-obvious

Show the proposed change as a before/after diff in fenced code blocks, then ask:
> "Apply this change? (yes / adjust / skip)"

## Step 4 — Apply on confirmation

1. Edit `.claude/skills/<skill-name>/SKILL.md` with the exact change proposed
2. Edit `.claude/commands/<skill-name>.md` to mirror the same change — keep them in sync.
   If the command mirror diverged from the skill before this edit, reconcile it now and note it.
3. Save a memory of what changed:
   ```
   memory_add({
     content: "Improved skill <skill-name>: <what changed> — because <reason>",
     project: "<basename of git root>",
     type: "decision",
     source: "claude"
   })
   ```

## Step 5 — Report

Confirm: skill name, files edited, one-line summary of the change. Note if the command mirror
was out of sync before the edit.
