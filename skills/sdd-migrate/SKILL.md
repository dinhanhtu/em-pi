---
name: sdd-migrate
description: Migrate anything into the project's current SDD format — planning artifacts (feature list, PRD, plan, task dump, Jira/Trello/Notion export) into features.json/features.md + spec folders, OR a project's lifecycle.db task data into the new globally-unique ID scheme
tags: [sdd, migration, import, backlog, planning, database, tasks]
---

# SDD Migrate — Bring Anything into the Current Format

Convert a legacy input into this project's Spec-Driven Development (SDD) format. Two modes:

- **A · Artifact migration** — an arbitrary planning document (feature backlog, PRD, roadmap, plan,
  flat task list, or a Jira / Trello / Linear / Notion / GitHub-issues export) → `specs/features.json`
  + `specs/features.md` and/or per-feature spec folders. The canonical output to imitate is a backlog
  like `/home/travis/Develop/koufu/specs/features.md` plus the folders beside it.
- **B · Lifecycle DB migration** — a project's `.em-sdd/data/lifecycle.db` `sdd_tasks` data →
  the new globally-unique ID scheme introduced at commit `8718195` (backfill `parent_task_id` /
  `contract_id`, roll up sub-task status), **preserving** runtime state.

You are **transforming, not authoring** — preserve the source's intent, names, IDs, ordering, and
runtime state. Don't invent data the source doesn't imply. Flag genuine gaps with
`[NEEDS CLARIFICATION: …]` rather than filling them silently.

## Input & routing

`$ARGUMENTS` is the source — a file path, directory, URL, pasted content, or a project root. If empty,
ask for it. Then pick the mode:

- ends in `.db`, or is a project root containing `.em-sdd/data/lifecycle.db`, and the intent is
  task **data** → **Mode B** (jump to "MODE B").
- a markdown/doc/export, or a project's `specs/` planning content → **Mode A** (continue below).

Read files ≤500 lines directly; for larger or many files use `search_project` / `mcp_run`
(`cat`, `sed -n`) to read in ranges.

## MODE A — Artifact migration

### WORKFLOW

### Step 1 — Load the target format

These define "current format" — read them so the output matches exactly:

```bash
cat specs/constitution.md | head -20      # PROJ code (e.g. AIW) + principles
em template spec             # per-feature spec structure + ID scheme
em template tasks             # task ID scheme + layer codes
ls specs/ 2>/dev/null && cat specs/features.json 2>/dev/null | head -40   # existing backlog (merge target)
```

Capture **PROJ** from the constitution (`Project Code (PROJ)`). Every generated ID is
`{PROJ}-{FEAT}-{KIND}-{NNN}`.

### Step 2 — Read and classify the source

Read the artifact, then classify its shape — this decides what you emit:

| Source shape | Signals | Emit |
|---|---|---|
| **Project backlog / roadmap** | many features, epics, priorities, a feature list | `specs/features.json` + `specs/features.md` |
| **Single feature / PRD / user-story doc** | one cohesive feature, requirements, acceptance criteria | `specs/{slug}/spec.md` (+ backlog entry) |
| **Plan / design doc** | architecture, tech choices, phases for one feature | `specs/{slug}/plan.md` (+ spec if missing) |
| **Flat task list / issue export** | checkboxes, tickets, "TODO" items | group into features → backlog, or `specs/{slug}/tasks.md` if one feature |

Mixed artifacts produce more than one of the above. When unsure which, state your reading and ask.

### Step 3 — Map source → SDD

**Codes & IDs**
- **PROJ**: from constitution (constant).
- **FEAT**: a short uppercase token per feature (e.g. `AUTH`, `PAY`). Derive from the feature name;
  keep unique across the backlog.
- **slug**: kebab-case from the feature name (`Consumer SMS OTP Auth` → `consumer-sms-auth`).
- **FR / SC**: functional requirements / success criteria, numbered per (FEAT, KIND), resetting at `001`.
- **Tasks**: `{PROJ}-{FEAT}-{LAYER}-{NNN}`, LAYER ∈ BE/FE/AND/IOS/INFRA/DATA/QA/DOC.

**Field mapping (be generous about synonyms):**
- priority: `P0/critical/must` → `P1`; `should/important` → `P2`; `could/nice-to-have/later` → `P3`.
- complexity/estimate: story points or size words → `S` (<1d) / `M` (1–3d) / `L` (3–7d) / `XL` (>1wk).
- status: `done/closed/shipped` → `done`; `wip/doing/in review` → `in-progress`; everything else → `not-started`.
- a ticket's title → feature/story name; description/body → description; comments/labels → `notes`.

### Step 4 — Generate output

