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
cat specs/constitution.md | head -20      # PROJ code (e.g. EM) + principles
em template spec             # per-feature spec structure + ID scheme
em template tasks             # task ID scheme + layer codes
ls specs/ 2>/dev/null && cat specs/features.json 2>/dev/null | head -40   # existing backlog (merge target)
```

Capture **PROJ** from the constitution (`Project Code (PROJ)`). Every generated ID is
`{PROJ}-{FEAT}-{KIND}-{NNN}`.

### Step 2 — Read and classify the source

Read the artifact, then classify its shape — this decides what you emit:

Read `artifact-formats.md` for the source shape classification table, field synonym mapping, and all output format templates (`specs/features.json`, `specs/features.md`, per-feature `spec.md`, Mode A report).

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

See `artifact-formats.md` for the exact JSON/Markdown format templates to emit.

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

See `artifact-formats.md` (Mode A report template section) for the exact report format to emit.

### Mode A rules

- Mirror the koufu reference layout precisely — the dashboard and `/sdd-specify` parse it.
- Idempotent: re-running on the same source must not duplicate features or renumber IDs.
- Don't fabricate priorities, estimates, or requirements the source doesn't support — infer
  conservatively and mark uncertainty with `[NEEDS CLARIFICATION: …]`.
- Keep features atomic: split a source "feature" that bundles unrelated capabilities; note the split.
- Stay in scope — migrate the artifact; don't redesign the project or touch code.

---

## MODE B — Lifecycle DB migration

Full Mode B workflow (B0–B7): read `references/mode-b-db.md`. The deterministic part (links, roll-up, snapshot, verification) is `em migrate task-links [--apply]`.

### Mode B rules

- **Back up before any write** — the backup is the contract; B4/B5 are transactional, B0 is not.
- **Never lose runtime state** (`status` beyond done/todo, `time_spent_mins`, `*_tokens`, `assigned_to`,
  `notes`, `git_user_*`). That rules out a blind re-import.
- **B0 changes identifiers and needs human sign-off.** Get approval on the PROJ code and the
  slug→FEAT map before writing; mark ambiguous LAYER assignments `[NEEDS CLARIFICATION]` rather than
  guessing; keep the old→new map alongside the backup.
- Never edit `lifecycle.db` with raw SQL: use `em migrate task-links`, `em import-tasks`, `em update-task`. The parser and roll-up rules live in `rust-core/src/task_import.rs` and `TaskRepo`.
- Touch only `sdd_tasks`; `project_tasks` is out of scope.
- Idempotent **except B0** (ids change once): B4/B5 re-run as no-ops; skip B0 when `md=new-scheme`.
