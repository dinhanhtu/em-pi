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

Read `specs/features.json` (or `list_tasks` MCP) to find all features with
`status: done`. Cross-reference with Step 2:

- Features with cassettes: `tests/sim/cassettes/<slug>/` exists
- Features without cassettes: no directory found

### Step 4 — Output the scan table

Print a sorted action table:

```
🔧 HARNESS SCAN  2026-08-14
════════════════════════════════════════════════════════════════
SKILL HEALTH
  Lint:     0 errors (64 skills, 218 phrases, 3 exemptions)  ✅
  Routing:  run em sim skills route to measure accuracy

CASSETTE COVERAGE
  Feature                           Cassettes  Tasks  Last recorded
  ─────────────────────────────────────────────────────────────────
  068-harness-simulator             ✅ 12       10    2026-08-14
  067-refactor-ai-w-to-em           ❌ none     —     never
  038-figma-design-to-code          ❌ none     —     never
  [... all done features ...]

PRIORITISED ACTIONS
  🔴 Skill lint errors: N  → run /ws-skill-calibrate
  🟡 Done features without cassettes: N
       → run: em sim record <slug>  for each (re-runs implement, costs tokens)
       → highest value first: features with the most deferred tasks
  🟢 Features with stale cassettes (>30 days): N
       → run: em sim replay <slug> to check for drift
  ✅ Features with fresh cassettes: N  → no action needed

▶ To capture a missing baseline: em sim record <slug>
▶ To detect harness drift:        em sim replay <slug>  (0 tokens)
▶ To fix skill routing:           /ws-skill-calibrate
▶ To improve the harness:         /ws-harness-tune --corpus <slug>
```

### Step 5 — Staleness check (optional)

For features that DO have cassettes, check whether `harness_commit` in
`baseline.json` matches `git rev-parse HEAD`:

```bash
python3 -c "
import json, subprocess, os
for slug in os.listdir('tests/sim/cassettes'):
    b = f'tests/sim/cassettes/{slug}/baseline.json'
    if not os.path.exists(b): continue
    recorded = json.load(open(b)).get('harness_commit','?')
    head = subprocess.check_output(['git','rev-parse','--short','HEAD']).decode().strip()
    match = '✅' if recorded == head else '⚠️ stale'
    print(f'  {slug}: {match} (recorded at {recorded}, HEAD is {head})')
"
```

Stale cassettes are not errors — they just mean `em sim replay` will show divergences
if the harness changed. Run replay to see if those divergences matter.

## Rules

- Always run lint first — a collision distorts the cassette coverage picture
- Report missing cassettes as actionable items, not errors — recording is optional
- Never automatically run `em sim record` — it costs tokens; always let the user decide
- Stale cassettes are expected and normal; only flag them if asked to investigate drift