**`specs/features.json`** (machine source of truth):
```json
{
  "project": { "name": "...", "summary": "...", "totalFeatures": 0, "p1Count": 0, "p2Count": 0, "p3Count": 0 },
  "epics": [
    { "id": "EPIC-01", "name": "...", "description": "...",
      "features": [
        { "id": "FEAT-001", "slug": "feature-slug", "name": "...", "description": "one sentence",
          "priority": "P1", "complexity": "M", "epicId": "EPIC-01", "status": "not-started", "notes": "" }
      ] }
  ]
}
```

**`specs/features.md`** (human view — match this layout exactly):
```markdown
# Feature Backlog: <Project Name>

> <summary>

**Generated:** <YYYY-MM-DD>  
**Total Features:** N (P1: x, P2: y, P3: z)

---

## EPIC-01: <Epic Name>

<epic description>

| ID | Feature | Priority | Complexity | Status |
|---|---|---|---|---|
| FEAT-001 | [<Name>](specs/<slug>/) | P1 | M | ✅ done |

### FEAT-001: <Name>

**Slug:** `<slug>`  
**Priority:** P1 · **Complexity:** M  
**Status:** done  

<one-sentence description>

> **Notes:** <notes, or omit the line if none>
```
Status emoji: `done` → ✅, `in-progress` → 🔄, `not-started` → ⬜.

**Per-feature `specs/{slug}/spec.md`** — only when the source carries enough detail (requirements,
acceptance criteria, user flows) for a real spec. Follow `spec-template.md`: User Stories with
priorities + Given/When/Then scenarios, `{PROJ}-{FEAT}-FR-NNN` requirements, Key Entities, Edge Cases,
Success Criteria, Assumptions. If the source only gives a title + one line, create the backlog entry
**only** and leave spec generation to `/sdd-specify`.

### Step 5 — Merge, don't clobber

- If `specs/features.json` exists, **merge**: keep existing FEAT IDs/slugs/statuses, append new
  features with the next free IDs, never renumber existing ones. Report adds vs. updates.
- Never overwrite an existing `specs/{slug}/spec.md`, `plan.md`, or `tasks.md`. If one exists, show a
  diff summary and ask before changing it.
- Preserve any `done`/`in-progress` status from the source over a default `not-started`.

### Step 6 — Verify

```bash
cat specs/features.md
jq '.epics[].features | length' specs/features.json   # sanity-count features per epic
```
Check: unique slugs, every feature has an epic, P1 ⊆ true MVP (not everything), counts in the header
match the table rows.

### Step 7 — Report

```
📥 MIGRATED: <source> → SDD format

   Source shape: <backlog | feature | plan | task-list | mixed>
   PROJ: <code>

📊 RESULT
   Epics:    N
   Features: N  (P1: x · P2: y · P3: z)   [+A new, ~U updated]
   Specs scaffolded: <slugs or "none — run /sdd-specify">
   NEEDS CLARIFICATION: <count> (see inline tags)

✅ Next steps:
   - Review specs/features.md
   - /sdd-specify <slug>   — flesh out a feature into a full spec
   - Import to dashboard:  POST /api/project/import (or the dashboard UI)
```

### Mode A rules

- Mirror the koufu reference layout precisely — the dashboard and `/sdd-specify` parse it.
- Idempotent: re-running on the same source must not duplicate features or renumber IDs.
- Don't fabricate priorities, estimates, or requirements the source doesn't support — infer
  conservatively and mark uncertainty with `[NEEDS CLARIFICATION: …]`.
- Keep features atomic: split a source "feature" that bundles unrelated capabilities; note the split.
- Stay in scope — migrate the artifact; don't redesign the project or touch code.

---

## MODE B — Lifecycle DB migration

Bring an existing `lifecycle.db` forward to the task model from commit `8718195` ("sub-task support +
new-scheme task parsing"). Example: `/home/travis/Develop/koufu/.em-sdd/data/lifecycle.db`.
Works on **any** project's `.em-sdd/data/lifecycle.db`.

### What changed (and what didn't)

- **Schema migration is automatic.** `core/db.js:51-65` runs idempotent `ALTER TABLE sdd_tasks ADD
  COLUMN …` for `parent_task_id` / `contract_id` (and token / git-user columns) on every open. The
  *columns* already exist — do **not** re-add them as new work.
- **The data is what's stale.** Rows imported before the new parser have `parent_task_id` and
  `contract_id` left `NULL`, even when the `task_id` is a dotted sub-task (`CKK-AUTH-BE-001.1`) or the
  description still carries an inline `[CT:<id>]` tag. The board's parent⇄child roll-up
  (`applyStatusHierarchy`, `server/internal/routes/tasks.js:188-247` / `448-469`) is a no-op until
  `parent_task_id` is populated, so sub-task parents show wrong done/total badges.
- **A fully pre-scheme project needs more than a backfill.** If every id is still legacy `{slug}-T###`
  *and* the `tasks.md` files were never regenerated (no PROJ / Feature Code declared), there are no
  new-scheme ids to link or reconcile against — the markdown must be **re-schemed first** (**B0**)
  before any db reconcile is meaningful. This is the common case for old projects.
- **Only `sdd_tasks` is affected.** `project_tasks` (the War Room execution log) is untouched — leave
  it alone.

### Canonical rules (must match the parser/server)

From `parseTasksMd` (`server/internal/routes/tasks.js:188-247`):
- New-scheme id: `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+){2,}-\d{1,4}(?:\.\d+)?$`. Legacy id `T\d+` is stored
  namespaced as `{slug}-T001`.
- `parent_task_id` = a non-legacy id's substring before its **last** dot; `NULL` otherwise (parents
  are one level deep — single dot).
