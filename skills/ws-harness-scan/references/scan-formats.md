## §1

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

## §2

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
