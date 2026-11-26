# Collision Resolution Options

## §1 — Option 1: Reassign to one owner

Rewrite the description of the *weaker* owner so it no longer derives the
colliding phrase. The phrase stays with the skill whose description is more
naturally associated with it.

## §2 — Option 2: Move to instruction table only

Remove it from both descriptions, add an explicit `| "phrase" | /skill-name |`
row to `.claude/rules/skill-triggers.md` for the correct owner, and rewrite the
other skill's description so it doesn't overlap.

## §3 — Option 3: Add a reviewed exemption

Use when two skills legitimately share a phrase by design (rare).
Write to `.claude/skills/trigger-exemptions.json`:
```json
{
  "phrase": "<normalised-phrase>",
  "owners": ["<skill-a>", "<skill-b>"],
  "reason": "<why sharing is intentional>",
  "reviewed_by": "<name>",
  "reviewed_at": "YYYY-MM-DD"
}
```
Warn: exemptions require maintenance — a third skill claiming the phrase
breaks the gate again and names the stale exemption.
