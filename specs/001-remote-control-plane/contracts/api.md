# EPI-RCP-CT-001 — Remote control plane HTTP API

All routes need the dashboard token (cookie `dash_token` or `Authorization: Bearer`). Routes marked **write** also fail with 403 when no token is configured.

| Route | Method | Request | Response |
|---|---|---|---|
| `/api/panes/:id/screen` | GET | `?lines=60` (max 200) | `{ok, lines: string, interactive: boolean, agent: string\|null}` or `{ok:false,error}` (404 pane gone) |
| `/api/panes/:id/send` **write** | POST | `{text: string}` (1..4000 chars) | `{ok:true}` or `{ok:false,error}` (403 not an agent pane) |
| `/api/panes/:id/key` **write** | POST | `{key: "Enter"\|"Escape"\|"C-c"\|"Tab"\|"Up"\|"Down"\|"y"\|"n"}` | `{ok:true}` or 400 `{ok:false,error}` |
| `/api/em/tasks` | GET | `?status=todo\|in-progress\|done\|blocked\|failed\|all` (default `todo`) | `{ok:true, tasks:[{task_id,feature_slug,description,status,phase}]}` or `{ok:false,error}` |
| `/api/push/key` | GET | | `{publicKey}` |
| `/api/push/subscribe` **write** | POST | PushSubscription JSON | `{ok:true}` |
| `/api/push/unsubscribe` **write** | POST | `{endpoint}` | `{ok:true}` |
| `/api/notify` **write**, direct only | POST | `{paneId, agent, project, summary, source: "hook"\|"idle"}` | `{ok:true, sent:number, deduped:boolean}` |

Push payload (JSON): `{title, body, paneId, tag}`; the service worker opens `/?pane=<paneId>`.
