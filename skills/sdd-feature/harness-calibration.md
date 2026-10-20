### Step 6.5 — HARNESS CALIBRATION (after behavior-audit, before closing)

Run once all other gates are green. Free and fast — the lint is a static check.

**A — Skill lint (always, free):**
```bash
em sim skills lint
```
- **CLEAN** → proceed.
- **COLLISION found** → **do not mark feature done**. Run `/ws-skill-calibrate` to
  resolve before closing. A collision in the skill set means `em sync-skills` is
  blocked and the repair-prompt loop may misroute.

**B — Replay check (free, when cassettes exist):**
```bash
ls tests/sim/cassettes/<slug>/ 2>/dev/null
```
If cassettes exist from a prior `em sim record` run on this slug:
```bash
em sim replay <slug>   # 0 tokens, offline
```
- **MATCH** → harness unchanged for this feature's tasks. ✅
- **DIVERGED** → a skill or prompt edit since recording changed agent output.
  Inspect the divergence report. Expected divergences (e.g., a deliberate skill
  improvement) are fine — just confirm they're intentional.
- **INCOMPLETE** → cassette set is missing entries. Re-record when convenient.

**C — Optional: create baseline for future replay:**
```bash
em sim record <slug>   # re-runs implement with recording; costs one full run
                       # creates tests/sim/cassettes/<slug>/ as regression baseline
```
Skip if the feature is a one-off. Run if you want a regression test that can catch
future harness regressions against this feature's tasks for free.

**Report line to add to the Step 5 summary block:**
```
✅ harness   lint: 0 errors  replay: MATCH (or: no cassettes yet)
             cassettes: recorded / not recorded
```
If lint has errors, the feature is **NOT done** — treat it as a blocking gate.
```
