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
Token lives in `/tmp/em-pi-dashboard-token.txt`; visit
`https://em-pi.ninosh.us/login?token=<token>` once to set the cookie.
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
bun run mobile/server.ts --port 4790 --host 0.0.0.0   # LAN-reachable
```

Or via `just` from the `em-pi` root: `just mobile`.

## Securing it — set this before exposing beyond localhost

```bash
export MOBILE_DASHBOARD_TOKEN="$(openssl rand -hex 24)"
bun run mobile/server.ts
```

Without a token, anyone who can reach the port can start a **full-control**
`/collab` session (bash + write access) in any listed pane. With a token set,
`/` requires it once (`/login?token=...` sets an HttpOnly cookie); `/api/*`
requires it on every request. Required for the Cloudflare Tunnel option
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
- "Connect" sends `/collab` (idempotent — re-prints the existing link if
  already sharing), "View only" sends `/collab view`, "Stop" sends
  `/collab stop`. Each clears the target's current input line first before
  typing the command — avoid pressing these while you're mid-typing
  something else directly in that pane/terminal.
- The "Open session" link is the same `/collab` web link `omp` prints
  itself; this tool never sees session content, tokens, or transcripts.
