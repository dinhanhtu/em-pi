---
name: sdd-architecture
description: Scan a project with `em search` and the shell and generate a C4 architecture model (architecture.json) + a rendered, self-contained architecture.html (4 levels — Context/Container/Component/Code, with typed relationships) in the PRESENTATION.html style — project-wide (docs/) or per-feature (specs/{slug}/); then hands the model to archify for interactive per-level pages
tags: [sdd, architecture, c4, diagram, documentation]
---

# SDD Architecture — Model → Render the C4 Diagram

Produce a C4 architecture as a **model you author** (`architecture.json`) that a **deterministic renderer**
turns into a self-contained `architecture.html`. The model is the source of truth — it is diffable,
validatable, and consistent across runs; the HTML is a generated artifact (never hand-edited). The
diagram is hand-drawn in the dashboard's visual language (the `.boundary` / `.card` / `.connector`
vocabulary from `docs/PRESENTATION.html` — **no Mermaid**), so it renders identically standalone and in
the dashboard's **Architecture** page (loaded in an iframe via `/api/architecture`).

You are **describing what exists**, not proposing a redesign. Every element traces to something real in
the repo (a process, file, dependency, route). Mark genuine unknowns `[NEEDS CLARIFICATION: …]` in a desc.

## Tooling — `em` and plain shell (portable)

Scan with `em search "<query>"` (semantic breadth over the project RAG) and the shell
(`cat`/`grep`/`fd`/`ls`/`sqlite3`/`jq`). Both ship with the project and work on any
machine. **Do NOT depend on machine-local servers** (e.g. ai-hub's `ast_grep`) — they may be absent
elsewhere; derive code-level detail with `grep` instead.

## Scope

`$ARGUMENTS` decides what to draw:
- empty / `project` / `--all` → **project-wide** → `docs/architecture.json` → `docs/architecture.html`.
- a feature slug (e.g. `campaign-management`) → **per-feature** → `specs/{slug}/architecture.json` →
  `specs/{slug}/architecture.html` (pull from that feature's `spec.md` / `plan.md` / `contracts/`).

## WORKFLOW

### Step 1 — Read the model schema and the visual reference

```bash
em render-architecture --help              # renderer CLI usage (schema: the JSON example below)
em template architecture         # the visual vocabulary (reference only)
```

### Step 2 — Scan the project (evidence for each level)

Use `em search` for breadth and the shell to run what applies:

Read `references/architecture-model.md` §1 for the scan commands per C4 level (package.json/deployment files, sub-services, ports → C2, externals → C1, routes → C3, function/class grep → C4, lifecycle.db schema), the constitution/CLAUDE.md cross-check, and per-feature scope sources.

### Step 3 — Author the model (`architecture.json`)

Write a single JSON file. Element `type` sets its C4 level; `parent` nests it into the boundary above;
`relationships` are typed edges (rendered as a per-level table). PROJ from the constitution; FEAT from the
spec front matter (null for project-wide).

Read `references/architecture-model.md` §2 for the exact `architecture.json` schema (name/proj/feat/scope/generated/notes/elements[]/relationships[]) and the type rules: person·system·external (C1), container·db (C2), component (C3), code (C4); every relationship from/to must be a defined element id; cite file/line in `evidence`; ~4–8 elements per level.

### Step 4 — Render

```bash
em render-architecture docs/architecture.json            # → docs/architecture.html
# per-feature:
em render-architecture specs/{slug}/architecture.json    # → specs/{slug}/architecture.html
```
The renderer writes the sibling `.html`, embeds the styles (self-contained for the iframe), and prints
validation warnings to stderr. **Never hand-edit the `.html`** — change the `.json` and re-render.

### Step 5 — Hand off to archify (interactive pages)

```bash
em render-architecture docs/architecture.json docs/architecture.archify.html --archify
```
Converts the model into one archify page per C4 level (`architecture.archify.html` entry, `.c2/.c3/.c4`
siblings, drilldowns between them) and finalizes each through the archify CLI incl. its browser check.
These pages — not `architecture.html` — appear under Artifacts and em-pi Docs. `--no-finalize` writes the
JSON only. If archify, node or Chrome is missing the command says so and keeps going; report it and
leave `architecture.html` as the diagram — never install anything. Read `references/architecture-model.md`
§4 for the level mapping, what is warned about, and the file roles.

### Step 6 — Verify

```bash
em render-architecture <model>.json -  >/dev/null        # re-run: 0 warnings expected
grep -c 'class="card ' <out>.html ; grep -c '<td class="arrow"' <out>.html   # cards / relationships present
```
Resolve every warning (dangling relationship, unknown type, undefined parent, missing system). Then open
the dashboard **Architecture** page (auto-lists the file via `/api/architecture/list`) or
`/api/architecture/view?path=<rel>` and confirm all four levels + the relationship tables render.

### Step 7 — Report

Read `references/architecture-model.md` §3 for the exact report block (scope, C1–C4 counts, relationships, renderer warnings, NEEDS CLARIFICATION count, dashboard link).

## RULES

- **The `.json` is the source of truth; the `.html` is generated.** Edit the model and re-render — never
  hand-edit either HTML (`architecture.html` or the archify pages); re-run Steps 4–5. `em render-architecture`
  stays the offline fallback.
- **Describe reality.** Every node traces to a real process/file/dependency/route; no aspirational boxes.
  Use `evidence` to cite the file. Name only patterns actually present.
- Scan with `em search` and the shell so it works on any machine; don't rely on
  machine-local MCP servers.
- Correct `type` per element (color = legend = C4 kind). Every relationship references defined ids.
- Idempotent & deterministic: same model → byte-identical HTML. Regenerate after structural changes (new
  container, new external dependency, a feature's plan landing) — architecture docs must not drift.
- Stay in scope — generate the diagram; don't refactor the code it documents.
