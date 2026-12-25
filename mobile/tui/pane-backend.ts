// The phone's "Panes run inside this dashboard" note in the text client: GET /api/system says where panes live, and without tmux
// (backend "pty") they stop when the dashboard restarts and no desktop terminal can attach, so the header says so.

/** True only when the server says panes run in its own process; a missing or failed answer keeps the header quiet. */
export const panesInProcess = (r: { panes?: { backend?: unknown } } | null | undefined): boolean => r?.panes?.backend === "pty";

export const PANE_BACKEND_NOTICE = "Panes run inside this dashboard (no tmux): they stop when it restarts";
