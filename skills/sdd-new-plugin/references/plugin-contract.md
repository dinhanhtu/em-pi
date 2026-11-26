# Plugin Contract Reference

## §1 Plugin Layout + Manifest

```
plugins/<id>/
├── plugin.json          # manifest (id, name, nav icon, views, optional backend)
└── frontend/
    └── view.js          # ES module: export function mount(container) { ... }
```

An optional `backend.js` (Node/any HTTP server) handles API routes when the plugin needs server-side logic.

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "What this plugin does.",
  "apiVersion": "2.0.0",
  "builtin": false,
  "contributions": {
    "nav": { "title": "My Plugin", "path": "#/plugin/my-plugin", "icon": "fa-star" },
    "views": ["frontend/view.js"],
    "routes": "backend.js"
  }
}
```

- `builtin: true` — always enabled, no toggle in UI
- `views` — array of frontend JS module paths (loaded via dynamic import)
- `routes` — optional backend entry point (started as subprocess on plugin enable)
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
const express = require('express');
const app = express();
app.get('/your-route', (req, res) => res.json({ data: 'hello' }));
app.listen(process.env.PLUGIN_PORT || 4000, '127.0.0.1');
```

Routes are proxied at `/api/plugins/<id>/your-route`.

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
