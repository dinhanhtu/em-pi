# Pipeline Steps — Full Detail

## Step -2 — MAP INPUT DOCUMENTS

This step runs before `/sdd-intake`, triage, and spec, ensuring every agent in the chain reads the
same converted text with exact line-range citations for every section.

Input SRS and requirement docs routinely exceed 1 000 lines. They are too large to read whole, and
`cat` is blocked above 500 lines. Never infer requirements from a partial read.

1. Build or refresh the section map — deterministic, no model cost, safe to re-run:

   ```bash
   em doc map docs/input/<ticket>
   ```

   This converts every `.docx`, `.pdf`, `.pptx` and `.xlsx` to a sibling `.md` (hand-written siblings
   are adopted, never overwritten) and writes `docs/input/<ticket>/_map.md`.

2. Read `_map.md`. It lists every section of every document with its exact line range.

3. Read only the ranges this phase needs:

   ```bash
   head -n <end> <file> | tail -n +<start>
   ```

4. `search_project` cites the same `path:start-end` ranges — fetch a cited range the same way.

Never load a whole input document when the map can point at the sections you need.

### What each phase pulls from the map

| Phase | Sections to read |
|---|---|
| specify | use case flows, main/alternate flows, business rules, default state |
| plan | data fields, column specifications, formula specifications, definitions |
| testcases | edge cases, business rules, validation and error states |
| behaviors | business rules, acceptance criteria, status classifications |

---

## Step 1b — BEHAVIORS (full procedure)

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

No `em validate` gate for this phase. Present a brief summary of extracted behaviors, then continue
automatically to Step 2. If the user explicitly asks to skip this step, note it and proceed; behaviors
can be added later via `/sdd-behaviors <slug>`.

---

## Step 3 — TEST CASES (FR-coverage rationale)

> **Why this matters**: without a coverage check, an agent under token pressure can produce 20 TCs
> for 40 FRs and silently pass the structural gate. The deterministic script makes gaps impossible
> to miss — for every feature, every project, regardless of how the agent runs the skill.

The skill runs a **deterministic FR coverage script** (Step 4b in `sdd-testcases`) that mechanically
cross-references spec FRs against TC `Notes` fields. This check exits 1 on any gap — pipeline STOPS
until every FR is either covered by a TC or has a written justification in `tc-coverage.md`.

---

## Step 5 — STOP & SYNC (full procedure)

Do **not** implement. Before handing back:

1. **Determine category** from the feature description — pick one:
   - `feature` — new capability
   - `fix` — bug fix or patch
   - `refactor` — code restructure, no behaviour change
   - `revamp` — significant redesign of existing functionality
   - `maintenance` — chores, deps, infra, docs
   - `spike` — research or proof-of-concept

2. **Record pipeline token usage** (so planning cost shows up in feature token totals):
   - Primary: `bash em record-tokens <slug> --spec <N> --plan <N> --tasks <N> --time <total_elapsed> --implementer claude --model <model>`
   - Estimate tokens from actual data: single-stack pipeline ~45k total (spec ~15k, plan ~20k, tasks ~10k); full-stack/multi-repo pipeline ~75k total (spec ~25k, plan ~30k, tasks ~20k). When unsure, use the full-stack midpoint.

3. **Register in project planner** (makes it appear in the Project Planner dashboard):
   - Primary: `bash em register-feature <slug> "<name>" --description "<one-line>" --priority P2 --complexity medium --category <category>`

4. **Import tasks to board**:
   - Primary: `bash em import-tasks <slug>`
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

Read `step5-report-template.md` for the exact summary block format to emit.
