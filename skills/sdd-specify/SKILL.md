---
name: sdd-specify
description: Generate feature specification with user stories and acceptance criteria
tags: [sdd, specification, requirements]
---

Create a feature specification following the SDD pipeline.

> **Prerequisite:** `/sdd-clarify` must pass before authoring the spec. If `specs/{slug}/clarifications.md`
> exists and has unresolved ⬜ items, stop and resolve them first. If clarify has not been run yet,
> run it now before proceeding. The spec must be written from confirmed, unambiguous inputs only.

## Instructions

### Step 0 — Check for existing project backlog

```bash
cat specs/features.json 2>/dev/null | head -5
```

If `specs/features.json` exists AND no `$ARGUMENTS` were provided:
- Read the full backlog: `cat specs/features.json`
- List all `not-started` features with their IDs, slugs, priorities, and names
- Ask the user: "Which feature would you like to specify? (Enter ID like FEAT-003 or slug like user-authentication)"
- Once the user picks, load that feature's name and description as the objective
- Use that feature's slug directly (don't re-derive it)

If `specs/features.json` exists AND `$ARGUMENTS` were provided:
- Check if `$ARGUMENTS` matches a feature ID (FEAT-XXX) or slug from the backlog
- If matched, use that feature's full context (name, description, notes) as additional input
- After generating the spec, update the feature status to "in-progress":
  1. **MCP** (preferred): `update_task({ task_id: "{slug}-T001", status: "in-progress" })`
  2. **Fallback**: `update_feature_status({ slug: "{slug}", status: "in-progress" })` (project-hub MCP)

### Step 0.5 — UI/Visual gate (run before any spec work)

Determine whether this feature involves a user interface (web, mobile, dashboard, form, screen,
component, layout, table, chart, modal, page, panel, view, wireframe, figma, html, design).

**How to detect UI intent:**
- Feature name or description contains any of: ui, ux, frontend, front-end, screen, page, view,
  component, layout, table, chart, modal, panel, form, widget, dashboard, design, figma, wireframe
- Or files matching `*.html`, `*.figma`, `wireframe*`, `mockup*` exist in the feature directory
  or in `docs/backlog/` or `docs/input/`

**If this is NOT a UI feature:** skip to Step 1 immediately. No visual gate needed.

**If this IS a UI feature — check for a design reference:**

```bash
ls specs/{feature-slug}/design-reference.md 2>/dev/null \
  || ls specs/{feature-slug}/wireframe* 2>/dev/null \
  || ls specs/{feature-slug}/*.html 2>/dev/null \
  || ls docs/backlog/*.html 2>/dev/null \
  || ls docs/input/*.html 2>/dev/null
```

