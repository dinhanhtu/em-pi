# MODE B — Lifecycle DB Migration (Full Reference)

Bring an existing `lifecycle.db` forward to the task model from commit `8718195` ("sub-task support +
new-scheme task parsing"). Example: `/home/travis/Develop/koufu/.em-sdd/data/lifecycle.db`.
Works on **any** project's `.em-sdd/data/lifecycle.db`.

## What changed (and what didn't)

- **Schema migration is automatic.** `rust-core/src/db/migrations` runs on every open (`init_db`); the
  `parent_task_id` / `contract_id` columns already exist — do **not** re-add them.
- **The data is what's stale.** Rows imported before the current parser have `parent_task_id` and
  `contract_id` left `NULL`, even when the `task_id` is a dotted sub-task (`CKK-AUTH-BE-001.1`) or the
  description still carries an inline `[CT:<id>]` tag. The parent⇄child roll-up only runs when a child's
  status changes, so sub-task parents show wrong done/total badges until the links exist.
- **A fully pre-scheme project needs more than a backfill.** If every id is still legacy `{slug}-T###`
  *and* the `tasks.md` files were never regenerated (no PROJ / Feature Code declared), there are no
  new-scheme ids to link or reconcile against — the markdown must be **re-schemed first** (**B0**)
  before any db reconcile is meaningful. This is the common case for old projects.
- **Only `sdd_tasks` is affected.** `project_tasks` (the War Room execution log) is untouched — leave
  it alone.

## Canonical rules (the command and the importer share them)

From `rust-core/src/task_import.rs`:
- New-scheme id: `{PROJ}-{FEAT}-{LAYER}-{NNN}` with an optional `.N` sub-task suffix. Legacy id `T\d+` is
  stored namespaced as `{slug}-T001`.
- `parent_task_id` = a non-legacy id's substring before its **last** dot; `NULL` otherwise.
- `contract_id` = the value inside a `[CT:<id>]` tag (description first, then notes); `NULL` otherwise.

Roll-up (`TaskRepo::rollup_parent`): all children `done` → parent `done`; any child started/done but
not all done → parent `in-progress`; otherwise `todo`.

## WORKFLOW

**B1–B4, B6 — one command.** `$ARGUMENTS` gives the project root (`em --root <path>`).
```bash
em migrate task-links            # assess: counts, then one line per row it would patch (writes nothing)
em migrate task-links --apply    # snapshot lifecycle.db, backfill, roll parents up, verify
```
- It refuses when `.em-sdd/data/lifecycle.db` does not exist. Stop `em` first if it is serving that db.
- The first line gives `parent_task_id to set`, `contract_id to set` and `legacy T### ids`.
- `--apply` snapshots the db to `lifecycle.db.bak-pre-scheme-migration` (a numbered name if one exists),
  fills only empty slots through the task repo (so the git-tracked task log records the change and every
  runtime column survives), then rolls every parent's status up from its children.
- It ends with `orphan_children=N ct_still_missing=M`; expect both `0`. An orphan child is listed with
  the parent id that is not on the board. A second run reports `nothing to backfill`.
- Rollback: stop em, `cp <db>.bak-pre-scheme-migration <db>`.

**Route.** After the assess run, also probe whether the **markdown** is already re-schemed and whether
the project even has the codes:
```bash
grep -rlqE '[A-Z]{2,}-[A-Z0-9]+-(BE|FE|AND|IOS|INFRA|DATA|QA|DOC)-[0-9]' "$ROOT"/specs/*/tasks.md && echo "md=new-scheme" || echo "md=legacy"
grep -qiE 'Project Code \(PROJ\)' "$ROOT/specs/constitution.md" && echo "PROJ=declared" || echo "PROJ=missing"
```
- `to set` > 0 (ids already new-scheme, links unpopulated) → `--apply` (**B4**, lossless in-place backfill).
- `legacy T### ids` > 0 **and** `md=new-scheme` (markdown re-schemed, db still legacy) → **B5** (reconcile db ↔ md).
- `legacy T### ids` > 0 **and** `md=legacy` (nothing re-schemed yet — the common case) → **B0** (full re-scheme),
  then **B5** to reconcile, then `em migrate task-links --apply` for any sub-task links.

**B0 — Full re-scheme (pre-scheme project → new globally-unique ids).** Use when both the db **and**
the `tasks.md` files are still legacy `T###` (and likely no PROJ/Feature Code exists). This rewrites
identifiers, so it needs author decisions the db can't supply — **propose them and get approval before
writing anything.** The legacy tasks carry enough signal to derive the rest.

1. **Establish PROJ.** If `Project Code (PROJ)` is missing from `specs/constitution.md`,
   propose a short uppercase code (e.g. "Koufu" → `KOU`) and add it via `/sdd-constitution` (or a
   direct edit). Confirm it doesn't collide with another active project. Constant for the whole project.
2. **Assign FEAT per feature.** For each `specs/{slug}/`, mint a short uppercase Feature Code from the
   name (`campaign-management` → `CAMP`, `loyalty-points-engine` → `LOYP`); keep unique. Write it into
   each `spec.md` front matter (`**Feature Code (FEAT)**`). Present the full slug→FEAT table for approval.
3. **Derive LAYER + NNN per task** from the legacy line (don't guess blindly — read the path/verb):
   - file path / verb → LAYER: `backend/…`, API routes → `BE`; `cms/…`, `frontend/…`, `*.tsx` → `FE`;
     `android/…` → `AND`; `ios/…` → `IOS`; Prisma/migrations/schema → `DATA`; setup/CI/docker/branch →
     `INFRA`; tests → `QA`; docs → `DOC`. When ambiguous, mark `[NEEDS CLARIFICATION: layer?]` and ask.
   - keep `[P]`, `[US#]`, and any `[CT:…]` tags; carry `done/todo` from the checkbox.
   - NNN = zero-padded counter that **resets per (FEAT, LAYER)**, assigned in file order.
   - new id = `{PROJ}-{FEAT}-{LAYER}-{NNN}` (e.g. `KOU-CAMP-BE-001`). Record the **old→new map**
     (`{slug}-T001 → KOU-CAMP-INFRA-001`) per feature — B5 needs it to carry runtime state.
4. **Rewrite each `tasks.md`** in place, replacing every legacy id with its new id (preserve order,
   indentation, tags, descriptions, and phase headings). This is the new-scheme source B5 reconciles
   against. Prefer a local LLM for this repetitive transform (see project AI rules); verify a sample.
5. Proceed to **B5** using the old→new map to move `status / time_spent_mins / *_tokens / assigned_to /
   notes / git_user_*` from each old `{slug}-T###` row onto its new id, then **B4** for any sub-tasks.

> Re-scheme is **not idempotent** by nature (ids change once). Guard it: if `md=new-scheme` already,
> skip B0. Always keep the `em migrate task-links` snapshot and the old→new map file until you've verified the board.

**B4 — In-place backfill** is `em migrate task-links --apply` above (idempotent; only touches empty slots).

**B5 — Legacy `T###` ids (re-parse, reconcile, preserve state).** Runs when legacy ids remain and the
`specs/{slug}/tasks.md` is in the new scheme — either because the project was already half-migrated, or
because **B0** just re-schemed it. The id changes (`{slug}-T001` → `KOU-CAMP-BE-001`), so a plain
re-import would orphan runtime state. No command does this reconcile yet, and it must not be done with
hand-written SQL, so go through the CLI:
1. Snapshot the old rows per feature (`em tasks -f <slug> --status all --json`), keyed by **normalized description**
   (lowercased, `[P]`/`[US#]`/`[CT:]` stripped), carrying `status, time_spent_mins, assigned_to, notes,
   *_tokens, git_user_*`. Copy the db first (`cp lifecycle.db lifecycle.db.bak-pre-reconcile`).
2. `em import-tasks <slug>` parses the new `tasks.md` with the current rules and creates the new-scheme rows.
   It restores only `done/todo` from the checkbox, so it drops in-progress, time, tokens and notes.
3. Match new↔old: if B0 produced an **old→new map**, use it directly (exact). Otherwise match by
   normalized description within the feature (fall back to phase + file order). Replay the old runtime
   values onto each matched new row with `em update-task <new-id> --status … --time … --tokens … --notes …`
   (`assigned_to` and `git_user_*` have no flag and are not carried).
4. **List** any unmatched new row (genuinely new) or old row (renamed/removed) — never drop silently.
   Legacy rows are left on the board until the user approves removing them.
5. Run `em migrate task-links --apply` for any sub-task links.

**B6 — Verify.** `em migrate task-links` (no flag) must report `to set: 0 … 0`, and its `orphan_children=0 ct_still_missing=0` line. Boot the server; confirm sub-tasks nest under parents with correct done/total badges.

**B7 — Report.**
```
🗄️  MIGRATED: <db path>   (backup: <db>.bak-pre-scheme-migration)
   Path taken: <B4 backfill | B5 reconcile | B0 re-scheme → B5>
   PROJ <code> · features re-schemed <n> · tasks.md rewritten <n>   (B0 only)
   Rows <total> · parent_task_id +<n> · contract_id +<n> (desc <a>/notes <b>)
   Parent statuses rolled up: <n> · Legacy T### reconciled: <n> (unmatched old <…> / new <…>)
   Integrity: orphan_children=0 · ct_still_missing=0
✅ Restart server & verify the taskboard. Rollback: cp <db>.bak-... <db> (+ git restore tasks.md for B0)
```
