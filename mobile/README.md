# em-pi mobile dashboard

A phone-reachable control panel that lists every tmux pane on this machine,
flags which ones are running `omp`, and lets you trigger that pane's own
`/collab` from your phone instead of alt-tabbing across panes on the host.

**This does not reimplement omp's remote-chat feature.** `/collab` already
gives you an E2E-encrypted, phone-friendly web client (`packages/collab-web`,
served at the relay URL) with a live transcript, a composer you can type or
dictate into (phone keyboards have a built-in mic/dictation button on any
text field), and an Agent Hub panel for that session's subagents. This tool
is only the missing piece: a single view across *multiple* panes/sessions,
with a one-tap launcher into that existing flow.

**This machine:** running as the `em-pi-mobile` service (port 4790),
publicly reachable at `https://em-pi.ninosh.us/` via the existing
`em-tunnel` systemd service (ingress rule added to
`~/.config/em/cloudflared-config.yml`, DNS routed with `cloudflared tunnel
route dns em-master em-pi.ninosh.us`) — no separate tunnel process needed.
Token lives in `/tmp/em-pi-dashboard-token.txt`; open
`https://em-pi.ninosh.us/login`, paste it into the form and sign in once (the token is
not accepted in a URL). The cookie that sets is a revocable device token, not the token itself.
Tailscale Serve is not yet enabled on this tailnet (see Option A below for
the one-time admin step).

## /collab links use `collab.ninosh.us`, not `my.omp.sh`

`/collab`'s relay defaults to omp's hosted `my.omp.sh` (its Go source and
binaries aren't published, so it can't be self-hosted — see `omp://collab.md`
"Self-hosting the relay"). Since it's E2E-encrypted and content-blind (the
relay only ever sees room ids, connection counts, and ciphertext frame
sizes), we front it with a transparent HTTP+WS reverse proxy instead:
`mobile/collab-relay-proxy.ts`, running as the `collab-relay-proxy` systemd
user service on port 4791, exposed at `https://collab.ninosh.us` through the
same `em-tunnel` (ingress rule + `cloudflared tunnel route dns em-master
collab.ninosh.us`). `collab.relayUrl` is set globally
(`omp config set collab.relayUrl wss://collab.ninosh.us`), so every
`/collab` on this machine — including links the dashboard's "Connect"
button prints — reads `collab.ninosh.us` end to end (page + websocket),
transparently forwarded to `my.omp.sh`. This is a machine-wide default: if
`collab-relay-proxy` is down, `/collab` breaks everywhere, not just from the
phone (`systemctl --user status collab-relay-proxy` / `journalctl --user -u
collab-relay-proxy`).

## Run it

```bash
bun run mobile/server.ts                     # http://127.0.0.1:4790
bun run mobile/server.ts --port 4790 --host 0.0.0.0   # LAN-reachable; refuses to start without an access token
```

Or via `just` from the `em-pi` root: `just mobile`.

