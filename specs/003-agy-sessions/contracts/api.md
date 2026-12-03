# EPI-AGY-CT-001 — agy session API

Extends EPI-STR-CT-001. All routes require a configured token (403 without one, 401 with wrong credential).

| Route | Method | Response |
|---|---|---|
| `/api/sessions?limit=60[&agent=omp\|agy]` | GET | `{ok, sessions:[{id, agent, project, cwd, title, updated, size}]}` merged newest first; `agent` filter restricts to one source |
| `/api/sessions/:id?before=<byte>&limit=40` | GET | `{ok, agent, project, title, entries:[{id, ts, kind, text, tool?, truncated?}], cursor: number\|null}` — works for both omp and agy ids |
| `/api/panes/:paneId/session` | GET | `{ok, id, project, agent}` or 404 — now also resolves agy panes by cwd |

**agy entry kinds** (same as omp):

| kind | source step type |
|---|---|
| `user` | `USER_INPUT` (text extracted from `<USER_REQUEST>`) |
| `assistant` | `PLANNER_RESPONSE` content |
| `tool` | `PLANNER_RESPONSE` tool_calls items; args JSON-decoded; one-line `name: value` |
| `result` | `GENERIC` content after stripping leading `Created At:` / `Completed At:` header lines |
| `marker` | `CHECKPOINT` — rendered as "context compacted" |

**Security**: ids are UUID-validated before any FS access; an agy id must exist in the DB or as `brain/<id>` directory.
