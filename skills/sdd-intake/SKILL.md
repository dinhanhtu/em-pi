---
name: sdd-intake
description: Phase 0 readiness gate — assess whether input documents have enough detail for the SDD pipeline, produce a Clarity Report if not
tags: [sdd, intake, readiness, gate, requirements]
optional_tools: [classify]
---

# SDD Intake — Requirements Readiness Gate

Assess whether raw input documents (in `docs/input/` or a given path) contain enough actionable
detail to enter the SDD pipeline (`/sdd-feature`). This is **Phase 0** — it runs before anything
else and either greenlights or blocks with a Clarity Report.

Authors can self-check against these dimensions with `docs/BA_SRS_GUIDE.md` before submitting.

## Input

`$ARGUMENTS` is one of:
- A path to a specific file or directory (e.g. `docs/input/requirements.md`)
- A project name / description (will scan `docs/input/` in CWD)
- Empty (will scan `docs/input/` in CWD)

## WORKFLOW

### Step 1 — Discover & Read Documents

```bash
find docs/input -type f \( -name "*.md" -o -name "*.pdf" -o -name "*.pptx" -o -name "*.docx" -o -name "*.png" -o -name "*.jpg" \) | sort
```

If a specific path was given, use that instead.

For each document:
- **Markdown** → read directly (up to 500 lines per file)
- **PDF/PPTX/DOCX/XLSX** → convert first using the `convert_office` tool (project-hub MCP), then read the returned markdown:
  ```
  convert_office({ path: "<absolute-path-to-file>" })
  ```
- **PNG/JPG** → read the image directly (multimodal) to extract requirements info

### Reading large input documents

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

**After `em doc map` runs,** `.pdf`, `.docx`, `.pptx` files have sibling `.md` files in the same directory. Assessment of readiness dimensions must be based on the markdown files, not the binary originals.

### Step 0.5 — Classifier Pre-Pass

> `classify` has no CLI equivalent; this is an intentional MCP-only call.

After reading all documents (Step 1), concatenate the requirements text and call the `classify`
MCP tool (truncated to first ~20 000 tokens):

```json
{
  "state": "<requirements text, truncated to ~20k tokens>",
  "questions": {
    "actors":             { "type": "noul", "instructions": "Do the documents clearly identify distinct user actors with named roles and responsibilities?" },
    "features":           { "type": "noul", "instructions": "Are discrete, countable features or user stories enumerated (not just described in prose)?" },
    "acceptance_criteria":{ "type": "noul", "instructions": "Do the documents contain testable acceptance criteria (Given/When/Then or numbered conditions) per feature?" },
    "data_model":         { "type": "noul", "instructions": "Are key entities, relationships, and cardinality described?" },
    "integrations":       { "type": "noul", "instructions": "Are external systems named with integration direction, or is standalone scope explicit?" },
    "scope_boundary":     { "type": "noul", "instructions": "Are both in-scope and out-of-scope boundaries stated?" },
    "tech_constraints":   { "type": "noul", "instructions": "Are stack, deployment target, or NFRs (performance, security, scale) stated?" },
    "overall":            { "type": "score", "instructions": "Overall SDD pipeline readiness of this requirements document.", "range": [1, 5] }
  }
}
```

**Decision logic** (confidence threshold default 0.75; override with `CLASSIFIER_CONFIDENCE_THRESHOLD`):

- **Fast-pass**: every `noul` probability ≥ 0.8 AND `overall` score ≥ 4.0 AND every answer `confidence` ≥ threshold
  → report `✅ INTAKE PASSED (classifier fast-pass)` with per-dimension scores, set `classifier: "fast-pass"` in
  `.intake-passed.json`. **Still write `.intake-passed.json` with all fields the LLM path writes** (score, dimensions, source_hashes, requirements_inventory). Skip Step 2–3.

- **Fast-fail**: any of `actors`, `features`, or `acceptance_criteria` (the critical dimensions) has `noul`
  probability < 0.2 AND its `confidence` ≥ threshold
  → report `❌ INTAKE: NOT READY (classifier fast-fail)` naming the failing dimensions. Skip Step 2–3.