**tmux is optional: without it, panes run inside this dashboard.** Every pane, pane action and the project/agent
launcher works either way. With tmux the panes belong to a tmux server: they survive a server restart, a desktop
terminal can attach, and the web terminal exists. Without tmux each pane is a real pty in this process with a headless
xterm keeping its screen (`pty.ts`, `pty-screen.ts`), so the phone still lists it, reads it, types into it, closes and
restarts it — but a restart of the dashboard takes the panes with it, no desktop can attach, and the web terminal
answers `503` (it needs a tmux session), as does pasting an image (it types into the pane's tty). Panes are started in
their own session (`setsid -c`) where the host has it, so shells keep job control. `EM_PI_PANES=tmux|pty` forces one
backend; otherwise it is tmux when the binary is on PATH, decided once per process. The Panes page says which one is in
use.

rex blocks are a third pane source beside the chosen backend: with a rex server running, every terminal block of every
session is listed as a pane with an id `rx:<short>` (`rex.ts`). A block's command is what the person launched, read from
`invoked_path` rather than the process's file name — an omp reads `omp` and not `cli.js` (the bun script behind it) — so
an agent started in rex arrives as an ordinary agent pane: transcript, account, approvals, message box. Without rex
installed or running, no `rx:` panes exist and nothing else changes.

## Securing it — set this before exposing beyond localhost

```bash
export MOBILE_DASHBOARD_TOKEN="$(openssl rand -hex 24)"
bun run mobile/server.ts
```

Without a token, anyone who can reach the port can start a **full-control**
`/collab` session (bash + write access) in any listed pane. With a token set,
`/` requires it once (the `/login` form, a POST, sets an HttpOnly device-token cookie
for 30 days; the shared token is never put in a URL or a cookie); `/api/*` requires it on every
request, as `Authorization: Bearer <token>` or that cookie. Ten wrong tokens in ten minutes from
one client get `429` with `Retry-After`. Phones are better paired with `bun run mobile:pair` (a QR code). Required for the Cloudflare Tunnel option
below; optional but still recommended on Tailscale.

## Reaching it from your phone

Both options proxy the same local port (`4790` by default) — pick based on
whether you want a private-only link or a shareable public URL.

### Option A — Tailscale Serve (private, tailnet-only)

Already installed on this machine (`tailscale`). One-time setup:

```bash
tailscale serve --bg 4790
tailscale serve status   # prints https://<this-device>.<tailnet>.ts.net/
```

Auto-provisioned HTTPS cert, reachable only from devices signed into the same
tailnet. Install the Tailscale app on your phone, sign into the same tailnet,
and open the printed URL. Persists across reboots — no need to re-run unless
you change the port. Stop with `tailscale serve --https=443 off` (see
`tailscale serve --help` for the exact port/proto flag it registered).

### Option B — Cloudflare Tunnel (public URL, any network)

Already installed on this machine (`cloudflared`). If a named tunnel already
serves your domain (check with `cloudflared tunnel list` and look for an
existing `~/.config/*/cloudflared-config.yml` or `systemctl --user list-units
'*tunnel*'`), reuse it instead of creating a second one — add an ingress
entry to its config:

```yaml
# in the existing tunnel's config.yml, before the final http_status:404 rule
  - hostname: em-pi.yourdomain.com
    service: http://localhost:4790
```

```bash
cloudflared tunnel route dns <existing-tunnel-name> em-pi.yourdomain.com
systemctl --user restart <existing-tunnel>.service   # or however it's run
```

No existing tunnel? Quickest path — random `trycloudflare.com` URL, no
Cloudflare account needed:

```bash
cloudflared tunnel --url http://localhost:4790
```

Or a new dedicated named tunnel (one-time `cloudflared tunnel login` first):

```bash
cloudflared tunnel create em-pi-dashboard
cloudflared tunnel route dns em-pi-dashboard dashboard.yourdomain.com
cloudflared tunnel run --url http://localhost:4790 em-pi-dashboard
```

This URL is reachable from the public internet — **`MOBILE_DASHBOARD_TOKEN`
is not optional here.**

Run both at once if you want the private tailnet URL day-to-day and the
public one as a fallback off your home network — they're independent
processes pointed at the same local port.

## What the dashboard does and doesn't do

- Detects `omp` two ways: directly (`pane_current_command == "omp"`), and
  **nested inside an nvim `:terminal`** — a pane whose foreground process is
  `nvim` is checked for a terminal buffer whose job (or a descendant of it)
  is an `omp` process. tmux alone can't see the second case: nvim owns its
  terminal buffers' ptys internally, so `pane_current_command` only ever
  reports `nvim`. Nested sessions show an `omp (nvim)` badge. Panes matching
  neither show read-only info (session, cwd, command, last output preview)
  with no actions.
- Injection differs by kind: a direct pane gets `tmux send-keys` (clear
  line, type, Enter — see below). A nested session gets its command written
  straight into the terminal buffer's pty via nvim's own RPC socket
  (`nvim_chan_send`), bypassing tmux entirely — sending through tmux would
  land on whatever nvim window/mode currently has focus (e.g. a bare `/` in
  nvim's normal mode starts a search, not a terminal keystroke), which is
  unsafe to do blindly.
- "busy"/"idle" is a heuristic: the target's output changed since the last
  ~3s poll. It is not a substitute for opening the session.
- A pane card has no button to start sharing; one that is sharing offers
  "Open shared session" and "Stop sharing", which sends `/collab stop`.
  (`POST /api/panes/:id/collab` still sends `/collab`, idempotent — it
  re-prints the existing link if already sharing.) Each clears the target's
  current input line first before typing the command — avoid pressing these
  while you're mid-typing something else directly in that pane/terminal.
- The "Open session" link is the same `/collab` web link `omp` prints
  itself; this tool never sees session content, tokens, or transcripts.

## Control plane: tasks, agent panes, finish notifications

The dashboard has three views: **Panes** (existing), **Tasks** and a per-pane
**agent view** opened with the pane card's *Open* button. Spec:
`specs/001-remote-control-plane/`.

- **Tasks** lists `em tasks --json --status <s>` (default `todo`; the chosen status is kept on the phone), grouped by
  feature. It shells out to the CLI because the em HTTP server is not always
  running. `EM_BIN` (default `em`) overrides what it runs. A **Project** picker chooses the project: every folder under
  `~/Develop` (`EM_PI_PROJECTS_DIR`) that already has a task board (`.em-sdd/data/lifecycle.db`), em first, and
  **All projects**, which lists each project's tasks under its name. A project whose tasks cannot be read is named
  above the list and the rest still show. The choice is kept on the phone. **Search tasks** filters the loaded list by project, feature, id, description and status (every word must match, Escape clears it, and an empty search offers *Search all statuses*, *All projects*, and *Clear search*) and opens the features that match. `GET /api/em/tasks?status=&project=<folder>|all`
  accepts only a listed folder; anything else falls back to the first. (`EM_PROJECT_ROOT` is no longer read.)
  Tap a task for two actions. The status chips set it to `todo`, `in-progress`, `done`, `blocked` or `failed`
  (`POST /api/em/tasks/status {project, id, status}`, which runs `em update-task`; the project must be a listed one
  and the id plain letters, digits, `.`, `_` and `-`, so it cannot pass as an option). **Send to agent** types
  "Work on the <project> task <id>: <description>" into the chosen pane, listing agents in that task's project first,
  then idle before working before needs-you, and offers an **Open pane** button beside the confirmation to jump straight to it.
  A tapped task also shows what the board has on it (phase, file, time spent against the by-hand estimate, tokens with
  "(estimate)" when they are one, who did it, last update) and its notes, with **Copy** when notes exist and a box to **add a note**
  (`GET /api/em/tasks/detail?project=&id=`, `POST /api/em/tasks/note {project, id, note}`; up to 2000 characters, passed
  to `em update-task --notes=<text>`, which appends, so a note starting with `-` stays text).
- **Agent view** shows the last 80 lines of a pane (refreshed every 1.5 s) and
  sends one literal line, or one of these keys: Enter, Escape, Tab, BSpace (Backspace), BTab (Shift+Tab), DC (Delete), Home, End, PageUp, PageDown, Up, Down, Left, Right,
  y, n, `[`, `]`, `C-<letter>` (Ctrl) or `M-<letter, digit, [, ] or a named key>` (Alt). Input is accepted only for panes running `omp` (directly or in an
  nvim `:terminal`), `agy`, `claude`, `opencode`, `gemini` or `codex`; add more
  with `MOBILE_AGENT_COMMANDS=name1,name2`. A plain shell pane is read-only.
- **Diagrams**: closed `mermaid` (and `mmd`) and `dot`/`graphviz` fences in replies and docs draw as pictures on the phone. `plantuml`, `d2` and
  `dbml` fences draw only when `MOBILE_KROKI_URL` names a Kroki server (e.g. `https://kroki.io`, or one you host); the diagram text is sent
  there, so it is off by default. A fence that cannot draw stays code. As a systemd user service, set it in a drop-in such as
  `~/.config/systemd/user/em-pi-mobile.service.d/kroki.conf` (`[Service]` / `Environment=MOBILE_KROKI_URL=https://kroki.io`), then
  `systemctl --user daemon-reload` and restart the service; delete the drop-in to turn it off. The public kroki.io needs no account.
- **Notifications** use Web Push from the installed PWA.

### Access token (required for anything that writes)

Send, subscribe and notify routes return 403 when no token is configured. With no token the server also
only starts on a loopback address (`127.0.0.1`, `localhost`, `::1`): a `--host` that anyone else can reach exits with
an error naming this setting. On loopback the read routes answer requests made directly on this machine, but not
one that came through the tunnel or a proxy (it carries `cf-connecting-ip` or `x-forwarded-for`, because the tunnel
also connects from loopback): those get 401 until a token is set.
Set `MOBILE_DASHBOARD_TOKEN`, or put the token in `~/.config/em-pi/mobile-token`
(the omp hook below reads the same file, since omp does not inherit the
server's environment):

```bash
mkdir -p ~/.config/em-pi && openssl rand -hex 24 > ~/.config/em-pi/mobile-token
chmod 600 ~/.config/em-pi/mobile-token
```

### Enabling notifications

1. Open the dashboard over **HTTPS** (the Cloudflare tunnel URL; a service
   worker is refused on plain HTTP except `localhost`). On iPhone/iPad use
   *Share → Add to Home Screen* first and open it from the icon (iOS 16.4+).
   On a plain-HTTP page the greyed-out bell names the HTTPS address to open instead when the server knows one.
2. Tap **Notify: off**, allow notifications. The browser's subscription is
   stored in `~/.config/em-pi/push-subs.json`; the VAPID key pair is created on
   first start in `~/.config/em-pi/vapid.json` (both mode 0600).
   `EM_PI_VAPID_SUBJECT` sets the contact URL sent to push services
   (default `https://em-pi.ninosh.us`).
3. Three sources trigger a push, at most one per pane per 30 s for each kind:
   - **omp hook** (`extensions/em-mobile-notify.ts`, loaded from this package;
     restart omp to pick it up): posts to `/api/notify` when the main agent's
     run ends. It reads `MOBILE_DASHBOARD_URL` (default `http://127.0.0.1:4790`).
     A finish event through a proxy/tunnel (`cf-connecting-ip` or
     `x-forwarded-for` present) is refused, so only local processes can post.
   - **Idle watcher** for agents with no hook (agy, claude, ...) and for omp
     sessions started before the hook existed: a pane that was changing for at
     least `MOBILE_ACTIVE_MS` (10 000) and then stays unchanged for
     `MOBILE_IDLE_MS` (20 000) is reported as "looks idle". This is a heuristic:
     a long silent tool call can trigger it. The watcher polls only while at
     least one device is subscribed, once a second.
   - **Needs you** ("omp needs you · project"): a pane whose screen ends in a question (the same check that marks a card
     *attention*: `(y/n)`, "do you want to proceed", "waiting for your input", ...) or that has an open omp `ask` form,
     and the screen has stayed unchanged for `MOBILE_WAIT_MS` (6 000), so a question scrolling past in busy output does
     not count. A permission dialog that parses as one (Allow tool, a confirmation, Claude Code's menu) needs only to be
     seen on two polls in a row, about 1.5 s, and the pane's approval panel polls every second and hides the moment a button is
     tapped (it returns after 4 s if the dialog is still there). One push per waiting stretch; answering ends it. A question already on screen when watching starts
     (server restart, first device subscribing) is not announced. It uses the finish notification's tag, so on the phone
     it replaces an older one for the same pane instead of stacking, and it stops the same quiet period from also being
     reported as "looks idle". Tapping it opens the pane. This is a screen heuristic like the idle watcher.
     For an omp `ask` form the push carries the question and its numbered choices, read from the session log
     (`pending-ask.ts` reads the form's HTML, `ask-form.ts` parses it); otherwise it is the last line on screen.
   - **Yes / No buttons**: when the screen ends in a `(y/n)`, `[y/n]` or `y/n` prompt, the notification has Yes and No
     buttons. A button posts to `POST /api/panes/<id>/answer {answer: "yes"|"no"}` (the service worker uses the
     device's cookie), which looks at the pane first and only then sends `y` or `n`: a tap on an old notification gets
     "That question is no longer on screen." instead of a stray key. Numbered menus and `ask` forms get no buttons,
     since a bare `y` does nothing there: open the pane (an `ask` form can be answered in the pane, below). The
     notification is replaced by "Answered yes." or the reason.

**Android app.** The app's WebView cannot receive web push, so it reads `GET /api/events` instead (needs the write
token or a paired device's cookie; 401/403 otherwise): a Server-Sent Events stream of the same payloads, one `data:` JSON
line per notification, `: ping` every 15 s, `retry: 3000` (`events.ts`, `EventHub`). The server also keeps watching panes
while an app is connected, even with no web-push device. The app shows each as a native notification (see
`android/README.md`); per-kind choices are the *Notifications on this device* list in Devices (kept in the app) and Android's notification channels.

**Settings per device.** *Devices* has a *Notifications on this device* section: switch each kind (*Needs you*, *Finished*,
*Looks idle*, *Daily summary*, *Daily budget*, *Quota running low*, *Routine questions and failures*, and *Quiet mid-run*,
which is off until you turn it on) and set *Quiet hours* (from and to, may cross midnight, in the device's own time zone)
to hold every notification back. In a browser they are saved at once with that browser's subscription in
`push-subs.json` (`POST /api/push/prefs {endpoint[, prefs]}`); a browser that has not turned notifications on shows a
*Turn on notifications* button in place of the list. In the Android app the same list is kept in the app
(`prefs.get` / `prefs.set` over the app bridge, `NotifyFilter.java`) and applied to each event as it arrives, so the
server needs nothing for it; an app build from before the bridge change shows no app switches at all: reinstall it. A device that never chose gets everything, and the
bell's test notification always goes through.

**Daily summary.** *Devices* has a *Daily summary* section: switch it on, choose a time, and once a day the server sends
one notification, "Today: $196.77 · 800M tokens", with a line per agent (cost, tokens, requests; agy has no price, so
its cost is left out of the headline) and, if autopilot answered or left anything that day, a last line *autopilot · answered 3, left 1 for you*. The day and time are in the time zone of the browser that saved the setting; the
settings are server-wide, in `~/.config/em-pi/digest.json` (mode 600, `digest.ts`, `digest-service.ts`), and a day with
no agent activity sends nothing. Turning it on after that day's time has passed starts tomorrow. *Send now* sends
today's summary at once (`POST /api/digest/test`); `GET` / `POST /api/digest {enabled, time, tz}` read and save the
setting (saving needs the write token). It reaches the web-push devices and the app's event stream like any other
notification: a device can untick *Daily summary* in its own settings, quiet hours hold it back, and in the app it has
its own channel, *Daily summary* (low importance). Tapping it opens the Stats page (web push and the app both; the notification names the page with `view: "stats"`).

**Daily budget.** The same section has *Warn when a day's cost passes $*: set an amount and the first time today's
cost reaches it you get one "Over today's budget: $6.00 of $5.00" notification (with the per-agent lines), once a day.
The cost is the sum of omp's and Claude Code's estimates; agy records no price and adds nothing. The server looks
every 10 minutes (each look refreshes omp's stats), so a warning can be up to that late; "today" is the server's
calendar day. Changing the amount checks afresh, so lowering it below what you have already spent warns at once.
Clearing the box turns it off. Per device it is the *Daily budget* checkbox (web) or the *Daily budget* channel
(app, default importance). Tapping the warning opens Stats too.

**One routine's budget.** *Warn when one routine's day passes $* does the same per routine: the first time a routine's own cost today (the *Routines* table in Stats) reaches the amount you get "koufu-daily-tasks has spent $42.10 today", once a day for each routine, and tapping it opens the Inbox. It uses the same *Daily budget* mute, is checked every 10 minutes, and changing the amount checks afresh. agy and Claude Code steps carry no price, so a routine of those never trips it.

**Quota running low.** When any 5h or 7d quota in the cache falls to the warning level or less (10% by default; 5, 10, 20 or 30% in Notifications, one setting for
every device, `GET`/`POST /api/quota/level`, kept in `~/.config/em-pi/quota-level.json`) you get one "Claude 5h quota low: 8%
left" notification with when it resets. Each window warns once: it is remembered by its reset time in
`~/.config/em-pi/quota-alerts.json` (so a restart does not repeat it) and warns again only once the window has rolled
over. The server refreshes the cache itself at most every 15 minutes (one run of the status-bar script), so a warning
can be that late. Per device it is the *Quota running low* checkbox (web) or channel (app, default importance); tapping
it opens Stats.

Tests: `bun test mobile/tests`.

## Session transcripts and project labels

An agent's replies are shown as Markdown: tables (scrolling sideways when wide, with column alignment), `##` headings, bullet and numbered lists, `>` quotes, rules, `[links](https://…)` and bare `https://…` addresses (http and https only; a trailing full stop or comma stays outside the link; your own messages link them too), `code` (green), **bold**, *italic* and fenced code, plus colour: `:::note|tip|important|warning|caution|insight Title` … `:::` callouts (each its own colour, folding to its title when the title is tapped; a nested one takes more colons, one may hold code fences, and an unclosed one stays text until its `:::` arrives), and inline `$\textcolor{red}{words}$`, `\colorbox` and `\fcolorbox` as coloured text (bare colour names or hex; other `$…$` TeX goes to KaTeX; money like `$5 and $6` stays text). It is built as React nodes, never HTML, so agent output cannot inject markup; *Copy* still copies the text as the agent wrote it.

In a pane's chat a project path (`mobile/server.ts`, `src/a.ts:12`, a folder ending in `/`, or an absolute path inside the pane's project) is a tap that opens it in that pane's Explorer, in a reply, in `code`, and in your own messages. A bare name needs a known ending (`.ts`, `.md` …) and a path outside the project stays text.

Spec: `specs/002-session-transcripts/`.

- **Project label.** Every pane card and the pane view header show the project
  folder first (`em`, `koufu-v1`) and the tmux label (`0:5.1`) second. For omp
  the folder is the omp process's own working directory (`/proc/<pid>/cwd`),
  which can differ from the nvim pane that hosts it.
- **Search every session.** The box at the top of the Sessions tab searches the
  words of the newest 40 sessions of each agent (`GET /api/search?q=&agent=`,
  four sessions at a time, 8 s at most, two hits each, needs the write token).
  A result opens the session at that message with the words marked; Back
  returns to the same list, and **Clear** drops the words, agent filter and
  kept results. The line under the box says how many sessions were
  covered, and when time ran out, that the list is not complete; pick one agent
  to go further.
- **Quick keys** are one scrolling row, shared with the saved messages (on a shell, the recent commands) so a phone spends one bar on them (Esc, Enter, arrows, Tab, ^C, y, n,
  Ctrl, Alt, brackets, backspace, then the extra keys behind the dots button).
  Hold an arrow, backspace, the Del or a page key and it keeps sending, as on a keyboard: repeats start after
  half a second of holding, one every 0.12 s, and stop when you let go or slide off. A tap is unchanged, and
  keys that answer the agent (Enter, y, n, ^C) never repeat.
- **Recent.** The first chip above the message box lists the last messages sent
  from this phone (20 kept, 8 shown, any pane). A tap puts one in the box; it is
  not sent until you press Send.
- **Working, needs you or idle, in the transcript.** A bar under the toolbar shows the same word the pane
  list shows (`GET /api/panes/:id/screen` returns it as `agentStatus`, and `since`, when the output last
  changed). Working has a pulsing dot; needs you means a question or an approval is open; idle says how long it
  has been quiet. For other agents it comes from the output changing, so a long command that prints nothing
  reads as idle. omp's status line ticks (clock, elapsed time), so its screen never stops changing: for an omp
  the end of its session log decides instead (`omp-turn.ts`: a stopped assistant message is idle; a user message,
  a tool result or a tool call is working; a log untouched for 30 minutes falls back to the screen), and "quiet
  for" counts from the last write to that log. This also applies to the pane list and the Stop button. When another
  agent pane needs you while this pane is open (the bottom bar is hidden here), an amber bar under the toolbar names it
  (`otherWaitingNotice`) and jumps straight to that pane, or to the Panes list when several wait.
- **Account and quota in the transcript.** A strip above a pane's transcript shows
  the agent, the account it is signed in with and that account's 5h and 7d
  remaining with when each resets (`GET /api/panes/:id/account`, the quota
  cache's numbers). For omp it is the account pinned to the session
  (`/session pin`), which omp's `tmux-account` extension writes to
  `~/.cache/omp-active/<pane>.json` (`MOBILE_OMP_ACTIVE_DIR` overrides); an omp
  started before that extension was installed has no file: the strip then lists the
  Anthropic accounts in the quota cache with their numbers (or the one account, when
  there is only one) and says to restart omp for the exact one. The omp session's last
  model change gives the provider; a non-Anthropic one shows no quota. Claude Code and agy have one account each. Other
  omp providers show the account but no quota.
- **Context fill.** The strip also shows a *context* meter: the prompt size of the agent's last reply (uncached + cache read +
  cache written, read from the end of its session log) against the model's window. omp's window comes from its own model
  catalogue (`~/.omp/agent/models.db`); Claude Code's depends on the plan and variant and is not in its log, so a Claude pane
  shows the token count alone. Green below 70%, amber to 90%, red above. Right after a compaction it is hidden until the next
  reply measures the new size. agy panes have none. `GET /api/panes/:id/account` carries it as `context: {tokens, window, model}`.
  The pane card also shows *latest in 2 · out 900 · cache 168K* under the running total: what that last reply itself used (fresh input, output, cache read + written; omp and Claude Code), in `context.last`.
- **Rules on the Wrap screen.** With Wrap on, a row made only of box-drawing
  lines (Claude Code's border around its input box is as wide as the terminal) is
  cut to the columns that fit the phone, so it stays one line. Colours are kept;
  Fit mode and searching show the text as it is.
- **Tasks offline.** The task list and a task's detail are saved by the service
  worker like sessions and pins, and shown with the "copy saved" note when the
  server cannot be reached. Changing a status or adding a note needs the server.
- **A pane's alerts are never muted.** A pane's card has *Pin to top* and *Close* (stops the agent, after asking); there is no per-pane mute or *Notify when done*,
  so every pane's finished, idle and question alerts are sent. A mute left in `~/.config/em-pi/pane-mutes.json` by an older version is ignored.
- **Waiting count in the tab title and app icon.** With agents waiting on you the tab reads "(2) em-pi", and where the
  browser supports it (an installed web app) the icon carries the same number.
- **Approve from the Panes list.** A pane that needs you shows its permission dialog on its own card, with the same
  buttons as the pane view, so a command can be allowed without opening the pane. The pane view's panel was only offered
  for omp and Claude Code; it now also shows for Gemini CLI and opencode, which the server already answered for.
- **Long commands in an approval.** The panel shows up to 4000 characters of what a dialog would run (it used to stop at
  600 with no sign). Past that it ends with "… N more characters not shown. Open the pane to read all of it." A change in
  the hidden part still makes it a different dialog, so a tap on an old notification cannot approve the new one.
- **By project.** A *By project* chip on the Panes list gathers the panes of one working folder under a heading with how many there are and how many need you. The list order (pinned, needs you, most recent) still decides which project comes first, and two folders with the same name show their parent too. The choice is kept on this device.
- **Branch on the card.** Each pane's card shows its folder's branch, the number of tracked files with a change, and how far it is ahead or behind its upstream, as `main · 3 changed · ↑2 ↓1` (a detached HEAD shows its commit; a folder that is no repository shows nothing). The server reads each folder in the background, at most once every 20 seconds, without looking for untracked files, so a big tree does not slow the list; a card gets its line one poll after the pane first appears.
- **Needs you filter.** While any listed pane is waiting on you, a *Needs you · N* chip sits beside *Agents* and *All
  panes*; it narrows the list to those panes (and works with the search box). It stays visible while on, so it can be
  turned off when nothing is waiting any more.
- **Suggested filter.** While any idle pane has a suggested message ready, a *Suggested ↵ N* chip sits beside it and narrows the
  list to those panes, so each is one tap on the card's ↵ button; a pane drops out of the list once it starts working.
- **Undo for the card's ↵ send.** The ↵ button sends the agent's suggested message 4 seconds after the tap; a strip above the bottom bar
  shows it with *Undo*, and the card's button reads *Sending…*. Moving to another project or screen does not cancel it; a send that fails
  stays in the strip with the reason until dismissed.
- **Stale approval taps.** Tapping a choice on a dialog that was already answered (in the terminal, by autopilot, from another
  phone) says "That one was already answered. Showing what is on screen now." and re-reads the dialog at once, so a newer
  one shows if there is one and the panel goes away if not.
- **Swipe between projects.** On the Panes list a swipe left shows the next project in chip order and a swipe right the
  one before it, *All projects* being the first stop; it stops at the ends instead of wrapping. It ignores drags that
  start in a text box or code, on something that scrolls sideways (the chip rows), or within 28 px of the screen edge
  (the browser's back gesture), and slow or mostly vertical drags.
- **Swipe between panes.** On a pane page the same swipe takes the step of the header arrows: left opens the next pane of the
  list's walk, right the one before it, and nothing happens at either end. The same drags are ignored (text box, code,
  sideways-scrolling rows, screen edge, vertical scrolls), so reading and typing are not disturbed.
- **A one-row autopilot banner.** While autopilot is on, the strip above the list is one row: *Autopilot is on until
  12:35 AM ›* (tap it for what autopilot did) and *Turn off*. A stop on another day says *tomorrow* or the weekday, so a
  bare *12:35 AM* is not read as an hour already gone.
- **Extend only extends.** With autopilot on, the Autopilot card offers *Extend to* only the lengths that end after the
  current stop, so a tap never cuts a 12-hour run down to 1 hour.
- **The text client's autopilot line names the day too.** *Autopilot on until tomorrow 12:35 AM* in the header, the same wording
  as the phone's banner, so a stop on another day is not read as an hour already past.
- **A question that moved on.** When a tap on a question or swipe card is refused because the terminal no longer matches
  (the card moved, the question left the screen, the answers did not land), the panel reads the terminal again at once
  instead of at the next 3-second poll, and keeps the refusal's message when the same question is still open.
- **Compaction on Stats.** A *Compaction* chip under the usage numbers lists, for the last 30 days, what each kind of context compaction freed (the middle share of the context), how long until the same session compacted again (a short gap means the room filled straight back up), how many freed nothing, and the eight latest. omp and Claude Code write every compaction into their session files; `mobile/compaction-scan.ts` reads each file once from where it stopped and keeps the finds in `~/.cache/em-pi/compactions.jsonl`. agy writes no such line, so a drop of 10 points or more in its statusline ledger that does not reach 0 is counted as one and marked *inferred*. `GET /api/compactions?days=N` returns the same.
- **Edit the suggested message.** On a pane card the suggested message sends in one tap; the *Edit* button beside it opens the pane with the same message already in the box, to change before sending. Nothing is sent by it.
- **Next ↵ on the project row.** With two or more projects, a *Next ↵* chip beside *All projects* shows the next project (in chip order,
  wrapping round) that has a suggested message ready, so walking them is one tap each; it hides when no other project has one.
- **Notify when done.** *Notify when done* on a pane's card (or *Notify* in its toolbar) asks for one notification when
  its current run ends. It goes through a mute, the dedupe window and a device that turned *Finished* off, and is used up
  by that notification; it lapses after 12 hours. Snooze and quiet hours still hold it back.
  **A command in a plain pane** works too: while a build, test run or ssh session holds a pane (its foreground program is not an agent
  and not a shell), *Notify* asks for one notification, "Command finished · project" with the last line it printed, when the
  pane's program is a shell again (`command-watch.ts`, checked every 3 s). At a bare shell prompt nothing is running and the server
  answers 409. A program that never hands the pane back to a shell (an editor you stay in) does not count as finished; the watch lapses after 12 hours.
  `POST /api/panes/<id>/watch {on: boolean}`, kept in `~/.config/em-pi/pane-watches.json`.
- **Send later.** *Later* in a pane's toolbar queues a message for that agent: *when the agent is idle*, in 30 minutes
  or an hour, at a clock time, or *when the 5h / 7d quota resets* (a minute after the reset the account strip shows). The
  server keeps the queue, so messages go out with the phone off, and types one in only once its time has come and the
  agent has been idle for 8 seconds: never over a question or an approval, never into a run that is still going. Two for
  one pane go out one at a time. A message names its pane by tmux server, pane id, folder and agent, and is dropped (with
  a notification) if that pane is gone or runs something else, or if the agent never went idle within a day. A
  notification says when one was sent. At most 20 wait. The paperclip in the box attaches up to 4 pictures (uploaded as in the
  composer; a message may be pictures alone): at send time the agent gets `@<path>` for each, a space, then your words, and a
  picture deleted meanwhile is left out and the notification says so. A message with pictures can wait 5 days at most, because
  uploads are kept a week. Tapping *Edit* on a waiting message cancels it, loads its words back into the box and restores any clock time (or *when idle*) so a typo or schedule can be fixed without retyping. `GET /api/queued?pane=`, `POST /api/panes/<id>/queue
  {text, files?, at?}` (`files` are paths `/image` returned; any other path is refused), `POST /api/queued/<id>/cancel`; kept in `~/.config/em-pi/queued-messages.json` (mode 600).
- **Snooze all alerts.** The moon button in the header offers *1 hour* or *4 hours*: for every device, the server sends
  no notification at all meanwhile (questions and approvals included, unlike a pane mute), and what was held back is
  not replayed afterwards. *End snooze* lifts it early; it always ends on its own. `GET /api/snooze` and
  `POST /api/snooze {minutes: 0|60|240}`, kept in `~/.config/em-pi/snooze.json`.
- **Recent alerts.** *Recent alerts* in the moon panel (the snooze button) opens the last 100 notifications of the past week,
  newest first: what each said, its kind, how long ago, and *held by snooze* (dashed) for one a snooze kept from being sent.
  Tap one to open its pane, Stats, or the Inbox. While any alert was held back by a snooze or a pane's mute, *All* / *Held* chips narrow the list to those missed alerts, and once 4 or more alerts are listed a search box filters across kind, title, body and held note (**Clear filters** resets both together, and Escape clears the box). Every notification that reaches the delivery step is recorded first, so this covers
  web push and the Android app alike, but not those a pane's mute or a device's own settings and quiet hours stop (the
  server cannot know those). *Clear* empties it. A number on the moon button (and in *Recent alerts (2 held)*) counts the held alerts you have not looked at since your last visit to the list, per device (kept in this browser): the others reached your phone when they happened. Kept in `~/.config/em-pi/alerts.json` (mode 600, since the texts quote agent
  output). `GET /api/alerts`, `POST /api/alerts/clear` (write token).
- **Open now.** A session that is open in a pane right now is marked *open now* on the Sessions list, with a button
  to that pane and an *Open now* filter (`GET /api/sessions/open`, polled every 10 s, cached 10 s on the server).
  Opening its transcript shows *Open pane* in the top bar instead of *Resume*, so opening an active session from Search or Pins jumps straight to its pane instead of starting another.
  omp is exact (the session its process holds open); Claude Code and agy are the newest session in the folder the agent
  runs in, so two panes in one folder may point at the same one.
- **Resume.** The Resume button on a session page (tap, then tap again) opens a
  new tmux window in the session's folder and starts the agent on that session
  (`omp --resume <file>`, `claude --resume <id>`, `agy --conversation <id>`),
  with full permissions like Open agent, then opens that pane. The window is not
  selected on the computer. When the same agent is already running in that folder, the
  first tap says so and links to that pane; it cannot tell whether that pane holds this very session. `POST /api/sessions/:id/resume`, write token.
- **Drafts.** What is typed in a pane's message box is kept on the phone and put
  back when the pane is opened again; sending or emptying the box clears it, and
  a draft older than a week is dropped.
- **Back after send.** *More* in a pane has *Back after send* (off by default, remembered on the phone). When on, the pane view returns to the list once a message went through or an approval or an agent's question was answered; a failed send or answer stays on the pane with its error. *Next after send* beside it does the same but opens the next pane of the list you came through (the one *Next pane* shows) and returns to the list only at its end; the two are alternatives, tapping the lit one turns it off.
- **Mini mode.** On a desktop browser, a pane whose window is dragged narrow (under 760 px) or short (under 640 px) switches to a compact layout: the tool row folds into *Tools*, and the header, status, totals, quick-keys and composer tighten so the transcript keeps the room. A phone never switches on its own; *More* → *Mini* forces it on, off, or back to following the window size, remembered per browser.
- **Sessions tab.** The 60 newest files in `~/.omp/agent/sessions`
  (`OMP_SESSIONS_DIR` overrides), newest first, with project, title, time and
  size. Searching shows a scoped `n/total` match count, clears on Escape, and
  when no session matches under active filters offers one-tap widening buttons
  (*All agents*, *Show closed too*, *All sessions*, *Clear search*) beside *Clear filters*.
  Tap a session to read it: the last 40 messages load first, and *Load earlier* or a scroll
  to the top of what is loaded pages back. Files reach 150 MB, so a page reads backward from a byte cursor
  in 1 MB chunks and never loads the whole file.
- **Offline copies.** The service worker (`mobile/web/public/sw.js`, helpers in `sw-cache.js`) keeps the app files
  and the history you have opened (the sessions list, a session's pages, pins) so the app opens and those screens
  still show when the server cannot be reached. The network is tried first, so a screen is current whenever the server
  answers; a saved copy is used when the connection fails, the tunnel answers 502-504, or nothing comes back in 10 s.
  A screen served from a copy says so ("Showing a copy saved 5m ago") until the next live answer. Never kept: live
  panes, searches, exports, images, tasks, Git, Stats and every write. At most 120 saved responses, none older than
  14 days, and a 401 (revoked or expired device) wipes them. They live in this browser's Cache Storage, so anyone who
  can unlock the phone can read them. Every browser registers the worker now, push or not.
  A screen with no saved copy (live panes, say) shows "Dashboard is restarting or unreachable. Reconnecting automatically."
  while the tunnel's error page or no answer comes back; the next real answer takes it away. The Panes list's red
  "Could not refresh" line stays hidden meanwhile, so the outage is not said twice.
- **New version.** A page left open keeps running the app it loaded, so a rebuild did not reach a phone that never
  reloaded. Every 5 minutes and whenever the app comes back to the front, the page asks the server for its start page
  and compares the main script it names with its own. A different one shows a bar at the top, "A new version is
  ready" with *Reload* and *Not now* (hidden until a still newer build). Nothing shows offline, on a dev server or when
  the server answers anything but the app.
- **Attaching a picture or file.** The paperclip takes images and documents (docx, xlsx, pptx, pdf, txt, csv, code, …).
  A picture the browser cannot decode or scale is uploaded as picked (the server checks the format from its bytes and
  answers "Only PNG, JPEG, GIF or WebP images."); a document goes up as-is to a path the agent opens, shown in the strip
  by its name rather than a thumbnail. A picker that returns no file, or any failure, shows a line naming the file, its
  type and size and the reason instead of nothing.
- **Readable errors.** When the server answers with a page instead of JSON (a tunnel or proxy error page, or an open app
  that is older than the server and asks for a route it does not have, which the server answers with the app's own
  page), the screen says so ("The dashboard can't be reached (502)", "The server sent a page instead of data. Reload the
  app to update it.", "Signed out. Reload the page to sign in again.") instead of a JSON parse error.
  A refresh that only cannot reach the server (a 502-504 or no connection) once, on a screen that already has data, shows
  nothing: the service restarts for a few seconds after each deploy, and the next refresh recovers. A second miss in a row,
  a screen with nothing yet, and an error the server really sent are shown at once (`quietMiss` in `web/src/logic.ts`).
  - *Sub-agents*: a session's delegated work sits in a sibling directory `<session>/<name>.jsonl`
    (and `<session>/<name>/` for a sub-agent's own). They fold under the session's card as "N
    sub-agents" (all levels counted), each sub-agent's own indented below it and titled by its file name and opening at `#/session/<uuid>--<name>`
    (`~` joins the names of a nested one). A sub-agent's page names its parent; a session's
    totals split "own X + sub-agents Y". An older session that has sub-agents stays in the list
    past the 60-newest cut.
- **Previous and next pane** arrows in a pane's header step to the pane beside this one, in the order the list showed —
  its filters and search included, the pane's name sitting between the two arrows. Looking at each pane in turn then
  costs one tap a step instead of **Back to panes** and **Open pane**, which the phone's own log shows as its most
  repeated pair (about 270 of each in a day and a half). The first and last pane show one arrow, and a pane opened from
  a notification before the list has been drawn shows neither until the list is known, rather than one that guesses
  (`paneNeighbour` in `logic.ts`; the order is kept in `web/src/walk.ts`).
- **Transcript button** in a pane's view swaps the terminal for that pane's own session, in the same
  view, so the quick keys and the composer stay under it; the same button then reads **Screen**.
  An agent pane always opens on its transcript: **Screen** is a peek that ends when you leave the pane or step to
  another (the phone's log showed it tapped and tapped back about equally, before leaving, so the next pane opened on
  the screen it had been left on); an agent with no session to read (Codex, Gemini and others) shows its screen instead.
  The transcript's chrome is one slim row: the session's cost and tokens (tap it for the own / sub-agents split and the
  sub-agents) on the left, then *first message*, *search* and *select* buttons. They used to float over the text, and
  the totals and sub-agents took three rows. In the Android app the page no longer adds the status bar's height a second
  time on top of the app's own padding (the app sets `html.in-app`, which zeroes the page's `--safe-*` insets). The
  page itself is now revalidated on every load (`cache-control: no-cache`), so a new build shows on the next open
  instead of after the browser's copy expires.
  The app keeps the phone's status bar (clock, network, battery): the window runs under it, so the page's header paints
  behind the bar, and the app sets `--safe-top` to the bar's height so no header text sits under its icons.
  The page tells the app its effective theme (`bar.light`, with the theme button and the phone's own setting), and the
  app draws the bar's icons dark on a light page and light on a dark one.
  It follows the session: new messages are added every 4 s (the view stays at the end only if you
  were there, otherwise *Latest* appears), and a New session or Resume from the Session menu switches
  to the new session. The session is exact when the omp process holds its session file open,
  otherwise the newest session with the same working directory (so two omp panes in one project can
  resolve to the same session). The full-page transcript (`#/session/<id>`, from Sessions) is the
  same component.
- Rendered: user and assistant text, one-line tool calls, tool results
  (collapsed, cut to 600 chars), compaction markers. Thinking blocks are left
  out; text over 4000 chars is cut and flagged.
- Transcripts contain whatever the agent saw, secrets included, so these routes
  return 403 unless an access token is configured.
- Format caveat: the reader relies on the current JSONL layout (`session` and
  `title` records, `message` entries with `role`/`content` blocks). It is not a
  documented omp contract; unknown lines are skipped, so a format change shows
  up as missing messages, not errors.

## agy conversation history

Spec: `specs/003-agy-sessions/`.

The Sessions tab merges [Gemini Antigravity CLI](https://deepmind.google/agy/) (`agy`) conversations
with omp sessions, newest first. Each item carries `agent: "omp"` or `agent: "agy"`.

- **Source.** Conversation metadata is read from
  `~/.gemini/antigravity-cli/conversation_summaries.db` (`AGY_DIR` overrides), opened
  read-only. Transcripts live at `brain/<id>/.system_generated/logs/transcript.jsonl`.
- **Sub-agents.** Conversations with a `parent_conversation_id` are not listed on their own: each
  comes back as `children` of its parent (oldest first, with `agentName` and tokens), and the
  Sessions tab folds them under the parent's card as "N sub-agents". A sub-agent's own page names
  its parent and links back to it. Conversations with no transcript file are not listed.
- **Titles.** Most conversations, and every sub-agent, have an empty `title`; the summary's
  `preview` is used instead.
- **Paging.** The same backward byte-cursor pager is used. `readPage` accepts a `lineParser`
  parameter; agy conversations use `parseAgyLine` from `agy-transcript.ts`.
- **Rendered step types.** `USER_INPUT` → `user` (text extracted from `<USER_REQUEST>` wrapper);
  `PLANNER_RESPONSE` → `assistant` text + `tool` lines (JSON-encoded args are unwrapped);
  `GENERIC` → `result` (leading `Created At:` / `Completed At:` header lines stripped);
  `CHECKPOINT` → `marker` ("context compacted"); `SYSTEM_MESSAGE` → omitted.
- **Open an agent** (`POST /api/panes/:id/open`, body `{agent: "omp"|"agy"|"claude", model?}`, write
  token): a pane with no agent shows a *Model (optional)* field and three buttons. A typed model is
  added as `--model <name>` (one shell-safe word, `MODEL_RE`; anything else is refused with 400), so
  `alibaba-token-plan/qwen3.8-flash` starts omp on that plan; empty means the agent's own default. The
  field's rows and chips are the same `ModelField` as the routine box. At a shell prompt the full-permission command
  (`omp --approval-mode=yolo`, `agy --dangerously-skip-permissions`,
  `claude --dangerously-skip-permissions`) is typed into the pane. In nvim it opens in a toggleterm
  float instead (found via the pane's nvim socket). Other programs (yazi, htop, ssh…) and panes
  that already run an agent are refused, so nothing is typed into them. `GET .../screen` reports
  `launch: "shell" | "nvim" | null`. An agent other than omp inside an nvim terminal is not
  detected, so the buttons can show there.
- **Stop** (the Send button, while the agent works): when the pane's output has changed in the last 4 s
  and the message box is empty, Send turns into a red Stop that sends Esc, which interrupts the current
  turn and leaves the agent running (verified with omp: the running command showed `[aborted]` and omp
  stayed up). Typing a message or attaching a picture brings Send back, and the Esc quick key stays. The same Stop and
  the Esc / ^C keys are on screen while a pane's *Transcript* is open, so a run can be interrupted while reading it.
  "Working" is the same output-change check the pane list uses (`busy.ts`, shared; the composer box is
  left out so typing does not count), `GET /api/panes/:id/screen` returns it as `busy`. A first look at a
  pane is not busy until its output changes, so the list may call an agent idle for one poll after a
  server restart. A turn that prints nothing for 4 s shows Send; use the Esc key then.
- **Screen layout and colour.** A terminal is wider than a phone, and wrapping its lines tore boxes and
  rules apart. The pane screen now keeps lines whole and sizes the text (8 to 16 px, so a narrow pane grows to fill the phone's width and a wide one shrinks) until
  the widest line fits; anything wider scrolls sideways. *Wrap* in the toolbar (then *Fit*) switches back to
  wrapping (remembered per browser). Colour: omp straight in a pane now keeps its colours (they were
  being dropped). omp in an nvim `:terminal` has none in nvim's buffer, so the rows its window shows
  come from tmux's capture of the pane, cropped to the window (full width, a split, or a float, border
  excluded) with older lines above them as plain text, and nvim's own Normal colours removed so the
  dashboard's theme applies. That only works while the window follows the output (terminal mode or at
  the last line): a window left scrolled up in normal mode shows other lines than the latest, so the
  plain text is used and has no colour. Scrollback of the terminal buffer is always plain.
- **Text size** (*More*, **A−** / **A+**): the pane screen's text is fitted to the width, often 8 px. A+ makes it 1 px
  bigger each tap (up to 12 px more), A− smaller (2 px less); a bigger size than fits scrolls sideways, and *Wrap*
  keeps it in view instead. *Reset* appears once changed. The choice is kept on the phone.
- **Copying**: the pane's screen text is plain selectable text: long-press selects a word and the system handles drag and
  copy. (An earlier magnifier took the long press and blocked selection; it is gone.)
- **Share to em-pi** (Android app only): pictures or text shared from another app open *Send to…* (`#/share`): pick an
  agent pane and the text lands in its message box with the pictures attached, ready for you to add words and press
  Send. See `android/README.md`.
- **Pane toolbar layout**: one row: **Console**, **Git**, **Search**, **Keys** and **More**. *Keys* shows or hides the
  quick-key rows above the message box (to give the screen more room). *More* shows the rest: Wrap/Fit,
  Clear and Session. Both choices are remembered on the phone; the keys start shown and More starts closed.
  The pane reads through *Screen* / *Transcript* and types through *Console*, so there is no **Terminal** button in the
  row any more — the live ttyd terminal is opened from *Open a project* → *term*. A rex pane (its id starts `rx:`)
  has no session to attach, so the server refuses a terminal for it, and the message box plus *Keys* are how that pane is
  typed into.
- **Global Console**: a tab on the right edge of every screen opens *Console* (`#/console`) without an open pane. The
  folder is a project picked from a list (the last one is kept), `/api/projects/<name>/console` serves the same runs, input,
  pins and downloads as a pane's, and the project name never leaves the projects folder.
- **Console finishes announce themselves**: a command run from *Console* that took 10 seconds or more sends a
  *Console finished · <project>* notification (push and the app stream, and into the alert log, under the *finish*
  setting) with the exit code and the last line it printed, and the pane's **Console** chip shows how many such results
  you have not opened (`Console (2)`). Opening *Console* clears the count. A quick command does neither, so the badge
  means "something you were waiting for is ready". `GET /api/panes/:id/console/badge`.
- **Top** in the transcript (next to *Select*): goes to the true first message of the session. A long session
  is read from its end in pages, so older messages sit behind *Load earlier* (or arrive on their own once you
  scroll to the top of the loaded text); when there are some, *Top* is
  there even before you scroll, and it fetches the oldest page directly (`GET /api/sessions/:id?after=0`, the
  oldest messages first, read from the start of the file, so a session of hundreds of MB opens at once) and
  shows it from its first line. A *Load later* button then reads on towards the present (`after=<next>`), and
  *Latest* jumps back to the newest messages; the view does not follow new messages while the end is not
  loaded. Once everything is loaded, or when nothing older exists, *Top* just scrolls to the first message.
- **Search** in the transcript (a button at the top right, next to *Top* and *Select*): finds a word anywhere in
  the session, not just in the part loaded. `GET /api/sessions/:id?q=word` (2 to 200 characters, any case) reads
  the whole file from its end, newest match first, at most 64 MB and 20 matches per call, and answers
  `{hits, cursor, size}`; `&before=<cursor>` carries on. The panel lists each match with who said it, when, and the
  words around it; with no match in a stretch it keeps reading by itself, and **Search older (n% searched)**
  reads further back. Only what the transcript shows matches (thinking blocks are not in it). Tapping a result
  opens the session at that message (`after=<hit.at>`, the same forward read as *Top*), outlines it, and leaves
  what is older behind *Load earlier*. The results stay in the panel until you switch session, or tap **Clear** (which
  also stops an in-flight search). A 667 MB session
  is searched end to end in about 5 seconds. For agy the log is searched first, then the database's older steps.
  Every occurrence of the word in the loaded messages is highlighted (CSS Custom Highlight API, no change to the
  page's markup), the current one in orange and underlined. A bar above the transcript shows `“word” · 2 of 6`
  with previous, next and clear; stepping scrolls to the match and opens a collapsed tool group around it. Pins
  open a message with no highlight. Browsers without `CSS.highlights` keep the outline only.
- **Jump to a time** (the same panel as Search, above the results): a date-and-time field and three shortcuts
  (*Start*, *An hour ago*, *A day ago*, the last two counted from the session's last message). The panel shows the
  span the session covers. `GET /api/sessions/:id?time=<epoch ms>` answers `{id, at, ts}`: the first message at or
  after that time, found by halving the file's bytes (about a dozen small reads, 80 ms on a 685 MB session); a time
  before the start gives the first message and one past the end the last. `?span=1` answers `{first, last}`. The
  session then opens there like a search result: `after=<at>`, the message outlined, earlier ones behind *Load
  earlier*. agy checks the database's older steps first, then the log. There is no jump by message number: nothing
  in the transcript shows one, and counting messages means reading the whole file.
- **Copy a message, or the whole transcript.** Each of your messages and the agent's (as well as opened tool results and diffs) has a *Copy* at its bottom right,
  which copies that message as the transcript shows it (a message cut at 4000 characters says so in what it copies).
  At the top of the messages, **Copy all** copies the conversation as Markdown and **Download .md** saves it as a
  file (`GET /api/sessions/:id?export=md`, JSON with `{text, messages, complete}`, or with `&download=1` the file).
  The export holds what you and the agent said, with long messages in full, and leaves out tool calls, results and
  thinking. It is read from the newest message back and stops at 2 MB for copying (64 MB for the file), saying
  that older messages are left out; `&max=<bytes>` sets the limit. For agy, steps from its older database history
  are still cut at 4000 characters. A phone browser may refuse the clipboard after the wait for a long export; the
  message then says so and Download still works. In the Android app the file goes to the Downloads folder through the system download manager.
- **Pin a message** (*Pin* next to *Copy* on each of your messages and the agent's): keeps it so you can jump back
  to it later. Pins are stored on the server, in `~/.config/em-pi/pins.json` (mode 600, at most 500), so every
  device sees them: `GET /api/pins?session=<id>`, `POST /api/pins {session, id, at, ts, kind, snippet}` and
  `DELETE /api/pins?session=&id=` (the last two need the write token). **Pinned n** appears beside *Copy all* once a session has pins, and the session bar always has it (a pin button, or *Pinned* beside *First message*, *Search* and *Select text* in the details under the cost chip on a pane page), so it is one tap away without scrolling to the top. With none pinned the list says to tap *Pin* under a message; otherwise it lists them in conversation order, tapping one opens the session at that message
  (the same forward read as *Top* and search, from the message's position in the session file, which every
  transcript entry now carries as `at`) and outlines it; *Unpin* removes it, and once four or more are pinned
  a search box narrows them (`filterPins`). A pin is a position in the file, so it
  stays valid while the file only grows.
  Tool calls and tool results can be pinned too (*Pin* under the call, or at the foot of an opened result): a
  result is listed as `tool: output…` and labelled *Tool result*; opening it expands the tool group around it.
- **Pinned list** (the pin button at the top right of Panes, Sessions, Tasks and Stats): every pin across sessions,
  most recently pinned first, each with its project and session title. `GET /api/pins?all=1`. With 2 or more projects,
  chips filter by project; once four or more pins exist, a search box filters by project, session title, kind and snippet
  (`filterPins`, Escape clears the box, **Clear filters** resets both). Tapping one opens that
  session at the message (`#/session/<id>/<position>/<message>`, back returns to the list); *Unpin* removes it.
- **Answer an omp `ask` form** (a card above the keys, in an omp pane that has one open): omp's `ask` is an HTML form.
  When it is made of radio-button and checkbox groups, the pane shows each question with its options as tappable
  rows (what the form already ticks starts ticked) and **Send answer**. `GET /api/panes/<id>/ask` gives
  `{ask: {id, fields, supported} | null}` (a field has `other: true` when omp gives it an *Other* row);
  `POST /api/panes/<id>/ask {id, answers: number[][], others?: (string|null)[]}` answers 410 when that question is no longer
  open (answered in the terminal first); the pane then reads what is open now instead of showing an error. It takes one list of option
  numbers per question and, for a question with an *Other* row, a typed answer (collapsed whitespace, at most 300 characters;
  a single-choice question answered that way has no option picked, a multi-choice one takes it on top of its ticks). A typed
  answer is sent as: cursor to the *Other* row, Space (opens its box), the text, Enter (keeps it and moves the cursor on to
  the next question or *Submit*). The card shows an *Other* text box under each such question. The server types the keys for you: omp has one cursor that walks the rows of all questions and
  stops at both ends, so it sends Up past the top, then Down to each row that must change and Space on it (Enter for a
  single question), one key every 100 ms because omp treats a key at a question boundary as a scroll when the screen has
  not caught up. Keys are sent blind, so it first checks that the session log still shows the same `ask` open and that
  the dialog (and its first question) is on the pane's screen; with several questions it checks again, before the final
  Enter, that every question counts as answered and the cursor rests on *Submit*, and otherwise leaves the form for you
  to finish in the terminal. **Swipe decks** (`<booldeck>` with `<card name="…">` in omp) are shown card-by-card too,
  synced to the live card (`Ask · N of M`) on screen: each tap sends `Right` (yes), `Left` (no), `s` (skip), `Down`
  (back), an optional card note (`Up` + `Ctrl+U` + text + `Enter`), or `Enter` on the final summary screen.
  **Claude Code choices** (`AskUserQuestion`, plan implementation choices, and *Review your answers*, excluding Yes/No
  approvals which stay in the approval card) also appear in `AskPanel` via `parseClaudeAsk`: single-select, multi-select
  checkboxes, and *Type something* / *Other* rows walk the cursor and press `Space`/`Enter`/`Tab`.
  **Text boxes** (`<input type="text|email|url|tel|search|number" name=…>`, labelled by its `<label>` or the paragraph above)
  show as a one-line field in the same card, among the other questions in document order. A box is one row on omp's cursor:
  the server moves to it, clears any starting value (`End`, `Ctrl+U`), types the text, and a lone box is submitted with
  `Enter`. A value the box's `required`, `pattern`, `minlength` or `maxlength` would refuse is held back in the card and refused by the
  server, since omp would silently not send the form. Autopilot and the terminal strip leave such a form to you.
  A form with a dropdown, textarea, password box or unnamed box, and per-option notes on radio/checkbox forms, are left to the terminal (the card says so).
  Verified against omp 19.4.3 / 19.7.0; a different release may move keys.
- **Approve or deny an omp tool prompt** (omp asks "Allow tool: bash" before running a tool it was not told to trust; it
  shows only on screen, so `approval.ts` reads it from the pane). In an omp pane the card above the keys shows the tool,
  what it would run and one button per choice (*Approve*, *Approve <tool> for this session*, *Deny*). The needs-you push
  for such a pane reads "omp wants to use bash · project" with the command as its body and **Approve** / **Deny** buttons
  (web push and the Android app), and the pane's card in the list is *attention*. `GET /api/panes/<id>/approval` gives
  `{approval: {id, tool, detail, options, cursor} | null}`; `POST` takes `{id, choice: "approve" | "deny" | <row>}`.
  The `id` hashes the tool and its detail: the server presses a key only while the dialog on screen still has that id,
  so a tap on an old notification cannot approve a different command. Approve sends omp's Ctrl+Q, Deny sends Esc, another
  row moves the cursor from where it is (the list wraps, so it cannot be found by pressing Up) and presses Enter. Each
  new approval is announced even right after another one. The same card, push and buttons cover omp's yes-or-no
  confirmations such as "Recursive force-remove?" for `rm -rf` (a box with a message, *Yes* / *No* and a "navigate / select
  / cancel" footer): Yes moves the cursor to its row and presses Enter, No sends Esc. Only a dialog at the bottom of the
  screen counts, so the same words in scrolled-up output never raise a question.
  A box for a long command wraps to the pane's width and can be taller than the lines read, so its title is out of view: the
  footer and the Yes / No rows still mark it, and it is then read again from 400 lines (the pane list shows *needs you* at
  once, and the push and card carry the whole command).
  **Claude Code** (v2.1.336) is covered too: its "Do you want to proceed / create X / make this edit?" menu (rule-separated
  sections with the command or diff, numbered rows, an "Esc to cancel" footer) becomes the same card and push. A row is
  answered by its number, which Claude Code takes at once; the Yes / ... / No shape is required, so a menu of the agent's
  own answers is not mistaken for an approval. Claude Code cannot steer while denying, so these notifications have no Reply
  box and `/reply` refuses while one is open. **Gemini CLI** ("Allow execution of: 'ls'?", "Apply this change?" with
  Allow once / Allow for this session / No, suggest changes) is answered by digit like Claude Code's. **opencode**
  ("Permission required" with Allow once / Allow always / Reject) shows Allow once and Reject only (Allow always opens a
  second confirmation): Enter allows, which assumes the highlight is still on Allow once, and Esc rejects. Both layouts
  were written from the programs' own source and driven here with fake panes, not seen on a real session. Not covered:
  other Claude Code menus (plan approval, trust prompt, MCP servers), Gemini's ask-user and plan-mode dialogs, and Codex.
  Verified against omp 19.4.3 with `--approval-mode always-ask`
  and `always-ask-cached` (a session approval stops later prompts for that tool). Codex and agy show different dialogs and
  are not covered: they keep the screen heuristic only (and Yes / No buttons for a `y/n` prompt).
- **Reply from a notification**: finished, idle and needs-you notifications carry a *Reply* box (a web-push `type: "text"`
  action, an Android `RemoteInput`); what you type goes to `POST /api/panes/<id>/reply {text, id?}` and reaches the agent
  as its next message. On an approval notification the reply is typed into omp's dialog, which denies the call and sends the
  text as steering ("Deny and send message"): the notification's dialog id must still match, otherwise it is refused with
  "open the pane" (so is a reply to an approval that was answered meanwhile). An open `ask` form has no reply box (answer it
  with its card), and the route refuses a reply while one is open. A browser without reply boxes sends a plain tap, which
  opens the pane.
- **What the agent last said.** An omp or Claude Code pane's card shows the first two lines of its newest message that has text, under your last
  prompt, so a finished run, a question and an error read apart in the list. Tool calls between messages do not count. It is read
  from the end of the session log (widening to 32 MB when a run of tool calls has buried the last message) and, as the log grows,
  only the new part is read. A Claude Code card shows the same, once its session is found (its lookup runs every 20 s with the totals); agy writes
  no readable reply and shows none.
- **Compact the context.** Under the context meter, an omp pane at 50% or more of its window (a Claude Code pane at 200K tokens,
  since its window is not known here) offers *Compact context*. It asks first, then types `/compact` into the pane
  (`POST /api/panes/:id/compact`). A pane that is working or waiting for you is refused (409), as is one that is not omp or
  Claude Code: the line would otherwise be queued behind the run or answer a question. When the refusal is only "the agent is
  busy", the button waits it out like *Ask omp which account*: *Waiting for the agent… tap to cancel*, a retry every 4 s for up
  to 10 minutes, and a tap cancels. Only one of the three typed commands (ask, model, compact) runs at a time.
- **Which model, and changing it.** The quota line starts with the model's short name (`sonnet-5-5`, `qwen3.8-max`), and under
  the meter a *Model: …* button opens the same picker as the routine box. It types `/model <name>` into an omp or Claude Code
  pane, waiting for the agent to be idle first when it is not (the same wait as *Compact context*; `POST /api/panes/:id/model`,
  one shell-safe word). Verified with omp: `/model alibaba-token-plan/qwen3.8-max` moved
  the status line to Qwen3.8 Max and the window from 200K to 1M at once; the strip follows within 10 s, and the context row
  already reports the *new* model's window before the next reply, because the model is read from the log's `model_change` line
  rather than the last reply. agy panes are refused (its slash command is not verified). The Panes list offers the same pick
  once for every pane it shows: a *Change model on N panes* chip in its toolbar opens one picker, and its confirm posts
  `POST /api/panes/model` with the listed pane ids; the server types the line into each in turn and answers per pane, so a
  pane that is working keeps its model and the summary under the toolbar names every pane that refused, and why.
- **Alibaba Token Plan on Stats, Sessions and Panes.** Alibaba is omp's provider `alibaba-token-plan`, a flat monthly plan, so it is a
  slice of omp, not a fourth agent. *Stats* has an *Alibaba* tab (omp's database filtered to that provider, in tokens since the plan has no
  per-token price) and a "↳ Alibaba" row under the agents that the *All* total leaves out, so nothing counts twice. *Sessions* has an
  *Alibaba · N* chip and an `alibaba` tag on each session whose model it serves (`provider` on the row, from the stats database).
  *Panes* has the same chip and tag, read from the pane's log (`context.provider`), and the search box finds them by "alibaba".
  The *omp* chips and tab still include these sessions and panes.
- **Ask omp which account.** An omp that never published its account (started before the `tmux-account` extension was installed)
  shows a *Ask omp which account* button in the pane's account strip. It types `/session pin active` into the pane: omp answers
  "Pinned <account> to this session for <provider>", and the strip then shows that account with its quota, matched to the quota
  cache by email or account id. The cache has no email for the Claude account, so an account matching no omp entry is taken to be
  it only when every omp entry has an email to rule out, and the strip says so. This pins the account omp was already using, so the
  session keeps it. Only on a tap, only when omp is idle (`POST /api/panes/:id/detect-account`, 409 otherwise). The pane you are talking to is working whenever you look, so the button then waits for the end of the run, retrying every 4 s while the page is open for up to 10 minutes; tap again to cancel. The answer is kept for
  a week per omp session (`~/.config/em-pi/detected-accounts.json`, mode 600), so leaving the pane, switching to Screen and back or
  restarting the dashboard does not lose it; the button then reads *Ask again*, for when the account was re-pinned from the pane.
- **The agent's suggested next message.** omp and Claude Code draw a suggestion in their empty input box, in dim text with the
  cursor in front of it. The pane's message box now fills with it, once per suggestion and only when the box is empty (a draft, an
  attached picture, or a box you emptied is left alone), with a note saying where it came from; send it or edit it
  (`GET /api/panes/:id/ghost`, polled every 3 s). It is found by the cursor: after a typed draft the cursor is at its end, in front
  of a suggestion it is at the start. omp cuts the suggestion to the pane's width, so the whole text comes from omp's own record
  (`composer_prediction_offers` in `~/.omp/agent/history.db`, skipped once accepted) and must start with what the pane shows;
  Claude Code's is read from the screen. Not for an omp inside an nvim terminal, which has no cursor to read.
- **Send the suggestion from the list.** An idle omp or Claude Code pane that has a suggested next message (see below) shows it as a
  button on its card, "↵ commit and push": one tap sends it, without opening the pane. The server looks again only when the pane's
  screen or cursor changed, and not at all for a working pane. It is the same text the pane's message box fills in with.
  Opening that pane within two minutes does not fill the same words back into its box (it is sent; the agent keeps showing it for
  a moment); the same goes for a suggestion sent from the box itself.
- **A message box that grows.** The box under a pane grows with what is in it, from one line up to about four (CSS `field-sizing:
  content`, so a long message or a suggestion is read in full before it is sent), then scrolls. Where the property is missing it stays one
  line and scrolls, as before.
- **Context on a Claude Code card.** A Claude Code pane's card shows "context 183K", read from the last reply in its session log, in
  amber from 200K (the same point where the Compact button appears). It shows tokens, not a percent: the log names the model but
  not whether it has a 200K or a 1M window, and a wrong percent would be worse than none.
- **Find a pane.** Once the Panes list has four or more panes, a *Find a pane* box appears under the Agents / All panes chips. Every
  word typed has to match somewhere in the pane's name, project folder, path, tmux target, agent, status, your last prompt or the
  agent's last reply (case-insensitive, any order), so "koufu attention" finds the Koufu agent that is waiting for you. While it is
  used it shows "2 of 9", Escape clears the box, **Clear filters** resets search and *Needs you*, and a search with no agent match offers *Show N shell panes* when hidden plain panes match. It filters the list you are looking at (Agents or All panes).
- **Name a pane.** *Name* (then *Rename*) under *More* in a pane gives it a name of up to 40 characters, so two agents in one
  project can be told apart. The name replaces the project folder as the card's title, the pane header and the choice in the Share
  and task pickers; the folder moves to the card's small print. Empty clears it. Names live on the server
  (`~/.config/em-pi/pane-names.json`, mode 600, `POST /api/panes/:id/name`), so every device shows them, and are keyed like pins
  (tmux server and pane id): a name never moves to the pane that takes the number after tmux restarts, and the name of a pane that is
  gone is dropped on the next change. At most 100.
- **Quiet mid-run alert.** A push when an omp run is in the middle of a turn and its log has not changed for 15 minutes (a
  build or test that never returns, a hung command). The log is the clock because the screen ticks even when nothing happens, and it
  holds for a quiet stretch of any length, not only the first half hour. It is sent once per stretch: speaking again and going
  quiet again is news again. A slow command looks the same, so it is the only alert that is **off** until a device turns *Quiet
  mid-run* on in Notifications (per device, honouring that device's quiet hours); nothing is read while no device has. A pane waiting for
  you is left to the needs-you alert. The Recent alerts list shows it as "quiet mid-run".
- **How long a run has been going.** A working omp's card and its status bar say "running 19 min" instead of "output is changing".
  The start is the first user message after the agent last ended a turn (stopped, failed or aborted), so a message sent mid-run does
  not restart the count, and tool calls and results do not count. It is read from the last 4 MB of the log; when a very long run
  has pushed its start out of that window the old wording stays, since a wrong start is worse than none. Claude Code and agy have
  no such start in their logs here and show the old wording.
- **A calmer pane header.** The pane view's controls used to take half of a phone screen before the transcript began. The tool
  buttons are now one row that scrolls sideways (*More* stays at the right), and the account strip is two lines: who, then the
  5h and 7d quota and the context, amber and red as they run low ("account not known" when omp has not said). A window that is amber or red also says when it refills, e.g. *5h 12% (resets in 2h 10m)*, so the strip wraps to a third line instead of cutting it off; a healthy window shows no date. Tap it for the
  meters, notes and the Ask omp and Compact buttons; it stays open or closed as you last left it, per device. On a 392 x 870
  screen the transcript went from 303 px to 504 px tall.
- **Context on the pane cards.** An omp pane's card ends its totals line with how full the context is ("context 25%", amber from
  70%, red from 90%), so the one about to run out shows in the list. It is the same figure as the pane's account strip, read from
  the session log at most every 10 s per pane, on its own line under the totals. Claude Code and agy cards show none: the list has no window to measure Claude
  against, and agy writes no usage.
- **Open a project with an agent.** Each row of *Open a project* has *omp*, *claude* and *agy* buttons beside its name: one tap
  opens the project in a new window and starts that agent there, with the same command and full permissions as the pane's own
  open-an-agent buttons, then shows the pane. A live rex server wins, so the window opens in rex (pane id `rx:…`); with none it is a tmux window (`%N`), or this dashboard's own process when there is no tmux. A line under the search box says which before you tap — *Opens in rex* / *Opens in tmux* / *Opens in this app*, with a dot in that backend's colour (`GET /api/projects` carries `opens`). Tapping the name still opens a plain shell; when projects already have panes open, *All* / *Open now* chips narrow to active ones, *Clear filters* resets both, and Escape clears the search box. `POST /api/projects/open {name, agent?}`
  (write token): an agent other than `omp`, `claude` or `agy` is refused before anything is opened, so the body can never type
  anything else into a shell.
- **Headless tmux.** Opening a project (or resuming a session) while no tmux server is running starts one first: `systemd-run
  --user --unit=em-pi-tmux tmux -D`, a server in a systemd unit of its own with no client attached (`-D` keeps it up with no
  sessions). A server started as a child of the dashboard would stop with it, taking every agent along, each time the
  dashboard restarts. A terminal that runs `tmux` afterwards attaches to this server, so agents opened from the phone appear
  in it and closing the terminal does not end them. A server a terminal started itself is left alone (it is already
  there). The headless server keeps the environment systemd gives user units, so an agent that needs the desktop (a
  browser, `SSH_AUTH_SOCK`) gets it from the shell's own startup files. It stops when your user session ends unless
  `loginctl enable-linger $USER` is on; `systemctl --user stop em-pi-tmux` stops it (and its agents) by hand.
- **Pinned panes**: *Pin to top* on a pane's card (or the pin button in its own header) keeps it above the rest of the list, in the order you pinned them (so
  the list does not jump around as agents change status); *Unpin* lets it go. Pins are kept on the server
  (`pane-pins.json`, so every device sees them) and name a pane by its tmux server and pane id: restarting tmux
  renumbers the panes, so pins are dropped rather than landing on whatever takes the number. Panes that closed are
  forgotten at the next pin change; at most 50. `POST /api/panes/<id>/pin {pinned}`; the list carries `pinnedAt`.
- **Git** (the *Git* button on a pane): the repository the pane's project is in, for any pane, agent or not. It shows the
  branch (ahead / behind its upstream), and the files as Conflicts, Staged, Changes and Untracked; a file edited after
  staging is on both sides, and once 8 or more files are changed a search box narrows the list by path or status (hiding *Stage all*, *Unstage all* and *Commit* while filtered). Tap a path for its diff (staged against HEAD, unstaged against the index, an untracked file as
  all added; cut at 60 KB); *Stage* / *Unstage* moves one file, *Stage all* / *Unstage all* the lot, and a half-typed commit message stays kept in this browser across *History*, *Docs*, filtering or leaving the view until committed. *Branches* lists
  local branches (newest first, with a filter box once more than 8 exist) to switch to, after a confirm, because the agent in that project will see its files
  change; git itself refuses a switch over conflicting edits and its message is shown. A new branch name creates and
  switches from HEAD. Routes: `GET /api/panes/<id>/git`, `/git/branches`, `/git/diff?path=&staged=`, `POST /api/panes/<id>/git
  {action: stage | unstage | stage-all | unstage-all | commit | fetch | pull | push | switch | create}`. The browser never names a directory or runs git
  arguments: paths must be files git lists as changed, branches must exist (or be valid new names), git runs without a
  shell with `GIT_OPTIONAL_LOCKS=0` so reading never blocks the agent's own git. No discard or
  checkout of files from the phone.
  **History** (a button in the branch row, next to *Branches*; *Changes* goes back): the current branch's commits, newest
  first, 30 a page (*Older commits* loads the next). Each row has the subject, short hash, author, age (a date once past 30
  days) and the branches and tags on it. Tap one for its full message, *Copy hash* / *Copy message* buttons, and the files it changed (A/M/D/R/C/T); tap a file for
  its change in that commit, cut at 60 KB. A merge shows what it brought in, against its first parent. **Filters** (a button above the list, with a count of how many are set; *Clear* resets them): a **search** text, a **file or
  folder**, and a **From** and **To** day, all applied together after a short pause in typing. A commit matches the text when its
  message or its author's name or email contains it, in any case; the text is plain (no patterns, no options), up to 200
  characters. The path (up to 500, from the repository root) keeps the commits that changed that file or anything in that
  folder; git reads it literally, so `*` is a file name and not a glob, and a path outside the repository finds nothing. It
  follows the name as it is now, not through renames. The days are inclusive, in the server's time zone, and by commit date;
  one may be left empty. Each commit's file list has a *History* button that sets the path filter to that file. Message and
  author hits are merged newest first by commit time; each kind is read up to 1000 hits and the count says when that cut it.
  A malformed date, or a first day after the last, is refused with a sentence. Read-only. Routes:
  `GET /api/panes/<id>/git/log?skip=&limit=&q=&path=&since=&until=` (limit at most 100), `/git/commit?hash=` and `/git/commit?hash=&path=`. A commit
  is named only by hex hash and must resolve to a commit in the repository (so no ref or option reaches git), a file only if the
  commit lists it, and git reads it as a literal path, not a glob.
  **Commit**: with files staged, a message box and *Commit N files* appear under Staged; it runs `git commit -m` with the
  repository's own identity and hooks (up to 2 minutes), so a refusing hook or a missing `user.name` shows git's output
  and the message stays for another try. It commits only what is staged, refuses with nothing staged or while a merge has
  conflicts, and answers the short hash. No amend or `--no-verify`.
  **Fetch / Pull / Push** (a row under the branch): the buttons show how far behind (↓) and ahead (↑) the branch is as of the
  last fetch. *Pull* is `git pull --ff-only`, so it only fast-forwards and never creates a merge or conflicts; if the
  branches diverged git's refusal is shown and the rest is for a terminal. *Push* is a plain `git push`, never forced; a
  branch with no upstream goes to `origin` and tracks it (no origin: refused); a rejected push shows why. Pull and push ask
  first (a pull rewrites files the agent may be reading; a push publishes), HEAD must be on a branch, and the network
  operations get 2 minutes. They run as the dashboard service does, with no terminal to ask for a password: an SSH key
  without an agent, or an HTTPS remote without a credential helper, fails with git's message rather than hanging.
- **Readable edits in the transcript**: omp `edit` and `write` calls (and Claude Code's `Edit`, `MultiEdit`, `Write`) show
  as a collapsed `edit: <file>` line that opens to the change: green `+` lines are added, red `-` lines removed (Claude's
  `Edit`), `@` lines name the file or the operation (`PUT 13.=19`). omp's edit *call* only carries the new text, so it shows the
  range and the new lines; its *result* carries the real change, shown as a second collapsed `edit applied: <file> (+N −M)`
  line with the removed and added lines under `@@ line N` headers (context rows dropped; one block per file for a
  multi-file edit; `editResultDiff`). Sessions written before omp recorded that keep the plain result text. A diff is cut at 200 lines or 6 000 characters, saying how many lines
  are left (`tool-diff.ts`, `Entry.diff`). Search, pins and exports still use the one-line text.
- **Saved messages** (chips in the quick keys' row above the message box in a pane's view; a row of their own when the keys are hidden): `continue`, `yes`, `run the tests`,
  `commit and push`, `logwork 8h for this project`, `check the new srs on sharepoint` and
  `update daily report for today, create new file if needed` to begin with. A tap puts the text in the message box
  (added after what is already typed), so you can change it and a stray tap sends nothing. *Edit* at the end of the row
  opens the editor: add a message, change one, remove one (each saved at once), and *Send on tap* (this device only)
  sends a tapped message straight away instead. They are kept on the server in `~/.config/em-pi/snippets.json`
  (mode 600, at most 50 of up to 2 000 characters), so every device has the same ones; the starter list is written only
  the first time, and removing them all leaves it empty. `GET /api/snippets`, `POST /api/snippets {text, project?}`,
  `PUT /api/snippets/<id> {text, project?}`, `DELETE /api/snippets/<id>` and `POST /api/snippets/move {id, by: -1|1|"top"}` (all
  but the first need the write token). The text goes to whichever agent the pane runs, so "this project" means that
  pane's project. In the editor, **↑ / ↓** move a message up or down the list and **⤒** sends it to the top (the chips follow that order), and
  *Only in <project>* keeps a message for the pane's project (the folder name of the agent's working directory): its chip
  then shows only in that project's panes, and the editor lists it as "only in <project>". Without the box it shows
  everywhere; `project: null` on a `PUT` makes it global again.
- **Select** in the transcript (a button at the top right of the messages): pauses the transcript (new messages
  are not added and it stops following the end, which would move or drop your selection) and shows the same bar:
  touch and hold to select, **All**, **Copy**, **Done**. Done resumes and catches up on what came meanwhile.
- **Top** / **Latest** (floating on the screen): once you scroll down from the first line, **Top** appears at the
  top right and jumps back to it; once you scroll up from the newest output, **Latest** appears at the bottom right
  and jumps there (and follows new output again). The screen shows the last 120 lines; older ones are in the Transcript.
- **Clear** (pane toolbar, after a confirmation): clears the screen like `clear` and erases the pane's
  scrollback, so the dashboard shows a clean screen. It sends Ctrl-L, then drops the tmux scrollback
  (for a terminal inside nvim, the terminal buffer's scrollback). Only for a pane with an agent or at a
  shell prompt; any other pane is refused (`POST /api/panes/:id/clear`, 403). The text is gone from the
  desktop tmux pane too.
- **Search** (pane toolbar): opens a find bar over the screen. Typing marks every match (ignoring case,
  matching plain text, not a pattern; a match can cross a colour change), the count shows `n/total`, and
  the arrows or Enter / Shift+Enter step through them, scrolling the current one into view. It starts at
  the last match, where the latest output is. While searching the screen stops following new output
  (matches are re-found on every refresh, so the count can change). It searches the lines the screen
  shows (the last 120); for older text use the Transcript.
- **Terminal keys** (`POST /api/panes/:id/termkey {key}` or `{text}`, write token): *term* beside *omp*, *claude* and *agy* on
  *Open a project* opens a plain shell in the project and goes straight to its Terminal view. That view has a *Keys* button
  (on by default) for two rows a phone keyboard lacks: Esc, Enter, arrows, Tab, ^C, y, n, Ctrl and Alt (armed for the next key), brackets,
  Backspace and *⋯* (the same quick keys as an agent pane), then ^D ^Z ^L ^R ^A ^E ^U ^W, `~ | / \ - _ $ & * < > { }`, and F1 to F12.
  The server accepts only those: tmux key names, Ctrl or Alt with a letter, F1 to F12, and one of those symbols typed as it is;
  anything else is refused. Tapping a key does not take focus from the terminal, so the phone keyboard should stay open
  [INFERENCE: checked in a desktop browser, not on a phone]. The keys go to the pane through tmux, so they work for any
  pane the Terminal view opens.
- **Run a command in a shell pane** (`POST /api/panes/:id/termkey {line}`, write token): a pane at a plain shell prompt
  (bash, zsh, fish...) shows the same two key rows and a *Run a command* box above the *omp / agy / claude* buttons, so
  `git pull` and its output are on one page. Send clears what was half-typed, types the line and presses Enter. The line is
  one line of printable text (4000 characters at most, no control characters or newline); the server refuses it with 409 unless the
  pane's foreground program is a shell, so it never types into an editor or a running program. *Keys* hides the rows.
  Commands you ran from this phone are kept (the last few, on this device only, apart from your agent messages) as chips above the box: a tap puts one in
  the box to edit or run again, *×* forgets them all. They are stored in the browser's local storage as typed, so a command with a secret in it is kept too.
- **Jump to the top or bottom of the Terminal view** (`GET /api/panes/:id/scroll` answers `{scrolled, canTop}`,
  `POST /api/panes/:id/top` and `/bottom`): swiping up in the ttyd terminal puts tmux in its scrollback
  (copy mode). While the pane is scrolled a *Bottom* button appears in the header and
  leaves copy mode, back at the live end; while there is history above what is shown a *Top* button appears
  and scrolls to the first line of it. Both buttons sit in the header: floated over the terminal, *Top* covered the
  right end of the first row (the tmux status line). The pane screen has *Top* and *Latest* for the same.
  An agent running inside an nvim `:terminal` has no tmux history (nvim is on the alternate screen), so the same
  two buttons drive nvim's own terminal window instead: *Top* leaves terminal mode and puts the window on the first
  line of the buffer (its scrollback, `scrollback` lines), *Bottom* returns to the last line and terminal mode, so
  keys typed in the Terminal view reach the agent again. Another program on the alternate screen (a plain nvim
  buffer, less) has no Top; scroll inside the program.
- **Attach a picture** (`POST /api/panes/:id/image`, raw body, write token): the composer has a paperclip
  that picks pictures from the phone's library or camera. Each is scaled to at most 2048 px on its long
  side (JPEG; HEIC from an iPhone is converted), uploaded, and shown as a thumbnail you can tap to
  remove. On Send the message starts with `@<path>` for each picture, then your words; omp reads it
  as a file mention (verified: it described the picture). Claude Code and agy are [INFERENCE]: they
  are given the same `@path`, and a path they can open either way, but I did not try them. The server
  checks the bytes (PNG, JPEG, GIF or WebP only, 15 MB at most), only accepts it for a pane that runs
  an agent, and saves it as `~/.cache/em-pi/uploads/<time>-<random>.<ext>` (`MOBILE_UPLOAD_DIR` to move
  it; mode 0600 in a 0700 directory), deleting files older than a week on the next upload. An agent
  that asks before reading outside its project (Claude Code without full permissions) will ask: answer
  with the quick keys. If the paperclip opens no picker (no window blur, page hide, cancel or change within
  1.5 s) the box says so and offers *Reload the app*, since the browser may be holding the old picker open.
- **Session menu** (`POST /api/panes/:id/new|resume|restart|close`, write token): a pane with an agent
  gets a Session menu, each action asking first. *New session* and *Resume last* stop the agent and
  start it again in the same pane and directory: resume adds `--continue` (omp, claude and agy all
  take it). Neither replays the old session pick or opening prompt; they keep only the behaviour
  flags (`--dangerously-skip-permissions`, `--approval-mode`, `--permission-mode`, `--mode`,
  `--model`, `--effort`, `--thinking`, `--profile`, `--session-dir`), so permissions are never
  widened, and other flags such as `--add-dir` are dropped. *Restart* and *Close* are as follows.
  Restart/Close detail: The agent is found from the pane (the foreground job on its tty, or
  the omp inside an nvim terminal), never from the request, and its whole process group gets SIGTERM,
  then SIGKILL after 3 s. Close leaves the pane at its shell. Restart waits for the prompt and types
  the command line the agent was started with (flags kept, from `/proc/<pid>/cmdline`, run from its
  directory); in nvim it types into the terminal when a shell is still there, else opens a new
  toggleterm float. It does not resume the conversation. An agent that is the pane's own process cannot
  be restarted (closing it closes the pane), but can be closed.
- **Pane link.** `/api/panes/:id/session` now also resolves agy panes: finds the `agy`
  process under the pane via `/proc`, reads its cwd, and matches it against the conversation
  workspace list. No live agy process is required for the pure `agySessForCwd` mapping.
- **Security.** Same token gate as omp. agy ids are UUID-validated and must exist in the DB
  or as a `brain/<id>` directory before any file is opened. The transcript layout is observed,
  not a documented agy contract; unknown lines are skipped silently.

## Pairing a device by QR code

Instead of typing the access token on a phone, pair it: the QR code carries a one-time code, never the token, and
the phone gets a token of its own that you can revoke alone (a lost phone does not mean rotating the shared token).

- **Show the QR code** in the terminal with `bun run mobile:pair` (asks the running dashboard for a code), or in the
  dashboard: the phone icon in the top bar opens **Devices**, where **Show QR code** makes one for another phone.
- **Scan it** with the em-pi Android app (`android/`) or any camera app: the link is `<address>/pair?code=…`. The code
  works once and expires after 2 minutes (`POST /api/pair` makes one and needs a sign-in; `GET /pair?code=…` spends it
  and sets the device's cookie: `dash_token=dev_…`, HttpOnly, one year, `Secure` over https).
- **The address in the QR** is `EM_PI_PUBLIC_URL`, else the first line of `~/.config/em-pi/public-url`, else the address
  the request came to (so a code made on the phone through the tunnel already says the tunnel's address; `bun run
  mobile:pair` talks to localhost, so it needs one of the first two).
- **Copy link in the Explorer** (*Actions* on an open file) copies the address a files host serves it at, for sharing. It
  appears only when the host is set: `EM_PI_FILES_URL`, else `~/.config/em-pi/files-url` (for example
  `https://files-nix.ninosh.us`), and only for a file under `EM_PI_FILES_ROOT` / `files-root` (default `~/Develop`), which is
  the folder that host serves (`GET /api/file-link?path=<absolute path>` returns `{url}`, `null` outside the root). The host
  keeps its own sign-in; the link carries no credentials.
- **Devices** (`GET /api/devices`, `DELETE /api/devices/:id`): the list shows each device's name (the phone's model
  when the Android app pairs), when it paired and was last seen. **Revoke** signs it out at its next request; with
  more than one other device, **Revoke the other N** signs them all out in one confirmed tap (`DELETE /api/devices`
  keeps the device asking; the shared token has none, so it clears the list). Only a
  hash of each token is kept, in `~/.config/em-pi/devices.json` (mode 600). The shared token keeps working.
- A paired device may itself show a QR code for the next one.

## Opening a project in a new tmux window

**+ Project** on the Panes view lists the folders under `~/Develop` (`EM_PI_PROJECTS_DIR` changes it; hidden folders
and files are left out), putting up to 6 recently opened ones first (marked `recent`, kept on the phone). Type to search: every word must be in the name, any case. Each row says whether it is a git
repo and how many panes already work in it. Tapping a row opens it in place (one at a time) to its git state (branch, changes, ahead/behind, last commit), the panes working in the folder and its five latest sessions, each a link, read through `GET /api/projects/detail?name=` (write token, since it names sessions); *Open a shell here* in that panel (`POST /api/projects/open {name}`, write token) starts a new
tmux window there, in the session you are looking at (the most recently active client, else the first session), left
unselected so nobody's screen jumps. The dashboard then opens that pane, which is a shell pane, so it offers
**omp**, **agy** and **claude**. A name must be one visible folder name: `..`, paths and hidden folders are refused. When the open fails, the tapped row says why under its buttons in plain words — tmux's refusal reads *The workstation's terminal would not open a window. Try again in a moment, or open the project at the computer.* — and keeps it until the next attempt; the list's own errors still show above the rows.

## Reading a project's Markdown files

In a pane's Git view, **Docs** lists the Markdown files (`*.md`, `*.markdown`) and the diagram pages [archify](https://github.com/dinhanhtu/archify) wrote (`*.html` carrying its `generator` meta tag; other html is not listed) git knows in that project, tracked or new and not ignored (at most 300, top folder first; past 8 a search box filters by words in any order with a match count and Escape to clear), and a tap shows one as a page: tables, headings, lists, links, code. Files are read only from that list, never through a path the browser names; a symbolic link, or a file that resolves outside the project, is refused; a file over 200 KB is cut and says so. A diagram page opens whole in a sandboxed iframe (scripts and downloads only, no same-origin, so the page cannot reach this app's token or API) with a *Full screen* button, and a Markdown link to it opens it; a page over 8 MB is refused rather than cut. *Copy* copies the text. (`GET /api/panes/:id/git/docs` and `/git/doc?path=`, read access like the diffs.) A document with four or more headings gets a *Contents* list that scrolls to each one, and `#anchor` links (GitHub-style names, repeats numbered `-1`, `-2`), also across files (`docs/api.md#token-auth`), scroll to their heading. A relative link to another listed Markdown file (`[guide](docs/guide.md#top)`, `../README.md`, `/CHANGES.md`) opens that file; links to anything else show as plain text, web links open in a new tab. The file left open is kept per project in this browser for half an hour, so *Docs* reopens it after a look at *Changes* or *History* or another screen; *‹ Files* closes it for good. Your scroll position inside *Changes*, *History*, the *Docs* file list and each open Markdown file is kept for the same half hour and restored once the file loads; tapping a *Contents* heading or following an `#anchor` link (within a file or across files) wins over the restored position. A file of 3000 characters or more has a *Find in this file* bar above it: every match is marked, the arrows or Enter and Shift+Enter step through them (wrapping), Escape clears.

## Terminal from a pane

The live **Terminal** view (ttyd) is opened from *Open a project* → *term* (it is no longer a button in a pane's row,
since the pane reads through *Screen* / *Transcript* and types through *Console*).

- **Terminal** (`POST /api/panes/:id/terminal`, then `/term/<n>/`): starts `ttyd` for that pane
  and opens it in the page, typeable. ttyd listens on a unix socket in a private (0700) directory, not on a TCP port; the dashboard
  proxies HTTP and the websocket, requires the same token as every write route and refuses a
  websocket whose `Origin` is another site, so it works through the tunnel. It runs `tmux new-session -t <session>` (a second client in the pane's session
  group, so the desktop client's current window does not move), selects the pane's window and
  pane, and drops that client when the page closes. tmux sizes a window to its smallest client:
  while the phone is attached, the desktop window shrinks to the phone's width, and returns on
  disconnect. ttyd stops after 10 idle minutes with no open socket; at most 4 run at once.
- **Risk.** A terminal is a full shell on this machine behind one token, through a public tunnel
  if you use Option B. Set `MOBILE_TERMINAL=off` to refuse the terminal routes; `TTYD_BIN` picks the ttyd binary.

## The dashboard UI (React)

Spec: `specs/004-mobile-ui-react/`. The page is a Vite + React + TypeScript app in
`mobile/web/`, built to `mobile/web/dist` and served as static files by
`mobile/server.ts` (API, token cookie, push and `/?pane=` notification links are
unchanged). Next.js was not used: nothing needs server rendering and the Bun
server already owns auth and the API.

```bash
bun run build:mobile   # or: just build-mobile  (the systemd unit builds before it starts)
bun run dev:mobile     # Vite dev server with /api proxied to 127.0.0.1:4790
```

- **Narrow screens.** On a 320 px phone the six top-bar buttons on Panes, Sessions, Tasks and Stats are 4 px wider than the screen, so the last one (the theme button) was cut off. At 340 px and under the gap between them is 4 px. At 430 px and under the title on those four screens is hidden from view, because six buttons leave it under about 95 px: it showed as *Pa…* on a 390 px phone and as a stray letter on a 320 px one. The bottom bar names the screen, and the heading stays for screen readers. Wider phones show the full title.
- **The computer's strip is closed by default.** Battery, CPU, RAM and disk are one line, *This computer battery 100% · CPU 12% · RAM 55% · disk 54.5 GB free*, amber or red for whatever is low (a battery that is charging never reads low); tap it for the four bars. Open, the bars pushed the first agent below the fold on a 390×700 phone (it now starts about 125 px higher). The choice is kept in this browser (`em-pi.system.open`).
- **A one-line quota bar sits under every screen.** `QuotaBar` (mounted in `main.tsx`, polling `/api/quota` like the Stats strip through `useQuota`) shows each provider's tightest 5h/7d window, amber or red when low, in the space below the bottom nav or the pane composer (the page is a column, so nothing is covered, and the bar owns the bottom safe-area inset). It scrolls sideways on a narrow phone, marks a quota cache older than 5 minutes with a faint *old*, and tapping it opens Stats, where the full meters and reset times stay (that strip starts open and remembers its choice in `em-pi.quota.open.stats`). The Panes list no longer carries its own folded quota strip.
- **The Autopilot card on Inbox is closed while autopilot is off.** Its three "On for…" buttons, the two checkboxes and the explanation filled a 390×664 phone above the first question or routine; closed it is one 76 px line, *Autopilot · off* with "Tap to turn it on for a while" (or how many entries its log holds), and the routines start about 315 px higher. While autopilot is on the card opens by itself, since its log and *Turn off* are what you came for. Tapping the line overrides that, and the phone keeps your last choice across reloads.
- **Tasks shows today's agent usage on one line.** The per-agent table (requests, cost, tokens) took about 220 px above the first task on a 390×664 phone and repeats what Stats shows. It is now *Agents today 958 requests · $32.04 · 135M tokens* with a chevron; a tap opens the per-agent table under it (its rows and an *Open Stats* button go to Stats, which keeps the full range picker). A `*` after the cost means an agent that ran has no cost figure (agy).
- **Sessions totals are one line.** The three tiles (sessions, cost, tokens) took about 110 px between the filters and the first session. They are now *198 sessions · $9858 (agy has no price) · 23.2B tokens incl. cached · latest 100 per agent*, 38 px, and the first session starts about 60 px higher on a 390×664 phone. It follows the agent chip, the search box and *Open now* as the tiles did; with only agy listed it reads *no price (agy has none)*.
- **The search-by-agent chips on Sessions appear when you search.** *Every agent / omp / agy / claude* sat under the search box all the time, next to a second row of agent chips that filter the list, and cost about 54 px before the first session (now 345 px instead of 399 px on a 390×664 phone). They show once you type, while results are on screen, and whenever a single agent is picked, so a scope is never applied unseen.
- **A long folder name on the project picker no longer runs under the agent buttons.** *casg-bengo-ai-app* printed over the *term* button on a 390 px phone, and at 320 px every name was cut to a few letters. A row now keeps the name and the four buttons on one line while the name fits; when it does not, the buttons drop under it and the whole name shows (23 of 76 folders at 390 px; every row at 320 px, where a row is about 123 px tall instead of 71).

**Inbox remembers what you left open.** A routine card's *Plan*, *Steps*, *History* and *Options*, and the Autopilot card, keep their open or closed state per phone and per routine, so reading the same run again does not mean tapping every section back open; a *History* left open fetches its runs at once instead of waiting for a toggle. The plan view (*List*, *Flow*, *Time*) is remembered per routine too, so one routine can be watched as a timeline while another is read as a list. Inside *History*, each run remembers as well: the runs you left open and their *Flow* and *Time* stay as you left them per run, so reading an older run again does not mean tapping it back open; a run this phone never touched still opens when it is the newest. A run's *Show output* is kept the same way: an output you left open is fetched at once when you come back instead of waiting for the tap again, *Hide output* puts it away, and a run whose output file the server has since dropped says so and stops asking.

**A run on a break says when it continues.** A routine run whose steps stop between its schedule windows (the build finished 06:13, the window ends 06:00) used to read as a plain idle note, or as later steps *"not reached"* with no reason. The card and each *History* run row now say *On a break, outside its time windows: it continues today 21:00*, computed from the routine's days and windows exactly as `em` reads them (`openNow`/`nextOpen`/`breakNote` in `routineLogic.ts`); past the windows, blocked on a command, or awaiting a retry, the older notes still stand.

**Inbox spacing.** The *Routines* label under the project chips gets a 10 px gap above it (`.actions + .section-label`); it used to touch the chips.

**Tokens include cached ones.** The note under the Stats totals table now always says so (`totalsNote`): omp showed 4.8B tokens next to 24.9K requests, with nothing to say why. The cost footnote (*\* leaves out agents with no cost figure*) follows it only when a figure is missing.

**No answer from the dashboard.** A request that gets no reply (no signal, a restart in progress) used to show the browser's own text, *Failed to fetch* (*Load failed* on iPhone). It now says *The dashboard can't be reached. Check the connection and try again.* (`send` in `send.ts`, used by every call in `api.ts`). A view that is already showing data still keeps the first missed refresh off the screen.

**A pane that closed.** When the pane you have open ends (its agent exits, or tmux restarts), the view now says *This pane has closed: its agent or terminal ended, or tmux restarted.* with a *Back to panes* button, instead of a red banner above buttons and a message box that can only fail (`paneGone` in `logic.ts`, matched on the server's *Pane no longer exists.*). A pane that merely could not be reached keeps the normal view. The view also stops polling the pane then, so a page left open on a closed pane no longer fills the failed-request list with 404s.

**An address the server never accepts.** A pane link whose id is not one the dashboard uses (an older link, or a shared one whose `%` encoding was flattened) answered *Bad pane id.* every 1.5 s forever — 39 of them in a minute, on a pane that stayed blank for 96 s. Like a closed pane, that address can never answer, so the view now stops polling and says *This link's pane address is not one this dashboard uses, so no pane can answer it. Pick the pane from the list.* with the same *Back to panes* button (`badPaneId` in `logic.ts`, matched on the server's *Bad pane id.*). A reply that could be transient (a restart, a 500) keeps polling, as before. A flattened link carrying a raw invalid escape (`#/pane/%99`) used to throw out of the route's `decodeURIComponent` into a 500, which looked transient and polled forever; `decodePaneId` (`agents.ts`) now reads such an address as a bad id, and `parseHash` keeps an undecodable segment raw instead of throwing on first render, so these links land on the same notice.

**A transcript whose session is gone.** A pane's live transcript reads its session every 4 s; when the session file itself disappears (cleaned up, deleted), those reads answered 404 forever — 59 of them in one day — while the messages on screen silently froze. A 404 now ends the asking (`sessionGone` in `logic.ts`, matched on the response status the api layer attaches to a refused read), and the transcript says *This session is no longer there — these are its last messages.* under what it still shows. A blip (no signal, a restart) keeps polling, and a pane whose agent starts a new session is followed there as before.

**The Images strip stops asking too.** The pane view reads that same gone session file for the strip of received images, every 15 s, and those reads answered 404 forever while the pictures on screen silently went stale — JL's transcript fix did not reach this second reader. `usePoll` now takes a *gone* test (the strip passes `sessionGone`): a read that answers it ends the loop instead of re-arming, the strip keeps the pictures it fetched and says *This session is no longer there — these are its last pictures.* A blip keeps polling, a refresh gives one more try, and a pane whose agent starts a new session is followed there as before.

**Reading a long transcript back.** A session's transcript shows its last 40 messages, and reaching further back cost one
tap of *Load earlier* per page: the tap log has a reader who wanted ten pages, tapping ten times (about 40 s of reading
between taps). Scrolling to the top of what is loaded now pulls the next older page by itself (`olderOnTop` in
`mobile/web/src/logic.ts`, used by `TranscriptBody`'s `onScroll`), and the view stays on the message you were reading as
the older page lands above it — a back-read is one continuous scroll. It keeps its hands off while a page is still
loading, while text is selected, on a session whose file is gone, and when the loaded text fits the screen without
scrolling (there the top is the bottom too, so it would page forever). *Load earlier* stays for a reader at the newest
end who wants a page up without leaving the bottom.

**Lists keep the place you left them at.** Opening a pane, a session or an alert unmounts the list it came from, and
coming back started it at the top: the usage log's walk (open a pane, read it, go back, take the next one) paid that
on every step. Each list now holds the place it was left at (`scrollMemory.ts`, `useScrollPlace` in `hooks.ts`), so
going back lands where you were — and the places are kept in the browser for half an hour, so a phone that killed
the app between two panes comes back to the same place, while a morning's first start opens at the top again.
Restoring a place counts as still using it: a visit that ends without a single scroll hands the next one the same
place. Rows that have not all arrived yet are chased for up to 1.5 s, since a short list cannot hold the place — a
list that stayed shorter than the place is left at its bottom when the wait runs out; a wheel or touch during that
chase is yours, not the app's, and stops it. A place past the end of a list that has
since shrunk (a pane closed while you read it) lands at its bottom instead (`landing`). Panes, Sessions, Tasks and
Stats share the one scroll box in `App.tsx`; Inbox, Projects, Alerts and Pinned use the same hook on their own box.

**A transcript reopens where you left reading.** Lists hold a scroll position; a transcript's place is a *message*,
since a back-read changes the height above it and a pixel count lands on the wrong text. Each transcript remembers the
message at the top of the view and how far below the top its first line sat (`spotOf`/`rememberSpot` in
`scrollMemory.ts`, kept beside the list places for the same half hour). Coming back, the view holds at the newest
message while the transcript pages itself upwards — up to 12 older pages — until that message shows, then puts it
exactly where it was; a message gone with a rewritten session, or further back than the chase goes, starts at the
newest or at the oldest page reached instead. Reaching the bottom (or *Latest*, or a search jump) forgets the spot, so
the next visit opens at the newest again. Tool-group rows count: a message inside a collapsed group lands on its
group (`data-mid` on every bubble root in `Bubbles.tsx`).

**A fresh opening lands on the tab you left it at.** The app always opened at Panes, so a phone that lives in Tasks or
Stats paid a tap on every reopening. The tab you last stood on is kept for a week (`tabMemory.ts`, its own localStorage
line beside the reading places and the panel pages). Deep views — a pane, a session, the Pi, the PC — are detours, not
tabs, so they never become the landing spot. A hash that is already there (a reload, a bookmark, a notification tap)
keeps its own page, a link like `/?view=stats` wins over the kept tab, and a kept tab that is not one of the four (old
storage, a hand-edited line) opens Panes as if nothing was kept (`adoptDeepLink` in `router.ts`; `rememberTab` in
`App.tsx`).

**Back from a panel returns to the tab you came from.** The *PC*, *Inbox*, *Alerts*, *Pinned*, *Devices* and *Projects* headers all sent Back to Panes, so once the app opens where you last stood, a phone living on Tasks or Stats lost that tab on every detour — open the Pi from Tasks, press Back, and you stand at the pane list. Back now returns to the kept tab, reading the same line a fresh opening lands from (`backTabHash` in `tabMemory.ts`), and with nothing kept it is Panes as before. A pane's own view still lands on the pane list, closed-pane notice included: the triage walk it serves (open a pane, go back, take the next one, or come from a *Needs you* bar on any tab) belongs to that list, not to whichever tab was last in view.

**The PC panel waits instead of showing its error.** *This PC* embeds the pcnode sidecar through the `/pcnode/` proxy. While the sidecar is down the proxy answers a JSON 502, and the frame used to render that text as the panel with nothing recovering on its own. The view now asks with a small fetch first: a down panel shows *The PC sidecar is not running. Start pcnode and try again.* (the proxy's own words, or *The dashboard can't be reached…* when the dashboard itself is what failed) with a *Retry* button, and re-asks every 4 s while the page is open, so the panel appears by itself once pcnode starts. The frame is only mounted when the panel answers with a page. While the frame is open the same 4 s keeps a heartbeat on the sidecar's cheap `/health` route: a refused ask is confirmed with the page check, so a blip leaves the frame alone, but a sidecar that dies mid-visit is replaced by the same notice — and returns by itself once pcnode answers again. An older sidecar without `/health` keeps the full page check as its heartbeat. (`pcPanelNote` and `panelHealthAnswer` in `logic.ts`.)

**This PC has a way in again.** Opening the bottom PC strip shows the bars above it instead of leaving the page, which left the web app with no link to *This PC*. The More menu in the top bar now lists *This PC* (first after Gemini notes in the Android app) and the opened strip ends with an *Open This PC* button.

**A Reload tap says it is reloading.** The same silence the *Retry* fix covered sat one button over: the header's *Reload* remounts the panel's frame, but a tap changed nothing the button said, so against a Pi that was flapping the tap log caught bursts of three taps within two seconds — each one blanking the frame again, none of them visibly doing anything. A tap now turns *Reload* into *Reloading…* and takes no further taps until the new frame reports its page (or eight seconds pass without one, so a hung frame cannot stick the button); both panels do this, and the auto-re-read's own reloads clear the mark the same way (`panelReloadHint` in `logic.ts`).

**A down panel shows its retrying.** The panel re-asks its page every few seconds while the down notice stands, but nothing said so: the tap log caught 27 *Retry* taps in one evening, a burst of six within four seconds against a notice that was already checking. A tap now turns the button into *Checking…* until the ask answers (and takes no further taps while it runs), the line under it counts down the panel's next ask of its own — *Re-checking in 4s — it comes back by itself.* — and returning to the page re-asks at once instead of waiting out the interval (`panelRetryHint` in `logic.ts`).

**Answer buttons say when they are sending.** Tapping *OK*, *Approve* or *Deny* on an Inbox question now turns that button into *Sending…* (the others stay disabled) until the answer lands. The dashboard's own tap log had 17 *OK* rage taps (three on one control within a second): a button that only greys out reads as a tap that did nothing (`answerLabel` in `gateLogic.ts`).

**OK all.** When two or more open Inbox questions only offer *OK*, a button above them says *OK all N* and answers them one after another. It stops at the first one the server refuses and shows why, so the rest stay on the list for you to read (`AckAll`, `ackGates` and `answerEach`). A question with other options never counts.

**From your PC.** While the server runs it listens on the desktop's session bus (`busctl --user monitor`, `os-notice-listener.ts`) and keeps every desktop notification (Teams, mail, whatever the notification daemon shows) for 14 days or 300, in `~/.config/em-pi/os-notices.json`. The Inbox lists them under *From your PC*: tick some (or *Select all*), *Mark N read*, and the read ones fold into *Read · N* with *Clear read*. Unread ones count in the Inbox button's number. `GET /api/os-notices`, `POST /api/os-notices/read` `{ids, read?}`, `POST /api/os-notices/clear` (write token). Notifications that arrive while the server is down are not recorded.

- **Panes**: agent panes sorted *needs you*, *idle* (finished, waiting for your next prompt), *working* (most recent first),
  each with its last omp prompt. Status is a heuristic: output changing in the
  last 4 s is *working*; quiet output whose last lines ask a question (`y/n`,
  "Do you want to proceed", permission wording) is *needs you*. An open omp `ask`
  form always reads *needs you*: the form is not in the captured screen, so the server
  looks for an `ask` in the session log that has no result yet. The bottom-bar
  badge counts panes that need you. Toggle **All panes** to include shells (kept on the phone).
- **Composer predictions**: omp's ghost-text guess at your next message is part of a
  plain-text screen capture, so the pane list preview, the busy check and the question
  check ignore the composer (the lines between the last two rules). The pane view still
  shows the screen as it is.
- **Pane totals**: each agent pane shows its session's total cost and tokens under the
  title (omp from `stats.db`, Claude Code from its `cost-state`, agy tokens only). A direct
  Claude Code or agy pane is matched to the newest session in its working directory.
  Opening the list also tops up omp's stats in the background, at most once a minute.
- **Pane images**: the pane view's live screen is plain text, so a pasted screenshot only reads
  `[Image #1]` there. Under the screen, a collapsed "Recent images" strip shows the newest images
  (up to 8) from the pane's session, found through the same pane-to-session match as the Transcript
  button; tap one to open it full size. Only images already sent show: an unsent draft does not.
- **Pane view**: ANSI-coloured screen (nested nvim omp panes are plain text) that
  does not jump while you read; a **Latest** button returns to the bottom. Quick
  keys (two rows: Esc, Tab, Ctrl, Alt, [, ], Enter, Backspace ⌫ / left, up, down, right, ^C, y, n, ⋯), where ⋯ shows a third row: Shift+Tab, Home, End, Del, PgUp, PgDn (the choice is remembered) and the composer are pinned above the
  home indicator. **Ctrl** and **Alt** light up when tapped and apply to the next key, then clear: tap Ctrl then `y`
  for Ctrl-Y, Alt then an arrow for Alt-arrow, or arm one and type a single letter in the message box (Ctrl then `r` sends
  Ctrl-R and leaves the box alone). Keys they do not fit (Ctrl on Tab) go as they are.
- **Images**: screenshots pasted into omp (and images omp's tools return, such as a `read` of a
  PNG) show as previews in the transcript; tap one to open it full size. They are served from
  omp's blob store (`OMP_BLOBS_DIR`, default `~/.omp/agent/blobs`) by `GET /api/blobs/<sha256>`,
  which needs the token and refuses anything whose bytes are not PNG, JPEG, GIF or WebP.
  Claude Code images (base64 inside the session file) preview the same way, decoded on demand by
  `GET /api/sessions/<id>/images/<uuid>/<n>` with the same image check. agy previews cover images
  you uploaded to the conversation and screenshots its `view_file` opened, served by
  `GET /api/sessions/<id>/media?path=`. That route only serves files under the conversation's own
  `brain/<id>` folder and `~/Pictures` (add folders with `MOBILE_IMAGE_DIRS`, comma separated), after
  resolving symlinks, and only if the bytes are an image.
  agy also copies images it views and browser screenshots into `brain/<id>/.tempmediaStorage`
  without naming them in the log, so a copy is matched to the step that produced it by time
  (within a second; the viewed-file step, else a tool result, else the call). A copy of an image
  the transcript already previews from its original path is not shown twice.
  agy also truncates `transcript.jsonl` to its last few dozen steps. The steps it dropped are decoded
  from the conversation database (protobuf; the field numbers were read off real steps, so treat the
  text as best effort) and paged in ahead of the log by a cursor above any file offset: what you and
  the model said, each tool call, its result (command output, file contents, a listing), and the
  images a step viewed or captured. A viewed file shows the original if it can be served, else agy's
  copy; each image appears once. Injected context and system messages stay hidden, as in the log.
- **Tasks**: the page opens with today's per-agent totals; tap a row to open Stats.
- **Session view**: a "Session total" bar under the title shows that session's cost and
  tokens (same sources as the list; agy tokens only).
  An agy conversation that spawned sub-agents splits it ("own 4.1M + sub-agents 54.8M") and lists
  them under the bar with their tokens; `GET /api/sessions/:id` returns `children` and
  `totals.own` / `totals.subagents` for it.
- **Sessions**: omp, agy and Claude Code together, the latest 100 per agent with a *Load more
  sessions* button (100 more each tap, up to 1000 per agent). An older session that has sub-agents is always listed, past that cut too; filter by agent, search by title, project
  or path. Transcripts collapse runs of tool calls, render code fences, inline
  code and bold, and page back automatically until they reach real messages.
  The "N sub-agents" fold under a session (every agent) lists the last 3 days, newest first at every
  level; a *Show N older* button reveals the rest. An older sub-agent stays when one below it is recent.
  Under each sub-agent's title: the model it ran on, its input and output tokens (counting what it
  spawned) and its cost. omp's is exact (`stats.db`). The others are estimates, shown with a `~`:
  - *Claude Code* records a cost only for the session, so each sub-agent gets its share by token weight
    (output ×5, cache reads ×0.1, cache writes ×1.25, as in Stats), counting what it spawned. This assumes
    the session's `cost-state` covers its sub-agents ([INFERENCE]); shares never add up to more than it.
  - *agy* records no price, so its tokens are priced at the rate omp paid for the same model
    (`stats.db`; "Gemini 3.1 Pro (High)" matches omp's `gemini-3.1-pro`). A request with no recorded model is
    priced as its conversation's usual one. A model omp never ran, or ran free, has no rate; a cost that left
    such requests out shows a trailing `+`, and one with none priced shows no cost.
  Sessions themselves keep the cost they recorded. `GET /api/sessions` rows carry `input`, `output`,
  `model`, and for sub-agents `costEst` / `costPartial`.
- **Quota, battery, CPU, RAM, disk** (top of Panes and Stats). `GET /api/quota` reads the tmux
  status bar's cache (`~/.cache/tmux-ai-quota.json`, override `MOBILE_QUOTA_CACHE`):
  5h and 7d remaining for Claude, agy, agy 3p and omp. Each meter shows when it resets ("resets in 2d 17h"). The bar's script refreshes
  that cache only while a tmux client is attached, so when a request finds it over 90 s old
  the server runs the same script itself (the `ai-quota-status.py` call found in tmux's
  options, or the command in `MOBILE_QUOTA_REFRESH`), waits up to 10 s, and reads the cache
  again; one run at a time, one try a minute. The script keeps the provider credentials;
  the server calls no provider API. A stale note shows when the cache is over 5 minutes old. `GET /api/system` reports battery (sysfs, override
  `MOBILE_POWER_DIR`; minutes left only while discharging), CPU use (two `/proc/stat` reads 250 ms apart, so a reading is about a quarter second
  of load, plus the 1-minute load average), RAM in use (`/proc/meminfo`, override
  `MOBILE_MEMINFO`; total minus `MemAvailable`, so droppable cache is not counted; swap shown once
  it passes 256 MB) and free space on `/`.
- **Session cost**: omp and Claude Code rows show what the session cost. omp's figure is the
  sum of its messages in `stats.db`, sub-agents included (an estimate, like the Stats tab);
  Claude Code's is the session's last recorded `cost-state`. Sessions with none show nothing.
  Every row also shows the session's total tokens (input, output and cached; omp, agy and Claude Code
  include sub-agents). agy records no price, so tokens are all its rows show.
- **Claude Code**: sessions from `~/.claude/projects/<cwd>/<uuid>.jsonl` (override `CLAUDE_DIR`)
  appear in Sessions with a `claude` filter, and a direct Claude pane links to the newest
  session in its directory. Transcripts show your prompts, replies, tool calls and results;
  thinking and injected reminders are left out. The session list returns up to `limit`
  sessions per agent.
  - *Sub-agents*: transcripts in `<uuid>/subagents/agent-<id>.jsonl` (with a `.meta.json`
    naming the agent type and task) fold under their session as "N sub-agents", like agy's.
    Each opens at `#/session/<uuid>--<id>` with its own transcript and a link to its parent;
    the parent's page splits "own X + sub-agents Y" tokens. Claude Code files nested sub-agents
    flat, so the nesting is recovered by joining each one's `toolUseId` (from its `.meta.json`) to the
    transcript that made that tool call; one no sub-agent claims sits under the session. Each row
    counts the tokens of what it spawned, and is indented under its spawner. Cost is the parent's
    recorded `cost-state` (which already covers its sub-agents; [INFERENCE]), so children show tokens only.
    Built from the documented file layout and fixtures: no local session has sub-agents to check against.
- **Stats**: the page opens with a per-agent totals table (requests, cost, tokens for the chosen
  range; `GET /api/stats/summary?range=`) with an **All** row adding the agents together (cost marked `*`
  when an agent, agy, has no cost figure to add). Tap a row to open that agent's details below; the chosen range and agent stay remembered on the phone. Tap a routine in the Routines table to jump straight to its filtered sessions (which clear any previous agent or *Open now* pick, stay remembered on Sessions, and can be reset together with **Clear filters**).
  agy shows `n/a` for cost. `GET /api/stats?range=today|7d|30d|all&source=omp|agy|claude`
  returns one agent's full report. The *By model* and *By project* rows show requests, the token total and the output
  tokens (`requests · tokens · output`); for agy, whose headline is tokens already, requests and output. Beside each row's
  figure a muted percentage says its share of the range's total (*<1%* for a sliver). Tap a bar of the over-time chart to
  see its bucket, figure and request count in the caption instead of the peak; tap it again to clear. With no bar picked the
  caption names the peak and its bucket (*peak $12.30 on Dec 20*).
  - *omp* reads `~/.omp/stats.db` (override `OMP_STATS_DB`, read on each request) read-only, after a throttled
    (1/min) incremental `omp stats --summary`. Costs are omp's API-equivalent estimates.
  - *agy* decodes per-request usage from the protobuf in each
    `~/.gemini/antigravity-cli/conversations/<id>.db` (step metadata for tokens and time,
    `gen_metadata` for the model). agy is quota-based, so it shows tokens, not cost.
    The protobuf schema is not published: field meanings were inferred from real data
    (output = response + thinking tokens on every sampled row), so treat counts as
    approximate. Requests with no matching model row show as "unknown".
  - *claude* counts each assistant message id once from the session logs. Claude Code
    records output tokens before a reply finishes, so output is under-reported (about 4x on
    the one session checked against its own `cost-state`); cache and input counts match
    closely. Only sessions still on disk count. Cost is the session's last `cost-state`
    total spread over its requests by weight (output 5x, cache read 0.1x, cache write 1.25x),
    so ranges and charts can split it by time; it sums to within 1% of what Claude Code
    recorded (a session with only synthetic error messages keeps its cost unattributed).
- **Theme** follows the phone; the sun button cycles auto, light, dark. The look follows the Mesbah Lab "Geneva" template, tuned for night: near-black (`#111`) with slightly softer than white text, charcoal cards, pill buttons, a single soft green accent (`#99ff82`, dark text on it) and Mona Sans throughout. The font is served from `web/public/fonts`, so nothing loads from a third party. Light mode is a neutral warm grey with the same green. The Android shell's launch colour (`android/.../colors.xml`, `#111418`) is close enough to the new background not to flash.
- Tests: `bun test mobile/tests` (status heuristic, ANSI parser, sorting, filtering,
  transcript grouping). The bundle is about 75 KB gzipped.

## The steward (pane view)

An agent pane shows a steward band above the transcript: status, model, context fill and git on one line, and a
report in plain words. Tap the speaker to hear it; tap the band to ask a typed or spoken question, write a fresh
report, or choose the model, a standing "what to cover" line, speaking a run's end and an automatic report.
It only reports: the model runs with no tools and nothing is typed into the pane.

- `POST /api/panes/:id/steward` `{ask?, focus?, model?}` starts a job (needs the write token) and returns `{id}`.
- `GET /api/steward/:id` returns `{state: working|done|failed, text?, error?, model}`; a job is kept 15 minutes.
- Runs headless `omp -p --no-tools` (`EM_ROUTINE_OMP_BIN` overrides the binary), the way routine drafts do.
- The report is always in English whatever language the ask or transcript is in, because the spoken voice is an English one; weak models
  turn garbage when made to answer in Vietnamese, so translation stays a separate step (`/api/translate`, see *Vietnamese replies*).
- `POST /api/steward` `{ask?, focus?, model?}` is the same for all agent panes at once (the desk above the pane list: who
  needs you, what is worth a look, and "which first?"); the job is polled on the same `GET /api/steward/:id`. A question that names
  a pane or project adds its transcript; the poll may carry `sends: [{paneId, name, text}]`, messages the steward proposes for panes
  the question named, which the phone types in only on a tap (`POST /api/panes/:id/reply`), and `opens: [name]`, the projects it
  named that have no agent open, each offered as an *Open* card that calls `POST /api/projects/open` `{name, agent: "omp"}` on a tap.
- `GET /api/tell` returns `{direct}`, the "Send commands without asking" switch (off by default, kept in `tell.json`); `POST /api/tell`
  `{direct}` sets it. `POST /api/tell` `{text, from?, send?}` reads "tell raspberry to run the tests" without a model: `{kind:
  none|self|ambiguous|match|start}`; `start` is a project folder named in full with no agent in it: with `send` or the switch on, omp is
  started there and the message typed once it is ready (`{paneId, sent, reason?}`, up to 30 s), else only proposed; a match names `paneId`, `name` and the message `text`, and `sent` says whether it was typed into
  that pane, which happens when `send` is true or the switch is on (the `/reply` guards apply). `from` is the pane the words were
  typed in, so a command naming it is `self`. Used by the desk, a pane's message box, `extensions/em-tell.ts` and `scripts/em-tell.ts`.
- `GET`/`POST /api/steward-notify` `{on, model, focus}` switches finish and question notifications to the steward's words (kept in
  `steward-notify.json`; approvals are not delayed, and the plain push goes out if the model fails or takes over 9 s). With *Read needs-you alerts aloud* on, the page reads each needs-you `finish-*` event from `GET /api/events` with the browser's `speechSynthesis`.
- Voice is the browser's speech synthesis and recognition; the mic is hidden where recognition is missing.

## The Monitor (whole-day view)

The gauge button in the header opens one screen for the day: counts, the issues to settle, each project's panes and em board,
the host's resources, today's tokens and quota, and the plan for the next work day (see `docs/input/monitor.md`).

- `GET /api/monitor` returns `{panes, projects, issues, openTasks, failedBoards}`; the boards are read by the `em` CLI and cached for a minute.
- `GET /api/monitor/plan` returns `{settings, plan, status}`; `POST /api/monitor/plan` starts a plan now (write token; poll the GET).
- `POST /api/monitor/settings` `{enabled, time, tz, notify, model}` sets the daily time (kept with the plan in `monitor.json`).
- At the set time a headless `omp -p --no-tools` writes the plan once a day and a `digest` push opens `/?view=monitor`.

## Routine questions (Inbox)

When `em routine` runs a recurring day flow and reaches a step that needs a human decision, it
writes a *gate* file. The dashboard reads those files and surfaces them in the **Inbox** tab
(`#/inbox`), sends a push notification when a new one appears, and lets you pick an answer.
Submitting an answer rewrites the gate file atomically and spawns `em routine tick <routine>`
in the background so the flow continues.

**Gate file location:** `$EM_ROUTINES_STATE/gates/` (default
`${XDG_STATE_HOME:-~/.local/state}/em/routines/gates`). Full file format and field semantics
live in `docs/routines.md` in the `em` repo.

**Environment variables:**
- `EM_ROUTINES_STATE` — overrides the routines state directory; gates are at `$EM_ROUTINES_STATE/gates/`.
- `EM_ROUTINE_TICK` — overrides the command run after answering a gate (space-separated; the
  routine name is appended). Default: `em routine tick`.

The dashboard polls the gates directory every 3 s. Push notifications use the `gate` kind
(toggle: **Routine questions and failures** in Notifications settings; on by default). A run that fails also pushes "Routine failed: <name>" with the step it stopped at, how many steps were already done, and why (checked every 30 s; failures already there when the dashboard starts are not announced; a retry that fails again alerts again); a run that put a question to you (an approve/deny gate) also pushes when it finishes, whoever started it, with the last two lines of what its last step printed (the commit hash and the CI result of a commit-and-push routine); a run you started by hand (*Run now*) also pushes "Routine finished: <name>" when it ends well, saying how long it took (not under 5 seconds) and how many steps ran and were skipped, and how many items each list step produced, or that nothing ran; when the run answered a question and its result names a CI outcome other than success or still running, the title reads "Routine finished, CI failed: <name>" (scheduled runs stay quiet; runs already finished at start are not announced); its *Retry* button runs the routine again (the server refuses when the latest run did not fail); tapping the body opens the Inbox. The Android app shows the failure without the button. The Inbox is the ✦ button in the
app header (next to the pin); the tab title and app icon badge count waiting agents plus these; a count appears on it for open questions for routines whose latest run failed (a retry or a new run clears it), for a run the card shows in red because nothing is running it, and for each routine file em refuses to load. Its screen-reader name says which.

**Text questions.** A gate with `input: "text"` (a routine's `ask: text`) shows a labelled box with its limits written under it ("at least 5 characters · 12 of 60") and *Send*; the answer is the trimmed text (counted in characters, `min` to `max`, default 2000), stored in the gate file and available to the routine as `{{ steps.<id>.text }}`. It gets no notification buttons.

**Answer from the notification.** A question with one choice among up to three options (Approve / Deny, OK, a short pick) puts those options on the notification as buttons; the tap posts the answer to the same endpoint as the Inbox and the notification is replaced by "Answered: Approve." or the server's reason. A multi-choice or longer question opens the Inbox.

**Routines list.** Under the questions, the Inbox lists each routine's latest run (failed, stuck and waiting runs first with a red or amber border, then live running ones, then finished runs, newest first in each group), read from
`$EM_ROUTINES_STATE/runs/<routine>/*.json`: "failed at scan · 12m ago" with the reason, "waiting for
you at pick", or "done". *Retry* (failed runs only) and *Run now* (not while a run is live or waiting; the first tap turns it into "Run it?" and a second within 4 s runs it, so a stray tap starts nothing)
start `em routine retry|run <routine>` in the background; set `EM_ROUTINE_BIN` to use another `em`.
The card shows the latest finished run's result as *Last result: …* under its status line; while a run is going, waiting or failed, the newest finished run's result shows as *Previous run's result: …* instead, so a looping routine always says what its last pass delivered. A result that quotes CI is green for *CI: success* and red for any other finished CI word (failure, cancelled), on the card and in *History*. When the project's `origin` is on GitHub, the commit a result starts with and its *(run N)* CI run are links to that commit and run (`remote` in `GET /api/routines/:name/git`); on a GitLab (a host named `gitlab.…`) only the commit links, to its `/-/commit/` page, since the run number is a GitHub one. An `origin` written with an ssh alias (`git@koufu:o/r.git`) is resolved through `ssh -G`, so an alias for github.com links too. Under each finished run in *History* is the end of what its last step printed (the last two lines, e.g. a commit hash and the CI result), so a looping routine's passes read as what each one delivered. Each card also shows the routine's description and schedule, and *Plan (n steps)* lists every step with its kind, what it runs (a command, a URL without its query, a question), its timeout, retries, and the steps inside an `each`. *History* on a card lists the routine's last 10 runs (newest first, loaded when opened); each opens to its steps, its failure and *Show output* (`GET /api/routines/:name/runs`). Under *Steps*, *Show output* loads what each step of that run printed (the last 4,000 characters of each; steps that printed nothing are left out). It is fetched on demand, not with the polled list, and needs the write token (`GET /api/routines/:name/output?key=`). *Edit* on a card opens the routine's YAML in a box (*Remove* asks first, then erases the file and its `.prev` copy for good, and is refused while the routine has a run in progress (`DELETE /api/routine-file?file=`)). *Schedule and time limits* above the text sets the days, time windows, *repeat every* and each step's time limit (a gate step's is the gate's own) as fields; every change is written into the YAML below, which stays the one source, and only the values you change are touched, so comments stay (the form library loads as its own chunk when the editor opens). A card for a routine whose file is gone shows *Clear history* (asks first; `DELETE /api/routines/:name/runs`, refused for a routine `em` lists, one that is running, or when `em` cannot list its routines). *Check* runs the same test without writing and shows `em`'s summary (`ok: nightly (3 steps)`) or its refusal (`POST /api/routine-file/check`); *Save* asks `em routine validate` to read the text first: a refusal shows its message and nothing changes; the old text is kept as `<name>.prev` beside the file; a routine's name cannot change). A routine file `em` could not load shows an *Edit* button under its red error, so a typo can be fixed from the phone. *New routine* copies one of `em`'s examples (task board loop, Jira triage) into your routines folder under a name you give and opens it. Only files `em` itself listed can be read or written (`GET/PUT /api/routine-file`, `POST /api/routines/new`, write token), and a file is at most 64 KB. A phone keyboard has no Tab: indent with spaces. A looping routine's card shows "pass 2 of 3 · until 19:00" (or "loop over: 3 passes done") and names the task it works ("running at work · task 3/7: Add filter"). *Steps (n)* on a card opens the run's steps one per line ("scan: done · 7 items", the failing step in red with its reason). *Stop run* (shown while a run is in progress; the first tap asks "Stop it?", a second within 4 s stops) ends the run: its running command is killed together with what it started, an open question is withdrawn, and the run shows as abandoned, not failed (no failure push), by running `em routine stop`. *Pause 1 day* / *Pause 1 week* hold a routine (no new scheduled runs; one in progress carries on) and *Resume* lifts it, running `em routine pause|resume`; a held routine shows "on hold until Dec 13, 15:21", any other one "next run today 14:30" / "tomorrow 09:00" / "Mon 09:00" (from `em routine list --json`; it follows days, windows, the repeat gap and a pause, and is blank while a run is in progress). Routines that have never run are listed too, with their schedule and *Run now*, and a routine file that fails to load is shown as a red line: the dashboard asks `em routine list --json` (cached for 30 s; an `em` without it or failing gives an empty list). It sees the routines `em` finds from the dashboard's folder and `~/.config/em/routines`. A run waiting for you counts its age from when the question was asked (`since` on the waiting step), not from when the run began, so *waiting for you at approve · 5m ago* is not the age of a pass that began hours earlier.

**A routine started here survives a restart.** *Run now*, *Retry* and a phone answer start `em routine …` in a systemd scope of its own (`detach.ts`) when the dashboard runs as a service, so redeploying the dashboard no longer kills the agent mid-step, and the agent's memory is no longer counted as the dashboard's. A routine step's omp (`EM_ROUTINE` set) sends no "omp finished" push of its own; the routine's push says when it is done.

**Waiting for a network or a device.** A routine can require a Wi-Fi network or a Bluetooth device (`schedule.require` in its file; see `docs/routines.md` in `em`). Until it is there the card says *waiting for wifi Office* (or *and bluetooth Headset*) under its schedule, and the scheduled run does not start; *Run now* ignores it. The server only passes on what `em routine list --json` reports as `waiting`.

**Sessions of a run.** *Show sessions* under a run's *Steps* (and under each run in *History*) lists the agent sessions its steps started, with the step, its status and the session's title (`GET /api/routines/:name/sessions?key=`, write token). *Open* reads the transcript; *Resume* continues it in a tmux pane like any session (two taps). A step has a session when its command is `omp --session-id {{ session }} -p …`; `em` gives each command step its id. An unattended `omp` has nobody to answer a confirmation, so a command dcg wants confirmed is refused; `extensions/guard-unattended.ts` notes it under `needs-you/<session>.json` in the routines state folder, and the row shows *Needs your OK: <command>*. cc-safety-net blocks leave no note.

**Is it running?** A card for a run marked running says what is behind it: *Working now on fix/implement · started 4m ago* (green) when the engine's lock is held by a live process and it has named the command it is running (`current` in the run file; `lock` pid checked in `/proc`), followed by *run started 12m ago, usually takes 25m* once the routine has three finished runs (the middle time of its last ten, `usualMs` in `GET /api/routines`; runs that put a question to you are left out, as their time is mostly your reply). A run that is moving but has gone past twice its usual time and at least ten minutes over it turns the note amber and ends it with *: well past that* (a nudge to look, not counted in the Inbox); *Stopped without finishing build: nothing is running it* (red) when a command was named but nothing holds the lock, so *Stop run* clears it; and a grey note when it waits for the next check. A tap on *Stop run* now waits for em's own one-line answer and keeps it on the card until the run's status actually changes: *Stop sent: em asked the check working on this run to kill its step. This line clears when the run ends; if it stays, em is not answering the stop.* when em only asked the tick working on the run (the kill lands when that step ends, which can take a while), or *Stopped: em closed the run.* when em closed it at once; an em that refuses the stop shows its reason in red instead of a silent ok, so a stop that did nothing is never mistaken for one that did. *Steps* shows the running step first. The poll (10 s) is the only liveness signal: output of a step still appears when it ends. *Steps* lists the steps that did something and names the skipped ones on one line (*Steps (3, 4 skipped)*), so a loop pass that skipped most of the file does not bury the step that ran. A step the agent turned away for rate (`omp` printing a 429 or *rate limit*, or an HTTP 429) is not a failure: em waits and asks again at 5, 10, 20, 40 minutes and then hourly (about nine hours), and the card says *The agent is rate limited: em waits and tries logwork again at 22:40* instead of going red. A card whose routine `em` no longer lists (a removed file, or a project folder taken off *Project folders*, which the timer reads too) says so and where to look, since nothing advances it. *Project folders (1)* counts the folder `em` runs in, which is always read and cannot be taken off (*em-pi · /home/you/em-pi · always read*), plus the folders added to the list; a routine made *for* that folder is written there without adding it to the list. What a routine printed shows as markdown, not as raw text: a step's output, a run's failure text on its card and in *History*, and the body of a routine's question (all with *Show raw* and *Copy*; bold, lists, tables, `code`, fenced code, links; built as nodes, never as HTML, so a printed `<script>` stays text). A routine's approve/deny question in the Inbox also says where its project stands in git (*Project now: main · 3 changed · ↑2*), so "commit and push?" shows how much is about to go; tapping the line lists the first twelve files (new ones marked ?), and a file opens its change against the last commit. Each session card also shows how full its context is (*Context 36k of 200k · 18%*, amber from 70%, red from 90%), read from the end of the session log like the pane meter; nothing before its first reply or right after a compaction. *Show sessions* lists one card per agent session, naming every step that ran in it (a routine with `session: project` shows *implement, report, commit* in one card, not three), and the text a person has to read to the end (an error, what a step printed, the body of a routine's question) is no longer cut to two lines. A finished run's line says how long it took (*done · took 4m · 8m ago*; nothing under 5 s). A run that is stuck (red) also sends a push, *Routine stuck: NAME*, once, when two looks 30 s apart both find it so (same switch as failed routines; nothing already stuck when the dashboard starts is announced). A run that finished with every step skipped says so in a grey note (a `when` that never matched looks like a healthy *done*).

**Options.** A routine file can declare choices (`options: { model: { choices: [opus, sonnet], default: opus } }`, read in a step as `{{ opt.model }}`). The card shows them under one closed *Options* line (*Options (4) · all default*, or only what differs: *Options · Agent claude*); tap it for a menu per option with the current value. Closed, it saves about 150 px on a 390×664 phone, where four menus sat above *Plan*. A pick is stored by `em routine option NAME key=value` (`POST /api/routines/:name/option`, only a choice `em` listed is passed on) and applies to the next step, so also to a retry of a failed run. A routine without `options:` shows no menu.

**Plan as a flow.** Under *Plan*, *List* is the one-line-per-step text and *Flow* draws the same plan as a chain: each step a node with its kind, limits and what it does, a loop's body indented under it. The nodes are coloured by the card's latest run: ✓ done, ● running now, ✗ failed, … waiting for you, ↻ trying again, – skipped, ○ not reached (a loop's body steps the run did not list on their own stay plain). Without a run the nodes are plain. The choice is kept on the phone per routine (`em-pi.inbox.<routine>.plan-view`). A step shows how long it took (from five seconds), and a loop's body step is summed over the loop's passes (*10 passes · took 5m*; one failed pass makes it failed). *Time* (shown once the card has a run) draws each step that began as a bar along the run's own time, from its first start to its last end, so the long ones stand out; a step still going reaches to now. A failed step shows why under its node, and a step that ran has an *Output* button for what it printed, with *Open session* under it when an agent ran it (one link per pass for a loop's body step). Each run under *History* has the same chain, closed under *Flow*, coloured by that run, and its bars under *Time*.

**Model that writes a routine.** The plain-words box has a *Model that writes it (optional)* field: type a name omp takes on `--model` ("opus", "anthropic/claude-opus-5") or pick from the list `omp models --json` gives (`GET /api/routines/models`, kept 10 minutes): a phone cannot scroll a datalist of 600 names, so the field shows the matches as 44 px rows (the provider muted, the name after it) and one chip per provider, Alibaba's Token Plan first, so `alibaba-token-plan/qwen4-max` and the rest of that plan are one tap away. Empty means omp's own default. The choice is remembered on this device and only affects writing the file; the model a run's steps use is set in the file (`--model`) or by an option. omp itself picks among several accounts of one provider by its own policy (`omp usage`); a routine cannot name one.

**Projects.** A routine's project is the folder whose `.em/routines` holds its file, else the folder its `cwd` names, shown on the card as *Project: shop · /path*. With two or more, chips (*All · shop · web · No project*) narrow the questions and the routines, keep the pick on the phone, and show how many open questions or failed/stuck runs wait in each project. *Project folders (n)* lists the folders `em` reads (`GET/POST/DELETE /api/routines/projects`, write token, through `em routine projects`), offers the git repositories open terminals are in, and takes a typed path. *New routine* has *For project*: the file is written to `<project>/.em/routines/<name>.yml` (the folder is added first if needed), the agent is told where its commands start, and no `cwd` is needed.

**In your own words.** *New routine* takes a name and then *Say what it should do* ("every weekday at 9, run the tests in ~/code/shop and ask me before it deploys"). *Write it for me* has a headless omp (no tools, no memory, an empty folder) write the file from em's two examples and a short guide; `em routine validate` reads the answer and a refusal is fed back once. It takes 10 to 60 seconds, and the phone polls the job (`POST /api/routines/draft {instruction, yaml?, name?}`, `GET /api/routines/draft/:id`, write token, one at a time). Nothing is saved until you read the text and tap *Create routine* (`POST /api/routines/new {name, yaml}`, accepted only if `em` reads it and it carries that name). The name can be typed as words ("koufu daily tasks"); the file is called `koufu-daily-tasks.yml`, and the form says so. A file `em` will not load (shown in red above the cards) has *Fix with words* too: the box opens with em's reason typed in, and for a folder that does not exist, ends with "The project folder is: " for you to finish. After a failed run, *Fix with words* on the card opens the same box with the failed step and its reason already typed in (editable). An open routine has *Change it in your own words* the same way: the new text lands in the editor unsaved, ready for *Check* and *Save*. The raw YAML sits under *The file text (for editing by hand)*. `EM_ROUTINE_OMP_BIN` replaces the `omp` it runs.

**Out of quota.** A failed run whose error says the agent's quota or rate limit is the reason shows *Retry with omp / agy / claude* (the other choices of the routine's `agent` option, `routineAgents.ts`); a tap sets the option and retries. A routine with no `agent` option shows nothing. `em-pi-features` offers omp, agy and claude (`.em/agent.sh` runs `claude -p` with its own `claude_model` choice).

**History opens on the newest run.** Opening *History* under a routine shows its runs with the newest already open, so its steps are there without a tap; the older ones stay closed.

**What a run cost.** *History* shows under each run *in 2.1M · out 80K · cache 45M · $1.42*: the tokens and dollars omp logged for the run's sessions between its start and end (a routine shares one session between runs, so the window is what makes it one run's). agy and claude do not log this, so `.em/agent.sh` adds a line per call to `~/.cache/em-pi/agent-usage.jsonl` (`EM_AGENT_USAGE`) that is summed in; agy has no price, so its runs show tokens only. `GET /api/routines/:name/runs` carries it as `usage` (`routine-usage.ts`).

**Routine sessions are named.** In *Sessions* (the phone and the text client) a session a routine started shows its routine in front: *[em-pi-features] CMPT: Update em-autocompact extension*. The link is the session id each step was given (omp's and Claude Code's own id), and for agy, which picks its own conversation id, the `conversation` field `.em/agent.sh` adds to the usage ledger (`routine-session-names.ts`). Older agy sessions are not named. A **Routines** chip beside *Open now* lists only those sessions. With more than one routine, a chip per routine appears under it to narrow to one, and the line under the chips then totals that routine's cost.

**Claude Code and agy steps in a run.** *Steps → Show sessions* lists a step's Claude Code session (the id the engine gave it) and its agy conversation (found through the usage ledger), each marked with its agent, so *Open* and *Resume* work for them too; they carry no context figure, and no *Compact* (`routine-other-sessions.ts`).

**Full context in a run's sessions.** A step session in *Steps → Show sessions* puts its step, status and context on one line; once the context is over 70% full a **Compact** button (amber) appears beside *Resume*. It continues the session in a new pane with full permissions and types `/compact` when it is idle (`CompactSession.tsx`).

**What routines spend.** *Stats* has a *Routines* table under the per-agent totals: requests, cost and tokens each routine's agent sessions used in the chosen range, the dearest first (`GET /api/stats/routines`, `routine-spend.ts`). agy and Claude Code steps show tokens only, as *n/a* for cost where no price is logged. The daily summary adds a line for them too: *routines · $62 (koufu-daily-tasks $42, em-pi-features $20)*, the dearest three, before autopilot's line. A routine's card in the Inbox carries the same figures for itself: *Spent today $41.94 · 7 days $78.65*.

## How the dashboard is used

The page reports what it is used for to its own server only, so the next feature follows counts and not guesses.
`POST /api/usage {events: [{t, k, l, ms?}]}` appends one line per event to `~/.config/em-pi/usage.jsonl` (mode 600; at 2 MB
it rolls over to `usage.jsonl.1`, which the summary also reads). Kinds: `view` (a screen opened), `dwell` (visible time on
it), `tap` (a button or link, named by its aria-label, `title` or `data-track`, else its text when under 24 characters, else
`tag.class`, so a pane or session name is never the label), `rage` (three taps on one control within a second: it seemed
dead), `error` (a script error, first 80 characters) and `apifail` (a request answered 4xx or 5xx other than 401, as
`GET /api/panes/:id/screen 500`; the tunnel's own 502-504 page while the dashboard restarts is logged once per outage as
`Dashboard unreachable 502`, not once per poll). Typed text, agent output and ids are never sent, and a button's name drops whatever follows a colon and any word that is a path or file name, so a suggested message or a changed file does not reach the log; text that is not plain words (a pane name, a counter) is logged as its tag and class. `GET /api/usage?days=7` returns the
ranked summary (screens with visits and time, taps, rage taps, errors, failed requests), each row with `last`, when it last
happened, so a problem fixed days ago is not mistaken for one still going; the end of *Stats* shows it as *last 2d ago*.
The checkbox there turns recording off for that browser; `EM_PI_USAGE=0` turns it off on the server. An agent improving
the app can read the same file or the summary.
A click in a text box, text area or menu is not logged, and a tap on a label's text counts once, named after the menu or box inside it.

The text client (`mobile/tui.ts`) posts to the same log, every label starting *text client*: a screen opened and how long it was in view (time stops counting 30 s after the last key), a command key named with its screen (*text client panes: s*), a key pressed three times in a second, and a failed request or a lost connection. Characters typed into a box (a filter, a message, a name, an answer, forwarded keys, the project filter) and keys that arrive in one write (a paste) are never named. `EM_PI_USAGE=0` on the server turns it off for both.

### Questions from a routine's agent

An agent a routine starts (`omp -p`) has no terminal. Inside a routine step `em` sets `EM_GATES_DIR`, `EM_ROUTINE`, `EM_RUN_KEY` and `EM_STEP_ID`, and `extensions/em-routine-ask.ts` then replaces omp's `ask` tool with one that writes a gate file there: each question shows in the Inbox with its options, plus *Something else (I will type it)*, and the agent waits for the answer (`EM_ASK_TIMEOUT_MIN`, default 45; on timeout it is told to take the recommended option). `extensions/em-safety.ts` does the same for a tool call the guard (CC Safety Net or dcg) would refuse for want of someone to ask: the phone gets *Allow this command?* with the command and the guard's reason, *Approve* runs it, *Deny* or no answer keeps the block. Outside a routine step nothing changes. Checked with a real `omp -p`: a question reached a gate and its answer came back, an approved `git clean -fd` ran and a denied one did not.

### Autopilot

*Inbox → Autopilot* turns on, for 1, 4 or 12 hours (it always ends by itself), an answerer that works through the questions waiting on you. It approves a "…commit and push?" question; takes the option whose label carries `(Recommended)` (what omp's `ask` and the routine `ask` tool write for the agent's own pick); and gives a question that needs typing "Do the best you can: take the safest reasonable choice, say in one line what you assumed, and carry on." Two switches choose which of those it does. It **leaves for you**, still open in the Inbox: a question with no recommended option or more than one, a bare Ok, and any *Allow this command?* (a command the guard refused is never approved automatically). It also answers an omp `ask` form in an agent pane when every question in it has one recommended option or is a commit-and-push, through the same checked route as the answer button; a form that needs typing stays in the terminal. Each answer and each question left is logged once to `~/.config/em-pi/autopilot-log.jsonl` and listed on the card ("Autopilot answered: Blue (took the recommended option)", "Left for you: no option is marked recommended"); a gate's answer is marked `by: autopilot`. A list *Leave these routines' questions to you* in the card (`skip` in `POST /api/autopilot`) keeps it from ever answering for the routines you tick; their questions stay in the Inbox and are logged once as left. A second list, *Leave these projects to you*, does the same for agent panes: tick a project (any folder an agent pane runs in) and autopilot answers none of its ask forms or permission dialogs and sends none of its suggested replies; they are logged once as left (stored in `skip` as `project:<folder>`). If it answers more than 40 in an hour it switches itself off and sends *Autopilot stopped itself*, since that looks like an agent in a loop. When it ends, by running out or being turned off, a *Autopilot ended* notification (the routine-questions kind) says how many it answered and how many it left for you. State is `~/.config/em-pi/autopilot.json`; `GET/POST /api/autopilot`. The pane part is unit-untested (it needs tmux and a live omp ask form).

An idle omp or Claude Code pane that shows a **suggested next message** in its empty input box (the *Suggested* chip) gets that message sent as it is, once it has waited the same time for you and the *recommended option* switch is on; *What it did* lists it as the reply it sent. A suggestion that is only a sign-off ("Thanks, that's all for now. I'll message you when the key arrives.") or looks destructive (`rm -rf`, `--force`, `reset --hard`, `sudo`…) or commits and pushes with that switch off is left on the card for you.

Each open question in the Inbox says how long it has waited (*asked 2h ago*) before when it expires, so an approval left overnight is seen as old.

## Continuing a session in another agent

Under a session's header, *Continue in agy* (for an omp session), *Continue in omp* (for an agy one) or both (Claude Code) hand the work over: `POST /api/sessions/:id/handover {to: "omp" | "agy"}` exports the newest part of the conversation (up to 60 KB, the same Markdown as the session export) to `~/.cache/em-pi/handovers/<from>-<id8>-<to>-<time>.md` (mode 600, the 30 newest kept), opens a new tmux window in the session's folder, and types `omp --approval-mode=yolo '<prompt>'` or `agy --dangerously-skip-permissions -i '<prompt>'`. The prompt tells the agent to read that file, say in two lines what it understood and carry on from the last request; the file tells it to check the folder's real state first. The phone then opens the new pane. The old session is not touched, so *Continue in …* on the new one hands it back, and each hand-over starts from the current conversation only. Two agents do not share a session format, so this is a copy of the conversation as text, not a shared session. `--add-dir` is deliberately not used for agy: it would file the conversation under the brief's folder instead of the project. agy asks "Do you trust this folder?" the first time it opens a folder it has not seen; answer it in the terminal.

## Text-mode client

`bun mobile/tui.ts` (or `bun run mobile:tui`) is the dashboard in a terminal, for when the phone is not at hand or you are over ssh. It is a client of the same server (`--url`, default `http://127.0.0.1:4790` or `EM_PI_URL`; the token from `--token`, `MOBILE_DASHBOARD_TOKEN` or `~/.config/em-pi/mobile-token`), and uses the phone's own ordering and wording (`mobile/web/src/logic.ts`, `gateLogic.ts`), so the two agree.
Screens: **1 Panes** (pinned and *needs you* first; `p` pins or unpins a pane, `m` mutes an agent pane for 1 hour or unmutes it, `w` toggles *notify when done*, `a` toggles between agent panes and all panes including shells, `/` filters and Esc clears; Enter opens the pane's screen, refreshed every 1.5 s: `↑↓`/`PgUp`/`PgDn`/`g`/`G` scroll all 80 fetched lines while `G` re-pins to live updates, `i` types a line, Enter and `e` send Enter, `x` Escape, `c` Ctrl-C, `t` / `Tab` sends Tab and `Shift+Tab` sends Shift+Tab, `y` / `n` those keys), **2 Inbox** (badge counts open questions plus failed and stuck routines; Enter opens a question, ↑↓ and Space choose, Enter sends, a typed question takes text; routines that are running, waiting or failed are listed under them and Enter asks `y`/`n` to retry a failed one or stop a live one), **3 Sessions** (`/` filters and Esc clears, open sessions show `open <label>` and `p` jumps to the pane from the list or transcript, Enter reads, ↑↓ PgUp PgDn g G scroll, `o` loads older messages, `h` hands the session over to the other agent after a `y`, `R` resumes the session in a new pane after a `y` and warns if that agent already runs in the project). **4 Stats** (requests, cost and tokens per agent; `[` and `]` change the range between today, 7d, 30d and all). Tab / ← → / 1-4 switch screens, `r` refreshes, `A` turns autopilot on for 4 hours or off, `q` quits. The header shows the quota and an autopilot line; a notification from `/api/events` appears on the bottom line with a bell. Sending needs the write token, as on the phone.

A session's messages and a routine question's text are drawn as Markdown (`tui/markdown.ts`): headings, bullet and numbered lists with a hanging indent, quotes, code blocks, tables as aligned columns, and **bold**, *italic*, `code` and links inside text; tool calls and their results stay plain.

**Smooth repaints.** The text client sends only the rows that changed since the last frame, nothing when the frame is equal, each write as one synchronized update (`CSI ?2026`), and a scrolled pane as a terminal scroll plus the rows that are new, so polls and scrolling no longer redraw the whole screen; a new window size repaints everything.

**Later in the text client.** In an open pane `l` asks for a message, then when: Enter alone sends it when the agent is idle, `30m` or `2h` after that long, `09:30` at that time (tomorrow if it has passed), or `reset` / `reset 5h` / `reset 7d` one minute past that quota window's reset when the pane's account reports one. The server queues it as the phone's *Later* does, so it goes out with the terminal closed (`tui/later.ts`). `Q` lists what waits for the pane, each with when it goes out; `e` edits the chosen one (canceling it, confirming if pictures would be dropped, and prefilling *Later* with its text and clock schedule via `queuedSchedule`), `x` takes it back out, and Esc returns to the pane (`tui/queued.ts`).

**Steward report in the text client.** `w` in an open pane asks the steward to read it and report in plain words, as the phone's steward band does: `POST /api/panes/<id>/steward` starts the job and `GET /api/steward/<id>` is followed once a second for up to 100 s, so a rex `rx:` pane is reported on like a tmux one. The words scroll with the arrows, and anything the steward would pass on to another agent is listed with a number, and that digit (1-9) types it into that pane through `POST /api/panes/<id>/reply`, as the phone's Send does (a refusal keeps its reason, a sent one is not sent twice). Projects it found no agent in are numbered on after the messages, and their digit opens omp there through `POST /api/projects/open`, as the phone's Open card does, and goes to the new pane (a refusal keeps its reason; a reply lost on the way is checked against the live open count so a retry cannot open a second window); `a` asks the steward a question as the phone's question box does (`POST /api/panes/<id>/steward {ask}`): type it, Enter sends it, and the answer replaces the report under a *You asked:* line (an empty box or Esc asks nothing; it can be asked again); Esc returns to the pane (`tui/steward.ts`). `bun test ./mobile/tests/tui-steward.test.ts`.

**Steward across all panes in the text client.** `t` on the Panes list asks the steward for one report across every agent pane, as the desk above the phone's pane list does: `POST /api/steward` starts the job and the same `GET /api/steward/<id>` poll follows it. It is the report screen of `w` (arrows scroll, `a` asks a question, digits send or open what the steward proposes), titled *All panes*; Esc returns to the list. The phone's "tell raspberry to ..." shortcut is not part of it (`tui/steward.ts`).

**A commit-and-push question's project in the text client.** On Inbox, Enter on an approve/deny question whose routine has a project also reads where that project stands in git, as the phone's *Project now* does: the branch line ("main · 3 changed · ↑1") and up to nine changed files, numbered. A digit opens that file's change in the diff screen (`r` reads it again, `q` returns to the question), so the answer is not given blind. Other questions, and routines with no project, read nothing.

**Changing a pane's model in the text client.** In an open omp or Claude Code pane `M` asks for a model name, prefilled with the one the pane runs; Enter posts it as the phone's model box does, so the server types `/model <name>` into the pane (a rex `rx:` pane running omp or Claude Code works like any other; agy and shell panes are refused up front). The server only types into an idle agent, so a working one is waited out in the background (the same retry as the phone, `web/src/idleRetry.ts`, every 4 s for up to ten minutes) while the pane stays usable; leaving the pane cancels the wait (`tui/model.ts`).

**Compacting a pane's context in the text client.** In an open omp, Claude Code or agy pane `C` asks *Compact this pane's context?* and `y` posts it as the phone's *Compact context* button does, so the server types `/compact` into the pane (a shell or other agent is refused up front, and any other key drops the question). The server only types into an idle agent, so a working one is waited out in the background (the same retry as the phone, every 4 s for up to ten minutes) while the pane stays usable; leaving the pane cancels the wait (`tui/compact.ts`).

**Session keys on a rex pane in the text client.** An open pane's key hint lists `N/U/R` (new session, resume last, restart) only for a tmux pane. A rex `rx:` pane leaves them out, as the phone's Session menu there offers Close alone: the server can end a rex block but not start the agent again, so the keys were refused when pressed and are now not advertised either (`tui/relaunch.ts`).

**Answer style in the text client.** In an agent pane's message box (a rex `rx:` pane included) Ctrl-O steps through the phone's Explain, Chat and Routine chips and back to none, and a message sent from that box then starts with the same one-line `[mode: …]` note the phone puts in front (`withReplyMode`, commands such as `/compact` untouched), so an agent whose AGENTS.md defines output modes answers in the chosen one. The box's hint line shows the chip; unlike the phone, which starts on Chat and tags every message, a pane is untagged until a style is chosen, and the choice is kept per pane only while the client runs (`tui/reply-mode.ts`).

**Closing an open pane in the text client.** In an open pane `X` asks the same question as `X` on the list, *Close omp?* for an agent or *Remove em-pi?* for any other pane, and `y` posts to the same close or remove route, so a rex `rx:` block ends as it does from the phone's Session menu. Any other key drops the question; after a close the client returns to the pane list (`tui/close.ts`).

**Finished Console commands in the text client.** An open pane names the commands that ran 10 seconds or more in its project and have not been read, after its title (*2 finished commands · ~ reads*), as the phone's *Console (2)* chip does, for a tmux pane and a rex `rx:` block alike (`GET /api/panes/:id/console/badge`, asked every 5 seconds). `~` opens the Console, which reads the results and clears the count (`tui/console-badge.ts`).

**Autopilot's doing, in the pane list of the text client.** A pane autopilot has acted in shows it under its title, as the phone's card does: *Autopilot answered: yes · 2m* or *Autopilot left it for you: …* for the past hour, and *Autopilot answers in 0:45 unless you do* while a waiting question has its delay to run (`autopilotIn` of `GET /api/panes`, as of the last 4-second poll). It is the same for a tmux pane and a rex `rx:` block, and a person at a terminal sees which pane autopilot touched without opening each one (`tui/autopilot-note.ts`).

**Restarting an agent in the text client.** In an open pane that runs an agent `R` restarts it, `N` starts a new session and `U` resumes the last one in the directory, each after the phone's own question (*Restart omp? The running one is stopped…*) and a `y`. The server cannot start the agent again in a rex block, so on an `rx:` pane the three keys say so and post nothing; close it with `X` and open a new pane instead (`tui/relaunch.ts`, wording shared with the phone in `web/src/agentAsk.ts`).

**Pinning a pane to an account in the text client.** In an open omp pane `P` reads the pane's account and shows the accounts it can use one at a time, with what is left of each (`b@x.com · 5h 10%`), starting on the one in use; the arrows or Tab move, Enter posts it as the phone's *Use this account* does (the server types `/session pin <account>`), Esc closes it. A Claude Code pane or another agent is refused up front. As with *Compact*, a working agent is waited out in the background for up to ten minutes and leaving the pane cancels the wait (`tui/pin.ts`).

**Asking omp which account in the text client.** In an open omp pane `D` does what the phone's *Ask omp which account* button does: it reads the pane's account and, only when the server offers the question (`canDetect`: an omp that never published its account, in a tmux pane), posts `POST /api/panes/:id/detect-account`, which types `/session pin active` so omp pins the account it was already using. An omp that already says its account, a rex `rx:` pane (it has no terminal to type into) or another agent is told so and nothing is sent. A working agent is waited out in the background for up to ten minutes and leaving the pane cancels the wait, as for `P` (`tui/detect-account.ts`, `bun test ./mobile/tests/tui-detect-account.test.ts`).

**Saved messages in the text client.** In an open pane `;` lists the phone's *Saved* messages that apply to it: those kept for every project and those kept for the pane's folder, one at a time with its place in the list (`Saved (2/3) › run the tests`; a message with line breaks shows them as ⏎). The arrows or Tab move, Enter sends the one shown as the message box does, `i` puts it in the message box to change before sending, `m` rewrites the shown message itself (the same one-line prompt starts on its text; Enter writes the changed wording back with `PUT /api/snippets/<id>`, the message keeps its project, and the picker reopens on it — a message with line breaks is refused, since the prompt holds one line and the phone's editor can change those), `n` saves a new one (a prompt where you type a line; Enter keeps it on the server for the pane's project, so the phone's *Saved* list shows it too, and the picker reopens on it), `x` deletes the one shown after a `(y/n)` question (the picker stays on the next message, and closes when none is left), `K` and `J` move the shown message one place up or down and `T` to the top (the order the phone's *Saved* list keeps, so the phone sees the move too; when it passes a message kept for another project its place here is unchanged and a note says so), and Esc closes it. With nothing saved for the project `;` opens that same prompt, so the first message can be written from the terminal (`tui/snippets.ts`).

**Routine spend in Stats.** The Stats screen lists what each routine's agents spent in the range under the per-agent table (requests, cost, tokens; `n/a` when the agent has no price), reloaded with `[` and `]` (`tui/routine-spend.ts`).

**One routine's sessions in the text client.** On Sessions `o` narrows the list to the sessions of one routine, each press moves to the next routine and then back to all, as the phone's Routines chips do. It uses the `[routine-name]` at the start of those titles, so the filter line shows it and Esc clears it (`tui/routine-filter.ts`).

**Searching inside sessions in the text client.** On Sessions `f` opens the phone's *Search inside sessions*: type the words and press Enter, and the latest sessions of every agent are searched on the server, so sessions of panes started in rex are found too. Each result lists its project, agent, title and age with the matching messages under it, the words marked in any case, and the phone's note of how many sessions were looked through; Tab limits the search to one agent and searches again. Enter on a message opens that session's transcript from it (`o` loads what came before) and Esc returns to the same results; a second Esc on the empty box leaves (`tui/content-search.ts`).

**Another agent after a quota in the text client.** On Inbox, `a` on a failed routine whose error names a quota or rate limit lists the other agents the routine offers; Enter sets the routine's agent option and retries the failed step, as the phone's *Retry with …* buttons do. The hint line shows `a other agent` only on such a run (`tui/agent-switch.ts`).

**A routine's flow in the text client.** On Inbox, `f` on a routine row opens its plan as the phone's *Flow* draws it: a line a step with ✓ done, ● running, ✗ failed, … waiting, ↻ retrying, – skipped or ○ not reached, then what it does; a loop's body is indented and summed over its passes, with how long each took, and a failed step shows why. ↑↓ PgUp/PgDn scroll, `g`/`G` top and bottom, Esc back (`tui/flow.ts`; the colouring is the phone's `routineFlow.ts`). `v` reads the routine's file (the YAML the phone's Edit box opens) as scrolling text with comments dimmed, `q` back to the flow. `e` there opens it in your own editor (`$VISUAL`, then `$EDITOR`, then `vi`; the terminal is the editor's until it exits); what you leave goes to the server's check (`POST /api/routine-file/check`, which also refuses a renamed routine) and the answer is shown. The text stays as edited, marked "edited, not saved", so a refused edit can be fixed with `e` again; `d` opens a scratch file in the same editor for the change said in plain words and has omp rewrite the text from them (`POST /api/routines/draft`, polled, the call the phone's *Write it for me* makes; `tui/routine-draft.ts`), which lands as the same unsaved edit, flagged when `em` does not accept it yet, for `e` to fix; `w` saves it (`PUT /api/routine-file`), `q` with unsaved edits asks for `w` or `Q` (leave without saving) (`tui/routine-file.ts`, `tui/external-edit.ts`).

**A routine's options in the text client.** `O` on a routine's flow lists the choices its file declares (which agent or model its steps use) with the one in force, marked when it is the file's default. ↑↓ choose one; ←→ or Enter step it through its choices and send it at once (`POST /api/routines/:name/option`), so a refusal shows as the server words it and the value stays. A step reads the value when it starts: a pick applies to the next step, also a retry. `q` back to the flow (`tui/routine-options.ts`).

**A new routine in the text client.** On Inbox, `n` opens a scratch file in your editor with `name:` and `project:` lines (a full folder path, empty for a routine of your own) and, below them, what the routine should do in your own words. The name is slugged as the phone's *New routine* does, omp writes the draft (`POST /api/routines/draft`, polled), and it opens in the routine file view headed *new, not created yet*. `e`, `d` and scrolling work as there; `w` creates it with exactly that text (`POST /api/routines/new`: `em` checks it and refuses a name already taken), `q` asks for `w` or `Q`, and nothing exists until `w` (`tui/routine-new.ts`).

**Opening a project in the text client.** On Panes, `o` lists the project folders as the phone's *Open a project* does: type to filter, `↑↓` to choose, `Tab` to pick what starts (a shell, omp, claude or agy), `Enter` to open it and land in the new pane, which is a rex `rx:` pane when rex runs. A reply that never arrived is checked against the live open count, so a retry cannot open a second window (`tui/projects.ts`).

**The global Console in the text client.** `~` on any list screen or inside an open pane opens the phone's global Console: with no project yet it lists the project folders (type to filter, Enter picks); from a pane it starts in that pane's own project, and later in the last one used (`p` picks another). It starts on the command line: Enter runs the command in that folder and keeps the output (colour codes dropped, the last 40 lines of each run shown), `↑`/`↓` bring back earlier commands, `Tab` finishes the typed line from the host's zsh history (`GET /api/console/history`, as the phone's ghost text; an empty line takes the newest command), Esc leaves the line to read (`↑↓ PgUp/PgDn g/G` scroll, `i` types again, `s` stops the newest running command, `r` reloads) and `q` returns to the screen it was opened from. It runs one command at a time like the phone's Console, not a terminal: no full-screen programs and no answers typed to a running command (`tui/console.ts`, `/api/projects/<name>/console`). `bun test ./mobile/tests/tui-console.test.ts`.

**Walking the suggestions in the text client.** On Panes, `S` moves the cursor to the next idle pane that has a suggested message (wrapping to the top, as the phone's *Suggested* chip narrows to those panes), so `S` then `s` clears them one after another instead of stepping past every pane with nothing to send. The hint line shows `S next offer` only while a listed pane has one (`nextOffer` in `tui/suggest.ts`). Inside an open pane `S` opens the next such pane at once (the hint shows it only while another pane has one), so `s`, `S`, `s` clears them without going back to the list.

**Next waiting pane in the text client.** On Panes, `u` moves the cursor to the next agent pane that needs you (status *attention*, the phone's own `otherWaitingNotice` rule, so a shell prompt never counts), wrapping to the top, so Enter answers it without `j` or `k` past pinned panes and idle ones; it respects the search words and project chip. Nothing is sent. The hint shows `u next waiting` only while a listed pane waits; with none it says *No pane needs you.* (`nextWaiting` in `tui/next-waiting.ts`, `bun test ./mobile/tests/tui-next-waiting.test.ts`).

**Closing an agent in the text client.** On Panes, `X` closes the agent in the selected pane as the phone's *Close* button does, after asking `y/n`. A rex `rx:` pane ends with its agent, because rex has no shell to fall back to; a tmux pane keeps its shell. On a pane with no agent (a shell opened in rex with `o`, seen under `a all`) it asks *Remove …? Whatever runs in it is stopped.* and `y` removes the pane as the phone's *Remove* does; a pane that is already gone counts as removed (`tui/close.ts`).

**Clearing a pane's screen in the text client.** In an open pane `L` asks *Clear the screen? This also erases this pane's scrollback.* and `y` does what the phone's *Clear* in the pane settings does. This is how old output leaves a rex `rx:` pane, which has no terminal to press Ctrl-L in; the server answers for any pane, so one that runs neither an agent nor a shell prompt is refused in the server's words (`tui/clear.ts`, `POST /api/panes/:id/clear`). `bun test ./mobile/tests/tui-clear.test.ts`.

**Editing the message box in the text client.** The box under an open pane (`i`) and under a transcript has a cursor: ←/→, Home, End, Delete and Ctrl-←/→ move and edit in place, and Esc (or a quick `jk`) switches the box to vim's normal mode with the message kept. There `h l w b e W B E 0 ^ $ f F t T ; ,` move (with counts), `x X s S D C ~ r R` change text, `d c y` take a motion, a text object (`iw`, `aw`) or itself (`dd`, `cc`, `yy`), `i a I A` go back to typing, `p`/`P` paste, `u`/Ctrl-R undo and redo, `.` repeats the last change (including text it typed; a count like `3.` replaces the original one, and after a visual change it runs on as many characters from the cursor), and `v`/`V` select a range to `y` copy, `d` cut, `c` change, `p` paste over or `U`/`u`/`~` recase. A yank also goes to the system clipboard, and the register carries over to the next box. Enter sends in every mode; Esc in normal mode only leaves a box that is empty, so a stray Esc keeps the message. Pasted text typed into normal mode is inserted, not run as commands. `q` then a register (`a`-`z`, `0`-`9`) records the keys you type until the next `q`, and `@a` plays them back (`3@a` three times, `@@` the last one); macros carry over to the next box, a quick `jk` is recorded as Esc, and a macro never sends or leaves the box. Not implemented: uppercase registers that append, editing a register, stopping a macro at its first failed motion, multi-line messages. `bun test ./mobile/tests/tui-line-*.test.ts`.

**Permission dialogs in the text client.** An omp, Claude Code, Gemini or opencode pane that waits on a permission dialog shows its question and numbered rows under the screen, and the digit `1`-`9` answers it as the phone's panel buttons do: the first row approves and a Deny/No/Reject row denies (`tui/approval.ts`, shared rules in `web/src/approvalLogic.ts`). The dialog's id goes with the answer, so a dialog that changed meanwhile is not answered. This works the same on a rex `rx:` pane, where the raw `y`/`n` keys cannot tell which dialog they land on.

**Question forms in the text client.** An omp pane that asks a multiple-choice question shows it under the screen with numbered rows, and the digits `1`-`9` pick (a checkbox toggles), `o` types an "Other" answer, Enter moves to the next question and then sends, and Backspace goes back one (`tui/ask.ts`, the phone's ask panel). The form's id goes with the answers, so a form that changed meanwhile is not answered; on a rex `rx:` pane this replaces typing the arrow and Enter keys blind.

**The agent's own suggestion in the text client.** An idle omp or Claude Code pane whose empty input box offers a next message shows it under the screen as `↵ … · s sends it`, and `s` sends it as it is through the pane's own send route, as the phone's suggested message does. The mode note the offer carries stays in the pane, so a suggestion is not sent with the note twice, and a working agent offers none (`tui/suggest.ts`). On a rex `rx:` pane there is no box of your own to copy it out of.

**Cursor and erase keys in the text client.** In an open pane `K` starts keys mode: the arrows, PgUp/PgDn, Home/End, Backspace, Enter, Esc, Tab, Shift-Tab and Ctrl-letters (`^U` erases the line, `^W` a word, `^C` interrupts) go to the pane as the phone's quick-key row sends them, so an agent's pickers and input line can be driven in a rex `rx:` pane, where there is no tmux to attach to (`tui/pane-keys.ts`). `y`, `n`, `[` and `]` go too; other letters are refused with a pointer to `i`, because the server's key route takes named keys only. Ctrl-G leaves keys mode, and `^C` does not end the client while it is on.

**Punctuation in keys mode at a shell prompt.** In keys mode (`K`) on a pane that runs no agent, such as a rex `rx:` block left at its shell, `/ - | ~ _ $ & * < > { } ( ) ; : ' " = + % ^ # @ ! ? , .` and backquote go to the pane as typed text, as the phone's symbol keys do (`POST /api/panes/:id/termkey {text}`), so `/` searches in `less` and `-` and `|` can be typed without sending a whole line with `i`. The set is the server's own (`SYMBOLS` in `term-keys.ts`), so the two cannot drift; letters and digits are still refused, and an agent pane's key route takes no punctuation, so there they are refused as before (`tui/pane-keys.ts`, `bun test ./mobile/tests/tui-shell-symbols.test.ts`).

**Space in keys mode on a rex pane.** In keys mode (`K`) the space bar ticks a box or picks a row in a rex `rx:` pane as it does in a tmux one. The server used to hand rex the name `Space`, which rex does not know as a key, so the word *Space* was typed into the block instead; `rex.ts` now sends it as rex's `space` key, which is also what the phone's Keys row and the ask panel's *Keys (Up/Down, Space, Enter)* advice rely on (`bun test ./mobile/tests/tui-rex-keys.test.ts`).

**Finding text in the text client.** In an open pane `/` starts a find bar under the screen, as the phone's *Search* does: each letter narrows the matches, which are marked in reverse video (the one being looked at also underlined) without losing the colours the agent drew, and a count says `2/4` or *no match*. A new query starts at its last match, where the newest output is, so the screen scrolls there; Enter keeps the bar so `n` and `N` step forward and back (wrapping, each brought to mid-screen) and `/` types a new query; Esc closes it and the screen follows new output again, with `n` going back to the pane. It reads the same captured lines the screen shows, so it finds what is on a rex `rx:` pane at all (`tui/find.ts`, matching `web/src/find.ts`).

**Naming a pane in the text client.** On Panes, `n` types a name for the selected pane, as the phone's name box does: the box starts with the current name, Enter saves it for every device, an empty name clears it, Esc cancels, and typing stops at 40 characters, the most the server accepts (`tui/rename.ts`). The Panes hint now reads `↵ open · o new · …` and `/ find` so the extra key fits in 80 columns.

**A pane's transcript in the text client.** `T` in an open agent pane reads that pane's current session as a transcript, the view the phone opens a pane on: its messages as Markdown, `o` for older ones, and `q` back to the screen, which then shows what the agent did while you were reading (the pane keeps its scroll and find bar). This is the way to read a whole conversation on a rex `rx:` pane, where there is no terminal to attach to and the screen holds only the last 80 lines (`tui/pane-transcript.ts`, `GET /api/panes/:id/session`).

**A pane's project as git sees it in the text client.** `b` in an open pane shows that pane's repository the way the phone's *Git* chip does, read-only: the branch against its upstream (*2 ahead, 1 behind of origin/main*), the repository's folder and remote, then *Conflicts*, *Staged*, *Changes* and *Untracked*, each file with the letter git prints for it — a file changed on both sides is a row under each, and a rename reads *old-d.ts → d.ts*. ↑↓ PgUp/PgDn move over the files (see below), `g`/`G` the first and last, `r` reads it again after the agent commits, and `q` or Esc returns to the screen, which then shows what the agent did meanwhile (the pane keeps its scroll and find bar). It reads `GET /api/panes/:id/git` and groups the files with the phone's own `gitSections`, so a rex `rx:` pane shows the same state as a tmux one (`tui/git.ts`, `web/src/git.ts`); staging and committing stay on the phone.

**A file's diff in the text client.** On the Git screen ↑↓ choose a changed file and Enter opens its diff, as tapping a path in the phone's *Git* chip does: added lines green, removed red, `@@` hunks cyan, *No textual changes.* for an empty one, and *… cut here; the rest is in the terminal.* when the server cut it. A file in *Staged* is read against HEAD, every other row against the index, so a file changed on both sides shows each half under its own row. ↑↓ PgUp/PgDn scroll the diff, `r` reads it again after the agent edits, and `q` or Esc returns to the list on the same row. A file that no longer has changes is said so and the list stays. It works on a rex `rx:` pane because it asks the server, not a terminal (`tui/git-diff.ts`, `GET /api/panes/:id/git/diff`).

**The commit log in the text client.** `l` on the Git screen lists the pane's commits, newest first, as the phone's *History* does: the subject with the branches and tags on it, then the short hash, author and age. Enter opens a commit with its message and the files it changed (a renamed file shows its old name), and Enter on a file shows what that commit did to it, coloured like a working-tree diff. `o` reads the next 30 older commits while there are more, `r` reads the newest page again, and `q` goes back one level at a time. `/` types words (matched against the message, author and hash) and `f` a file or folder, as the phone's filter box does: Enter reads the newest page again for them, a row under the title shows what the list is narrowed to, `o` and `r` keep the filter, and Esc drops a typed box, then a set filter, before `q` leaves. `d` and `u` type the first and last day (2026-12-31), as the phone's date range does: a day that is not on the calendar, or a range that runs backwards, is refused in the footer and the box stays open, and an empty box lifts that end of the range (`tui/git-log.ts`, `GET /api/panes/<id>/git/log` and `.../git/commit`). `bun test ./mobile/tests/tui-git-log.test.ts`.

**The project's documents in the text client.** `d` on the Git screen lists the pane's Markdown files, the list the phone's *Docs* chip shows, and says how many archify diagram pages it left out (those are web pages and stay on the phone). Enter reads the chosen file formatted, as in a pane's reply: headings, lists, tables, code and callouts, with `g`/`G` and ↑↓ PgUp/PgDn scrolling and a note when the server cut a very long file. `r` reads the list (or the open file) again, keeping the cursor on the same file, and `q` goes back one level at a time (`tui/git-docs.ts`, `GET /api/panes/<id>/git/docs` and `.../git/doc`). `bun test ./mobile/tests/tui-git-docs.test.ts`.

**Git branches in the text client.** `B` on the Git screen lists the pane's local branches as the phone's branch picker does, the one it is on marked and its upstream beside each. Enter on another branch asks first, because an agent working in the project will see its files change, and `y` switches. `n` types a new branch's name and Enter creates it and switches to it. The Git screen then reads the repository again; if git refuses (uncommitted changes in the way, a name already used) the reason shows and the list stays.

**Staging and committing in the text client.** On the Git screen `s` stages the chosen file, or unstages it when it is under *Staged*; `a` stages everything and `u` unstages everything, as the phone's *Stage*, *Unstage*, *Stage all* and *Unstage all* buttons do. `c` types a commit message when something is staged (otherwise it says nothing is staged), Enter commits the staged files with the repository's own identity and hooks and says `Committed <hash>.`, and Esc drops the message. The screen is read again after each, with the cursor kept on its row; if git refuses (an unknown author, a failing hook) its message shows and the typed message stays for another try. Nothing here discards or checks out a change (`tui/git-stage.ts`, `POST /api/panes/<id>/git`). `bun test ./mobile/tests/tui-git-stage.test.ts`.

**Finishing a commit message in the text client.** While a commit message is typed on the Git screen, Tab finishes the line with the newest commit subject of the pane's repository that continues it, as the grey ghost text in the phone's commit box does: the repository's own wording is the best suggestion for its next message. With nothing typed it offers the newest subject; when none continues the line it says so and leaves the line as it was, and a key typed while the answer was coming wins over it. It is the same server route for a rex `rx:` pane as for a tmux one (`tui/git-subject.ts`; `GET /api/panes/<id>/git/subjects`).

**Pull, push and fetch in the text client.** On the Git screen `p` pulls and `P` pushes, as the phone's Pull and Push buttons do, and each asks first (a pull changes files an agent in the project may be reading, a push publishes commits); `y` goes ahead, anything else drops it. `f` fetches at once, since it only moves the remote's branches. The screen is read again afterwards and says what happened (*Pulled 2 commits.*, *Already up to date.*); a pull that cannot fast-forward or a push git rejects shows git's reason and nothing is forced. A detached HEAD has nothing to pull or push, so the keys do nothing there.

**Hints that fit.** A hint line longer than the terminal is wide now continues on a second (or third) row, breaking only between key phrases, so the last keys on the Git screen and in an open pane (`p/P/f sync`, `Q queued`) are no longer cut off at 80 columns. The body gets one row shorter for each extra hint row. `bun test ./mobile/tests/tui-hint-rows.test.ts`.

**A pane's project files in the text client.** `f` in an open pane shows that pane's project folders and files as the phone's *Explorer* lists them, read-only: folders and files with their size and age, the yellow dot on anything git reports changed, and `..` to step up a folder. ↑↓ choose, Enter opens a folder or file, `/` filters the folder, `u` goes up, `r` reads the folder and its changed marks again, `y` copies the chosen file or folder's path and `L` its link (the phone's *Copy path* and *Copy link*), and `q` or Esc returns to the screen, which then shows what the agent did meanwhile. A file opens as text, with `g`/`G` and ↑↓ PgUp/PgDn scrolling, `t` switching between the start and the end of a long file, `r` reading it again, and a binary or image file named as such rather than drawn. It reads `GET /api/panes/:id/explorer` and `/explorer/file` and marks changes from `/explorer/changed`; the ordering, filter, breadcrumbs and changed check are the phone's own (`tui/explorer.ts`, `web/src/explorerLogic.ts`).

**The newest files in the text client.** `n` in the Explorer lists the files written last anywhere in the project, build output included, as the phone's *Newest* chip does: what a build just made sits six folders down, and here it is one key away. Each row has its path, size and age; ↑↓ choose, Enter opens the file (`q` from it returns to the list), `/` narrows the list to files whose path holds the typed words, e.g. `apk`, Enter applying them, `r` reads it again and `q` or Esc returns to the folder. It is the same server route for a rex `rx:` pane as for a tmux one (`tui/explorer-newest.ts`; `GET /api/panes/<id>/explorer/newest`).

**Find in the project, in the text client.** `s` in the Explorer searches the whole project for a file or folder by the words of its name or path, as the phone's *Elsewhere in the project* list does when its filter is typed: `/` only narrows the open folder, so a file seen in passing used to mean walking to its folder. Type at least two letters, Enter searches; each row has its path and *file* or *folder*, ↑↓ choose, Enter opens the file (`q` from it returns to the list) or goes to the folder, `/` types other words, `r` reads again and `q` or Esc returns to the folder. A cut list says it shows the best matches only. It is the same server route for a rex `rx:` pane as for a tmux one (`tui/explorer-find.ts`; `GET /api/panes/<id>/explorer/find`).

**Changed files across the project in the Explorer, in the text client.** `c` in an Explorer folder that has git changes lists every changed file and new folder anywhere in the project, as the phone's *Changed N* chip does (`changedRows` in `web/src/explorerLogic.ts`), so what an agent in a rex `rx:` block touched several folders down is one key away. `↑↓` choose, `Enter` opens a file (`q` from it returns to the list) or goes to a new folder, `r` reads `/explorer/changed` again, and `q` or `Esc` returns to the folder; with nothing changed the hint omits it and `c` does nothing (`tui/explorer-changed.ts`, `bun test ./mobile/tests/tui-explorer-changed.test.ts`).

**Stats compare in the text client.** Under the totals table the Stats tab says how the range stands against the stretch before it, as the phone's tiles do: *Cost +25% vs the 7 days before*, *… vs yesterday so far* (Today is held against the same hours of yesterday), *98× yesterday so far* past three times. Cost leads and counts only agents that record a price; with none it reads *Tokens …*. Nothing shows for *all*, or when the earlier stretch had nothing in it (`tui/stats-compare.ts`; `GET /api/stats/summary` carries each agent's `before`).

**Newest files in the Explorer** (the *Newest* chip beside *Changed*) lists the 12 files written last anywhere in the project,
  build output included (`GET /api/panes/:id/explorer/newest`), so a fresh APK is one tap from the project root instead of six
  folders down. Caches (`.git`, `node_modules`, `target`, `.gradle`, `.worktrees`, `intermediates`, `tmp`, `generated`) and
  links are not looked into; the walk stops at 30,000 entries. It is read again each time the chip opens. A box above the list
  narrows it by name (`?q=`, every word must be in the path, any case): while other agents write in the project the twelve newest
  are mostly their source edits, so typing *apk* lists the newest builds instead.
  *Recent* (the files opened last in this project, from any of its panes, kept on the phone) opens a file in its own folder, as *Newest*, *Changed* and the search do, so the
  breadcrumbs name that folder and *Back* leaves the file there.

**Stepping between panes in the text client.** In an open pane `]` opens the next pane of the Panes list and `[` the previous one (wrapping at the ends, the list's cursor moves with it), as the phone's *Next pane* and *Previous pane* buttons do, so a walk through the agents no longer goes pane, `q`, Enter for each. The hint shows `[ ] other pane` only while the list holds another pane (`stepPane` in `tui/pane-step.ts`). In keys mode (`K`) both keys still go to the pane.

**Monitor in the text client.** Tab 5 (or `5`) shows the phone's Monitor: the headline (`3 panes · 1 working · 1 waiting · 2 to settle · 4 open tasks`), the issues to settle today with a red dot for the urgent ones, and one line per project with its panes and open work. The arrows move through the issues, Enter opens the pane an issue names (one with no pane says so on its row, and one whose pane has closed says that), and `r` reads it again; while the tab is open it refreshes with the other lists. It is read-only: the day's plan stays on the phone (`tui/monitor.ts`).

**Tasks in the text client.** Tab 6 (or `6`) lists the phone's Tasks: the em task board of one project (or all of them) at one status. `[` and `]` step the status (todo, in-progress, blocked, failed, done, all), `p` the project, and `r` reads it again; while the tab is open it refreshes with the other lists, and a change of status or project clears the rows first so one status is never shown under another's name. Enter asks, and `y` sends the task to the agent open in the task's own project (an idle one first), with the phone's prompt `Work on the <project> task <id>: <description>`; with no agent open there it says so. Changing a task's status stays on the phone (`tui/tasks.ts`).

**A task read in full in the text client.** `v` on a task of the Tasks tab opens the phone's task detail: the phase, file, time spent, tokens, who finished it, lane and last update, then the notes in full (`GET /api/em/tasks/detail`). ↑↓ PgUp/PgDn scroll, `n` types a note and Enter adds it to the task (`POST /api/em/tasks/note`, up to 2000 characters; an empty note is not sent, Esc drops it) and shows it at the end of the notes, `r` reads the task again after an agent changes it, and `q` goes back to the list. In the list of every project the note goes to the task's own project (`tui/task-detail.ts`).

**A task's status set from the text client.** `s` on a task of the Tasks tab, or in an open task, lists the five statuses the phone's chips offer (todo, in-progress, done, blocked, failed) with the current one marked. ↑↓ move and Enter sets the chosen one, a digit 1-5 sets that one at once, and Esc leaves it as it was (`POST /api/em/tasks/status`). Choosing the status the task already has sends nothing. The board is read again afterwards, so the row leaves a list filtered to the old status, and an open task shows its new status in its header. In the list of every project the status goes to the task's own project (`tui/task-status.ts`).

**Sub-agents in the text client.** `s` in an open transcript (a rex pane's `T`, or a session of the Sessions tab) lists the sub-agents the session spawned, nested as the phone folds them, newest first, each with its model and token/cost line from the phone's `recentSubAgents` and `usageLine`. ↑↓ move, Enter reads that sub-agent's transcript, `q` goes back to the list and Esc back to the session; one that spawned none says so (`GET /api/sessions/:id`, `tui/subagents.ts`). `bun test ./mobile/tests/tui-subagents.test.ts`

**Project filter in the text client.** On the Panes list `]` and `[` narrow it to one project, as the phone's project chips do: they step through the open projects by name, with All projects as one more stop so a walk ends back at the whole list. The cursor goes back to the top, an open pane's own `[` `]` and `S` follow the picked project, and the footer names it ("Project: alpha (1 of 3)") beside any search words. Esc clears the search first, then the project; a project whose panes have all closed shows the whole list again. Unlike a search, it matches a pane's folder only, not words in its replies or screen (`tui/project-filter.ts`).

**Pinned in the text client.** `P` on the Sessions tab lists the phone's pinned messages, every session's, the most recently pinned first: two rows each, the project, session title, who said it and when, then the snippet. `/` filters with the phone's words (project, title, who, snippet), and Esc clears them before it leaves. Enter reads that pin's session from the pinned message on, as a search hit opens, and `q` returns to the same list with the cursor where it was. Pinning and unpinning stay on the phone (`tui/pins.ts`).

**Recent alerts in the text client.** `!` on any tab lists the phone's Recent alerts, the last week's notifications newest first, including those a snooze or a pane's mute kept back: two rows each, a dot (orange for a held or muted one), the title and the phone's sub-line (*needs you · 12m ago · held by snooze*), then the text. `/` filters with the phone's words, `H` keeps only the held and muted ones, and Esc undoes the filter before it leaves. Enter opens the pane the alert was about (*That pane has closed.* when it is gone) or the tab its screen stands for (Stats, Inbox or Monitor); `x` empties the list after a yes, as the phone's *Clear* does (`POST /api/alerts/clear`; with nothing listed it does nothing, and a refusal keeps the list); `q` returns (`tui/alerts.ts`).

**Route in the text client.** `R` on the Panes tab opens the phone's paneless ask box: type the message, Enter sends it to the steward
(`POST /api/router`), the grammar-bound GGUF that names which pane, agent or doc should take it. The card shows the proposal's label and,
for a forwarded message, exactly what the agent will receive once the addressing words are dropped; a dangerous call lists its exact
method, route and arguments. Enter confirms and runs it through routes the client already has (send to a pane, open a project, read a
doc and land on its pane, or the call itself) and closes the row (`POST /api/router/confirm`); `x` declines and records the refusal. A
target that vanished before confirming sends nothing, and a model that was down, busy or too slow says so in one line. Every answer —
proposal, accept, decline — is collected to `model/data/live.jsonl`, and a message you send to a pane by hand is collected too as the
manual-edit row, so the next fine-tune learns from what the phone's person actually chose.

**Vietnamese replies.** A pane card's foot has a **VI** button that flips that one card's reply to Vietnamese (the button becomes EN to flip back). An assistant message's foot in the transcript has its own **VI** button (`Bubble` in `ui/Bubbles.tsx`) that flips that one message only. Both use `useVi` (`web/src/useVi.ts`): they start in English and store nothing; tools, diffs and your own lines stay English. The per-project choice that older builds kept in `~/.config/em-pi/translate.json` (`GET|POST /api/translate/settings`) is no longer read by the phone. The translation runs through the wording reply-helper (`POST http://127.0.0.1:9322/complete`, override with `EM_REPLY_HELPER_URL`) behind `POST /api/translate {text, project}`; code, paths, numbers and names stay verbatim, and a project can keep its own special words (`words` in the settings POST, injected into the prompt). A reply is translated once and cached, so polls never re-bill the helper, and a helper that is down or slow (12 s) simply leaves the card in English. `bun test ./mobile/tests/translate.test.ts ./mobile/tests/translate-logic.test.ts`.

**Snooze in the text client.** `z` on any tab snoozes every notification for an hour and `Z` for four, as the phone's moon button does (`POST /api/snooze`: questions and approvals are held back too, and nothing is replayed). Either key lifts a snooze that runs. The poll reads `GET /api/snooze`, so a snooze set from the phone shows in the header row as *Alerts snoozed until 14:30 (z lifts)*, beside the autopilot notice. `bun test ./mobile/tests/tui-snooze.test.ts`.

**Panes without tmux, in the text client.** When the host has no tmux the server runs panes inside the dashboard, as the phone's *Panes run inside this dashboard* note says: they stop when it restarts and no desktop terminal can attach. The poll reads `GET /api/system` and the header row (beside the autopilot and snooze notices) carries *Panes run inside this dashboard (no tmux): they stop when it restarts* while `panes.backend` is `pty`; a tmux host, or an answer that fails, leaves it quiet (`tui/pane-backend.ts`). `bun test ./mobile/tests/tui-pane-backend.test.ts`.

**Copying a session in the text client.** `y` in an open transcript (a rex pane's `T`, or a session of the Sessions tab) copies the whole conversation as Markdown to the clipboard, as the phone's "Copy all" does, and says how many messages it took; a long session that the server cut says the phone's Download has the rest (`GET /api/sessions/:id?export=md`, `tui/copy-session.ts`). `bun test ./mobile/tests/tui-copy-session.test.ts`

**Devices in the text client.** `D` on any tab lists the devices paired with the dashboard, as the phone's Devices screen does: the name, when it was paired and when it was last seen, and *this client* on the one the server says is the caller's. `x` signs the chosen device out and `X` every other one, each after a y/n question; Enter never revokes. `r` reads the list again. A client on the shared token is no paired device, so `X` there signs out every pairing. `p` makes a pairing code for another device and draws it as a QR in the terminal (when the terminal has the rows), with the link to copy with `y`; `q` closes it. The top says how this client reaches the server (*Connection: Tailscale*, *Public tunnel*, *This PC* and so on, from `GET /api/public-url`), with the phone's hint when the public tunnel was used while a tailnet address exists; a server that gives no addresses leaves the line out. `bun test ./mobile/tests/tui-devices.test.ts`.

**The PC's notifications in the text client.** `N` on any tab lists what the server heard on the PC's desktop notification bus, the phone Inbox's *From your PC* list: the title, the app and when, then the text, unread first with an orange dot. Enter (or `m`) marks the chosen one read, `u` brings a read one back, `M` marks every unread one in a single request, `H` shows or hides the read ones, `r` reads the list again. `x` drops the read ones after a y/n question; unread notices are never dropped. `bun test ./mobile/tests/tui-os-notices.test.ts`.

**Alert settings in the text client.** `W` on any tab opens the phone's server-wide notification settings: *Warn a quota at N% left* (←→ or Enter steps through 5, 10, 20, 30 and saves it at once to `POST /api/quota/level`) and the daily summary (*Daily summary* on or off, *Summary at* an `HH:MM` typed after Enter, the two cost limits typed in dollars, an empty one meaning off, and *Send today's summary now*), saved to `POST /api/digest` with the other fields unchanged and the server's time zone. *Notify in the steward's words* switches finish and question notifications to the steward's wording (`POST /api/steward-notify`), sending back the model and focus the phone chose, unchanged. A refused value is said on the screen and the row keeps its old value. Which kinds a phone is pushed and its quiet hours stay on the phone, since they belong to its own subscription (`tui/alert-settings.ts`, `bun test ./mobile/tests/tui-alert-settings.test.ts`).

**The Monitor's plan in the text client.** `P` on the Monitor tab (5) opens the saved plan for the next work day as the phone's Plan shows it: the day, when and by which model it was written, the summary, then each stage with its tasks, project, minutes and pane, a skipped line marked and the reason under each. A plan being written, a failed one and the automatic run's state and message show above it, and the screen reads again with each poll so a run can be watched. `n` writes a plan now (`POST /api/monitor/plan`), `a` starts the automatic run or stops one that is going (`POST /api/monitor/auto`); a refusal (a plan being written, a run going) is shown as the server words it. A line's number then `s` skips it or brings it back, `>` moves it one stage later and `<` one earlier (`POST /api/monitor/plan/line`; `2s` is line 2, the digits show in the hint and `Esc` drops them; the lines carry the numbers the server counts them by). `d` switches the daily writing, `o` its notification, `t` types the time (HH:MM, a wrong one is refused and kept for correcting) and `m` the model that writes it, empty for omp's own default (`POST /api/monitor/settings`, which takes the four together; the screen shows them under the status). `c` types what to change in the plan (spaces and all, up to the 1000 characters the server takes) and Enter asks the model (`POST /api/monitor/plan/discuss`); its answer shows under the plan as the last answer, and it may revise the lines. With no plan yet, or an empty message, nothing is sent; a message the server drops because a plan is being written stays typed. `p` lists the open panes with a box each, as the phone's *Plan for these panes* does: Space or Enter ticks or unticks the pane under the cursor and saves at once (`POST /api/monitor/panes`; ticking every pane saves "all", so a pane opened later is planned too, the last tick cannot be removed, and with one pane open it says the plan is for it), `a` ticks them all, Esc returns to the plan. A line's number then `@` lists the open panes with "none yet" first, opened on the line's own pane; Enter sends the line to the one chosen (`POST /api/monitor/plan/line {index, paneId}`, as the phone's Pane menu does). Choosing the line's own pane says so, a pane waiting on you is refused as the phone greys it, and a refusal from the server (a pane closed meanwhile) is shown as worded and leaves the list open (`tui/monitor-plan.ts`, `tui/plan-scope.ts`, `tui/plan-pane.ts`, `bun test ./mobile/tests/tui-monitor-plan.test.ts ./mobile/tests/tui-plan-scope.test.ts ./mobile/tests/tui-plan-pane.test.ts`).

**Attach in the text client.** `a` in an open pane asks for the path of a file on this machine (`~` and quotes work), uploads it as the phone's attach button does and adds `@<path on the server>` after whatever is already in the message box; Enter then sends it. A picture goes to `POST /api/panes/:id/image` (15 MB), anything else to `POST /api/panes/:id/file?name=` (50 MB, any backend), so a document reaches an agent in a rex block (`rx:`) where nothing can be pasted or dragged. A missing file, a folder, an empty or too large one is refused before the upload; a picture on a rex pane and a type the server does not read are refused in the server's own words. `Tab` in that prompt lists the pictures any paired device attached lately (the phone's recent pictures, `GET /api/uploads`), one at a time with how long ago: `↑↓` choose, Enter adds its `@<path>` without uploading it again, Esc returns to the path. `bun test ./mobile/tests/tui-attach.test.ts`.

**Hand over in the text client.** `h` in an open pane's transcript (`T`) does what the phone's handover bar does: it asks to continue the session in the other agent (omp and agy swap; a claude session goes to omp with `h` or agy with `H`), and `y` posts `POST /api/sessions/:id/handover`. The new agent starts in a tmux window on the server, so it works from a rex pane (`rx:`) as well as a tmux one; the targets come from the phone's `HANDOVER_TO` (`tui/handover.ts`, `bun test ./mobile/tests/tui-handover.test.ts`).

**Open an agent in the text client.** `O` in an open pane that runs no agent does what the phone's Open an agent buttons do: `o` omp, `a` agy or `c` claude, then an optional model (empty: the agent's own default) and Enter, which posts `POST /api/panes/:id/open` and the server types the full-permission command into the pane. A rex block (`rx:`) left at a shell prompt needs no terminal of its own for it. The pane's screen says whether an agent could start there (`launch`, a shell or an nvim float); an agent already running, or a pane that is not at a shell, is refused with the reason (`tui/open-agent.ts`, `bun test ./mobile/tests/tui-open-agent.test.ts`).

**Running a command in a shell pane in the text client.** In an open pane that runs no agent, a line typed with `i` and sent with Enter is a command for its shell, as the phone's *Run a command* box does it: `POST /api/panes/:id/termkey {line}` clears what was half-typed, types the line and presses Enter. The keys `c` (Ctrl-C), `t`, `x`, `y`, `n` and keys mode (`K`) go to the same route as terminal keys, because the agent routes (`/send`, `/key`) refuse a pane with no agent. This is how a rex block (`rx:`) left at a shell prompt gets `git pull` or an interrupt without a terminal of its own. A command is one line of at most 4000 characters, said before it is sent; a pane whose foreground program is not a shell is refused by the server (409) and the line stays in the box. A pane the list does not know is treated as an agent pane (`tui/shell-pane.ts`, `bun test ./mobile/tests/tui-shell-pane.test.ts`).

**Recent projects in the text client.** *Open a project* (`o`) lists the projects opened or sent an issue note from this client lately first, newest first and marked `recent`, as the phone's list does with its last six (`orderProjects`); the filter narrows them like the rest, so a new rex pane in the folder you worked in is one `o` `Enter` away instead of a search through a hundred names. The list is kept while the client runs and starts empty on the next start (`tui/projects.ts`, `bun test ./mobile/tests/tui-projects-recent.test.ts`).

**A project's panes and git in the text client.** `→` on a project in *Open a project* (`o`) opens what tapping its row shows on the phone, read through `GET /api/projects/detail?name=`: where its git stands (branch, changes, ahead/behind, last commit), the panes already working in the folder and its latest sessions, in the phone's words. So a person sees that a rex `rx:` pane is already in the folder before `Enter` starts a second one: `1`-`9` open that pane or read that session (`Esc` in the session comes back to this view), `Enter` still starts a new shell with the chosen agent, and `Esc` returns to the projects (`tui/project-detail.ts`, `bun test ./mobile/tests/tui-project-detail.test.ts`).

**Telling another agent from an open pane in the text client.** A message typed in an agent pane's box that opens like *tell raspberry to run the tests* (also *ask*, *have*, *send to*) goes to `POST /api/tell` as the phone's box does, so it reaches that pane and not the agent you are in. If the server sends it on its own, the client says *Sent to raspberry: …*; otherwise it asks `y/n` and `y` types it into the other pane (a rex `rx:` pane like a tmux one), or starts omp in a project that has none. A refusal leaves the draft in the box, and a message that names no pane is sent here as usual; the verb check and wording are the phone's (`web/src/tellLogic.ts`, `tui/tell.ts`, `bun test ./mobile/tests/tui-tell.test.ts`).

**Compaction log in the text client.** `c` on the Stats tab opens the phone's *Compaction* report: for the last 30 days, what each kind of context compaction freed, how long until the room filled again (median), how many freed nothing, the latest compactions with the gap after the one before, and the note that agy's are inferred. `↑↓` and PgUp/PgDn scroll, `r` reads the session logs again, `q` or Esc goes back (`tui/compactions.ts`, `GET /api/compactions`, `bun test ./mobile/tests/tui-compactions.test.ts`).

**Models and projects in the text client.** `b` on the Stats tab opens what the phone's Stats shows under the per-agent table, for one agent (the one with the most requests in the range first): requests and errors, estimated cost (tokens for agy and the Alibaba plan), tokens, cache hit, the change against the stretch before, a bar per day with the peak, and the *By model* and *By project* rankings with each row's share and what the listed rows leave out. `←→` pick the agent, `[ ]` the range, `↑↓` and PgUp/PgDn scroll, `r` reads again, `q` or Esc goes back (`tui/breakdown.ts`, `GET /api/stats`, `bun test ./mobile/tests/tui-breakdown.test.ts`).

**Finishing an @project in the text client's message box.** Once the text ends in an `@` (*ask to @em*), the box shows a row under it, *Project › @em-pi  @em · Tab finishes the first*, as the phone's chips do, and `Tab` completes the first one as `@em-pi ` ready for the rest of the message, which is what *tell*/*ask* reads (above). The folders come from `GET /api/projects`, read when the first `@` is typed; the match, order and completion are the phone's (`web/src/atProjects.ts`), and a rex `rx:` pane's box offers them like a tmux pane's, as does the box in a transcript (`tui/at-projects.ts`, `bun test ./mobile/tests/tui-at-projects.test.ts`).

**Another pane waiting, in an open pane of the text client.** When another agent pane (a rex `rx:` one too) waits on you, an open pane shows a row under its title, *raspberry needs you · o opens it* or *3 other panes need you · o lists them*, as the phone's banner does, because the open pane hides the tab badge. `o` opens the one pane that waits (the Panes cursor moves to it) or, when several wait, goes to the Panes list; with none waiting it says so (`tui/other-waiting.ts`, the phone's `otherWaitingNotice`, `bun test ./mobile/tests/tui-other-waiting.test.ts`).

**Pictures of a pane, in an open agent pane of the text client.** `I` lists the newest pictures in the pane's session (up to eight, oldest first, each once), as the phone's *Recent images* strip under the pane does. A rex `rx:` pane's screen is only its last 80 lines, where a pasted screenshot is just *[Image #1]*, so this is the one place a terminal reaches the picture. `↑↓` choose, Enter saves the picture to `em-pi-images/` in the temp folder and copies its path (open it with whatever viewer the terminal has), Esc goes back; a session with none says so (`tui/pane-images.ts`, the phone's `recentImages`, `bun test ./mobile/tests/tui-pane-images.test.ts`).

**A pane's last reply in Vietnamese, in the text client.** `d` (dịch) in an open agent pane posts the reply the phone's card shows (`lastReplyMd`, else `lastReply`) and the pane's project to `/api/translate`, as the card's VI button does, and shows the Vietnamese on a scrolling screen: `↑↓` / PgUp / PgDn / `g` / `G` scroll, `y` copies it, Esc returns to the pane. A pane with no reply yet, or a translator that is down, says so in the pane; English is never shown as if it were translated (`tui/vi.ts`, `bun test ./mobile/tests/tui-vi.test.ts`).

**Pin and Notify, in an open pane of the text client.** `p` pins the open pane (or lets it go) and `W` asks for one notification when its current run ends (or cancels the ask), as the phone's pane settings do with *Pin* and *Notify*. Both used to work only on the Panes list, where `p` and `w` act on the row under the cursor, so a person who had just opened a rex `rx:` pane and found its agent mid-run had to go back and find the row again. A pinned or watched pane shows `★ pinned` or `watching` after its title; a refusal (nothing runs at a shell prompt) is shown as the server words it (`tui/pane-flags.ts`, `bun test ./mobile/tests/tui-pane-flags.test.ts`).

**An open pane's status in the text client.** The title of an open agent pane says what the phone's status bar above it says: *working · running 5 min*, *needs you · answer below* or *idle · quiet for 2h*, with the same words (`statusHint`, shared with the phone) and read from the pane list that is polled while the pane is open. A rex `rx:` pane's screen is only its log, so this is how one sees from inside it whether the agent still works. A pane that runs no agent shows none (`tui/pane-status.ts`).

**Model names finished by Tab in the text client.** In the model prompts (`M` in an open pane, `M` on the Panes list) `Tab` finishes the typed name from omp's list (`GET /api/routines/models`, as the phone's model box): one match fills the box, several fill their shared start and are listed in a row under the prompt. A name the list lacks still works: it is free text (`tui/model-complete.ts`, `bun test ./mobile/tests/tui-model-complete.test.ts`).

**The Monitor plan's model finished by Tab.** In the plan's model prompt (`P` on the Monitor tab, then `m`) `Tab` finishes the name from omp's models and agy's (`agy/<model>`, `GET /api/routines/agy-models`), as the phone's Monitor settings box; the rows and the free-text rule are those of the pane prompts (`tui/model-complete.ts`, `bun test ./mobile/tests/tui-monitor-plan.test.ts`).

**Routine project folders in the text client.** `F` on the Inbox opens the phone's *Project folders* box: the folder `em` runs in (always read), the folders added, and the folders of open terminals. `↑↓` choose, Enter adds an offered folder, `n` types a full path (one that does not start with `/` is refused on screen, nothing sent), `x` stops reading a listed one, `r` reads again, `q` or Esc goes back. Each change is one request to `/api/routines/projects`, as on the phone; a refusal is shown as the server words it and a typed path stays in the box (`tui/project-folders.ts`, `bun test ./mobile/tests/tui-project-folders.test.ts`).

**Jump to a time in the text client.** `t` in a transcript (a session from Sessions, a search hit, a pane's transcript) asks for a time as the phone's *Jump to a time* does: the prompt shows the session's first and last message (`GET /api/sessions/:id?span=1`) and Enter opens the transcript from the first message at or after what was typed (`?time=`, then the page from that message on, as a search hit opens). Times are local and count from the last message: `start`, `end`, `90m`, `1h`, `2d`, `1w`, `09:30` (that time on the last message's day), `12-25 14:00` or `2026-12-25 14:00` (the time is optional). A time that is not understood keeps the prompt open and says so; a session without timestamps shows the server's refusal and no prompt opens; Esc cancels (`tui/jump-time.ts`).

**Back or next after a send, in the text client.** `B` in an open pane cycles what the pane does once a message went through or an approval or an ask was answered: *stay* (the default), *back* to the Panes list, or *next*, the pane after it in the listed order, as the phone's *Back after send* and *Next after send* do (the same `afterSendHash` rule, no wrap: after the last pane the list opens). It helps most on an `rx:` pane in rex, where a person answers one waiting agent after another with no tmux window to switch. The hint shows the current choice; a send the server refused does not leave the pane, and the choice lasts for the session only (`tui/after-send.ts`).

**Open now in the text client's project list.** `Ctrl-O` in *Open a project* (`o`) shows only the projects with a pane open, as the phone's *Open now* chip does, so the folder a rex `rx:` block already runs in is found without scrolling a hundred names, and its count ("2 panes open") tells whether another window is wanted. The row *Show: All · 12  Open now · 3* appears once any project has a pane open; the filter box still narrows within it, and a second press shows all again (`tui/projects.ts`, `bun test ./mobile/tests/tui-projects-recent.test.ts`).

**Why a pane matched in the text client's search.** `/` in the Panes list already finds a pane by the whole of its last reply or the text on its screen, but a pane that matched on that alone showed nothing to say why. A row under the card now reads *On the screen:* or *In the reply:* with the word in its line, as the phone's card does, which is what a rex `rx:` block needs most: it has no session title or prompt to match, so the screen is often the only reason it is listed. A word the card already shows adds no row (`tui/search-hit.ts`, `bun test ./mobile/tests/tui-search-hit.test.ts`).

**Run a code block in the text client.** `r` in a transcript (a pane's `T`, including a rex `rx:` pane's, or a session) takes the newest closed code block of the agent's replies into the Console's input line, as the phone's *Run* under a code block does: the Console of the pane's project (a picker when none is known, the block waiting through it), and nothing runs until Enter, so the command can be read and edited first. `r` again after `Esc`, `q` takes the next older block, wrapping round (`tui/code-run.ts`, `bun test ./mobile/tests/tui-code-run.test.ts`).

**Narrow the text client's Panes list to the panes that need you.** `f` in the Panes list walks the phone's chips above the list: *Needs you*, *Suggested* (an idle pane with a suggested message ready) and *Alibaba* (panes on the Alibaba Token Plan), then back to every pane. A chip shows in the walk only while a pane would match, so a day with many rex `rx:` blocks open can be cut to the few that wait for an answer without a project filter. The footer names the chip and its count, `Esc` clears it with the project, an empty list says why, and `u`, `S`, the open pane's `[` `]` and the bulk model change all keep to the narrowed list. The list is still the same `GET /api/panes`.

**A pane search that only shell panes match, in the text client.** `/` on the Panes list searches the agent panes, so a rex `rx:` block just opened with `o` and still at its shell prompt (no agent started) is hidden and its name found nothing. When the search finds no agent pane and no chip or project narrows the list, the empty list now adds how many shell panes match and that `a` shows them, the phone's *Show N shell panes* button (`searchPanes` over the same `GET /api/panes` list, `tui/shell-hits.ts`).

**Low host figures in the text client.** The header names what the computer has low, as the phone's *This computer* strip colours it amber or red: *This computer low: battery 12% · disk 3.1 GB free*. It reads the `GET /api/system` the poll already makes for the panes-backend note, judges each figure with the phone's own `systemParts` (a charging battery never reads low), and says nothing while all is well or the read fails. It matters most when an agent in a rex `rx:` block fills the disk or drains the battery while only its pane is watched (`tui/system-low.ts`, `bun test ./mobile/tests/tui-system-low.test.ts`).

**Naming a pane from its steward report in the text client.** `n` on the steward screen (`w` in an open pane, a rex `rx:` pane included) types a name for that pane, as the phone's name box under the steward band does: the box starts with the current name, Enter saves it for every device and the screen's title follows, an empty name clears it and Esc cancels (`tui/rename.ts`, `tui/app.ts`; test `tests/tui-steward-name.test.ts`). The desk-wide report has no pane to name, so it offers no `n`.

**The phone's steward model and focus in the text client.** A steward report asked for with `w` in an open pane (a rex `rx:` pane included) or with `t` for every pane is now written by the phone's *Steward's model* and covers what its *What every report should cover* names, instead of omp's own default model with no focus. The phone keeps both on the device and copies them to the server when it switches the steward's notifications; the text client reads that copy (`GET /api/steward-notify`) and sends it with the request. Until the phone has saved one, or when the host cannot say, the request is the plain one (`tui/steward-brief.ts`, `tests/tui-steward-brief.test.ts`).

**A pane that closed under the text client.** When the open pane ends meanwhile (an agent that exits closes its rex `rx:` block, a tmux pane goes with its window), the screen read fails with *Pane no longer exists.*: the text client leaves for the Panes list at once and says *This pane has closed: its agent or terminal ended, or tmux restarted* (a pane address the dashboard does not use is told apart, as on the phone), instead of keeping a frozen screen whose every key can only fail. Any other failed read keeps the pane open and shows the error (`tui/pane-gone.ts`, `tui/app.ts`; test `tests/tui-pane-gone.test.ts`).

**Resume from a session's transcript in the text client.** `R` in a transcript opened from Sessions (or from a search or pinned hit) asks once, as the phone's *Resume* button in the transcript header does, names an agent of that kind already running in the folder, then starts the session in a new window on the computer and opens that pane, a rex `rx:` block where rex is on, instead of leaving you on the Panes list. A session already open in a pane opens that pane instead (the phone shows *Open pane* in place of *Resume*), and a pane's own transcript or a sub-agent's offers no `R` (`POST /api/sessions/:id/resume`; `tui/resume-read.ts`, `bun test ./mobile/tests/tui-resume-read.test.ts`).

**Naming a shell pane from inside it, in the text client.** `E` in an open pane types a name for it, as the phone's name box under *Settings* does for a pane that is not an agent: a rex `rx:` block still at its shell prompt has no steward report to carry the box (`w`, then `n`), and so could be named only from the Panes list. The box starts with the current name, Enter saves it for every device and the screen's title follows, an empty name clears it, Esc cancels, and typing stops at 40 characters (`tui/rename.ts`, `tui/app.ts`; test `tests/tui-pane-name.test.ts`, run with `bun test ./tests/tui-pane-name.test.ts`).

**Finishing a command in a shell pane by Tab, in the text client.** In the command box of a pane that runs no agent (a rex `rx:` block left at its shell prompt is the usual one), `Tab` finishes the typed line as the phone's *Run a command* box ghosts it: first with the newest command run from this client that continues it (kept for the session, as the zsh of the host may not have written it yet), then with the newest line of the host's zsh history (`GET /api/console/history?prefix=&limit=1`, the route the Console uses). Enter then runs the finished line as before. A line nothing continues stays as typed and says so, an empty line is left alone, and an agent pane's box keeps its own Tab (`tui/shell-complete.ts`, `tui/app.ts`; test `tests/tui-shell-complete.test.ts`, run with `bun test ./tests/tui-shell-complete.test.ts`).

**Earlier commands in a shell pane by ↑ and ↓, in the text client.** In the same command box (a pane that runs no agent; a rex `rx:` block left at its shell prompt is the usual one, and it has no terminal of its own to press ↑ in), `↑` puts the newest command run from this client in the box, as the phone's *Recent* chips do, and each further `↑` goes one older (the last 20, the phone's own `pushRecent` list); `↓` comes back toward the newest, and past it gives back the line that was being typed. Enter runs what is shown. Nothing is sent by the keys, they do nothing before a first command has been run here or once the box is in vim normal mode, and the hint starts with `↑↓ recent` only while there are commands to recall (`tui/shell-recent.ts`; test `tests/tui-shell-recent.test.ts`).

**A shell pane's screen ends at its prompt, in the text client.** The empty rows a capture carries under the cursor are dropped from an open pane that runs no agent (a rex `rx:` block left at its shell is the usual one), as the phone does, so the pane opens on the prompt line and not on blank space; an agent's screen is shown as captured (`tui/screen-tail.ts`).

**Holding a routine in the text client.** On a routine row in the Inbox, `p` pauses its routine for a day and `P` for a week, as the phone's *Pause 1 day* and *Pause 1 week* do; on a routine that is on hold either key asks to resume it, as *Resume* does. Each asks first. Under the selected row the phone's failure-streak note shows once its last runs all failed (*The last 3 runs all failed…*), and a held routine says *on hold until Dec 20, 00:00* instead. (`tui/routine-hold.ts`, `bun test ./mobile/tests/tui-routine-hold.test.ts`)

**Sharing an omp session from the text client.** On an open omp pane whose session is being shared (started with `/collab` in the pane; a rex `rx:` block shows it as a tmux pane does), `H` copies the shared-session link to the clipboard, as the phone's *Open shared session* opens it, and `Z` stops sharing after a `y`, as *Stop sharing* does; the key hints list both only while the pane is shared, and on one that is not, they say to type `/collab` (`tui/share.ts`, `bun test ./mobile/tests/tui-share.test.ts`)

**Filtering changed files on the Git screen in the text client.** On the Git screen (`b` in an open pane, a rex `rx:` block included), `/` narrows the listed conflicts, staged files, changes and untracked files by path, previous name or status word, as the phone's *Filter files* box does (`filterGitFiles` in `web/src/git.ts`): Enter keeps the filter so `s` or Enter acts on the matching row, and Esc clears the filter before leaving the screen (`tui/git.ts`, `bun test ./mobile/tests/tui-git-filter.test.ts`).

**Sorting folders in the Explorer in the text client.** In the Explorer (`f` in an open pane, a rex `rx:` block included), `o` steps the folder's sort order through `name`, `newest` and `largest`, as the phone's *Sort* chip does (`sortExplorerEntries` in `web/src/explorerLogic.ts`), keeping folders first and carrying the chosen order into subfolders and reloads (`tui/explorer.ts`, `bun test ./mobile/tests/tui-explorer-sort.test.ts`).
