---
name: sdd-fix
description: Diagnose and fix bugs with root cause analysis
tags: [sdd, bugfix, debugging]
---

Diagnose and fix a bug using structured analysis.

## Instructions

1. Use `search_project` to find related code, past fixes, and context around the bug area
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. **Consult `bug_patterns` before diagnosing** — read `.em-sdd/rules.json` and check if the symptom matches a known pattern:
   ```bash
   jq -r '.bug_patterns.patterns[] | "\(.id) - \(.category)\n  symptoms: \(.symptoms)"' .em-sdd/rules.json
   ```
   If a pattern matches: start the RCA from the `check` field of that pattern — skip re-deriving what is already known. State which pattern matched and why.
   If no pattern matches: proceed with full Phase 1 RCA and add a new pattern entry at the end if the root cause proves to be a recurring anti-pattern (3+ similar commits in git log).
4. Use `mcp_run` to inspect the buggy code, logs, and related files
5. Use `list_tasks` to check if this bug is already tracked
6. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-fix", feature_slug: "{slug-if-known}", check_compaction: true })`
   - Apply prior gotchas/mistakes to guide diagnosis

## Bug description

$ARGUMENTS

## Triage: scope the fix first

Before the full RCA pipeline, classify the bug:

- **Mechanical** (unused import, typo, format, off-by-one in a single expression) → use `run_subagent` for a fast patch, skip to Phase 3:
  ```
  run_subagent({ runner: "local", prompt: "Fix this issue:\n<error>\n\nRelevant code:\n<snippet>" })
  ```
- **Logic / design** (wrong algorithm, missing auth check, data race, architectural flaw) → proceed with the full Phase 1 → 3 pipeline below.

When in doubt, use the full pipeline.

## Phase 1: Root Cause Analysis

Produce a `bugfix.md` with:

### Symptoms
- What is the observed behavior?
- What is the expected behavior?
- Steps to reproduce (if determinable from code inspection)

### Investigation
- Use `mcp_run` and `search_project` to trace the code path
- Identify the exact file(s), function(s), and line(s) where the bug originates
- Explain WHY the bug occurs (not just WHERE)

### Root Cause
- Single clear statement of the underlying cause
- Distinguish between the root cause and any symptoms/side effects

### Impact Assessment
- What else could be affected by this bug?
- Are there other callers of the buggy code path?
- Could the fix introduce regressions elsewhere?

## Phase 2: Fix Plan

### Proposed Changes
For each file to modify:
- File path and specific function/line
- What changes and why
- Before/after code snippets

### Regression Checklist
- [ ] Fix addresses root cause, not just symptoms
- [ ] No new code paths left untested
- [ ] Related callers verified for side effects
- [ ] Edge cases from Impact Assessment covered
- [ ] Constitution compliance (no hardcoded paths, no premature abstractions)

## Phase 3: Implementation

**Code Quality (summary — full rules in `.em-sdd/code-quality.md`):**
Follow project style exactly. Keep files small (~200 lines max with multiple responsibilities). Reuse existing components before creating new ones. Delete unused imports, balance all delimiters. Stay in task scope. Comments explain WHY, not WHAT.

1. Derive a slug from the bug (e.g., `fix-rag-connection-leak`)
2. Create `specs/{slug}/bugfix.md` with the analysis from Phase 1 and 2
3. Apply the fix to the source files
4. If a task exists in the board, call `update_task` to mark it `done` with time and notes
5. If no task exists, log the fix so it can be tracked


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
update_task({ notes: "Harness replay: DIVERGED on status (blocked→done) — fix confirmed" })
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

## Rules

- Always investigate before fixing — no blind patches
- Prefer minimal, targeted changes over broad refactors
- If the root cause is unclear after investigation, say so and list hypotheses ranked by likelihood
- If the bug reveals a design flaw that needs a larger refactor, note it but fix the immediate issue first
- Save the analysis to `specs/{slug}/bugfix.md` even for small fixes — future debugging benefits from the paper trail

When finished, report: root cause (one sentence), files changed, and whether any follow-up work is recommended.

## Capture Learning

After the fix is applied, call `record_learning`:

```
record_learning({
  skill: "sdd-fix",
  feature_slug: "{slug}",
  outcome: "success",
  signal_type: "gotcha",
  content: "Root cause: [one sentence]. Fix: [one sentence]. Non-obvious because: [why]",
  context: "file paths and error messages involved",
  agent: "claude"
})
```

Use `signal_type: "mistake"` if the bug was caused by a recurring anti-pattern worth avoiding.
Use `outcome: "friction"` if multiple diagnostic attempts were needed before finding root cause.