- `contract_id` = the value inside a `[CT:<id>]` tag; `NULL` otherwise.

Roll-up from `applyStatusHierarchy`: all children `done` → parent `done`; any child started/done but
not all done → parent `in-progress`; otherwise `todo`.

### WORKFLOW

**B1 — Locate db & confirm schema.** `$ARGUMENTS` gives the project root.
```bash
DB="$ROOT/.em-sdd/data/lifecycle.db"; test -f "$DB" || { echo "No db at $DB"; exit 1; }
sqlite3 "$DB" "ALTER TABLE sdd_tasks ADD COLUMN parent_task_id TEXT;" 2>/dev/null || true
sqlite3 "$DB" "ALTER TABLE sdd_tasks ADD COLUMN contract_id TEXT;"   2>/dev/null || true
```

**B2 — Back up first (non-negotiable).** Stop the server if it's writing this db (`ss -tulwn | grep 3300`).
```bash
cp "$DB" "$DB.bak-pre-scheme-migration"   # rollback: cp "$DB.bak-pre-scheme-migration" "$DB"
```

**B3 — Assess.**
```bash
sqlite3 -box "$DB" "
SELECT COUNT(*) AS total,
  SUM(task_id LIKE '%.%' AND (parent_task_id IS NULL OR parent_task_id='')) AS need_parent,
  SUM(description LIKE '%[CT:%]%' AND (contract_id IS NULL OR contract_id='')) AS need_ct_desc,
  SUM(COALESCE(notes,'') LIKE '%[CT:%]%' AND (contract_id IS NULL OR contract_id='')) AS need_ct_notes,
  SUM(task_id GLOB '*-T[0-9]*' OR task_id GLOB 'T[0-9]*') AS legacy_ids
FROM sdd_tasks;"
```
Also probe whether the **markdown** is already re-schemed and whether the project even has the codes:
```bash
grep -rlqE '[A-Z]{2,}-[A-Z0-9]+-(BE|FE|AND|IOS|INFRA|DATA|QA|DOC)-[0-9]' "$ROOT"/specs/*/tasks.md && echo "md=new-scheme" || echo "md=legacy"
grep -qiE 'Project Code \(PROJ\)' "$ROOT/specs/constitution.md" && echo "PROJ=declared" || echo "PROJ=missing"
```
Route:
- `need_*` > 0 (ids already new-scheme, links unpopulated) → **B4** (lossless in-place backfill).
- `legacy_ids` > 0 **and** `md=new-scheme` (markdown re-schemed, db still legacy) → **B5** (reconcile db ↔ md).
- `legacy_ids` > 0 **and** `md=legacy` (nothing re-schemed yet — the common case) → **B0** (full re-scheme),
  then **B5** to reconcile, then **B4** for any sub-task links.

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
> skip B0. Always keep the B2 backup and the old→new map file until you've verified the board.

