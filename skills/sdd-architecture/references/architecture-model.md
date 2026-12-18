## §1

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

## §2

```json
{
  "name": "Project or Feature Name",
  "proj": "EM", "feat": null, "scope": "project", "generated": "[DATE]",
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

## §3

```
🏛️  ARCHITECTURE: <docs/ | specs/{slug}/>architecture.json (+ .html)
   Scope: <project | feature {slug}>
   C1: <n>  ·  C2: <n>  ·  C3: <n>  ·  C4: <n | omitted>  ·  relationships: <n>
   Renderer warnings: <0 | list>   NEEDS CLARIFICATION: <count>
   archify: <pages finalized | not installed / no node / no Chrome — json only>  (<docs/>architecture.archify*.html)
✅ View on the dashboard → Architecture (or /api/architecture/view?path=<rel>)
```

## §4 archify hand-off

`--archify` writes one diagram per level because archify frames are flat and may not enclose non-members
(C4 nests). Reading the pages: C1 person/system/external · C2 containers/db/queue inside a frame per
system, with C1 neighbours · C3 components, a frame per container · C4 code, a frame per component. Empty
levels are skipped; the shallowest present level is the entry page. Click-through is `drilldowns`; child
pages have a Back control.

- **Edges are lifted** to each page's level through `parent` (a component edge shows between its containers
  on C2), same-element edges vanish, duplicate pairs merge as `a / b`. Author C3/C4 `relationships` between
  components/code or those pages show boxes with no arrows.
- **Warned, never silent:** unknown type, dangling relationship, renamed id (archify ids are `[A-Za-z][A-Za-z0-9_-]*`),
  bad parent, edge onto a frame, connection label over 64 chars (full text goes to a "Relationship details"
  card), description+evidence over 1200 chars. `evidence` is appended to the card text — archify `sources`
  need a pinned repository so em does not emit them.
- **Files:** `architecture.html` = em renderer (dashboard Architecture page, `/api/architecture`);
  `architecture.archify*.html` = archify pages, discovered by their generator marker (~0.9 MB each);
  `architecture.archify*.json` = generated sources, `*.delivery.json` = archify receipts; commit or ignore.
- archify is found via `$ARCHIFY_HOME`, then `~/.agents|.claude/skills/archify`, `~/.gemini/antigravity-cli/skills/archify`.
