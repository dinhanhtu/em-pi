# Idea: the phone sees, hears and steers the PC (and later, itself)

Problem
: The dashboard can drive agents and routines, but to check the machine itself —
  is the screen showing what I think, is the mic picking anything up, mute this,
  turn the display off from bed — I still walk to the PC or open a terminal.

Decided shape (person, 2026-12-12)
: - All permissions are the person's own on both ends; the PC-seeing-the-phone
    trade for the notification slice is accepted.
: - The heavy lifting lives in a SEPARATE Rust project (sidecar daemon), not in
    em-pi; em-pi integrates it as a thin plugin (one proxied route family).
: - Written in Rust on topcoat (dinhanhtu/topcoat, crates `topcoat` 0.12.x):
    the sidecar serves both the JSON/binary API and its own server-rendered
    control panel. This also proves topcoat on a real low-stakes service before
    any thought of using it inside em-pi itself.
: - Integration seam: sidecar binds 127.0.0.1, own bearer token; em-pi adds
    `handlePcnode` to route-chain.ts proxying `/api/pc/*` (and the panel under
    `/pc/*`) when `EM_PI_PCNODE_URL` is set, and degrades to "not installed"
    otherwise (same pattern as the missing-tmux handling). One origin for the
    phone app stays true — no new WebView origins, no CORS, no second tunnel.

Goal
: From the phone app (and any browser), the person can:
  1. look at the desktop (single shot now, slow live view later),
  2. hear a short mic clip and grab a webcam still on demand,
  3. set volume, brightness, and turn each display off/on,
  and, as a separate later project, let the app read the phone's own screen and
  reply to messages (notifications) — deliberately deferred, see Constraints.

Scope (increments, each shippable alone)
: A. Screen glance — `GET /api/pc/screen.png` running `grim -` (Hyprland, Wayland);
   a *Screen* tile in the app that refreshes on tap, plus an optional 1 fps auto
   toggle. Snapshot polling, not streaming.
   B. Machine controls — routes wrapping `wpctl set-mute/set-volume` (sink + source),
   `brightnessctl set`, `hyprctl dispatch` for DPMS off/on, per the display list;
   a small *Machine* panel with sliders and a Screen-off button. Same commands the
   ai-hub tools on this host already use.
   C. Listen/look on demand — `POST /api/pc/mic` (arecord, capped 5 s, returned as
   audio) and `POST /api/pc/camera` (ffmpeg -f v4l2 single frame). One clip per tap;
   nothing records until asked.
   D. (Deferred, separate app work) NotificationListenerService to read and reply
   to phone messages through the dashboard; AccessibilityService screen-reading
   only if the notification route proves too narrow.

Constraints
: - All new routes sit behind the existing bearer-token pairing and `requireWrite`
   for anything that changes state; read-only media behind the same token.
: - No continuous capture (screen streaming, hot-mic) in this pass — privacy and
   CPU; every capture is an explicit tap, and the UI says so.
: - Every new button carries a fixed `data-track` name with no project/host names
   in it (usage-log rule from the backlog, row IU).
: - Media responses must not be logged in full (paths/bytes only) and must not
   break the SSE pane streams.
: - The Android app gains nothing special for A–C (it is a WebView; images and
   audio play natively). D is native Android work (NotificationListenerService),
   reporting into the dashboard over the existing pairing; not Rust, not topcoat.
: - Trust direction: accepted by the person — both machines are theirs; keep the
   explicit-tap capture rule anyway (no hot mic, no continuous recording).
: - Slice D (and any future assistant that sends a conversation to a model): the
   app owns the history — a fresh session per turn or per thread, never a
   persistent model session *plus* re-sent turns; watch the budget with the
   model's real token count (ollama `prompt_eval_count`, Android
   `LanguageModelSession` token counting), never a word count; condense old
   turns into a summary when the window runs close. (Lesson from the video the
   person shared 2026-12-13: a persistent session duplicated the system prompt
   and history every turn, and the game died at turn 7 past its 8,192 window.)

: Rough size
: A: S · B: S · C: S–M · D: M–L (Android-side, own project).

Follow-up decision parked here
: "Even use topcoat for this project (em-pi)": NOT a rewrite. The dashboard is a
: React SPA + SSE/pty streaming Bun server with a paired WebView shell; a
: big-bang move buys nothing the person can see. Revisit per-surface once the
: sidecar has run on topcoat for a while: new standalone panels first, existing
: views only if a concrete pain shows up.
