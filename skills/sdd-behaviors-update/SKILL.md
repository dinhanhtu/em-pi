---
name: sdd-behaviors-update
description: Manually add, deprecate, merge, or update behaviors in the project ledger — utility for standalone behavior maintenance
tags: [sdd, behaviors, maintenance, utility]
---

# Behavior Store Update Utility

Manually modify the behavior ledger (`specs/behaviors/ledger.jsonl`) with structured ops.
After every change, views are rematerialized automatically.

## Purpose

Refactors and audits surface behavior gaps that need fixing:
- Undocumented behavior in code → add it
- Obsolete behavior → deprecate it
- Duplicate behaviors → merge them
- Incorrect behavior metadata → update it

This skill appends to the ledger and regenerates views. It never edits existing ledger lines.

## Storage Layout (reminder)

```
specs/behaviors/
  ledger.jsonl          ← append-only source of truth
  views/
    {domain}.jsonl      ← generated active records per domain
    current.jsonl       ← generated full active snapshot
```

## Actions

### Action: `add`

**Syntax**: `/sdd-behaviors-update add "{rule}" --domain={domain} --feature={feature_id} --priority={P1|P2|P3}`

Appends a new `add` op to the ledger.

**Example**:
```
/sdd-behaviors-update add "User can export data as CSV" --domain=ui --feature=005 --priority=P2
```

**Workflow**:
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

### Action: `deprecate`

**Syntax**: `/sdd-behaviors-update deprecate {id} --reason="{reason}"`

Appends a `deprecate` op to the ledger.

**Example**:
```
/sdd-behaviors-update deprecate UI-023 --reason="Feature removed in v2.0"
```

**Workflow**:
1. Verify `{id}` exists and is `active` in `views/current.jsonl`
2. If not found → error with suggestion to check `ledger.jsonl` directly
3. Show proposed ledger entry for confirmation:
   ```json
   {"op": "deprecate", "id": "UI-023", "ts": "YYYY-MM-DD", "notes": "Feature removed in v2.0"}
   ```
4. On approval: append to `ledger.jsonl`, rematerialize views
5. Git commit

### Action: `merge`

**Syntax**: `/sdd-behaviors-update merge {old-id} {surviving-id} --reason="{reason}"`

Marks `old-id` as superseded by `surviving-id`. Appends two ops to the ledger.

**Example**:
```
/sdd-behaviors-update merge UI-005 UI-112 --reason="Consolidated duplicate loading-state rules"
```

**Workflow**:
1. Verify both IDs exist and are `active` in `views/current.jsonl`
2. Show two proposed ledger entries:
   ```json
   {"op": "merge", "id": "UI-005", "ts": "YYYY-MM-DD", "status": "superseded", "superseded_by": "UI-112", "notes": "..."}
   {"op": "merge", "id": "UI-112", "ts": "YYYY-MM-DD", "supersedes": ["UI-005"], "notes": "..."}
   ```
3. On approval: append both, rematerialize views
4. Git commit

### Action: `update`

**Syntax**: `/sdd-behaviors-update update {id} [--field=value ...]`

Appends an `update` op to the ledger with only the changed fields.

**Supported fields**: `rule`, `given`, `when`, `then`, `priority`, `owner`, `tags`, `notes`, `source`

**Example**:
```
/sdd-behaviors-update update UI-089 --priority=P1 --notes="Critical per SRS-v1.4 change"
```

**Workflow**:
1. Read current state of `{id}` from `views/current.jsonl`
2. Show before/after diff for confirmation
3. Proposed ledger entry contains only changed fields + `op`, `id`, `ts`, `reason`:
   ```json
   {"op": "update", "id": "UI-089", "ts": "YYYY-MM-DD", "priority": "P1", "notes": "Critical per SRS-v1.4 change", "reason": "SRS-v1.4 escalated priority"}
   ```
4. On approval: append to `ledger.jsonl`, rematerialize views
5. Git commit

### Action: `migrate`

**Syntax**: `/sdd-behaviors-update migrate`

Migrates a project from the old flat `specs/behaviors.jsonl` layout to the new ledger layout.

**Detects old layout**:
- `specs/behaviors.jsonl` — project-wide flat file
- `specs/{slug}/behaviors.jsonl` — per-feature flat files (any that exist)

**Workflow**:
1. Check if `specs/behaviors/ledger.jsonl` already exists → if so, abort with "already migrated"
2. Collect all old flat files (project-wide + per-feature)
3. For each record, wrap as a ledger op:
   ```json
   {"op": "add", "id": "{original-id}", "ts": "{updated field or today}", "feature_id": "{feature number from slug}", "feature_slug": "{feature field}", "domain": "{domain}", "rule": "{rule}", "given": "{given}", "when": "{when}", "then": "{then}", "source": "{source}", "owner": "{owner}", "priority": "{priority}", "tags": [...], "status": "{status}", "notes": "{notes}"}
   ```
4. Show summary for confirmation: N records from M files
5. On approval:
   - Create `specs/behaviors/` directory
   - Write all ops to `specs/behaviors/ledger.jsonl` (one JSON object per line, no spaces)
   - Materialize views (same as `materialize` action)
   - Rename each old file: `behaviors.jsonl` → `behaviors-snapshot.jsonl`
6. Git commit:
   ```
   git add specs/behaviors/ specs/**/behaviors-snapshot.jsonl specs/behaviors-snapshot.jsonl
   git commit -m "docs(behaviors): migrate flat behaviors.jsonl to ledger layout"
   ```

### Action: `materialize`

**Syntax**: `/sdd-behaviors-update materialize`

Rebuilds all view files from the ledger. Run when views are missing, stale, or corrupted.

**Workflow**:
1. Read entire `ledger.jsonl`
2. Replay all ops in order → build current state map keyed by `id`
3. Filter active records (status = `active`) → group by `domain`
4. Write `views/{domain}.jsonl` for each domain (sorted by id)
5. Write `views/current.jsonl` (all active, sorted by id)
6. Report: count of active behaviors per domain, total

## Safety Rules

- **Never edit ledger lines** — only append. The ledger is an immutable event log
- **ID uniqueness**: scan ledger for max sequence in domain before assigning new ID
- **Validation**: each proposed entry must be valid JSON before appending
- **Git required**: all actions create commits — warn if working tree is dirty
- **Immutability of superseded**: once `status` is `superseded` or `deprecated`, refuse further `update` ops on content fields (`rule`, `given`, `when`, `then`) — emit a new `add` op instead

## Output

After each action, report:
- Op appended (id, op type, fields changed)
- View files updated (count per domain)
- Commit hash
- Reminder to push if needed

## Integration

- Called from `/sdd-refactor` audit when gaps are found
- Called from `/sdd-behavior-audit` to fix divergences
- Called from `/sdd-behaviors` after generating new ops (shared materialization logic)
- Can be invoked standalone for manual behavior maintenance