**Path A — design reference EXISTS** (`design-reference.md` or html/wireframe found):
- Read it fully: `cat specs/{feature-slug}/design-reference.md` (or the HTML prototype in `docs/input/`)
- When writing the spec (Step 2), add a **Visual Requirements** section after Edge Cases:

  ```markdown
  ## Visual Requirements

  > Source: `specs/{slug}/design-reference.md` — implementers MUST match exactly.

  ### Design Tokens
  [List the token variables used by this feature's components]

  ### Form / Modal Field Order
  > Source: `docs/input/<ticket>/*.html` — discover the file(s) first, then quote verbatim from them.
  > The filename is NOT always `prototype.html` — list every HTML file found and read each one.
  > Implementers MUST use these exact strings; do NOT paraphrase.

  **Step 1 — discover source files:**
  ```bash
  ls docs/input/<ticket>/          # list all files; note every *.html
  ```
  There may be multiple HTML files per ticket (any name). Read each one that contains
  the form/modal being specified.

  **Step 2 — extract in DOM order from each relevant file:**
  `re.findall(r'class="form-label"[^>]*>(.*?)</label>', html, re.DOTALL)` — strip inner HTML tags for
  plain text; keep inline annotations (e.g. `Optional`, `Auto-recorded`) as part of the label string.
  Also extract: button labels from `modal-footer`, hint strings from `form-hint` divs, conditional
  section IDs and their trigger condition from the JS event handler.

  **Step 3 — produce a table for each modal, citing the actual filename:**

  | # | Label (verbatim from source) | Source file:line | Type | Required | Condition |
  |---|---|---|---|---|---|
  | 1 | `"<exact label text from source>"` | `<actual-filename>.html:L<N>` | text \| date \| select \| textarea \| file-upload \| readonly | ✅ \| optional | always \| `<trigger field> = <value>` |
  | … | … | … | … | … | … |

  Below the table, list verbatim (citing actual filename:line):
  - **Button labels** (footer): `"<label>"` · `"<label>"` — source: `<actual-filename>.html:L<N>`
  - **Hint strings**: `<field>` → `"<exact hint text>"` — source: `<actual-filename>.html:L<N>`
  - **Inline annotations**: `"<label>"` carries `<annotation text>` span — source: `<actual-filename>.html:L<N>`

  ### Component Specifications
  For each component from the design reference:
  - **ComponentName**: [one-line description]
    - Layout: [exact values from design-reference]
    - States: default / hover / active / disabled / [feature-specific states]
    - Key measurements: [padding, height, font-size, border-radius from reference]

  ### Responsive Behavior
  For each component or layout area:
  - **Mobile (≥320px):** [describe layout — e.g. single column, stacked, hidden sidebar]
  - **Tablet (≥768px):** [describe layout — e.g. two columns, condensed nav]
  - **Desktop (≥1280px):** [describe layout — e.g. full sidebar visible, max-width container]
  - No horizontal scroll at any breakpoint.

  ### Acceptance Criteria (visual)
  - **Given** [page loads], **When** [user sees component X], **Then** [exact visual state
    from design-reference, e.g. "active tab has 2.5px bottom border in `--brand` color"]
  - **Given** [modal opens], **When** [user sees form], **Then** [fields appear in exact prototype order with exact label text]
  - **Given** [viewport is mobile ≤767px], **When** [user views the page], **Then** [layout matches mobile spec — no horizontal overflow]
  ```

  Add at least **one visual AC per component**, **one field-order AC per form/modal**, and **one responsive AC per layout area** named in the design reference. All three are required for the spec to pass the `sdd-validate` gate.

**Path B — no design reference found:**
- **STOP. Do NOT write the spec.**
- Report to the user:

  ```
  ⛔ UI FEATURE REQUIRES A DESIGN REFERENCE

  This feature involves UI but no design reference was found at:
    specs/{slug}/design-reference.md

  Visual requirements must be captured before spec authoring, otherwise
  the spec will be functionally complete but visually unspecified — the
  UI will be implemented by guesswork and diverge from the intended design.

  Next step:
    /sdd-sketch-to-spec {slug}

  Point it at your wireframe / Figma / HTML mockup to generate
  `design-reference.md`, then re-run:
    /sdd-specify {slug}
  ```

- Do not proceed until the user provides a design source or explicitly overrides with
  `--no-design` (in which case, add a prominent warning in the spec's Assumptions section:
  "⚠️ No design reference — visual implementation will require designer review").

### Reading the input document

Input requirements are often large multi-section documents. Read strategically:

1. Run `em doc map docs/input/<ticket>` to build or refresh `_map.md` (deterministic, no cost)
2. Read `_map.md` — it lists every section with its exact line range
3. Read only the sections this phase needs with `head -n <end> <file> | tail -n +<start>`
4. Cite sources in the spec as `file:start-end` so reviewers can verify requirements against the exact lines
5. Read `docs/input/requirements-inventory.json`. If it doesn't exist yet (intake was skipped),
   build it now using the same extraction procedure as `sdd-intake` Step 4a.1 (atomic `REQ-NNN`
   entries with `source: file:start-end`) before continuing — every FR you write below must cite
   the REQ-ID(s) it derives from.

For this phase, pull: **use case flows, main and alternate flows, business rules, default state**.

### Step 1 — Search for context

1. Use `search_project` to find related existing specs, features, and context
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. Run `em template spec` (shell — mcp_run cannot run em) to read the spec template
4. Use `mcp_run` to check existing specs: `ls specs/` and inspect any related ones
5. **Fix/refactor: scan affected surfaces before writing scope** — for fix/correct/enforce/replace/refactor/migrate/restrict/filter features, grep every caller of the affected function/field/pattern before drafting scope:
   ```bash
   grep -rn "new Date(0)\|affected_fn\|affected_field" src/ --include="*.ts" | grep -v "spec\|test\|node_modules"
   ```
   List every hit under an **"Affected surfaces"** sub-list in Assumptions; state explicit exclusions (e.g. frozen snapshots) rather than omitting them silently.

## Feature to specify

$ARGUMENTS

## What to produce

A `spec.md` following the template structure:
- **User Stories** with priorities (P1/P2/P3), acceptance scenarios (Given/When/Then), and independent tests
- **Feature Code** in the front matter — a short uppercase token for this feature (e.g. `AUTH`)
- **Functional Requirements** (`{PROJ}-{FEAT}-FR-001 [REQ-014, REQ-015]`, e.g. `CKK-AUTH-FR-001 [REQ-003]`; PROJ from the constitution) — specific, testable. Every FR cites the `REQ-ID`(s) from `docs/input/requirements-inventory.json` it derives from. An FR with no REQ citation is an invented requirement — either find its REQ, add a `[NEEDS CLARIFICATION]` marker asking the stakeholder to confirm it belongs, or drop it.
- **Key Entities** if the feature involves data
- **Edge Cases** — boundary conditions and error scenarios
- **Non-Functional Requirements** — see section below
- **Success Criteria** — measurable metrics
- **Assumptions** — scope boundaries and dependencies

## Non-Functional Requirements (NFRs)

Every spec MUST include a `## Non-Functional Requirements` section. This is the primary input for the
SA Review gate (`sdd-sa-review`) that runs after `sdd-plan`. Without it, the SA gate cannot verify
arch alignment and will rate every NFR category as MISSING.

For each category, write a short statement scoped to THIS feature. If a category genuinely does not
apply, write `N/A — <one-line reason>`.

```markdown
## Non-Functional Requirements

| Category | Requirement | Priority |
|---|---|---|
| Performance | [e.g. "P95 response time ≤ 200ms for the primary API endpoint under 100 RPS"] | P1/P2/P3 |
| Scalability | [e.g. "Must handle 10× current load without architectural change"] | … |
| Security | [e.g. "All inputs validated at API boundary; no PII in logs"] | … |
| Reliability | [e.g. "Graceful degradation if external service is unavailable"] | … |
| Maintainability | [e.g. "New module ≤ 200 lines; no new cross-cutting dependencies"] | … |
| Data integrity | [e.g. "Write operations wrapped in a transaction; rollback on error"] | … |
| Observability | [e.g. "Emit a structured log line for every state change; expose a /health endpoint"] | … |
```

**P1** = required before launch; **P2** = required before GA; **P3** = nice-to-have / post-launch. If a category doesn't apply, write `N/A — <one-line reason>`. If unknown, write `TBD — SA to define before plan phase`.

## Rules

- **Extract from images/HTML/Figma/prototypes — but never assume, always confirm.** These inputs may contain enough information to begin a spec. Extract what is observable: UI states, labels, flows, actors. But never assume that what you see represents the complete or correct intended behavior. For every behavioral rule, access pattern, or data scope derived from a visual source, add a `[NEEDS CLARIFICATION: From the image I see X — please confirm this is correct]` marker. Do not mark the spec complete until every such marker has a written confirmation or correction from the user. Never implement a `[NEEDS CLARIFICATION]` item as if it were confirmed.
- Derive the feature slug from the description (e.g., "add mobile payments" → `add-mobile-payments`)
- **Number the slug** — if the slug is not already prefixed (does not match `^[0-9]{3}-`), compute the next available number:
  ```bash
  ls specs/ | grep -E '^[0-9]{3}-' | sort | tail -1 | grep -oE '^[0-9]+'
  ```
  Take that number + 1, zero-pad to 3 digits, and prefix: `{NNN}-{slug}`. Use this prefixed slug for **all** directory paths, `em` commands, and MCP calls throughout. If no numbered directories exist yet, start at `001`.
- If creating a git branch, name it `{proj}-{feat}-{slug}` in lowercase (e.g. `ai-w-pay-add-mobile-payments`) so it carries the same PROJ-FEAT codes as the IDs (proj from the constitution, feat = the Feature Code)
- Create directory `specs/{feature-slug}/` if it doesn't exist
- Save to `specs/{feature-slug}/spec.md`
- **Stamp the metadata header**: after writing, run `em stamp specs/{feature-slug}/spec.md --model <your-model-id>` to finalize the uniform frontmatter (`spec_version`/`created`/`updated`/`pipeline_version`/`model`). REQUIRED — the validate gate blocks any artifact without a conforming header (AIW-FM-CT-001).
- Every user story must have at least 2 acceptance scenarios
- Cross-reference the constitution principles — flag any conflicts
- Keep scope tight: if the feature is too broad, recommend splitting

## Requirement Coverage Gate (mandatory, deterministic — run after saving spec.md)

This mirrors the FR-coverage script in `sdd-testcases` Step 4b, one layer earlier: it proves every
FR actually traces to a written SRS line, and flags any SRS requirement the spec silently dropped.
Not agent judgment — a mechanical cross-reference between `requirements-inventory.json` and the
`[REQ-NNN]` citations you just wrote into `spec.md`.

```bash
python3 - specs/{slug} docs/input/requirements-inventory.json <<'PYEOF'
import json, re, sys
from pathlib import Path

slug_dir = Path(sys.argv[1])
inv_path = Path(sys.argv[2])
spec = (slug_dir / "spec.md").read_text()

if not inv_path.exists():
    print("ℹ️  No requirements-inventory.json found — skipping REQ coverage check.")
    sys.exit(0)

inventory = json.loads(inv_path.read_text())
active_reqs = {e["id"] for e in inventory if e.get("status", "active") == "active"}
if not active_reqs:
    print("ℹ️  Requirements inventory is empty — skipping REQ coverage check.")
    sys.exit(0)

# Every FR line: capture the FR id and its bracketed REQ citation, e.g. "FR-001 [REQ-003, REQ-004]"
fr_lines = re.findall(r'FR-(\d+)[^\n\[]*\[([^\]]*)\]', spec)
all_fr_ids = set(re.findall(r'[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-FR-\d+', spec))

cited_reqs = set()
frs_without_req = []
seen_fr_nums = set()
for fr_num, bracket in fr_lines:
    seen_fr_nums.add(fr_num)
    reqs_here = set(re.findall(r'REQ-\d+', bracket))
    if not reqs_here:
        frs_without_req.append(f"FR-{fr_num}")
    cited_reqs |= reqs_here

# FRs that appear in the doc but were never matched by the citation regex at all (no bracket present)
uncited_fr_nums = {re.search(r'FR-(\d+)', fr).group(1) for fr in all_fr_ids} - seen_fr_nums
frs_without_req += [f"FR-{n}" for n in sorted(uncited_fr_nums)]

missing_reqs = sorted(active_reqs - cited_reqs)

ok = True
if frs_without_req:
    ok = False
    print(f"❌ {len(frs_without_req)} FR(s) with no REQ-ID citation (invented, not traced to SRS):")
    for fid in sorted(set(frs_without_req)):
        print(f"   {fid}")
if missing_reqs:
    ok = False
    print(f"❌ {len(missing_reqs)} REQ(s) from the SRS never cited by any FR (silently dropped):")
    for rid in missing_reqs:
        print(f"   {rid}")

if not ok:
    print()
    print("Fix: for each orphan FR, either cite its real REQ-ID(s) or add a")
    print("     [NEEDS CLARIFICATION] marker if it isn't actually in the SRS.")
    print("     For each missing REQ, add an FR that covers it, or write a justification")
    print("     in req-coverage.md under 'Justifications' (e.g. covered by NFR, out of scope).")
    sys.exit(1)

print(f"✅ REQ coverage: {len(active_reqs)}/{len(active_reqs)} REQs cited, 0 orphan FRs.")
PYEOF
```

- **Exit 1** → pipeline STOPS. Fix citations (or write a justification), then re-run until exit 0.
- **Exit 0** → write `specs/{slug}/req-coverage.md` (same table shape as `tc-coverage.md`: REQ ID |
  short text | covered by FR | status; plus a `## Justifications` section for any REQ intentionally
  left uncovered) and continue to `## Record Token Usage` below.


## Record Token Usage

After completing this phase (when running standalone, not via `sdd-feature`), record token usage so the spec phase cost is captured. Skip this step if the spec was authored inside a full `sdd-feature` run — that skill calls `record_pipeline_tokens` once with all three phases at the end.

Call via the `project-hub` MCP:

```
record_pipeline_tokens({
  slug: "<slug>",
  spec_tokens: <tokens_used>,
  spec_time_secs: <elapsed_seconds>,
  time_mins: 0,
  tokens_estimated: true,
  implementer_type: "claude",
  implementer_model: "<model-id>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Spec phase typically ~5–15k tokens. When unsure, use the midpoint (~10k).

When finished, report: feature slug, number of user stories, number of requirements, REQ coverage
result (N/N, 0 orphan FRs), and the file path.

▶ Next: `/sdd-plan <slug>`  (or `/sdd-sa-review <slug>` after plan for M/L features)
