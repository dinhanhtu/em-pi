# REQ Coverage Gate — Python Script

Run after saving `spec.md`. Performs a mechanical cross-reference between
`requirements-inventory.json` and the `[REQ-NNN]` citations written into the spec —
not agent judgment.

```bash
python3 - specs/{slug} docs/input/requirements-inventory.json <<'PYEOF'
import json, re, sys
from pathlib import Path

slug_dir = Path(sys.argv[1])
inv_path = Path(sys.argv[2])
spec = (slug_dir / "spec.md").read_text()

if not inv_path.exists():
    print("ℹ️  No requirements-inventory.json found — skipping REQ coverage check.")
    sys.exit(0)

inventory = json.loads(inv_path.read_text())
active_reqs = {e["id"] for e in inventory if e.get("status", "active") == "active"}
if not active_reqs:
    print("ℹ️  Requirements inventory is empty — skipping REQ coverage check.")
    sys.exit(0)

# Every FR line: capture the FR id and its bracketed REQ citation, e.g. "FR-001 [REQ-003, REQ-004]"
fr_lines = re.findall(r'FR-(\d+)[^\n\[]*\[([^\]]*)\]', spec)
all_fr_ids = set(re.findall(r'[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-FR-\d+', spec))

cited_reqs = set()
frs_without_req = []
seen_fr_nums = set()
for fr_num, bracket in fr_lines:
    seen_fr_nums.add(fr_num)
    reqs_here = set(re.findall(r'REQ-\d+', bracket))
    if not reqs_here:
        frs_without_req.append(f"FR-{fr_num}")
    cited_reqs |= reqs_here

# FRs that appear in the doc but were never matched by the citation regex at all (no bracket present)
uncited_fr_nums = {re.search(r'FR-(\d+)', fr).group(1) for fr in all_fr_ids} - seen_fr_nums
frs_without_req += [f"FR-{n}" for n in sorted(uncited_fr_nums)]

missing_reqs = sorted(active_reqs - cited_reqs)

ok = True
if frs_without_req:
    ok = False
    print(f"❌ {len(frs_without_req)} FR(s) with no REQ-ID citation (invented, not traced to SRS):")
    for fid in sorted(set(frs_without_req)):
        print(f"   {fid}")
if missing_reqs:
    ok = False
    print(f"❌ {len(missing_reqs)} REQ(s) from the SRS never cited by any FR (silently dropped):")
    for rid in missing_reqs:
        print(f"   {rid}")

if not ok:
    print()
    print("Fix: for each orphan FR, either cite its real REQ-ID(s) or add a")
    print("     [NEEDS CLARIFICATION] marker if it isn't actually in the SRS.")
    print("     For each missing REQ, add an FR that covers it, or write a justification")
    print("     in req-coverage.md under 'Justifications' (e.g. covered by NFR, out of scope).")
    sys.exit(1)

print(f"✅ REQ coverage: {len(active_reqs)}/{len(active_reqs)} REQs cited, 0 orphan FRs.")
PYEOF
```
