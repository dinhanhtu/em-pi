---
name: sdd-feature
description: Run the SDD pipeline for one feature end-to-end through tasks — specify → plan → tasks — with an artifact gate between phases (the same validator the War Room uses). Stops after tasks for review; does NOT implement.
tags: [sdd, pipeline, specify, plan, tasks, gated]
---

# SDD Feature — Gated Chain (specify → plan → tasks)

Drive one feature through the SDD pipeline in a single run: author the **spec**, then the **plan**, then
the **tasks** — validating each artifact before moving on, and **stopping after tasks** so a human reviews
before any code is written (constitution IV: Human-in-the-Loop). This is a convenience wrapper over the
individual phase skills; it does NOT replace the War Room (use that for multi-agent / role-based runs).

> **Input document quality — check before starting:**
> Input docs (SRS, requirements, design docs) must be written specifically before this pipeline runs.
> - Exact behavior, not intent: "Clicking Save writes the record and shows a toast" not "Save should work"
> - Named actors: "the project owner" not "the user"
> - Measurable targets: "response under 200ms" not "fast"
> - No open questions, TBD, or placeholder text
>
> If any requirement is vague or undecided, run **`/sdd-clarify <slug>`** first.
> `/sdd-clarify` blocks the pipeline until every unclear requirement, open decision, and unconfirmed
> visual has a written answer. Only proceed here once it reports PASSED.

> **Critical rules (read first):**
> 0. **Never assume from images, HTML, Figma, or prototypes — always confirm first.** These inputs may contain useful information and can be used as input. But never assume that what is visually observable is the correct intended behavior. Before the spec is complete, every behavioral detail derived from a visual source must have a `[NEEDS CLARIFICATION: I see X — please confirm]` marker and a written confirmation from the user. The pipeline cannot advance past spec while unconfirmed visual assumptions remain. If unsure whether the input is sufficient, run `/sdd-intake` first.
> 1. **Triage first** — classify XS/S/ML before authoring anything; XS skips the pipeline entirely.
> 2. **Never advance past a blocked gate** (exit 1) — stop, fix, re-validate, then continue.
> 3. **Stop after tasks** — do NOT implement; hand off to `/sdd-implement <slug>`.

For each phase, **invoke the phase skill** (`sdd-specify`, `sdd-plan`, `sdd-testcases`, `sdd-tasks`).
If your agent cannot invoke skills, read the phase skill file and follow it.

## The gate (between every phase)

After authoring a phase's artifact, run the shared validator — the **exact** check the War Room's
advance gate uses (`em validate`):

```bash
em validate <slug> <phase>     # exit 0 = pass, 1 = blocked; phase ∈ spec|plan|testcases|tasks
```

- **Exit 1 (blocked)** — a hard problem (artifact missing / empty stub / tasks.md with no task lines).
  **STOP the chain.** Report the errors, fix the artifact (or ask the user), then re-run this phase.
  Do NOT proceed to the next phase.
- **Exit 0 (passed)** — gate passed. **Continue automatically to the next phase** without pausing.
- **Exit 0 with warnings** — advisory (missing sections, leftover placeholders, unresolved
  `[NEEDS CLARIFICATION]`). Surface them briefly and **continue automatically** — warnings do not block the pipeline.

## Input

`$ARGUMENTS` is the feature description (and optionally a Feature Code). Read
`specs/constitution.md` for **PROJ** (e.g. AIW). Derive a kebab **slug** and a short uppercase
**FEAT** code. If `specs/features.json` exists and the description matches a backlog entry, reuse its slug.

**Number the slug immediately** — before any triage or artifact work, compute the next available prefix:

```bash
ls specs/ | grep -E '^[0-9]{3}-' | sort | tail -1 | grep -oE '^[0-9]+'
```

Add 1, zero-pad to 3 digits, prepend: `{NNN}-{slug}`. If the backlog slug is already prefixed (`^[0-9]{3}-`), reuse it as-is. Use this numbered slug for all subsequent steps, directory paths, `em` commands, and MCP calls.

