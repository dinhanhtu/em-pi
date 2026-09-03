---
name: sdd-testcases
description: Generate manual test cases (testcases.json) from a feature spec's acceptance scenarios — ITSM/test-management compatible, exportable to CSV via sdd-export-tests
tags: [sdd, qa, testcases]
---

Generate the `testcases` phase artifact for a feature: a `testcases.json` file derived from the
spec's user stories and acceptance scenarios, plus a `tc-coverage.md` matrix proving every FR is
accounted for.

## Instructions

### Step 0 — Build the coverage target list (mandatory before writing any TC)

Extract every testable item from the spec — this is the checklist you must fully cover:

```bash
# All FR IDs
grep -oE '{PROJ}-[A-Z]+-FR-[0-9]+' specs/{slug}/spec.md | sort -u
# All User Story IDs
grep -oE '### User Story [0-9]+' specs/{slug}/spec.md
# All named Edge Cases
grep -A1 '### Edge Cases' specs/{slug}/spec.md | grep -v '^--$'
```

Write a scratch list:
```
Coverage targets:
  FRs:         FR-001, FR-002 … FR-NNN  (N total)
  User stories: US1 … USN
  Edge cases:   N named
```

**Never skip this step.** Silent FR gaps — where a test looks complete but entire FRs have no
test case — are the primary source of "implemented but untested" production bugs.

### Step 1 — Read inputs

1. Read the spec: `cat specs/{slug}/spec.md` — collect every User Story, Acceptance Scenario
   (Given/When/Then), and Edge Case.
2. Read the structure template: `em template testcases`.

For this phase, pull from any input docs: **edge cases, business rules, validation and error states**.
Use `em doc map docs/input/<ticket>` if not already built, then read only the sections you need.

### Step 2 — Generate test cases

Map every item from the Step 0 list to at least one test case before writing any:

