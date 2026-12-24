# Contract: EPI-PUSH-CT-002 — `/api/events` frame shapes (typed kinds)

Crosses: dashboard server → all stream clients (web PWA, TUI, Android app).
Serves: EPI-PUSH-FR-002, FR-003, FR-004, FR-009; behaviors DATA-002, BL-006/009, API-011, UI-006/007.

## Framing (unchanged transport)

Every frame stays a single `data: <json>\n\n` line on the existing `GET /api/events` SSE response
(15 s heartbeat comments, `retry: 3000`, same write-auth rules). No `event:` lines are used (D-2).
Clients that do not know `kind` keep parsing today's payload shape.

## Payloads

### kind "notif" (today's PushPayload — unchanged)

```json
{ "kind": "notif", "title": "…", "body": "…", "paneId": "%12", "tag": "…", "...": "existing fields as-is" }
```

A payload **without** `kind` is treated as `"notif"` (legacy senders).

### kind "pane"

```json
{ "kind": "pane", "paneId": "%12", "status": "idle" }
```

- `status` ∈ `busy|idle|attention` — enum only, never any text (FR-009).
- Published on accepted push (immediately, C-1) and on poll-confirmed corrections (BL-009).
- Only the newest value per pane is ever sent; dupes suppressed (BL-007).

### kind "panes"

```json
{ "kind": "panes", "rev": 42 }
```

- `rev` is a server counter that changes on every pane-list gain/loss; clients compare, not order.

## Client behavior matrix

| Client | notif | pane | panes | stream down |
|---|---|---|---|---|
| Web (hooks.ts/App) | show/toast as today | refetch matching view now; timer restarts | refetch pane list now | safety-net poll continues |
| TUI (tui/api.ts watch) | event feed as today | wake tick → single list read | wake tick | 30 s tick continues |
| Android app | native notification | ignore silently | ignore silently | existing reconnect |
