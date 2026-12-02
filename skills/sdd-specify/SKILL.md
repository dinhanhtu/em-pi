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
  `em update-feature-status {slug} in-progress`

### Step 0.5 — UI/Visual gate (run before any spec work)

Detect whether this feature has a UI. Read `references/ui-gate.md` for detection rules, the design-reference check command, Path A (design exists → Visual Requirements section rules) and Path B (no design → STOP + ⛔ report).

### Reading the input document

Input requirements are often large multi-section documents. Read strategically:

1. Run `em doc map docs/input/<ticket>` to build or refresh `_map.md` (deterministic, no cost)
2. Read `_map.md` — it lists every section with its exact line range
3. Read only the sections this phase needs with `head -n <end> <file> | tail -n +<start>`
4. Cite sources in the spec as `file:start-end` so reviewers can verify requirements against the exact lines
5. Read `docs/input/requirements-inventory.json`. If it doesn't exist yet (intake was skipped),
   build it now using the same extraction procedure as `sdd-intake` Step 3 (atomic entries with
   `source: file:start-end`, written through `em intake inventory add --apply`) before continuing — every FR you write below must cite
   the REQ-ID(s) it derives from.

For this phase, pull: **use case flows, main and alternate flows, business rules, default state**.

### Step 1 — Search for context

1. Use `search_project` to find related existing specs, features, and context
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`, and `jq .engineering_principles.product_mindset .em-sdd/rules.json` — the spec MUST state the problem, the success metric and how it is measured, the cheaper alternative considered, and the rollback criterion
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

Every spec MUST include `## Non-Functional Requirements`. Read `references/nfr-template.md` for the full 7-category table template (Performance through Observability) and P1/P2/P3 definitions. The SA Review gate blocks if this section is absent.

## Rules

- **Extract from images/HTML/Figma/prototypes — but never assume, always confirm.** These inputs may contain enough information to begin a spec. Extract what is observable: UI states, labels, flows, actors. But never assume that what you see represents the complete or correct intended behavior. For every behavioral rule, access pattern, or data scope derived from a visual source, add a `[NEEDS CLARIFICATION: From the image I see X — please confirm this is correct]` marker. Do not mark the spec complete until every such marker has a written confirmation or correction from the user. Never implement a `[NEEDS CLARIFICATION]` item as if it were confirmed.
- Derive the feature slug from the description (e.g., "add mobile payments" → `add-mobile-payments`)
- **Number the slug** — if the slug is not already prefixed (does not match `^[0-9]{3}-`), compute the next available number:
  ```bash
  em next-slug <slug>      # prints {NNN}-{slug}: highest numbered specs/ directory + 1, 001 if none
  ```
  Use the printed slug for **all** directory paths, `em` commands, and MCP calls throughout.
- If creating a git branch, name it `{proj}-{feat}-{slug}` in lowercase (e.g. `ai-w-pay-add-mobile-payments`) so it carries the same PROJ-FEAT codes as the IDs (proj from the constitution, feat = the Feature Code)
- Create directory `specs/{feature-slug}/` if it doesn't exist
- Save to `specs/{feature-slug}/spec.md`
- **Stamp the metadata header**: after writing, run `em stamp specs/{feature-slug}/spec.md --model <your-model-id>` to finalize the uniform frontmatter (`spec_version`/`created`/`updated`/`pipeline_version`/`model`). REQUIRED — the validate gate blocks any artifact without a conforming header (EM-FM-CT-001).
- Every user story must have at least 2 acceptance scenarios
- Cross-reference the constitution principles — flag any conflicts
- Keep scope tight: if the feature is too broad, recommend splitting

## Requirement Coverage Gate (mandatory, deterministic — run after saving spec.md)

This mirrors the coverage gate in `sdd-testcases` (`em testcases check`), one layer earlier: it proves every
FR actually traces to a written SRS line, and flags any SRS requirement the spec silently dropped.
Not agent judgment — a mechanical cross-reference between `requirements-inventory.json` and the
`[REQ-NNN]` citations you just wrote into `spec.md`.

```bash
em check req-coverage {slug}
```

It reads `docs/input/requirements-inventory.json` and `spec.md` (same engine as `em trace-audit`, every active REQ in scope), prints `OK`, `SKIP` (no inventory, empty inventory or no spec) or `MISSING` with one line per dropped REQ (never cited by an FR) and per invented FR (cites no active REQ), and exits 1 on `MISSING`.

- **Exit 1** → pipeline STOPS. Fix citations (or write a justification), then re-run until exit 0.
- **Exit 0** → write `specs/{slug}/req-coverage.md` (same table shape as `tc-coverage.md`: REQ ID |
  short text | covered by FR | status; plus a `## Justifications` section for any REQ intentionally
  left uncovered) and continue to `## Record Token Usage` below.

## Record Token Usage

After completing this phase (standalone run only — skip inside `sdd-feature`). Read `references/token-recording.md` for the CLI and MCP fallback commands.

When finished, report: feature slug, number of user stories, number of requirements, REQ coverage
result (N/N, 0 orphan FRs), and the file path.

▶ Next: `/sdd-plan <slug>`  (or `/sdd-sa-review <slug>` after plan for M/L features)
