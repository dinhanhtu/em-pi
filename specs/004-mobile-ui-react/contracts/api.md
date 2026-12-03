# EPI-UIX-CT-001 — API additions

- `GET /api/panes` items gain `status: "attention"|"working"|"idle"`, `lastChange: number` (epoch ms), `lastPrompt: string|null`.
- `GET /api/panes/:id/screen?color=1` returns ANSI-coloured text for direct tmux panes (`tmux capture-pane -e`); nested nvim panes return plain text. Response unchanged otherwise.
- Static files: the server serves `mobile/web/dist` (SPA fallback to `index.html` for non-API paths).
