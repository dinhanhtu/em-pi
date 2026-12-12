# pcnode: phone control of PC peripherals

Status: in progress (sidecar scaffolded at ~/Develop/pcnode, em-pi seam pending).

## Problem
The em-pi mobile dashboard can drive agents and terminals on the PC, but the
person cannot reach the machine itself from the phone: no screen peek, no
volume/brightness/display control, no mic listen-in, no camera snap; and the
phone side (read screen, reply to messages) has no bridge at all.

## Goal
A separate, self-owned Rust sidecar (`pcnode`, built on topcoat) that exposes
the PC's peripherals over a token-gated HTTP API plus a small server-rendered
panel page, integrated into the em-pi mobile dashboard as a proxied tab
(`/pcnode/*` -> `127.0.0.1:4791`). Phase 2 (later idea file, not this spec):
a companion Android app exposing phone-side screen content and notifications.

## Scope (phase 1)
- pcnode: GET / (panel), GET /health (no auth), POST /unlock (cookie),
  GET /screen.png (grim), GET /api/state, PUT /api/volume, PUT /api/brightness,
  POST /api/display (dpms on/off), POST /api/mic (arecord <=10 s),
  POST /api/camera (ffmpeg one frame). Auth: PCNODE_TOKEN bearer or cookie.
- em-pi: proxy family in mobile/pcnode-routes.ts mounted at /pcnode, injecting
  the bearer from EM_PCNODE_TOKEN so the phone never handles the raw token;
  panel HTML/JS/CSS rewritten so relative URLs keep working under the prefix.
- Security posture: loopback-only bind by default; token constant-time
  compare; device/monitor names validated before exec; no shell strings.

## Constraints
- Separate repo/project (~/Develop/pcnode), not inside em-pi; em-pi only grows
  the proxy seam. Rust + topcoat (user's choice, also dogfooding topcoat).
- Host tools are CLI: wpctl, brightnessctl, hyprctl, grim, arecord, ffmpeg.
- Phone app WebView cannot do native mic/camera of the phone itself; phone-side
  features are out of scope here (Android app idea file follows).
- One feature at a time; do not commit without approval.

## Rough size
M/L — new service (~12 Rust files) + integration seam + tests.
