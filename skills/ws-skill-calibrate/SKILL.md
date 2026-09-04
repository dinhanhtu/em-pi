---
name: ws-skill-calibrate
description: Calibrate skill trigger routing — fix collisions with em sim skills lint, improve routing accuracy with em sim skills route, propagate clean skills via em sync-skills
tags: [skills, routing, calibration, harness, lint]
---

# ws-skill-calibrate — Skill Collision and Routing Accuracy Loop

Guided loop for resolving trigger-phrase collisions and improving routing accuracy.
Uses `em sim skills lint` and `em sim skills route` — both already built.

## When to use

- `em sync-skills` is blocked on a collision
- An agent picked the wrong skill for a natural phrasing
- After adding or editing any skill description
- As the last step of `sdd-feature` Step 6.5 (harness calibration)

## Workflow

### Step 1 — Lint (always first)

```bash
em sim skills lint --json
```

Parse the JSON output. Group findings by kind:

| Kind | What it means | Action |
|---|---|---|
| `collision` | Two skills claim the same phrase | Step 2 |
| `malformed_skill` | Missing description or too long | Fix the field, re-run |
| `orphan_phrase` | Table row names a nonexistent skill | Remove the row or create the skill |
| `phraseless_skill` | Skill has no trigger phrase | Add one to the description or table |
| `invalid_exemption` | Exemption owners don't match actual claimants | Update the exemption |

If **zero error findings** → skip to Step 3 (routing).
If **format_version error** → stop and report: the exemption file has an unsupported version.

### Step 2 — Resolve each collision

For each `collision` finding, present:

```
COLLISION: '<phrase>'
  Owner A: <skill-name-A>
    Description: "<description-A>"
    Source: <file>:<line>
  Owner B: <skill-name-B>
    Description: "<description-B>"
    Source: <file>:<line>
```

Then offer three resolution options:

**Option 1 — Reassign to one owner** (most common)
Rewrite the description of the *weaker* owner so it no longer derives the
colliding phrase. The phrase stays with the skill whose description is more
naturally associated with it.

**Option 2 — Move the phrase to the instruction table only**
Remove it from both descriptions, add an explicit `| "phrase" | /skill-name |`
row to `.claude/rules/skill-triggers.md` for the correct owner, and rewrite the
other skill's description so it doesn't overlap.

**Option 3 — Add a reviewed exemption**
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

After each edit: re-run `em sim skills lint` before moving to the next collision.
Do not batch edits and re-run once — partial states are harder to reason about.

When lint reports **zero error findings**: proceed to Step 3.

### Step 3 — Measure routing accuracy

```bash
em sim skills route --json
```

Print the summary line and the confusion matrix. Highlight:
- Skills with accuracy below 80%
- Confusion pairs with count ≥ 2 (systematic misdirection)

Example confusion output to surface:
```
ROUTING GAPS:
  sdd-review: 3/6 (50%) — 3 cases routed to ws-review instead
  ws-security: 4/5 (80%) — 1 case routed to sdd-security-scan
```

If accuracy ≥ 90% across all skills and no confusion pair ≥ 2 → skip to Step 4.

### Step 3b — Fix routing gaps (when gaps exist)

For each low-accuracy skill, show the confusion pairs and propose a description
rewrite that makes the skill more distinctive:

**Rule**: the description must describe what the skill DOES, not when to use it.
Vague: `"Review changes in the codebase"`
Distinctive: `"Review recent code changes in the diff — correctness, style, scope"`

After each description edit:
1. Re-run lint (a new description may introduce a collision)
2. If lint clean: re-run route to measure the delta
3. Report: `"sdd-review: 50% → 83% (+33pp)"`

Repeat until the accuracy is satisfactory or no further improvement is apparent.

### Step 4 — Propagate

```bash
em sync-skills
```

This will:
- Re-run lint as its pre-write gate (confirms the workspace is still clean)
- Fan skills out to all nine targets

Report:
```
✅ ws-skill-calibrate complete
   Collisions resolved: N
   Routing accuracy: X% (was Y%, +Zpp)
   Skills synced: 64
```

## Rules

- Always fix collisions before measuring routing — a collision distorts the index
- Never batch-fix multiple collisions and re-run once — fix one, verify, then next
- An exemption is a last resort, not a shortcut — it requires a written reason and reviewer
- After any description edit, re-run lint before routing — new descriptions can collide
- `em sync-skills` is the final step, not an intermediate one — only run when lint is clean
