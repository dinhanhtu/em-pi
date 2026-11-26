---
name: sdd-new-plugin
description: Scaffold and implement a new em plugin using the SDD pipeline
tags: [plugin, sdd, scaffold]
---

Create a new em plugin from scratch.

## Arguments

$ARGUMENTS

Provide: plugin name/idea. Example: "Git Dashboard — show recent commits and branch status"

## What is a Plugin?

A plugin extends the em dashboard with a new page/feature. It lives in `plugins/<id>/`: `plugin.json` (manifest) + `frontend/view.js` (ES module `export function mount(container)`), optional `backend.js` for server routes.

## Plugin Manifest Shape

Fields: id, name, version, author, description, apiVersion "2.0.0", builtin, contributions{nav{title,path,icon},views[],routes}. Full manifest + field notes: `references/plugin-contract.md` §1.

## Frontend Contract

`mount(container)` builds UI with DOM APIs only (never innerHTML with user data). Code + API notes: `references/plugin-contract.md` §2.

## Backend Contract (optional)

Plain HTTP server on `process.env.PLUGIN_PORT`; routes proxied at `/api/plugins/<id>/…`. Code: `references/plugin-contract.md` §3.

## Available Built-in APIs

9 endpoints (tasks, backlog, artifacts, architecture, env-check, info, rag stats): `references/plugin-contract.md` §4.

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
