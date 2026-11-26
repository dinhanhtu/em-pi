# Step 0 — TRIAGE (full detail)

Before authoring **anything**, read `.em-sdd/specify/memory/triage-rules.md` and classify the change
into one lane — **XS**, **S**, or **M/L** — from the description and a scope estimate
(files/lines you expect to touch). The **heavier lane wins on ambiguity**; state the rationale.

## Classifier fast-path

Before judging yourself, ask the local classifier (`classify` MCP tool — no CLI equivalent).
The local scorer (`sdd-classifier`) handles a `choice` with keys exactly `xs|s|ml` as a triage
question; canonical lane descriptions are baked into the model and the `criteria` values are not
sent to it (they serve as documentation for the TypeSafe cloud fallback):

```json
{ "state": "<change description + scope estimate>",
  "questions": { "lane": { "type": "choice",
    "instructions": "Classify this change into a development triage lane.",
    "criteria": { "xs": "<=2 changed lines, <=1 file, no behavior change",
                  "s":  "<=~40 lines, <=3 files, one responsibility, no schema change, no new/changed interface",
                  "ml": "anything larger or riskier; when unsure choose this" } } } }
```

- `answers.lane.confidence` ≥ 0.75 (`CLASSIFIER_CONFIDENCE_THRESHOLD`) → take `answers.lane.prediction` as the
  lane and cite it as the rationale (`classifier <backend>, confidence <c>`). The ambiguity rule still applies:
  if your own scope estimate points to a heavier lane, take the heavier one.
- Lower confidence, an `error` result (`CLASSIFY_NO_BACKEND`, `CLASSIFY_MODEL_NOT_FOUND`,
  `CLASSIFY_UNSUPPORTED_QUESTION`), or an unknown tool → classify yourself; behavior is identical to before.

## Lane routing

- **XS** (≤2 lines, ≤1 file, no behavior change) → **skip the pipeline.** Do not create
  `specs/<slug>/`. Make the edit directly, commit, and leave exactly **one** tracked row with
  the lane recorded: `bash em update-task <slug>-<TASKID> --lane XS`
  Report and **stop** — no spec/plan/tasks.
- **S** (≤~40 lines, ≤3 files, single responsibility, no schema change, no new/changed interface)
  → produce **one** `specs/<slug>/change.md` from `em template change`
  (Problem · Approach · Checklist, ~30 lines). Do **not** write `spec.md`/`plan.md`/`research.md`/
  `data-model.md`/`contracts/`. Record the lane: `bash em update-task <slug>-<TASKID> --lane S`.
  Then **stop** for review — the S lane has no further phases.
- **M/L** (anything else — multiple stories, a schema change, a new/changed interface,
  cross-cutting, or genuinely unclear scope) → record the lane
  (`bash em update-task <slug>-<TASKID> --lane ML`) and run the full chain (Steps 1→5).

The chosen lane + rationale are **recorded on the tracked row** and are
**human-overridable before artifacts are authored** — if a human disagrees, set the chosen
lane and produce that lane's outputs. Steps 1–5 below apply to the **M/L** lane only.

## Ambiguity, override & escalation

- **Ambiguity** — between two lanes, pick the heavier one. Triage never under-sizes.
- **Human override** — overridable before any artifact is authored. Update the same row's `lane` field and produce that lane's outputs.
- **Escalation** — if scope grows mid-flight, promote the lane (XS→S→ML) on the same row; carry forward existing artifacts, author only the remaining heavier-lane artifacts.

## Implementation-detection check (immediately after lane decision)

```bash
git log --oneline -20 | grep -iE "<slug>|<ticket-id>" || true   # recent commits
git status --short src/ 2>/dev/null | head -10                   # uncommitted changes
```

**If implementation already exists** (commits or dirty files touching this scope):
- Print `⚠️  RETROACTIVE MODE — implementation detected before spec was authored.`
- Artifacts document what was built, not plan what to build; skip the human-review gate after tasks.
- Run `/sdd-audit <slug>` first (if not done) — feed every gap into the spec as a functional requirement.
- Fix/refactor: grep every caller of the affected symbol/field (see `/sdd-specify`'s affected-surfaces scan) before writing scope.
