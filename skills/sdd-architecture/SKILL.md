---
name: sdd-architecture
description: Scan a project via the project-hub MCP and generate a C4 architecture model (architecture.json) + a rendered, self-contained architecture.html (4 levels — Context/Container/Component/Code, with typed relationships) in the PRESENTATION.html style — project-wide (docs/) or per-feature (specs/{slug}/)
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

## Tooling — use the project-hub MCP (portable)

Scan with the **project-hub MCP** tools — `search_project` (semantic breadth) and `mcp_run` (run
`cat`/`grep`/`fd`/`ls`/`sqlite3`/`jq` in the project). These ship with the project and work on any
machine. **Do NOT depend on machine-local servers** (e.g. ai-hub's `ast_grep`) — they may be absent
elsewhere; derive code-level detail with `grep`/`mcp_run` instead.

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

### Step 2 — Scan the project (evidence for each level) via project-hub MCP

Use `search_project` for breadth and `mcp_run` to run what applies:
```bash
cat package.json | jq '{name, scripts, dependencies, devDependencies}'
ls docker-compose.y*ml Dockerfile Procfile flake.nix 2>/dev/null          # deployment / services
fd -t f -d 2 'package.json|pyproject.toml|go.mod|Cargo.toml'              # sub-services / workspaces
grep -risanE 'listen\(|PORT|:[0-9]{4,5}' server core 2>/dev/null | head  # C2 containers + ports
grep -risE 'process.env|https?://|new .*Client\(|sdk' -l server core 2>/dev/null | head  # C1 externals
ls server/internal/routes core lib src 2>/dev/null                       # C3 components
grep -nE '^\s*(export )?(async )?function |^\s*class ' <one component file>  # C4 code
sqlite3 .em-sdd/data/lifecycle.db .schema 2>/dev/null | head       # data stores / entities
```
Cross-check `specs/constitution.md` (declared ports, data stores, local-first) and `CLAUDE.md`.
For **per-feature** scope, read `specs/{slug}/{spec,plan}.md` and `contracts/` — containers/components from
the plan, relationships from the contracts (`{PROJ}-{FEAT}-CT-*`).

### Step 3 — Author the model (`architecture.json`)

Write a single JSON file. Element `type` sets its C4 level; `parent` nests it into the boundary above;
`relationships` are typed edges (rendered as a per-level table). PROJ from the constitution; FEAT from the
spec front matter (null for project-wide).

```json
{
  "name": "Project or Feature Name",
  "proj": "AIW", "feat": null, "scope": "project", "generated": "[DATE]",
  "notes": { "C3": "optional per-level caption override", "C4": "…" },
  "elements": [
    { "id": "dev",  "type": "person",    "name": "Developer", "desc": "…", "evidence": "README.md" },
    { "id": "sys",  "type": "system",    "name": "This System", "desc": "…" },
    { "id": "ext",  "type": "external",  "name": "Payment Gateway", "desc": "…" },
    { "id": "api",  "type": "container", "name": "API", "tech": "Node/Express :3300", "parent": "sys", "evidence": "server/index.js" },
    { "id": "db",   "type": "db",        "name": "lifecycle.db", "tech": "SQLite", "parent": "sys" },
    { "id": "rt",   "type": "component", "name": "Tasks Router", "tech": "routes/tasks.js", "parent": "api" },
    { "id": "fn",   "type": "code",      "name": "parseTasksMd()", "parent": "rt", "desc": "what it does" }
  ],
  "relationships": [
    { "from": "dev", "to": "api", "desc": "Uses", "protocol": "HTTPS" },
    { "from": "api", "to": "db",  "desc": "Reads/Writes", "protocol": "SQL" }
  ]
}
```
- `type` ∈ `person · system · external` (C1) · `container · db` (C2) · `component` (C3) · `code` (C4).
  The card color = the type = the legend; pick the right one.
- Keep each level to ~4–8 elements; if more, you're drawing two levels at once. Code (C4) is optional —
  include it only when it clarifies; omit those elements otherwise.
- Every `relationship.from`/`.to` MUST be a defined element `id` (the renderer warns on dangling refs).
- Put a `file/line` in `evidence` so each box is verifiable (shown as a hover tooltip).

### Step 4 — Render

```bash
em render-architecture docs/architecture.json            # → docs/architecture.html
# per-feature:
em render-architecture specs/{slug}/architecture.json    # → specs/{slug}/architecture.html
```
The renderer writes the sibling `.html`, embeds the styles (self-contained for the iframe), and prints
validation warnings to stderr. **Never hand-edit the `.html`** — change the `.json` and re-render.

### Step 5 — Verify

```bash
em render-architecture <model>.json -  >/dev/null        # re-run: 0 warnings expected
grep -c 'class="card ' <out>.html ; grep -c '<td class="arrow"' <out>.html   # cards / relationships present
```
Resolve every warning (dangling relationship, unknown type, undefined parent, missing system). Then open
the dashboard **Architecture** page (auto-lists the file via `/api/architecture/list`) or
`/api/architecture/view?path=<rel>` and confirm all four levels + the relationship tables render.

### Step 6 — Report

```
🏛️  ARCHITECTURE: <docs/ | specs/{slug}/>architecture.json (+ .html)
   Scope: <project | feature {slug}>
   C1: <n>  ·  C2: <n>  ·  C3: <n>  ·  C4: <n | omitted>  ·  relationships: <n>
   Renderer warnings: <0 | list>   NEEDS CLARIFICATION: <count>
✅ View on the dashboard → Architecture (or /api/architecture/view?path=<rel>)
```

## RULES

- **The `.json` is the source of truth; the `.html` is generated.** Edit the model and re-render — never
  hand-edit the HTML (it carries a "do not hand-edit" banner).
- **Describe reality.** Every node traces to a real process/file/dependency/route; no aspirational boxes.
  Use `evidence` to cite the file. Name only patterns actually present.
- Scan with the **project-hub MCP** (`search_project`/`mcp_run`) so it works on any machine; don't rely on
  machine-local MCP servers.
- Correct `type` per element (color = legend = C4 kind). Every relationship references defined ids.
- Idempotent & deterministic: same model → byte-identical HTML. Regenerate after structural changes (new
  container, new external dependency, a feature's plan landing) — architecture docs must not drift.
- Stay in scope — generate the diagram; don't refactor the code it documents.