## WORKFLOW

### Step -2 — MAP INPUT DOCUMENTS

This step runs before `/sdd-intake`, triage, and spec, ensuring every agent in the chain reads the same converted text with exact line-range citations for every section.

Input SRS and requirement docs routinely exceed 1 000 lines. They are too large to read whole, and `cat` is blocked above 500 lines. Never infer requirements from a partial read.

1. Build or refresh the section map — deterministic, no model cost, safe to re-run:

   ```bash
   em doc map docs/input/<ticket>
   ```

   This converts every `.docx`, `.pdf`, `.pptx` and `.xlsx` to a sibling `.md` (hand-written siblings are adopted, never overwritten) and writes `docs/input/<ticket>/_map.md`.

2. Read `_map.md`. It lists every section of every document with its exact line range.

3. Read only the ranges this phase needs:

   ```bash
   head -n <end> <file> | tail -n +<start>
   ```

4. `search_project` cites the same `path:start-end` ranges — fetch a cited range the same way.

Never load a whole input document when the map can point at the sections you need.

#### What each phase pulls from the map

|Phase|Sections to read|
|---|---|
|specify|use case flows, main/alternate flows, business rules, default state|
|plan|data fields, column specifications, formula specifications, definitions|
|testcases|edge cases, business rules, validation and error states|
|behaviors|business rules, acceptance criteria, status classifications|

### Step -1 — WORKSPACE UPGRADE GATE

Before anything else, verify the project workspace is current:

```bash
test -f .em-sdd/rules.json && echo "OK" || echo "MISSING"
```

**If `OK`** → continue to Step 0.

**If `MISSING`** — the project has an older `.em-sdd/` without `rules.json`. Generate it now:

1. Read available workspace docs to extract project-specific constraints:
   ```bash
   cat specs/constitution.md 2>/dev/null
   cat .em-sdd/code-quality.md 2>/dev/null
   ```

2. Run `em init` to write the default `rules.json` (write-if-missing, safe to run):
   ```bash
   em init
   ```

3. Verify it was created:
   ```bash
   test -f .em-sdd/rules.json && echo "created" || echo "FAILED"
   ```

4. If the project has a `specs/constitution.md` with tech-stack or security constraints not in the default template, append a `"project"` key to `.em-sdd/rules.json` capturing those project-specific rules (e.g. auth provider, ORM rules, commit conventions). This is the only standard-key edit.

5. Populate `bug_patterns` from git history. Run:
   ```bash
   git log --format="%s" --all | grep -iE "^fix" | sort | uniq -c | sort -rn | head -60
   ```
   Cluster the output by theme (null safety, API contract drift, schema mapping, ID confusion, CSS regression, merge conflicts, auth, migration reliability, etc.). For each cluster with 3+ occurrences, write one entry into the `bug_patterns.patterns` array of `.em-sdd/rules.json` using this shape:
   ```json
   {
     "id": "<LAYER>-<CATEGORY>-<NN>",
     "category": "<short label>",
     "symptoms": ["<commit message pattern>", "..."],
     "root_cause": "<one sentence WHY>",
     "check": "<what to verify before writing the fix>",
     "prevention": "<what to do differently next time>"
   }
   ```
   Layer prefix: `BE` for backend, `FE` for frontend, `INFRA` for docker/CI/env, `SHARED` for cross-cutting.
   Only write patterns with 3+ real occurrences — do not fabricate patterns from sparse data.

6. Report:
   ```
   ⚡ Workspace upgraded: .em-sdd/rules.json written
      Source: em init (default template + project constraints + git history analysis)
      Bug patterns extracted: <N> (from <total> fix commits)
   ```

Then continue to Step 0.

### Step 0 — TRIAGE (size the change, route to a lane)

Before authoring **anything**, read `.em-sdd/specify/memory/triage-rules.md` and classify the change
into one lane — **XS**, **S**, or **M/L** — from the description and a scope estimate
(files/lines you expect to touch). The **heavier lane wins on ambiguity**; state the rationale.

Then route:

