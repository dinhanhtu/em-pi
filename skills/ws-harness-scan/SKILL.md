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

### Step 2 — Cassette coverage and feature gap

```bash
em sim cassettes           # add --json for scripting
```

One table covering every directory under `tests/sim/cassettes/`: cassette count, `recorded_at`,
`harness_commit`, and a state (`fresh`, `no baseline.json`, `recorded at another commit`,
`older than 30 days`), then the `done` features in the backlog that have no cassette directory.
It always exits 0.

### Step 3 — Output the scan table

Print a sorted action table:

Read `references/scan-formats.md` §1 for the exact layout: SKILL HEALTH (lint, routing), CASSETTE COVERAGE table (feature / cassettes / tasks / last recorded), PRIORITISED ACTIONS (🔴 lint errors → /ws-skill-calibrate; 🟡 done features without cassettes → `em sim record <slug>`; 🟢 stale >30 days → `em sim replay <slug>`; ✅ fresh), and the four ▶ hint lines.

Stale cassettes (`recorded at another commit`, `older than 30 days`) are not errors — they just mean
`em sim replay <slug>` will show divergences if the harness changed. Run replay to see if those matter.

## Rules

- Always run lint first — a collision distorts the cassette coverage picture
- Report missing cassettes as actionable items, not errors — recording is optional
- Never automatically run `em sim record` — it costs tokens; always let the user decide
- Stale cassettes are expected and normal; only flag them if asked to investigate drift
