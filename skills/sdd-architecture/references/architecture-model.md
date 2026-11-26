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
✅ View on the dashboard → Architecture (or /api/architecture/view?path=<rel>)
```
