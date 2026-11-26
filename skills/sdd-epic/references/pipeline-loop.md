# Pipeline Loop — Per-Feature Sub-Steps

## For each feature slug:

### §3.1 — Re-check status

```bash
em reconcile <slug>
```

(Gracefully degrade if unavailable.) Re-read the feature's current status from `features.json`.
If status is now `done` or `in-progress`: **skip** this feature (add to skipped list) and move on.

### §3.2 — Run sdd-feature sub-skill

Invoke the `sdd-feature` skill for this `<slug>` (fallback: read the skill file and
follow it). This runs the full specify → plan → testcases → tasks pipeline with all gates.

Track any `[NEEDS CLARIFICATION]` items emitted per feature.

### §3.3 — Gate failure handling

If the `sdd-feature` pipeline exits with a **blocked gate** (em validate exit 1, unresolved
errors after fix attempts):

```
⛔ BLOCKED: <slug>
   Gate: <phase>
   Errors: <summary>

   Options:
   [s] Skip this feature and continue the epic run
   [a] Abort the entire epic run
```

Wait for operator input:
- **`s`** → add `<slug>` to blocked list with error summary; continue to next feature.
- **`a`** → print roll-up report for completed features so far, then exit.

### §3.4 — Post-feature reconcile

```bash
em reconcile <slug>
```

Updates `features.json` status for this slug before moving to the next feature.
(Gracefully degrade if unavailable.)
