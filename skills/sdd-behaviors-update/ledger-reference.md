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
`em behaviors add|deprecate|merge|update` writes them; the shapes below are for reading the ledger.
Every entry carries `domain` (the CLI copies it from the target). An entry without it fails to parse and is dropped on replay.

### `add` op

```json
{
  "op": "add",
  "id": "UI-043",
  "ts": "YYYY-MM-DD",
  "feature_id": "005",
  "feature_slug": "{directory name under specs/}",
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
{"op": "deprecate", "id": "UI-023", "ts": "YYYY-MM-DD", "domain": "ui", "status": "deprecated", "reason": "Feature removed in v2.0"}
```

### `merge` op (one entry, on the survivor)

```json
{"op": "merge", "id": "UI-112", "ts": "YYYY-MM-DD", "domain": "ui", "supersedes": ["UI-005"], "reason": "...", "notes": "..."}
```

Replay marks each id in `supersedes` as `superseded` with `superseded_by` set to the survivor.

### `update` op

Contains only changed fields plus `op`, `id`, `ts`, `domain`, `reason`.
Supported fields: `rule`, `given`, `when`, `then`, `priority`, `owner`, `tags`, `notes`, `source`

```json
{"op": "update", "id": "UI-089", "ts": "YYYY-MM-DD", "domain": "ui", "priority": "P1", "notes": "Critical per SRS-v1.4 change", "reason": "SRS-v1.4 escalated priority"}
```
