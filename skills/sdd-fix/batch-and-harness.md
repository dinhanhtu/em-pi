## Phase 3b: Harness Verification (when cassettes exist)

After the fix is applied, tests pass, and the commit is made:

**Step 1 — Check for cassettes:**
```bash
ls tests/sim/cassettes/<slug>/ 2>/dev/null | head -5
```

**If cassettes exist** (a prior `em sim record` was run for this slug):

```bash
em sim replay <slug>   # offline, 0 tokens, ~5 seconds
```

Interpret the verdict:

| Verdict | Meaning | Action |
|---|---|---|
| `MATCH` | Fix did not change agent output | The fix likely targets infrastructure/config, not what the agent sees. If you expected the agent's output to change, the fix may not be reaching the prompt — investigate context assembly. |
| `DIVERGED on status: blocked→done` | Fix resolved a BLOCKED response | ✅ Fix confirmed at the harness level. The agent now produces output where it previously couldn't. |
| `DIVERGED on status: failed→done` | Fix resolved a verify/test failure | ✅ Fix confirmed. The agent's output now passes the gate it previously failed. |
| `DIVERGED on unexpected fields` | Fix changed something unintended | Inspect the divergence report. Files changed unexpectedly or an unrelated task's output shifted — may indicate the fix was broader than intended. |
| `INCOMPLETE` | Cassettes missing for some tasks | The cassette set is from an older run. Re-record: `em sim record <slug>` then re-replay. |

Commit the replay report:
```bash
git add .em-sdd/sim/runs/   # gitignored — do not commit run output
# Instead, note the verdict in the task update:
em update-task <TASK-ID> --notes "Harness replay: DIVERGED on status (blocked→done) — fix confirmed"
```

**If no cassettes exist** (first time working on this slug):
```bash
em sim record <slug>   # optional — re-runs implement with recording enabled
                       # creates tests/sim/cassettes/<slug>/ as a future baseline
```
Skip if the feature is not expected to be revisited.

**Why this matters**: replay catches the difference between "the code is fixed" and
"the harness now produces correct output". A fix that repairs a database query but
doesn't change what the agent writes will show MATCH — reminding you to also update
the system prompt or context so the agent knows about the fix.

## Batch Mode — Audit Findings List

Invoked as: `sdd-fix --batch <audit-report.md>` or when `$ARGUMENTS` is a path to an
audit report (e.g. `docs/input/audit-*.md` or `specs/<slug>/ac-coverage.md`).

This mode processes multiple findings in one session rather than one bug at a time.

### Step 1: Load and triage all findings

Read the audit report. For each finding:

| Lane | Criteria | Action |
|------|----------|--------|
| **XS** | Mechanical: label typo, missing blank line, wrong constant | Apply inline; no bugfix.md; commit immediately |
| **S** | Logic change ≤40 lines, ≤3 files, single layer | Apply with minimal Phase 1 note; one commit per finding |
| **ML** | Cross-layer, schema change, new query, interface change | Write `docs/input/<slug>-<finding-id>.md` idea file; do NOT implement here → defer to `/sdd-feature` |

### Step 2: Sort by dependency

Apply fixes in this order to avoid conflicts:
1. XS fixes first (no logic, zero risk of interaction)
2. S fixes in dependency order (BE helpers before FE callers)
3. ML findings → write idea files; no code changes

### Step 3: For each XS/S finding

1. State the finding ID, severity, and the one-sentence root cause
2. Apply the fix (follow Phase 2–3 of the standard pipeline)
3. Run lint on changed files only
4. Run the affected test module (baseline already known from pre-flight)
5. Commit: `fix(<scope>): <finding-id> — <one-line description>`

### Step 4: Report

```
Batch fix complete — <slug> audit findings

Applied (N):
  [F01] XS — <title> — fix(<scope>): ...  @ <sha>
  [F03] S  — <title> — fix(<scope>): ...  @ <sha>

Deferred to /sdd-feature (N):
  [F05] ML — <title> → docs/input/<slug>-f05.md

Skipped (N): [list with reason]
```

