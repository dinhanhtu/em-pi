---
name: sdd-behaviors-update
description: Manually add, deprecate, merge, or update behaviors in the project ledger — utility for standalone behavior maintenance
tags: [sdd, behaviors, maintenance, utility]
---

# Behavior Store Update Utility

Modify the behavior ledger (`specs/behaviors/ledger.jsonl`) with `em behaviors`.
Each command validates against the current ledger, appends one entry, and rebuilds the views.

## Purpose

Refactors and audits surface behavior gaps that need fixing:
- Undocumented behavior in code → add it
- Obsolete behavior → deprecate it
- Duplicate behaviors → merge them
- Incorrect behavior metadata → update it

The CLI only appends; it never edits existing ledger lines.

## Storage Layout (reminder)

Read `ledger-reference.md` for storage layout, JSON entry schema, and op-type reference.

## Actions

Run `em behaviors <action>` from the project root. Show the user what will change and get approval first;
each command applies immediately. A refusal prints the reason on stderr and exits 1, with nothing written.

### Action: `add`

```bash
em behaviors add --domain ui --feature 005 --priority P2 \
  --rule "User can export data as CSV" \
  --given "..." --when "..." --then "..." [--owner X] [--tags a,b] [--notes "..."] [--source manual]
```

- `--domain`: `ui`, `api`, `auth`, `business-logic` (`bl`), `data`, `integration` (`int`).
- `--feature`: a feature id (`005`) or slug; resolved against the directories under `specs/`. Unknown or ambiguous → error.
- `--priority`: `P1`, `P2` or `P3` (default `P2`). `--source` defaults to `manual`.
- Assigns the next ID in the domain and prints `Added UI-043`. Empty `rule`/`given`/`when`/`then` are rejected.

### Action: `deprecate`

```bash
em behaviors deprecate UI-023 --reason "Feature removed in v2.0"
```

The behavior must exist and be active.

### Action: `merge`

```bash
em behaviors merge UI-005 UI-112 --reason "Consolidated duplicate loading-state rules"
```

`UI-005` becomes `superseded` (pointing at `UI-112`); `UI-112` stays active. Both must be active.

### Action: `update`

```bash
em behaviors update UI-089 --priority P1 --notes "Critical per SRS-v1.4 change" --reason "SRS-v1.4 escalated priority"
```

Fields: `--rule --given --when --then --priority --owner --tags --notes --source`, plus `--reason` for the change.
At least one field is required. `--tags` replaces the tag list.

### Action: `migrate`

```bash
em behaviors migrate --dry-run   # list the flat files and records, validate, write nothing
em behaviors migrate             # import, rebuild views, rename sources to behaviors-snapshot.jsonl
```

Imports the old flat `specs/behaviors.jsonl` and `specs/<slug>/behaviors.jsonl` files as `add` entries, keeping each id.
Refuses the whole batch (exit 1, nothing written) on a bad JSON line, a domain outside the six, an unknown status,
missing rule/given/when/then, a conflicting repeated id, or an existing `behaviors-snapshot.jsonl`.
Records repeated verbatim across files are imported once.
With a ledger already present it stops ("already migrated"); `--append` imports only legacy ids the ledger lacks.
Show the dry-run summary and get approval before the real run.

### Action: `materialize`

```bash
em behaviors materialize
```

Rebuilds all view files from the ledger. Run when views are missing, stale, or corrupted.

Other reads: `em behaviors query [--domain ui] [--feature 005]` (active behaviors as JSON), `em behaviors next-id <domain>`.
For bulk changes, `em behaviors append` reads entries from stdin (JSON array or JSONL); every entry needs `domain`.

## Safety Rules

- **Never edit ledger lines** — only append. The ledger is an immutable event log
- **IDs and validation** are enforced by the CLI: IDs come from `next-id`, ops on unknown IDs are rejected
- **Never hand-write a ledger line.** Every entry needs `domain`; one without it is silently dropped on replay and the change never takes effect
- **Git required**: all actions create commits — warn if working tree is dirty
- **Immutability of superseded**: once `status` is `superseded` or `deprecated`, refuse further `update` ops on content fields (`rule`, `given`, `when`, `then`) — emit a new `add` op instead

## Output

After each action, report:
- The CLI's result line (e.g. `Deprecated UI-023`) and the active total it prints
- Commit hash
- Reminder to push if needed

## Integration

- Called from `/sdd-refactor` audit when gaps are found
- Called from `/sdd-behavior-audit` to fix divergences
- Called from `/sdd-behaviors` after generating new ops (shared materialization logic)
- Can be invoked standalone for manual behavior maintenance
