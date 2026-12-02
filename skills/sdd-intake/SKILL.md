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

**Split of work.** You read the documents and judge the seven dimensions. `em intake` does the
mechanical part: file discovery, hashing, the scoring rule, the greenlight file, the requirements
inventory and the drift check. Never hand-write `.intake-passed.json` or
`requirements-inventory.json`.

## Input

`$ARGUMENTS` is one of:
- A path to a specific file or directory (e.g. `docs/input/requirements.md`)
- A project name / description (will scan `docs/input/` in CWD)
- Empty (will scan `docs/input/` in CWD)

## WORKFLOW

### Step 1 — Discover & Read Documents

```bash
em intake scan [path]          # default docs/input
```

Lists each document with its sha256, line count and whether intake has already seen it
(`new` / `CHANGED since intake` / unchanged). A `.pdf`, `.docx`, `.pptx` or `.xlsx` with no
markdown sibling is flagged `not converted` — run `em doc map` (below) first.

- **Markdown** → read directly
- **PDF/PPTX/DOCX/XLSX** → read the markdown sibling that `em doc map` creates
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

Assess the markdown siblings, not the binary originals.

### Step 1.5 — Classifier Pre-Pass

Read `references/classifier.md` for the full classifier JSON schema, decision logic, and data-privacy note.

### Step 2 — Score the 7 Dimensions

Judge each dimension as `present`, `partial` or `missing`:

| # | Dimension | ✅ Present | ⚠️ Partial | ❌ Missing |
|---|---|---|---|---|
| 1 | **Actors & Roles** | Named users with distinct responsibilities | Users mentioned but roles vague | No user types identified |
| 2 | **Discrete Features** | Bounded, countable capabilities (US-NNN or clear feature list) | Features implied in prose but not enumerated | Just a high-level vision |
| 3 | **Acceptance Criteria** | Testable conditions per feature (Given/When/Then or numbered criteria) | Some features have criteria, others don't | No testable conditions |
| 4 | **Data Model** | Key entities, relationships, cardinality | Entities named but relationships unclear | No data structure info |
| 5 | **Integrations** | External systems named with direction (calls/receives) | "Integrates with X" but no detail on how | No integration info (`n/a` for standalone) |
| 6 | **Scope Boundary** | Explicit in-scope AND out-of-scope | In-scope implied, out-of-scope not stated | Unbounded / "everything" |
| 7 | **Tech Constraints** | Stack, deployment, NFRs (perf, security, scale) stated | Some tech mentioned but NFRs missing | No technical context (`n/a` for greenfield with no NFRs yet) |

`em intake gate` applies the arithmetic: present = 2, partial = 1, missing = 0, `n/a` = 2 (only
integrations and tech_constraints accept it). Dimensions 1–3 are critical — a `missing` there is
NOT READY regardless of score. READY needs ≥ 10/14 and no critical `missing`.

### Step 3 — Extract the Requirements Inventory

Before the gate, extract every atomic requirement statement from the assessed documents. This is
the anchor artifact that lets downstream phases prove every functional requirement in the spec
traces back to a written line in the SRS — not just to the AI's summary of it. It is read by
`/sdd-specify` (every FR must cite the REQ-IDs it derives from) and `/sdd-trace-audit` (orphan
detection in both directions). If `/sdd-specify` runs without intake ever having been run, it
builds the file itself the same way, so this step is not a hard prerequisite.

1. Walk each assessed section (use the `_map.md` line ranges).
2. One requirement, business rule, constraint or validation rule per entry. Split compound
   sentences ("X shall do A and B") into separate entries.
3. Write a JSON array of `{text, source, category}` (plus `supersedes: "REQ-014"` when a revision
   changes a requirement's meaning), then:

   ```bash
   em intake inventory add reqs.json            # dry run: shows ids, writes nothing
   em intake inventory add reqs.json --apply
   em intake inventory check                    # validate ids, links and citations
   ```

`source` must be `path:start-end` or `path:line`, relative, and inside the file. `inventory add`
assigns `REQ-NNN` ids continuing from the highest existing one, skips entries already present
(same source and text), and rejects the whole batch if any entry is invalid. See
`references/templates.md` for the entry schema.

### Step 4 — Run the Gate

```bash
em intake gate --actors present --features present --acceptance-criteria partial \
  --data-model present --integrations n/a --scope-boundary partial \
  --tech-constraints present --questions 0 [--classifier fast-pass] [--notes "<advisory>"]
```

Without `--apply` it only prints the verdict. Add `--apply` once you are happy with it:

- **READY** → writes `docs/input/.intake-passed.json` (score, hashes of every assessed document,
  dimensions, inventory count) and deletes any stale `clarity-report.md`. Exit 0.
- **NOT READY** → deletes any stale `.intake-passed.json`. Exit 1. `--questions N` is the number
  of questions you need answered to reach READY; the output tells you which mode follows:
  - **1–2 questions** → ask them directly in your reply (lightweight mode), no file.
  - **3+ questions** → write `docs/input/clarity-report.md` (`clarity-report-template.md`).

`--questions 0` on a NOT READY verdict is wrong — if it is not READY there is at least one
question. The command warns when the inventory is empty or a binary is unconverted.

Report formats for READY, the lightweight ask and the Clarity Report are in `references/templates.md`.

### Step 5 — Drift check (used by later phases)

```bash
em intake check
```

Re-hashes every document in `source_hashes`. Exit 1 if any changed or went missing, or if intake
never ran; new documents are only advisory. `/sdd-implement` runs this before each task.

## RULES

- **Extract from images/prototypes/HTML/Figma — but never assume, always confirm.** These inputs may contain enough information to score dimensions. Read them carefully and extract what is observable (actors, flows, labels, states). But never assume that what you see is the correct or complete intended behavior. For every behavioral detail extracted from a visual source, mark it as needing confirmation: add it to the Clarity Report questions as "From the image I see [X] — please confirm this is correct." Dimensions that rely entirely on visual inference with no written backup score as ⚠️ (partial) at best, not ✅.
- **Read before judging** — always read the full document(s) before scoring. Don't judge by length alone — a short doc with structured user stories (like VMS) beats a long prose SRS.
- **N/A is valid** — if the project is standalone with no integrations, pass `--integrations n/a`. Same for `--tech-constraints` on a greenfield with no specific NFRs yet.
- **Don't fabricate requirements** — if something is unclear, ask. Never invent acceptance criteria or scope boundaries to make it pass.
- **Idempotent** — re-running after answers should score the updated state; `inventory add` skips what is already recorded and `gate --apply` replaces the greenlight and removes the old `clarity-report.md`.
- **Example answers only when 3+ questions** — for 1–2 questions, keep it lightweight. The threshold is about not overwhelming for small gaps vs. coaching for large gaps.
- **Domain-specific examples** — when providing example answers, use the project's own domain terms (their entities, their actors, their workflows). Generic examples are useless.
- **This gate does NOT implement anything** — it only assesses and reports. No specs, no plans, no code.
- **Multi-format awareness** — PDF/PPTX often have less text than they appear. A 30-slide deck might only have bullet points. Score based on information density, not page count.
