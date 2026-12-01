---
name: ws-harness-scan
description: Scan harness health across all features — show cassette coverage, skill collisions, routing accuracy gaps, and a prioritised action list
tags: [harness, skills, cassettes, routing, scan]
---

# ws-harness-scan — Harness Health Scanner

One command that shows the full harness health picture: skill lint status,
cassette coverage across features, and a prioritised action list.

## When to use

- Before a `ws-harness-tune` session (know what corpus you have)
- After a batch of features to see what baselines are missing
- Periodically to catch routing drift as the skill set grows
- When `em sync-skills` starts failing unexpectedly

## Workflow

### Step 1 — Skill lint

```bash
em sim skills lint --json
```

Report:
```
Skill lint: 64 skills, 218 phrases
  Errors: 0          ← or list each collision/malformed
  Exemptions active: 3
```

If errors exist: stop and say "Run /ws-skill-calibrate to resolve before scanning
routing or cassettes — a collision distorts both."

### Step 2 — Cassette coverage

Scan `tests/sim/cassettes/` for recorded feature slugs:

```bash
ls tests/sim/cassettes/ 2>/dev/null
```

For each directory found, check:
- `baseline.json` present? (full recording)
- How many cassette files? (`ls *.json | grep -v baseline | wc -l`)
- Most recent cassette date (from `recorded_at` in baseline.json)

### Step 3 — Feature coverage gap

Read `specs/features.json` (or `em tasks --status all --json`) to find all features with
`status: done`. Cross-reference with Step 2:

- Features with cassettes: `tests/sim/cassettes/<slug>/` exists
- Features without cassettes: no directory found

### Step 4 — Output the scan table

Print a sorted action table:

Read `references/scan-formats.md` §1 for the exact layout: SKILL HEALTH (lint, routing), CASSETTE COVERAGE table (feature / cassettes / tasks / last recorded), PRIORITISED ACTIONS (🔴 lint errors → /ws-skill-calibrate; 🟡 done features without cassettes → `em sim record <slug>`; 🟢 stale >30 days → `em sim replay <slug>`; ✅ fresh), and the four ▶ hint lines.

### Step 5 — Staleness check (optional)

For features that DO have cassettes, check whether `harness_commit` in
`baseline.json` matches `git rev-parse HEAD`:

Script: `references/scan-formats.md` §2 (prints ✅ or ⚠️ stale per slug).

Stale cassettes are not errors — they just mean `em sim replay` will show divergences
if the harness changed. Run replay to see if those divergences matter.

## Rules

- Always run lint first — a collision distorts the cassette coverage picture
- Report missing cassettes as actionable items, not errors — recording is optional
- Never automatically run `em sim record` — it costs tokens; always let the user decide
- Stale cassettes are expected and normal; only flag them if asked to investigate drift