- **XS** (≤2 lines, ≤1 file, no behavior change) → **skip the pipeline.** Do not create
  `specs/<slug>/`. Make the edit directly, commit, and leave exactly **one** tracked row with
  the lane recorded: `update_task({ task_id: "<slug>-<TASKID>", lane: "XS" })` (project-hub MCP).
  Report and **stop** — no spec/plan/tasks.
- **S** (≤~40 lines, ≤3 files, single responsibility, no schema change, no new/changed interface)
  → produce **one** `specs/<slug>/change.md` from `em template change`
  (Problem · Approach · Checklist, ~30 lines). Do **not** write `spec.md`/`plan.md`/`research.md`/
  `data-model.md`/`contracts/`. Record the lane: `update_task({ task_id: "<slug>-<TASKID>", lane: "S" })`.
  Then **stop** for review — the S lane has no further phases.
- **M/L** (anything else — multiple stories, a schema change, a new/changed interface,
  cross-cutting, or genuinely unclear scope) → record the lane
  (`update_task({ task_id: "<slug>-<TASKID>", lane: "ML" })`) and run the full chain below
  (Steps 1→5).

The chosen lane + rationale are **recorded on the tracked row** (above) and are
**human-overridable before artifacts are authored** — if a human disagrees, set the chosen
lane and produce that lane's outputs. Steps 1–5 below apply to the **M/L** lane only.

#### Ambiguity, override & escalation

- **Ambiguity** — between two lanes, pick the heavier one. Triage never under-sizes.
- **Human override** — overridable before any artifact is authored. Update the same row's `lane` field and produce that lane's outputs.
- **Escalation** — if scope grows mid-flight, promote the lane (XS→S→ML) on the same row; carry forward existing artifacts, author only the remaining heavier-lane artifacts.

#### Implementation-detection check (immediately after lane decision)

```bash
git log --oneline -20 | grep -iE "<slug>|<ticket-id>" || true   # recent commits
git status --short src/ 2>/dev/null | head -10                   # uncommitted changes
```

