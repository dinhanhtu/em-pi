# Action Workflows

Verbatim workflow steps for each `sdd-behaviors-update` action.

## §add

1. Scan `ledger.jsonl` for max sequence number in `{domain}` prefix → assign next ID (e.g. `UI-043`)
2. Prompt for `given`, `when`, `then`, `owner`, `tags`, `source`
3. Show proposed ledger entry for confirmation:
   ```json
   {
     "op": "add",
     "id": "UI-043",
     "ts": "YYYY-MM-DD",
     "feature_id": "005",
     "feature_slug": "{looked up from features.json}",
     "domain": "ui",
     "rule": "User can export data as CSV",
     "given": "...", "when": "...", "then": "...",
     "source": "manual",
     "owner": "...",
     "priority": "P2",
     "tags": [...],
     "status": "active",
     "notes": "Manually added"
   }
   ```
4. On approval: append to `ledger.jsonl`, rematerialize views
5. Git commit:
   ```
   git add specs/behaviors/
   git commit -m "docs(behaviors): add UI-043 - User can export data as CSV"
   ```

## §deprecate

1. Verify `{id}` exists and is `active` in `views/current.jsonl`
2. If not found → error with suggestion to check `ledger.jsonl` directly
3. Show proposed ledger entry for confirmation:
   ```json
   {"op": "deprecate", "id": "UI-023", "ts": "YYYY-MM-DD", "notes": "Feature removed in v2.0"}
   ```
4. On approval: append to `ledger.jsonl`, rematerialize views
5. Git commit

## §merge

1. Verify both IDs exist and are `active` in `views/current.jsonl`
2. Show two proposed ledger entries:
   ```json
   {"op": "merge", "id": "UI-005", "ts": "YYYY-MM-DD", "status": "superseded", "superseded_by": "UI-112", "notes": "..."}
   {"op": "merge", "id": "UI-112", "ts": "YYYY-MM-DD", "supersedes": ["UI-005"], "notes": "..."}
   ```
3. On approval: append both, rematerialize views
4. Git commit

## §update

1. Read current state of `{id}` from `views/current.jsonl`
2. Show before/after diff for confirmation
3. Proposed ledger entry contains only changed fields + `op`, `id`, `ts`, `reason`:
   ```json
   {"op": "update", "id": "UI-089", "ts": "YYYY-MM-DD", "priority": "P1", "notes": "Critical per SRS-v1.4 change", "reason": "SRS-v1.4 escalated priority"}
   ```
4. On approval: append to `ledger.jsonl`, rematerialize views
5. Git commit

## §materialize

1. Read entire `ledger.jsonl`
2. Replay all ops in order → build current state map keyed by `id`
3. Filter active records (status = `active`) → group by `domain`
4. Write `views/{domain}.jsonl` for each domain (sorted by id)
5. Write `views/current.jsonl` (all active, sorted by id)
6. Report: count of active behaviors per domain, total