**B4 — In-place backfill (preserves all runtime state).** Idempotent; only touches `NULL` rows.
```bash
sqlite3 "$DB" <<'SQL'
BEGIN;
UPDATE sdd_tasks SET parent_task_id = substr(task_id, 1, instr(task_id, '.') - 1)
 WHERE task_id LIKE '%.%' AND task_id NOT GLOB '*T[0-9]*'
   AND (parent_task_id IS NULL OR parent_task_id = '');

UPDATE sdd_tasks SET contract_id = trim(substr(description,
         instr(description,'[CT:')+4,
         instr(substr(description, instr(description,'[CT:')+4), ']')-1))
 WHERE description LIKE '%[CT:%]%' AND (contract_id IS NULL OR contract_id = '');

UPDATE sdd_tasks SET contract_id = trim(substr(notes,
         instr(notes,'[CT:')+4,
         instr(substr(notes, instr(notes,'[CT:')+4), ']')-1))
 WHERE COALESCE(notes,'') LIKE '%[CT:%]%' AND (contract_id IS NULL OR contract_id = '');
COMMIT;
SQL
```
Then roll parent status up (mirrors `applyStatusHierarchy`):
```bash
sqlite3 "$DB" <<'SQL'
BEGIN;
UPDATE sdd_tasks SET status='done', updated_at=CURRENT_TIMESTAMP
 WHERE task_id IN (SELECT DISTINCT parent_task_id FROM sdd_tasks WHERE parent_task_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM sdd_tasks c WHERE c.parent_task_id=sdd_tasks.task_id AND c.status<>'done');
UPDATE sdd_tasks SET status='in-progress', updated_at=CURRENT_TIMESTAMP
 WHERE task_id IN (SELECT DISTINCT parent_task_id FROM sdd_tasks WHERE parent_task_id IS NOT NULL)
   AND EXISTS (SELECT 1 FROM sdd_tasks c WHERE c.parent_task_id=sdd_tasks.task_id AND c.status IN ('in-progress','done'))
   AND EXISTS (SELECT 1 FROM sdd_tasks c WHERE c.parent_task_id=sdd_tasks.task_id AND c.status<>'done');
UPDATE sdd_tasks SET status='todo', updated_at=CURRENT_TIMESTAMP
 WHERE task_id IN (SELECT DISTINCT parent_task_id FROM sdd_tasks WHERE parent_task_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM sdd_tasks c WHERE c.parent_task_id=sdd_tasks.task_id AND c.status IN ('in-progress','done'));
COMMIT;
SQL
```

**B5 — Legacy `T###` ids (re-parse, reconcile, preserve state).** Runs when `legacy_ids > 0` and the
`specs/{slug}/tasks.md` is in the new scheme — either because the project was already half-migrated, or
because **B0** just re-schemed it. The id changes (`{slug}-T001` → `KOU-CAMP-BE-001`), so a plain
re-import would orphan runtime state. Instead:
1. Snapshot old rows per feature, keyed by **normalized description** (lowercased, `[P]`/`[US#]`/`[CT:]`
   stripped), carrying `status, time_spent_mins, assigned_to, notes, *_tokens, git_user_*`.
2. Parse the new `tasks.md` with the **same rules** as `parseTasksMd` to get new-scheme rows.
3. Match new↔old: if B0 produced an **old→new map**, use it directly (exact). Otherwise match by
   normalized description within the feature (fall back to phase + file order). Copy the old runtime
   columns onto the matched new row.
4. In one transaction: `DELETE FROM sdd_tasks WHERE feature_slug=?` then insert reconciled rows; re-run
   the B4 roll-up. **List** any unmatched new row (genuinely new) or old row (renamed/removed) — never
   drop silently.

A plain `import_tasks({ slug })` is **insufficient** alone: its `INSERT OR REPLACE`
(`tasks.js:372-374`) restores only `done/todo` from the checkbox and drops in-progress/time/tokens.
Stash and replay the runtime columns around it, or do the reconcile in SQL as above.

**B6 — Verify.**
```bash
sqlite3 -box "$DB" "
SELECT (SELECT COUNT(*) FROM sdd_tasks) AS total,
  (SELECT COUNT(*) FROM sdd_tasks WHERE parent_task_id IS NOT NULL) AS children,
  (SELECT COUNT(*) FROM sdd_tasks c WHERE c.parent_task_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sdd_tasks p WHERE p.task_id=c.parent_task_id)) AS orphan_children,
  (SELECT COUNT(*) FROM sdd_tasks WHERE contract_id IS NOT NULL) AS with_contract,
  (SELECT COUNT(*) FROM sdd_tasks WHERE description LIKE '%[CT:%]%'
     AND (contract_id IS NULL OR contract_id='')) AS ct_still_missing;"
```
Expect `orphan_children = 0` and `ct_still_missing = 0`. Boot the server; confirm sub-tasks nest under
parents with correct done/total badges.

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

### Mode B rules

- **Back up before any write** — the backup is the contract; B4/B5 are transactional, B0 is not.
- **Never lose runtime state** (`status` beyond done/todo, `time_spent_mins`, `*_tokens`, `assigned_to`,
  `notes`, `git_user_*`). That rules out a blind re-import.
- **B0 changes identifiers and needs human sign-off.** Get approval on the PROJ code and the
  slug→FEAT map before writing; mark ambiguous LAYER assignments `[NEEDS CLARIFICATION]` rather than
  guessing; keep the old→new map alongside the backup.
- Reproduce `parseTasksMd` / `applyStatusHierarchy` semantics **exactly** — the server and board depend
  on them. Prefer routing through the running server's endpoints when it's the source of truth.
- Touch only `sdd_tasks`; `project_tasks` is out of scope.
- Idempotent **except B0** (ids change once): B4/B5 re-run as no-ops; skip B0 when `md=new-scheme`.