- **Otherwise** (borderline scores, any answer `confidence` < threshold, error, `CLASSIFY_NO_BACKEND`,
  `CLASSIFY_MODEL_NOT_FOUND`, `CLASSIFY_UNSUPPORTED_QUESTION`): silently fall through to Step 2 —
  behavior is identical to today.

**Data-privacy note:** when `backend` is `ollama`, all processing is local. If the optional TypeSafe
cloud backend is configured (`TYPESAFE_API_KEY`), the requirements text is sent to `api.typesafe.ai`.


Evaluate each dimension on a 3-point scale:

| # | Dimension | ✅ Present | ⚠️ Partial | ❌ Missing |
|---|---|---|---|---|
| 1 | **Actors & Roles** | Named users with distinct responsibilities | Users mentioned but roles vague | No user types identified |
| 2 | **Discrete Features** | Bounded, countable capabilities (US-NNN or clear feature list) | Features implied in prose but not enumerated | Just a high-level vision |
| 3 | **Acceptance Criteria** | Testable conditions per feature (Given/When/Then or numbered criteria) | Some features have criteria, others don't | No testable conditions |
| 4 | **Data Model** | Key entities, relationships, cardinality | Entities named but relationships unclear | No data structure info |
| 5 | **Integrations** | External systems named with direction (calls/receives) | "Integrates with X" but no detail on how | No integration info (or N/A for standalone) |
| 6 | **Scope Boundary** | Explicit in-scope AND out-of-scope | In-scope implied, out-of-scope not stated | Unbounded / "everything" |
| 7 | **Tech Constraints** | Stack, deployment, NFRs (perf, security, scale) stated | Some tech mentioned but NFRs missing | No technical context |

**Scoring rules:**
- Each ✅ = 2 points, ⚠️ = 1, ❌ = 0
- **Dimensions 1–3 are critical** — any ❌ in these = NOT READY regardless of total score
- Total ≥ 10/14 AND no critical ❌ = READY
- Otherwise = NOT READY

### Step 3 — Determine Output Mode

Count the number of questions you need to ask to reach READY:

- **0 questions** → READY, produce greenlight
- **1–2 questions** → ask them directly in your response (lightweight mode), no Clarity Report file needed. Keep questions short and specific.
- **3+ questions** → produce a full **Clarity Report** with example answers to coach the stakeholder

### Step 4a — Greenlight (READY)

Compute a SHA-256 hash for each assessed document:
```bash
sha256sum <file1> <file2> ...
```
Store the results in `source_hashes` (path → hash) so downstream skills can detect requirement drift.

### Step 4a.1 — Build the Requirements Inventory

Before writing the greenlight file, extract every atomic requirement statement from the assessed
documents into `docs/input/requirements-inventory.json`. This is the anchor artifact that lets
downstream phases prove every functional requirement in the spec actually traces back to a written
line in the SRS — not just to the AI's summary of it.

1. Walk each assessed document section (use the `_map.md` line ranges from Step 1).
2. Extract every atomic, testable statement — one requirement, business rule, constraint, or
   validation rule per entry. Split compound sentences ("X shall do A and B") into separate entries.
3. Assign IDs `REQ-NNN`, sequential across the whole project. If `docs/input/requirements-inventory.json`
   already exists, read it first and continue the counter — never renumber existing entries.
4. Each entry:
   ```json
   {
     "id": "REQ-014",
     "text": "One atomic requirement statement, close to the source wording.",
     "source": "docs/input/srs.md:118-121",
     "category": "functional | non-functional | constraint | business-rule",
     "status": "active"
   }
   ```
5. Merge into `docs/input/requirements-inventory.json` (a JSON array). Append new entries; never
   edit or renumber existing ones. If a document revision changes a requirement's meaning, add a
   new entry and mark the old one `"status": "superseded"`, `"superseded_by": "<new-id>"`.