- One test case per acceptance scenario (minimum); add cases for edge cases worth manual verification.
- IDs sequential `TC-001…`; fields:
  - `ID`, `Scenario` (story/flow name), `Testcase description`
  - `Priority` (inherit the story's P1/P2/P3)
  - `Tags`: `@smoke` (happy path), `@critical` (P1 correctness), `@boundary` (BVA), `@e2e` (cross-feature)
  - `Pre-condition` (the Given), `Test steps` (numbered, from the When)
  - `Expected result` (the Then), `Actual result` (empty), `Status` (`"Not Run"`), `Tester` (empty)
  - `Notes`: **required** — list every US# and FR-NNN this TC covers (e.g. `"FR-027, FR-028, BH-134"`)
- Add at least one `@e2e` test case for every feature with ≥2 user stories that interact.

### Step 3 — Write `testcases.json`

Write the JSON array to `specs/{slug}/testcases.json` (valid JSON, no trailing commas).

### Step 4 — Gate

```bash
em validate {slug} testcases   # exit 0 = pass
```

Fix any errors (invalid JSON, missing required fields: `ID`, `Testcase description`, `Test steps`,
`Expected result`) and re-run until exit 0.

### Step 4b — Automated FR coverage check (deterministic, runs on every project)

After the gate passes, run this script to mechanically verify every FR from the spec is referenced
in at least one TC's `Notes` field. This check is **not agent judgment** — it is a deterministic
cross-reference that cannot be fooled by well-written prose.

```bash
python3 - specs/{slug} <<'PYEOF'
import json, re, sys
from pathlib import Path

slug_dir = Path(sys.argv[1])
spec = (slug_dir / "spec.md").read_text()
tcs  = json.loads((slug_dir / "testcases.json").read_text())

# Extract every FR ID from the spec (e.g. RO-MLDD-FR-001 or PROJ-FEAT-FR-027)
spec_frs = set(re.findall(r'[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-FR-\d+', spec))
if not spec_frs:
    print("ℹ️  No FR IDs found in spec.md — skipping coverage check.")
    sys.exit(0)

# Extract every FR referenced in any TC's Notes field
covered_frs = set()
for tc in tcs:
    notes = tc.get("Notes", "") or ""
    # Match short form (FR-001) or full form (RO-MLDD-FR-001)
    for m in re.findall(r'(?:[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-)?FR-(\d+)', notes):
        # Normalise to a number so FR-001 matches RO-MLDD-FR-001
        covered_frs.add(int(m))

spec_fr_nums = {int(re.search(r'FR-(\d+)', fr).group(1)) for fr in spec_frs}
missing_nums = sorted(spec_fr_nums - covered_frs)

if missing_nums:
    # Reconstruct full IDs for the report
    prefix = next(iter(spec_frs)).rsplit('-FR-', 1)[0]
    missing_ids = [f"{prefix}-FR-{n:03d}" for n in missing_nums]
    print(f"❌ COVERAGE GAP — {len(missing_ids)} FR(s) have no TC in Notes:")
    for fid in missing_ids:
        print(f"   {fid}")
    print()
    print("Fix: add a test case for each missing FR, OR add the FR to an existing TC's Notes field")
    print("     AND document the justification in tc-coverage.md under 'Justifications'.")
    sys.exit(1)

print(f"✅ FR coverage: {len(spec_fr_nums)}/{len(spec_fr_nums)} — all FRs referenced in at least one TC.")
PYEOF
```

- **Exit 1** → pipeline STOPS. Add missing TCs or add FR IDs to existing TC `Notes` fields, then
  re-run Step 4b until it exits 0.
- **Exit 0** → proceed to Step 5.

This script works for **any project, any language, any feature size** — it only needs
`spec.md` (with FR IDs) and `testcases.json` (with `Notes` fields).

### Step 5 — Produce the coverage matrix

Write `specs/{slug}/tc-coverage.md`:

```markdown
# Test Case Coverage Matrix — {slug}

Generated: {date}

## FR Coverage

| FR ID | Description (short) | Covered by | Status |
|-------|--------------------|-----------:|--------|
| {PROJ}-FEAT-FR-001 | … | TC-001, TC-007 | ✅ |
| {PROJ}-FEAT-FR-027 | … | — | ❌ MISSING |

## User Story Coverage

| US | Test cases | Status |
|----|-----------|--------|
| US1 | TC-001, TC-002 | ✅ |

## Edge Case Coverage

| Edge case | Test case | Status |
|-----------|-----------|--------|
| <name> | TC-XYZ | ✅ |

## Summary
- FRs covered: N / N
- User stories covered: N / N
- Edge cases covered: N / N
- ❌ Missing coverage: [list or "none"]

## Justifications for FRs without a dedicated TC

- **FR-NNN**: <one sentence why no standalone TC is needed, and which TC implicitly covers it>
```

**Any ❌ MISSING row must be resolved before advancing.** Either:
- Add the missing test case (preferred), OR
- Write a justification explaining which existing TC covers it implicitly (e.g. static labels,
  NFR enforcement, counted via smoke test).

Do NOT advance to the next pipeline phase while `tc-coverage.md` has unresolved ❌ rows.

## Feature

$ARGUMENTS

## Rules

- **Step 0 is mandatory** — enumerate every FR, US, and Edge Case from the spec *before* writing
  any TC. Never start with the acceptance scenarios and assume you'll catch everything.
- Every FR must appear in `tc-coverage.md` with a TC reference or a written justification.
  "Covered implicitly by TC-NNN" is valid only when TC-NNN's `Notes` field actually lists that FR.
- `Tags` field is required on every TC — it drives QA triage (smoke vs full regression).
- Execution fields stay empty/default: `Actual result` empty, `Tester` empty, `Status` = `"Not Run"`.
- Do not invent functionality not in the spec — test cases cover the spec, nothing more.
- Recommend `/sdd-export-tests {slug}` afterwards when the team needs a CSV for ITSM/test tools.

When finished, report: **total TCs, FR coverage (N/N), any unresolved gaps**, path to
`testcases.json` and `tc-coverage.md`, gate result.
