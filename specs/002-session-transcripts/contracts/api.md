# EPI-STR-CT-001 — Session transcript API

All routes need a configured token and a valid credential (403 without a configured token, 401 with a wrong one).

| Route | Method | Response |
|---|---|---|
| `/api/sessions?limit=60` | GET | `{ok, sessions:[{id, project, cwd, title, updated, size}]}` newest first |
| `/api/sessions/:id?before=<byte>&limit=40` | GET | `{ok, project, title, entries:[{id, ts, kind, text, tool?, truncated?}], cursor: number\|null}` entries oldest to newest; `cursor` null at file start |
| `/api/panes/:paneId/session` | GET | `{ok, id, project}` or 404 `{ok:false,error}` |

`/api/panes/:id/screen` additionally returns `project` and `label`.
