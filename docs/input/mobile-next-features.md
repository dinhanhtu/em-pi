# Mobile dashboard: next features

Backlog for the em-pi mobile dashboard (`mobile/`), captured after pins shipped (`0957dbe`). One feature at a time.
Status: `todo` unless marked.

## Chosen next (in this order, 1 then 2 and 3 together)

### 1. Notify when an agent waits for input or finishes (built, M)
- Problem: you have to keep checking the phone to know whether an agent is blocked or done.
- Goal: a push notification per pane when it starts waiting for you (prompt, permission question) or a run finishes;
  tapping it opens that pane or session.
- Scope: a "needs you" detector per pane on the server (web push and VAPID already exist), de-duplicated so one wait
  gives one notification, and a per-device on/off switch.
- Constraints: no push in the Android WebView today, so this works in the browser or installed web app first.

### 2. Global Pinned list (built, S)
- Problem: pins are listed per session only; finding an old pin means remembering the session.
- Goal: a Pinned entry on Home listing every pin across sessions (project, snippet, time); tapping opens that session
  at the message.
- Scope: `GET /api/pins` without `session` (or a separate route) plus a view; reuses `load(at, "start")`.

### 3. Quick replies and saved snippets (built, S)
- Problem: typing on a phone is slow; the same instructions are sent over and over.
- Goal: one-tap chips in the composer that put a snippet in the input box (a tap fills the box; optional send on tap).
- Scope: snippets stored server-side like pins (`~/.config/em-pi/snippets.json`, mode 600, shared across devices),
  add, edit and delete in the UI (reordering is not built: new ones go last). A tap fills the message box; "Send on
  tap" is a per-device option.
- Built-in starter set:
  - `commit and push`
  - `logwork 8h for this project`
  - `check the new srs on sharepoint`
  - `update daily report for today, create new file if needed`
  - plus `continue`, `yes`, `run the tests`
- Notes: snippets are sent verbatim to the agent in the open session, so "this project" resolves to that session's
  project. Sending is a write action (existing write token).

## Later (not chosen yet)

| # | Feature | Size |
|---|---|---|
| 4 | Jump to a time or message number in the transcript | S |
| 5 | Fix the Terminal view's clipped first row | S |
| 6 | Voice input in the composer (needs WebView permission and an intent on Android) | M |
| 7 | Android: save downloads and share sheet (`DownloadListener` plus a JS bridge) | M |
| 8 | Stop or interrupt a run from the transcript (Esc / Ctrl-C button) | S |
| 9 | Readable diffs for `edit` / `write` tool calls | M |
| 10 | Cost and token dashboard per day and project | M |
| 11 | Per-match highlight in transcript search | S |
| 12 | Offline cache of recently viewed sessions (service worker) | M |

Before 6 and 7: run the Android app on a real device once; it has never been run on one.
