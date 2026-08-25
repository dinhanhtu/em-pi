---
name: sdd-new-plugin
description: Scaffold and implement a new AI Workspace plugin using the SDD pipeline
tags: [plugin, sdd, scaffold]
---

Create a new AI Workspace plugin from scratch.

## Arguments

$ARGUMENTS

Provide: plugin name/idea. Example: "Git Dashboard — show recent commits and branch status"

## What is a Plugin?

A plugin extends the AI Workspace dashboard with a new page/feature. It lives in `plugins/<id>/` and has:

```
plugins/<id>/
├── plugin.json          # manifest (id, name, nav icon, views, optional backend)
└── frontend/
    └── view.js          # ES module: export function mount(container) { ... }
```

An optional `backend.js` (Node/any HTTP server) handles API routes when the plugin needs server-side logic.

## Plugin Manifest Shape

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

## Frontend Contract

```js
// frontend/view.js
export function mount(container) {
    // container is a plain DOM element — build UI here
    // Use DOM APIs (createElement, textContent) — NOT innerHTML with user data
    // Call /api/plugins/<id>/your-route for backend data
    // Call /api/* for built-in AI Workspace APIs (tasks, artifacts, RAG, etc.)
}
```

## Backend Contract (optional)

```js
// backend.js — plain HTTP server on process.env.PLUGIN_PORT
const express = require('express');
const app = express();
app.get('/your-route', (req, res) => res.json({ data: 'hello' }));
app.listen(process.env.PLUGIN_PORT || 4000, '127.0.0.1');
```

Routes are proxied at `/api/plugins/<id>/your-route`.

## Available Built-in APIs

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

## Instructions

1. **Understand the plugin idea** from `$ARGUMENTS`
2. **Search for related code**: `search_project` for any existing feature it connects to
3. **Run the SDD pipeline** for this plugin as a feature:
   - Use `/sdd-feature <plugin-name>` to generate spec → plan → tasks
   - Category: `feature`, priority based on complexity
4. **Scaffold the files** after tasks are imported:
   - Create `plugins/<id>/plugin.json` with correct manifest
   - Create `plugins/<id>/frontend/view.js` with `mount(container)` function
   - If backend needed: create `plugins/<id>/backend.js`
5. **Enable the plugin**: call `update_task` to mark tasks done, then instruct user to restart em to load the plugin
6. **Verify**: `GET /api/plugins` should list the new plugin; navigate to `#/plugin/<id>` in the dashboard
7. **Sync skills**: if you added any new skills during plugin development, run `/ws-sync-skills` to propagate them to Gemini CLI and OpenCode

## Rules

- Use DOM APIs (createElement, textContent, addEventListener) — never `innerHTML` with any server/user data
- Keep the frontend module self-contained — no build step, plain ES modules
- Backend is optional — prefer pure-frontend plugins when no server logic is needed
- Follow existing plugin patterns (see `plugins/env-checker/` as reference)
- Run `/sdd-feature` first — don't skip the spec/plan/tasks pipeline
