# Clarifications — resolved audit trail (007-omp-push-pane-status)

All items resolved 2026-12-25 by the owner ("go with your picks, 30s, continue").

- B-1: one fixed safety-net interval while SSE is connected: **30s** (web + TUI).
- B-2: a pane with fresh hook data skips **only the status screen-read**; ask/approval checks keep
  running every poll (they remain screen/session-file authoritative).
- C-1: pushed statuses **publish to clients immediately**; the next poll confirms or corrects.
- C-2: em-pi injects **EM_PI_PANE_ID** into every pane it starts (tmux, pty, rex); $TMUX_PANE stays
  as fallback for user-started agents.
- C-3: v1 Android app **ignores pane events** (notifications unchanged); live list refresh is later.
- D-1: agy producer = its existing **statusline recorder POSTs /api/pane-status** directly.
- D-2: SSE frames stay plain `data:` JSON with a **kind field** (notif default; pane; panes). The
  input doc's `event: <kind>` line idea is dropped.
- E-1: **no** push for plain shell panes in v1; list-change hints already cover them.
