# Intake Templates — Full Reference

## Greenlight JSON schema and report

`em intake gate --apply` writes `docs/input/.intake-passed.json` and computes the SHA-256 of
every assessed document itself (`source_hashes`, path → hash), so downstream skills can detect
requirement drift with `em intake check`. Do not write it by hand. Shape:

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
    "tech_constraints": "present|partial|n/a"
  },
  "requirements_inventory": {
    "path": "docs/input/requirements-inventory.json",
    "count": "<N active requirements in the inventory>"
  },
  "classifier": "fast-pass (only when --classifier was given)",
  "notes": "<--notes text, if any>"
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

## Requirements Inventory entry schema and idempotency rules

`em intake inventory add` writes `docs/input/requirements-inventory.json`. You supply
`{text, source, category}` (and optionally `supersedes`); the command adds `id` and `status`.
Each stored entry:
```json
{
  "id": "REQ-014",
  "text": "One atomic requirement statement, close to the source wording.",
  "source": "docs/input/srs.md:118-121",
  "category": "functional | non-functional | constraint | business-rule",
  "status": "active"
}
```

Rules enforced by `em intake inventory add`:
- The file is a JSON array. New entries are appended; existing ones are never edited or renumbered.
- IDs are `REQ-NNN`, sequential across the whole project, continuing from the highest existing id.
- An entry with the same `source` and (whitespace-normalised) `text` as an existing one is skipped, so re-running is safe.
- `"supersedes": "REQ-014"` marks that active entry `"status": "superseded"` with `"superseded_by": "<new-id>"`. Use it when a document revision changes a requirement's meaning.
- `source` is `path:start-end` or `path:line`, relative, inside the file's line count. One invalid entry rejects the whole batch.
- `em intake inventory check` validates ids, categories, supersession links and that active citations still resolve.

## Lightweight ask — almost ready report format

```
⚠️ INTAKE: Almost ready — <N> clarification(s) needed before pipeline

1. <specific question about the gap>
2. <specific question about the gap>

Once answered, re-run /sdd-intake to confirm readiness.
```

Questions must be **specific and bounded** — not "tell me more about X" but
"What happens when a user tries to [action] without [precondition]?"

## Clarity Report — NOT READY report format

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
