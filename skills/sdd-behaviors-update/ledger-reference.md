# Ledger Reference

## Storage Layout

```
specs/behaviors/
  ledger.jsonl          ← append-only source of truth
  views/
    {domain}.jsonl      ← generated active records per domain
    current.jsonl       ← generated full active snapshot
```

## Ledger Op Entry Formats

All entries are single-line JSON objects appended to `specs/behaviors/ledger.jsonl`.

### `add` op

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

### `deprecate` op

```json
{"op": "deprecate", "id": "UI-023", "ts": "YYYY-MM-DD", "notes": "Feature removed in v2.0"}
```

### `merge` op (two entries, append both)

```json
{"op": "merge", "id": "UI-005", "ts": "YYYY-MM-DD", "status": "superseded", "superseded_by": "UI-112", "notes": "..."}
{"op": "merge", "id": "UI-112", "ts": "YYYY-MM-DD", "supersedes": ["UI-005"], "notes": "..."}
```

### `update` op

Contains only changed fields plus `op`, `id`, `ts`, `reason`.
Supported fields: `rule`, `given`, `when`, `then`, `priority`, `owner`, `tags`, `notes`, `source`

```json
{"op": "update", "id": "UI-089", "ts": "YYYY-MM-DD", "priority": "P1", "notes": "Critical per SRS-v1.4 change", "reason": "SRS-v1.4 escalated priority"}
```
