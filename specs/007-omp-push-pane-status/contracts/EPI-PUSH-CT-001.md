# Contract: EPI-PUSH-CT-001 — `POST /api/pane-status`

Crosses: agent producers (omp extension, agy statusline recorder) ⇄ dashboard server.
Serves: EPI-PUSH-FR-001, FR-005, FR-006, FR-009; behaviors API-008…010, AUTH-006, DATA-001/003, INT-004/005/006.

## Endpoint

`POST /api/pane-status` — handled in `mobile/routes.ts` next to `/api/notify` (`routes.ts:183`).

### Auth & source

- `Authorization: Bearer <token>` required (`requireWrite`); missing/wrong → `401 {ok:false,error}`.
- Request must originate from the machine itself (`isDirect`); anything through a tunnel/proxy →
  `403 {ok:false,error:"Finish events must come from this machine, not through a proxy."}` (same wording family as notify).

### Request body (JSON)

```json
{
  "paneId": "%12",              // or "rx:ab12cd"; falls back to $TMUX_PANE; null allowed but then ignored for status
  "agent": "omp",               // omp|agy|claude (<=32, else "agent")
  "status": "busy",             // exactly one of "busy" | "idle" | "attention"
  "runStart": 1798130321838,    // optional number, ms epoch
  "lastPrompt": "fix the bug",  // optional, clamped <=200 chars, STORED ONLY, never published
  "source": "hook"              // informational
}
```

- Fields clamp like `/api/notify`: strings truncated by `str(body.x, N)`, `paneId` must match
  `PANE_ID_RE` (`%\d+` or `rx:[0-9a-f]{6}`) or becomes `null`.
- Unknown/missing `status` → `400`. Unparseable JSON → `400`. Non-POST → `405` (route-chain default).

### Responses

| Case | Code | Body |
|---|---|---|
| Accepted | 200 | `{ "ok": true, "published": <n streams> }` |
| No/wrong token | 401 | `{ "ok": false, "error": "unauthorized" }` |
| Proxied source | 403 | `{ "ok": false, "error": "…" }` |
| Bad body/status | 400 | `{ "ok": false, "error": "invalid status" }` |
| Null paneId | 200 | `{ "ok": true, "published": 0 }` (stored against `session` for best-effort matching, no client event) |

## Producer rules

- Fire-and-forget: `AbortSignal.timeout(1500)`; any error swallowed; never blocks the agent.
- Dedupe: a producer skips posting when the status equals what it last posted for the pane.
- paneId source: `EM_PI_PANE_ID` (injected by em-pi at pane start, CT value = the id shown in the
  pane list) → fallback `$TMUX_PANE` → null (ignored).