**If implementation already exists** (commits or dirty files touching this scope):
- Print `⚠️  RETROACTIVE MODE — implementation detected before spec was authored.`
- Artifacts document what was built, not plan what to build; skip the human-review gate after tasks.
- Run `/sdd-audit <slug>` first (if not done) — feed every gap into the spec as a functional requirement.
- Fix/refactor: grep every caller of the affected symbol/field (see `/sdd-specify`'s affected-surfaces scan) before writing scope.

### Step 0b — SUBMODULE GATE

**Run this before authoring any artifact (all lanes, including XS/S).** Every submodule must be current before any work begins.

#### Part A — Pull latest on ALL submodules (mandatory, no exceptions)

For every submodule in the repo:

```bash
git submodule status
```

Then for each submodule:

```bash
cd <submodule-path>

# Abort if dirty — uncommitted changes must be resolved first
# Exclude workspace metadata: .em-sdd/, .mcp.json, AGENTS.md, docs/
DIRTY=$(git status --short | grep -vE '^\?\? (\.em-sdd/|\.mcp\.json|AGENTS\.md|AGENTS\.project\.md|docs/)')
if [ -n "$DIRTY" ]; then
  echo "BLOCKED: uncommitted changes in $submodule-path"
  echo "$DIRTY"
  exit 1
fi

# Determine base branch:
# 1. Use production if it exists — feature branches must base off production, not integration
# 2. Fall back to integration branch (develop > dev > main > master)
BASE=$(git branch -r | grep -E 'origin/production$' | head -1 | sed 's|origin/||' | xargs)
if [ -z "$BASE" ]; then
  BASE=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)
fi

git fetch origin
git checkout $BASE
git pull origin $BASE
```

**BLOCKED** if any submodule has uncommitted changes — do not pull or continue. Instruct the user to stash or commit changes in `<submodule-path>` first, then re-run.

Report after Part A:

```
Submodules updated:
  ✓ <submodule-1>  →  <base-branch> @ <short-sha>   # production if exists, else develop/main
  ✓ <submodule-2>  →  <base-branch> @ <short-sha>
```

#### Part B — Create feature branch in affected submodules (M/L only)

Skip for XS/S — no feature branch needed.

For M/L: based on the triage scope, determine which submodules will need source changes, then:

```bash
cd <submodule-path>
git checkout -b feature/<slug>
```

If `feature/<slug>` already exists, check it out and warn that it may need rebasing onto the just-pulled integration branch.

Invoke `/ws-submodule-sync <slug>` to run both parts in one step if preferred.

**BLOCKED** if a feature branch cannot be created. Fix and re-run before proceeding to Step 1.

### Step 0.5 — CLARIFY (pre-spec decision gate)

**Always run before writing the spec.** Invoke the `sdd-clarify` skill to scan all available inputs
(SRS, docs, images, HTML, Figma, prototypes) and extract every ambiguity, unconfirmed visual
observation, and open architecture/solution decision into `specs/{slug}/clarifications.md`.

- If `/sdd-clarify` returns items → **STOP**. Present the clarifications table to the user.
  Do NOT proceed to Step 1 until every item is resolved with a written answer.
- If `/sdd-clarify` returns PASS (0 items) → continue automatically to Step 1.

> This step prevents assumption-based bugs. A spec written before ambiguities are resolved
> will silently encode wrong behavior. Resolve first, then spec.

#### Architecture trigger scan (run before invoking sdd-clarify)

BA/PM tickets describe *what* the feature does, not *how* it is built. Before calling `sdd-clarify`,
scan the ticket for the patterns below — each one means an architecture decision is **guaranteed to
be missing** and must become a Category C or D item. Do not infer a default; ask explicitly.

| Trigger phrase / concept | Missing decision to raise |
|---|---|
| "persists", "saves", "remembers", "after refresh/reload" | Where is the data stored? New table, existing table (which?), user-preferences store, or client-side (localStorage / cookie)? |
| "config", "settings", "preferences", "toggle on/off" | Per-user? Per-project? Per-role? Who owns the record? What is the primary key? |
| "export", "download", "generate file" | Format (CSV/PDF/XLSX)? Sync or async? Stored on server or streamed directly? |
| "notification", "remind", "alert" | Channel (push, email, in-app)? Who triggers? What data payload? |
| "real-time", "live update", "sync" | Protocol (WebSocket, SSE, polling)? Who initiates the update? |
| "search", "filter", "autocomplete" | Server-side or client-side? Which index or query strategy? |
| "permission", "role", "access control" | Which permission model? Who grants/revokes? Where is it enforced? |
| "integration", "external API", "third-party" | Auth method for the external service? Rate-limit handling? Error fallback? |
| "badge", "counter", "status indicator" | Source of the count — derived live, cached, or stored column? |
| "multi-select", "bulk action" | Scope of selection — current page only, or all pages matching filters? |
| "item N of M", "numbered sub-item", "step N", "part N" | Dependency on prior items already implemented? Invariants shared with other items (same formula, same guard, same data shape)? Which items are already done — check their code before writing new code. Cross-layer sub-items (BE + FE both touched) → escalate to M/L regardless of line count. |

For each trigger found without a written answer in the ticket, add a concrete C or D row to
`clarifications.md` (or raise it inline for 1–3 items). Include a recommendation so the developer
only needs to confirm or override, not design from scratch.

**Example** — ticket says "The saved configuration persists after the user refreshes the page":
```
[C-1] Storage mechanism for project config not specified
      Options:
        (a) New table `user_dashboard_config` (user_id, project_ids JSON, updated_at) — recommended;
            clean ownership, easy to query, survives cache flush
        (b) Existing user-preferences table — if one exists in the system
        (c) localStorage — no server round-trip, but lost on device change / incognito
      → Which approach?
```

### Step 1 — SPECIFY

Invoke the `sdd-specify` skill (fallback: read `.claude/skills/sdd-specify.md`) to write `specs/<slug>/spec.md` (prioritized user
stories with Given/When/Then, `{PROJ}-{FEAT}-FR-NNN [REQ-...]` requirements citing `docs/input/requirements-inventory.json`,
key entities, edge cases, measurable success criteria, assumptions). This also runs the deterministic
**Requirement Coverage Gate** (spec's own Step, after saving) producing `specs/<slug>/req-coverage.md`
— exits 1 on any orphan FR (invented, no REQ) or orphan REQ (SRS requirement silently dropped).
Then **gate**: `em validate <slug> spec`. If blocked (exit 1) → stop. If passed (exit 0) → continue automatically to Step 1b.

### Step 1b — BEHAVIORS

Invoke the `sdd-behaviors` skill to extract the **independent behavior oracle** from the spec.
This runs immediately after the spec is locked so the plan and tasks can reference `BH-NNN` IDs.

> **Why here:** `sdd-behaviors` reads only docs/specs — never code. Running it before the plan lets
> the plan reference behavior IDs in its design decisions, and lets `sdd-tasks` map each task to the
> behaviors it satisfies. Doing it later breaks that traceability chain.

**Critical**: This step **updates the project store** at `specs/behaviors/ledger.jsonl` (not just the feature snapshot).
The `sdd-behaviors` skill:
1. Reads the existing project store (`specs/behaviors/ledger.jsonl`)
2. Deduplicates extracted behaviors against it
3. Appends new behaviors or updates existing ones
4. Saves a feature snapshot to `specs/<slug>/behaviors-snapshot.jsonl`

This ensures the project-level behavior store stays current and serves as the single source of truth for all features.

No `em validate` gate for this phase. Present a brief summary of extracted behaviors, then continue automatically to Step 2. If the user explicitly asks to skip this step, note it and proceed; behaviors can be added later via `/sdd-behaviors <slug>`.

### Step 2 — PLAN

Invoke the `sdd-plan` skill (fallback: read `.claude/skills/sdd-plan.md`) to write `specs/<slug>/plan.md` (+ `data-model.md`,
`contracts/{PROJ}-{FEAT}-CT-NNN.md`, and `architecture.json` → render with
`em render-architecture specs/<slug>/architecture.json`). Then **gate**:
`em validate <slug> plan`. If blocked (exit 1) → stop. If passed (exit 0) → continue automatically to Step 3.

### Step 2.5 — SA REVIEW

Invoke the `sdd-sa-review` skill (fallback: read `.claude/skills/sdd-sa-review/SKILL.md`) to run the
Solution Architect gate on `specs/<slug>/plan.md`. This checks architecture alignment, coupling risks,
NFR coverage, and auto-generates an ADR when a significant arch decision is detected.

- **BLOCKED** (exit 1 equivalent) — `sa-review.md` contains blocking issues → STOP. Fix the plan,
  re-run `sdd-plan` gate, then re-run this step. Do NOT proceed to test cases.
- **PASS WITH WARNINGS** — surface warnings, continue automatically to Step 3.
- **PASS** — continue automatically to Step 3.

> SA Review is mandatory for M/L lane only. It produces `specs/<slug>/sa-review.md` and optionally
> `docs/decisions/ADR-NNN.md`. Both are tracked artifacts — include their counts in the Step 5 report.

### Step 3 — TEST CASES

Invoke the `sdd-testcases` skill (fallback: read `.claude/skills/sdd-testcases.md`) to produce:
- `specs/<slug>/testcases.json` — one test case per acceptance scenario, ITSM-compatible, traceable to US#/FR ids
- `specs/<slug>/tc-coverage.md` — FR coverage matrix proving every FR is referenced by at least one TC

The skill runs a **deterministic FR coverage script** (Step 4b in `sdd-testcases`) that mechanically
cross-references spec FRs against TC `Notes` fields. This check exits 1 on any gap — pipeline STOPS
until every FR is either covered by a TC or has a written justification in `tc-coverage.md`.

Then gate: `em validate <slug> testcases`. If blocked (exit 1) → stop. If passed (exit 0) AND
`tc-coverage.md` has no unresolved ❌ rows → continue automatically to Step 4.

> **Why this matters**: without a coverage check, an agent under token pressure can produce 20 TCs
> for 40 FRs and silently pass the structural gate. The deterministic script makes gaps impossible
> to miss — for every feature, every project, regardless of how the agent runs the skill.

### Step 4 — TASKS

Invoke the `sdd-tasks` skill (fallback: read `.claude/skills/sdd-tasks.md`) to write `specs/<slug>/tasks.md` (ids
`{PROJ}-{FEAT}-{LAYER}-{NNN}`, `[P]`/`[US#]`/`[CT:id]`/`[TC:id]`/`[BH:id]` tags, phases Setup→Foundational→User Stories→Polish,
per-layer tasks for each frozen contract + a QA contract test, dependencies section). Every User Story
task carries a `[TC:...]`/`[BH:...]` tag back to `testcases.json`/`behaviors-snapshot.jsonl` — this is
what lets `/sdd-implement` write the failing test before the code (TDD Step 1.5). Then **gate**:
`em validate <slug> tasks`. If blocked (exit 1) → stop and fix. If passed (exit 0) → continue automatically to Step 4b.

### Step 4b — TRACE AUDIT

Invoke the `sdd-trace-audit` skill to check the full REQ→FR→TC→Task chain before handing off,
producing `specs/<slug>/trace-matrix.md`.

- **Any Critical finding** (REQ orphaned, FR unbacked) → **STOP**. Fix the spec (add the missing
  citation, or the missing FR), re-run `sdd-specify`'s Requirement Coverage Gate, then re-run this step.
- **TC/BH unimplemented, or task untested (⚠️)** → surface in the Step 5 summary, continue automatically.
- No `requirements-inventory.json` exists (intake was never run) → this step reports Hop 1 as `N/A`
  and continues; not a blocker for features without a formal SRS.

### Step 5 — STOP & SYNC (review checkpoint)

Do **not** implement. Before handing back:

1. **Determine category** from the feature description — pick one:
   - `feature` — new capability
   - `fix` — bug fix or patch
   - `refactor` — code restructure, no behaviour change
   - `revamp` — significant redesign of existing functionality
   - `maintenance` — chores, deps, infra, docs
   - `spike` — research or proof-of-concept

2. **Record pipeline token usage** (so planning cost shows up in feature token totals):
   - Primary: `record_pipeline_tokens({ slug: "<slug>", spec_tokens: <N>, plan_tokens: <N>, tasks_tokens: <N>, time_mins: <total_elapsed>, implementer_type: "claude", implementer_model: "<model>" })` (project-hub MCP)
   - Estimate tokens from actual data: single-stack pipeline ~45k total (spec ~15k, plan ~20k, tasks ~10k); full-stack/multi-repo pipeline ~75k total (spec ~25k, plan ~30k, tasks ~20k). When unsure, use the full-stack midpoint.

3. **Register in project planner** (makes it appear in the Project Planner dashboard):
   - Primary: `register_feature({ slug: "<slug>", name: "<name>", description: "<one-line>", priority: "P2", complexity: "medium", category: "<category>" })` (project-hub MCP)

4. **Import tasks to board**:
   - Primary: `import_tasks({ slug: "<slug>" })` (project-hub MCP)
   - Fallback: invoke the `sdd-import` skill (`/sdd-import <slug>`)


5. **Commit convention reminder** — read the commitlint config and show a worked example (never "use the project's format"):
   ```bash
   cat .commitlintrc.js 2>/dev/null || cat commitlint.config.cjs 2>/dev/null | head -20
   ```
   Extract `headerPattern` and emit a matching example:
   ```
   [be-snapshot][feat] apply per-project date bounds for portfolio BE   # custom bracket pattern
   feat(be-snapshot): apply per-project date bounds for portfolio BE    # standard conventional commits
   ```

```
🧭 SDD FEATURE: <slug>  (PROJ <code> · FEAT <code>)  category: <category>
   ✅ specify   spec.md           (US:<n> FR:<n> SC:<n> NFR:<n>)  [warnings: <n>]
   ✅ req-cov   req-coverage.md   (REQ:<n>/<n> ✅  orphan FR:<n>) [N/A if no inventory]
   ✅ behaviors behaviors.jsonl   (behaviors:<n>, domains:<list>)
   ✅ plan      plan.md           (contracts:<n>)                  [warnings: <n>]
   ✅ sa-review sa-review.md      (blocking:0 warnings:<n> ADR:<id|none>)
   ✅ testcases testcases.json    (cases:<n>)                      [warnings: <n>]
   ✅ coverage  tc-coverage.md    (FR:<n>/<n> ✅  US:<n>/<n> ✅  gaps: none)
   ✅ tasks     tasks.md          (tasks:<n>, parallel:<n>)        [warnings: <n>]
   ✅ trace     trace-matrix.md   (Hop1:<n>/<n> Hop2:<n>/<n> Hop3:<n>/<n>  critical:<n>)
   ✅ harness   lint: 0 errors · replay: MATCH · cassettes: recorded
   Gate: all passed.   Open clarifications: <list NEEDS CLARIFICATION>
▶ Registered in project planner under epic: <category>
▶ Next: /sdd-implement <slug>   (or the War Room for role-based runs)
▶ After implement + tests: /sdd-behavior-audit <slug>  (gap check before sign-off)
▶ /ws-harness-scan  — full harness health picture across all features
```

### Step 6.5 — HARNESS CALIBRATION (after behavior-audit, before closing)

Run once all other gates are green. Free and fast — the lint is a static check.

**A — Skill lint (always, free):**
```bash
em sim skills lint
```
- **CLEAN** → proceed.
- **COLLISION found** → **do not mark feature done**. Run `/ws-skill-calibrate` to
  resolve before closing. A collision in the skill set means `em sync-skills` is
  blocked and the repair-prompt loop may misroute.

**B — Replay check (free, when cassettes exist):**
```bash
ls tests/sim/cassettes/<slug>/ 2>/dev/null
```
If cassettes exist from a prior `em sim record` run on this slug:
```bash
em sim replay <slug>   # 0 tokens, offline
```
- **MATCH** → harness unchanged for this feature's tasks. ✅
- **DIVERGED** → a skill or prompt edit since recording changed agent output.
  Inspect the divergence report. Expected divergences (e.g., a deliberate skill
  improvement) are fine — just confirm they're intentional.
- **INCOMPLETE** → cassette set is missing entries. Re-record when convenient.

**C — Optional: create baseline for future replay:**
```bash
em sim record <slug>   # re-runs implement with recording; costs one full run
                       # creates tests/sim/cassettes/<slug>/ as regression baseline
```
Skip if the feature is a one-off. Run if you want a regression test that can catch
future harness regressions against this feature's tasks for free.

**Report line to add to the Step 5 summary block:**
```
✅ harness   lint: 0 errors  replay: MATCH (or: no cassettes yet)
             cassettes: recorded / not recorded
```
If lint has errors, the feature is **NOT done** — treat it as a blocking gate.
```

## RULES

- **Triage first, always.** Step 0 runs before any artifact is authored — XS skips the pipeline,
  S writes only `change.md`, M/L runs the full chain. The lane is recorded on the tracked row and
  is human-overridable before authoring. Never author a full spec/plan/tasks for an XS or S change.
- **Gated, not blind.** Never advance past a blocked gate (exit 1). The whole point of "through tasks" is
  a human review checkpoint before implementation — stop there, every time.
- Use the **shared validator** (`em validate`) — identical to the War Room's structural gate; do
  not reinvent the checks.
- Follow each phase skill faithfully; keep the globally-unique ID scheme and templates.
- Don't fabricate — carry `[NEEDS CLARIFICATION]` forward rather than guessing; list them in the report.
- Server-coupled steps in the phase skills (curls to `:3300`) are optional — skip if the dashboard is down.
- Stay in scope: author spec/plan/tasks only. No implementation, no code changes outside `specs/<slug>/`.
