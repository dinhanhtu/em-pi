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

Read `ledger-reference.md` for storage layout, JSON entry schema, and op-type reference.

## Actions

### Action: `add`

**Syntax**: `/sdd-behaviors-update add "{rule}" --domain={domain} --feature={feature_id} --priority={P1|P2|P3}`

**Example**: `/sdd-behaviors-update add "User can export data as CSV" --domain=ui --feature=005 --priority=P2`

**Workflow**: Read `references/action-workflows.md` §add.

### Action: `deprecate`

**Syntax**: `/sdd-behaviors-update deprecate {id} --reason="{reason}"`

**Example**: `/sdd-behaviors-update deprecate UI-023 --reason="Feature removed in v2.0"`

**Workflow**: Read `references/action-workflows.md` §deprecate.

### Action: `merge`

**Syntax**: `/sdd-behaviors-update merge {old-id} {surviving-id} --reason="{reason}"`

**Example**: `/sdd-behaviors-update merge UI-005 UI-112 --reason="Consolidated duplicate loading-state rules"`

**Workflow**: Read `references/action-workflows.md` §merge.

### Action: `update`

**Syntax**: `/sdd-behaviors-update update {id} [--field=value ...]`

**Supported fields**: `rule`, `given`, `when`, `then`, `priority`, `owner`, `tags`, `notes`, `source`

**Example**: `/sdd-behaviors-update update UI-089 --priority=P1 --notes="Critical per SRS-v1.4 change"`

**Workflow**: Read `references/action-workflows.md` §update.

### Action: `migrate`

Read `migrate-legacy.md` for the full migration procedure (old flat `behaviors.jsonl` → new ledger layout).

### Action: `materialize`

**Syntax**: `/sdd-behaviors-update materialize`

Rebuilds all view files from the ledger. Run when views are missing, stale, or corrupted.

**Workflow**: Read `references/action-workflows.md` §materialize.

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
