# FR Coverage Check Script

Invocation (run from the project root):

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

Exit codes: **1** → pipeline STOPS (add missing TCs or add FR IDs to existing TC `Notes` fields, then re-run until exit 0). **0** → proceed to Step 5.

Works for any project, any language, any feature size — only needs `spec.md` (with FR IDs) and `testcases.json` (with `Notes` fields).
