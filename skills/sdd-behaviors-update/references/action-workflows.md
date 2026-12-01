# Action Workflows

Workflow steps for each `sdd-behaviors-update` action. The `em behaviors` command does the lookup,
ID assignment, validation, append and view rebuild; the agent gathers input and confirms with the user.

## §add

1. Gather `rule`, `given`, `when`, `then`, and optionally `owner`, `tags`, `notes`, `source`; confirm domain, feature and priority.
2. Preview the ID: `em behaviors next-id {domain}`.
3. Show the proposed behavior to the user for confirmation.
4. On approval run `em behaviors add --domain {domain} --feature {feature} --priority {P} --rule "..." --given "..." --when "..." --then "..."`.
5. Git commit:
   ```
   git add specs/behaviors/
   git commit -m "docs(behaviors): add UI-043 - User can export data as CSV"
   ```

## §deprecate

1. Find the behavior: `em behaviors query --domain {domain}` and look for `{id}`. Not listed → it is missing or already inactive; check `ledger.jsonl`.
2. Confirm with the user, then `em behaviors deprecate {id} --reason "..."`.
3. Git commit.

## §merge

1. Look up both IDs with `em behaviors query`; both must be active.
2. Confirm with the user, then `em behaviors merge {old-id} {surviving-id} --reason "..."`.
3. Git commit.

## §update

1. Read the current state of `{id}` from `em behaviors query`.
2. Show the before/after diff to the user for confirmation.
3. `em behaviors update {id} --priority P1 --notes "..." --reason "..."` with only the changed fields.
4. Git commit.

## §materialize

`em behaviors materialize` replays `ledger.jsonl` in order and writes `views/{domain}.jsonl` (active records, sorted by id)
and `views/current.jsonl`. It prints the active count per domain and the total.