This inventory is read by `/sdd-specify` (every FR must cite the REQ-IDs it derives from) and
`/sdd-trace-audit` (flags REQs with no FR, and FRs with no REQ — orphan detection in both
directions). If `/sdd-specify` runs without intake ever having been run, it builds this file
itself using this same procedure — this step is not a hard prerequisite, just the earliest point
to do it once.


Write `docs/input/.intake-passed.json`:

```json
{
  "status": "ready",
  "assessed_at": "<ISO date>",
  "score": "<N>/14",
  "documents_assessed": ["<list of files>"],
  "source_hashes": {
    "<file-path>": "<sha256>"
  },
  "dimensions": {
    "actors": "present",
    "features": "present",
    "acceptance_criteria": "present",
    "data_model": "present|partial",
    "integrations": "present|partial|n/a",
    "scope_boundary": "present|partial",
    "tech_constraints": "present|partial"
  },
  "requirements_inventory": {
    "path": "docs/input/requirements-inventory.json",
    "count": "<N entries added this run>"
  },
  "notes": "<any advisory observations>"
}
```

Report:
```
✅ INTAKE PASSED — ready for /sdd-feature or /sdd-project-plan
   Score: <N>/14
   Documents: <count> files assessed
   Requirements extracted: <N> → docs/input/requirements-inventory.json
   Advisory: <any non-blocking observations>
▶ Next: /sdd-project-plan (multi-feature) or /sdd-feature <slug> (single feature)
```

### Step 4b — Lightweight Ask (1–2 questions)

Do NOT write a file. Just ask the questions directly:

```
⚠️ INTAKE: Almost ready — <N> clarification(s) needed before pipeline

1. <specific question about the gap>
2. <specific question about the gap>

Once answered, re-run /sdd-intake to confirm readiness.
```

Questions must be **specific and bounded** — not "tell me more about X" but
"What happens when a user tries to [action] without [precondition]?"

### Step 4c — Clarity Report (3+ questions)

Write `docs/input/clarity-report.md` — read `clarity-report-template.md` for the full document template.

Report to user:
```
❌ INTAKE: NOT READY — <N>/7 dimensions need clarification (<M> questions total)
   Clarity Report written to: docs/input/clarity-report.md
   Critical gaps: <list the ❌ dimensions>

   Share the report with your stakeholder — it includes example answers
   to show them what "enough detail" looks like.

▶ After answers received: update docs/input/, then re-run /sdd-intake
```

## RULES

- **Extract from images/prototypes/HTML/Figma — but never assume, always confirm.** These inputs may contain enough information to score dimensions. Read them carefully and extract what is observable (actors, flows, labels, states). But never assume that what you see is the correct or complete intended behavior. For every behavioral detail extracted from a visual source, mark it as needing confirmation: add it to the Clarity Report questions as "From the image I see [X] — please confirm this is correct." Dimensions that rely entirely on visual inference with no written backup score as ⚠️ (partial) at best, not ✅.
- **Read before judging** — always read the full document(s) before scoring. Don't judge by length alone — a short doc with structured user stories (like VMS) beats a long prose SRS.
- **N/A is valid** — if the project is standalone with no integrations, score Integrations as ✅ (N/A). Same for Tech Constraints on a greenfield with no specific NFRs yet.
- **Don't fabricate requirements** — if something is unclear, ask. Never invent acceptance criteria or scope boundaries to make it pass.
- **Idempotent** — re-running after answers should score the updated state. Delete old `clarity-report.md` when the gate passes.
- **Example answers only when 3+ questions** — for 1–2 questions, keep it lightweight. The threshold is about not overwhelming for small gaps vs. coaching for large gaps.
- **Domain-specific examples** — when providing example answers, use the project's own domain terms (their entities, their actors, their workflows). Generic examples are useless.
- **This gate does NOT implement anything** — it only assesses and reports. No specs, no plans, no code.
- **Multi-format awareness** — PDF/PPTX often have less text than they appear. A 30-slide deck might only have bullet points. Score based on information density, not page count.
