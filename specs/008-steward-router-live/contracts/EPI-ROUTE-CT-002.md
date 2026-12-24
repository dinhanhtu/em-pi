# Contract: EPI-ROUTE-CT-002 — `model/data/live.jsonl` collection row

Crosses: dashboard server (writer) ⇄ model harness `run.ts` (reader, next phase) ⇄ training set builder.
Serves: EPI-ROUTE-FR-008; behaviors DATA-004…006, INT-010.

## Row shape (JSONL, one object per line, append-only)

```json
{
  "ts": 1798139000000,            // server ms at attempt
  "port": 4790,                    // dashboard that served it (two-dashboard edge case)
  "text": "ask the em-pi pane…",  // the person's message, clamped like the request
  "shown": {                       // ids the grammar allowed at this request
    "panes": ["%11", "rx:32b240"],
    "projects": ["em-pi", "em"],
    "docs": ["README"],
    "entries": ["skill sdd-fix", "POST /api/panes/:id/answer"]
  },
  "proposed": { "do": "forward", "pane": "%11", "skill": null, "skip": 2 },
  "accepted": { "do": "forward", "pane": "%11", "skill": null, "skip": 2 },
  "edited": false                  // true when the final action differs from proposed
}
```

- `proposed` null for `state:"none"`/`off` (reason kept in `proposed:null` + `off:"timeout"` field
  allowed as a string); `accepted` null until resolved — written when Confirm runs, when a manual
  send within `SESSION_WINDOW_MS` replaces it (then `edited:true` and accepted = the manual action),
  or left null when the card is cancelled/expired.
- A row is **finished by appending the completion as part of its own line at resolution time** — the
  server keeps the pending row in memory for the window; nothing rewrites earlier lines on disk.

## Lifecycle

- File lives at `model/data/live.jsonl`, gitignored (weights precedent), created lazily, mode 0600.
- Cap `LIVE_CAP_ROWS` (20 000): on overflow trim oldest-first in one rewrite, count the trim as a
  usage event.
- Harness compatibility: `shown` + `text` + `proposed` deserialize into a harness case (`Scene` +
  catalog ids) with no conversion (INT-010); `accepted` is the gold label for scoring.

## Privacy

- Rows hold message text the person typed to their own agents — same exposure class as pane prompts
  already cached on the server. Never served to any client endpoint (status shows the count only).
