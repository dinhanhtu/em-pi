# Migrate Sub-Command

**Syntax**: `/sdd-behaviors-update migrate`

Migrates a project from the old flat `specs/behaviors.jsonl` layout to the new ledger layout.
Run this command once. After migration, use the standard add/deprecate/merge/update actions.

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
