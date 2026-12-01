# Plugin Contract Reference

## §1 Plugin Layout + Manifest

```
plugins/<id>/
├── plugin.json          # manifest (id, name, nav icon, views, optional backend)
├── frontend/
│   └── view.js          # ES module: export function mount(container) { ... }
└── backend.js           # optional; started by backend.cmd
```

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "What this plugin does.",
  "apiVersion": "2.0.0",
  "backend": { "cmd": "node backend.js" },
  "contributions": {
    "nav": { "title": "My Plugin", "path": "#/plugin/my-plugin", "icon": "fa-star" },
    "views": ["view.js"]
  }
}
```

`em plugin scaffold <id> [--backend]` writes exactly this shape.

- `builtin: true` — always enabled, no toggle in UI
- `views` — module names relative to `frontend/` (the dashboard imports `/api/plugins/<id>/frontend/<view>`, so write `view.js`, not `frontend/view.js`)
- `backend.cmd` — optional command run in the plugin directory when the plugin is enabled, with `PLUGIN_PORT`, `PROJECT_ROOT` and `PROJECT_SLUG` in its environment. Nothing starts without it (`contributions.routes` is parsed but unused)
- `icon` — any Font Awesome 6 class (e.g. `fa-chart-line`, `fa-code`, `fa-database`)

## §2 Frontend Contract

```js
// frontend/view.js
export function mount(container) {
    // container is a plain DOM element — build UI here
    // Use DOM APIs (createElement, textContent) — NOT innerHTML with user data
    // Call /api/plugins/<id>/your-route for backend data
    // Call /api/* for built-in em APIs (tasks, artifacts, RAG, etc.)
}
```

## §3 Backend Contract (optional)

```js
// backend.js — plain HTTP server on process.env.PLUGIN_PORT
const http = require('node:http');
http.createServer((req, res) => {
  if (req.url === '/your-route') { res.setHeader('Content-Type', 'application/json'); return res.end('{"data":"hello"}'); }
  res.statusCode = 404; res.end();
}).listen(process.env.PLUGIN_PORT || 4000, '127.0.0.1');
```

Routes are proxied at `/api/plugins/<id>/your-route` with the prefix removed. Prefer `node:http`: a
plugin that needs an npm package must ship a `package.json`, which `em plugin install` runs `npm install` on.

## §4 Available Built-in APIs

| Endpoint | Description |
|---|---|
| `GET /api/sdd-tasks?feature=<slug>` | List tasks |
| `PATCH /api/sdd-tasks/:id` | Update task status/tokens/time |
| `GET /api/project/backlog` | Feature backlog with progress |
| `GET /api/artifacts` | List all docs/specs artifacts |
| `GET /api/artifacts/content?path=` | Read a file |
| `GET /api/architecture/list` | List C4 diagrams |
| `GET /api/env-check` | Tool installation status |
| `GET /api/info` | Project name, engine, key status |
| `GET /api/rag/stats` | RAG index count |
