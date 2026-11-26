# Intake Templates — Full Reference

## Step 4a — Greenlight JSON schema and report

Compute SHA-256 for each assessed document:
```bash
sha256sum <file1> <file2> ...
```
Store the results in `source_hashes` (path → hash) so downstream skills can detect requirement drift.

Write `docs/input/.intake-passed.json`:

```json
{
  "status": "ready",
  "assessed_at": "<ISO date>",
  "score": "<N>/14",
  "documents_assessed": ["<list of files>"],
  "source_hashes": {
    "<file-path>": "<sha256>"
  },
  "dimensions": {
    "actors": "present",
    "features": "present",
    "acceptance_criteria": "present",
    "data_model": "present|partial",
    "integrations": "present|partial|n/a",
    "scope_boundary": "present|partial",
    "tech_constraints": "present|partial"
  },
  "requirements_inventory": {
    "path": "docs/input/requirements-inventory.json",
    "count": "<N entries added this run>"
  },
  "notes": "<any advisory observations>"
}
```

Report:
```
✅ INTAKE PASSED — ready for /sdd-feature or /sdd-project-plan
   Score: <N>/14
   Documents: <count> files assessed
   Requirements extracted: <N> → docs/input/requirements-inventory.json
   Advisory: <any non-blocking observations>
▶ Next: /sdd-project-plan (multi-feature) or /sdd-feature <slug> (single feature)
```

## Step 4a.1 — Requirements Inventory entry schema and idempotency rules

Each entry in `docs/input/requirements-inventory.json`:
```json
{
  "id": "REQ-014",
  "text": "One atomic requirement statement, close to the source wording.",
  "source": "docs/input/srs.md:118-121",
  "category": "functional | non-functional | constraint | business-rule",
  "status": "active"
}
```

Idempotency rules:
- Merge into `docs/input/requirements-inventory.json` (a JSON array). Append new entries; never edit or renumber existing ones.
- If a document revision changes a requirement's meaning, add a new entry and mark the old one `"status": "superseded"`, `"superseded_by": "<new-id>"`.
- Assign IDs `REQ-NNN`, sequential across the whole project. If the file already exists, read it first and continue the counter — never renumber existing entries.

## Step 4b — Almost ready report format

```
⚠️ INTAKE: Almost ready — <N> clarification(s) needed before pipeline

1. <specific question about the gap>
2. <specific question about the gap>

Once answered, re-run /sdd-intake to confirm readiness.
```

Questions must be **specific and bounded** — not "tell me more about X" but
"What happens when a user tries to [action] without [precondition]?"

## Step 4c — NOT READY report format

Write `docs/input/clarity-report.md` — read `clarity-report-template.md` for the full document template.

Report to user:
```
❌ INTAKE: NOT READY — <N>/7 dimensions need clarification (<M> questions total)
   Clarity Report written to: docs/input/clarity-report.md
   Critical gaps: <list the ❌ dimensions>

   Share the report with your stakeholder — it includes example answers
   to show them what "enough detail" looks like.

▶ After answers received: update docs/input/, then re-run /sdd-intake
```
