---
artifact: plan
feature: 005-pcnode-peripherals
feat_code: PCN
status: draft
spec_version: 1
created: 2026-12-12
updated: 2026-12-12
pipeline_version: 1.0.10
model: alibaba-token-plan/qwen3.8-flash
---
# Implementation Plan: pcnode — phone control of PC peripherals

**Branch**: `main` (pcnode) + `main` (em-pi) | **Date**: 2026-12-12 | **Spec**: `specs/005-pcnode-peripherals/spec.md`

**Input**: Feature specification from `specs/005-pcnode-peripherals/spec.md`

## Summary

Two deliverables. (1) `pcnode` — a standalone Rust sidecar built on **topcoat**
(axum-style router/views/cookies) that shells out to the host's own CLIs
(`grim`, `wpctl`, `brightnessctl`, `hyprctl`, `arecord`, `ffmpeg`) behind a
constant-time token gate, and serves a small server-rendered control panel.
(2) an **em-pi seam**: a `/pcnode/*` proxy family in `mobile/pcnode-routes.ts`
that forwards to the loopback sidecar with the bearer injected server-side,
behind the dashboard's existing login. Retroactive mode: the sidecar source is
already scaffolded; the plan documents the built shape and the remaining seam.

## Technical Context

**Language/Version**: Rust edition 2024 (pcnode); TypeScript/Bun (em-pi seam)

**Primary Dependencies**: topcoat 0.12 (rt-multi-thread tokio), serde/serde_json; em-pi unchanged deps

**Storage**: none — state lives in the OS (PipeWire, backlights, Hyprland); one temp file per camera snap, deleted after read

**Testing**: `cargo test` (pure helpers: token compare, parsers, validators, clamps); `bun test` for the proxy family; curl smoke for routes; browser check for the panel

**Target Platform**: Linux (NixOS/Hyprland host `travis`), phone browsers via the dashboard

**Project Type**: web-service (sidecar) + integration seam

**Performance Goals**: panel load < 2 s; control effect < 1 s; single-command timeout 5–20 s

**Constraints**: loopback bind by default; no continuous capture; argv-only exec (no shell); phone holds no pcnode token

**Scale/Scope**: 1 trusted user, ~10 routes, ~12 Rust files + ~2 TS files

## Constitution Check

Gates from `specs/constitution.md` absent for this repo; project rules from
`AGENTS.md` apply: separate project (honored — `~/Develop/pcnode`), tests for
every change (unit + proxy tests planned), no new deps in em-pi (proxy uses
built-in fetch), scope discipline (phase-2 Android app deferred to its own
idea file). PASS.

## Design Approach & Standards

- **Solution fit (VIII)**: host CLIs already do every peripheral action
  correctly; a thin token-gated HTTP wrapper is the smallest thing that works.
  Deliberately NOT built: websocket streaming, persistent mic buffer, per-user
  roles, TLS (loopback + dashboard edge already terminate TLS), an em-pi
  plugin API (the proxy seam is 1 route family; a plugin framework would be
  speculative generality for one consumer).
- **Design patterns**: topcoat module-router (one handler per file, layers for
  auth/cookies); argv-runner helper (`exec::run`) as the single choke point for
  subprocess safety (validation + timeout + no shell); snapshot aggregation
  (`tokio::join!`) so the panel needs one request.
- **Status codes / interface semantics (IX)**: 200 JSON/PNG/JPEG/WAV success;
  400 validation rejects (`bad device`, `bad monitor name`, `nothing to set`);
  401 missing/wrong token (JSON for API, redirect for browser page loads);
  303 after unlock; 502 when the underlying CLI fails or sidecar unreachable
  (proxy). Error body is always `{"error": "string"}`. See `contracts/`.
- **C4 architecture (X)**: Context = phone ⇄ dashboard ⇄ pcnode ⇄ host CLIs;
  Container = pcnode sidecar (loopback :4792) + em-pi Bun server; Component =
  auth layer, panel view, api handlers, exec runner. Not rendered as HTML in
  this pass (single-service scope; `sdd-architecture` can generate it later).

## Project Structure

### Documentation (this feature)

```text
specs/005-pcnode-peripherals/
├── clarifications.md
├── spec.md
├── plan.md
├── contracts/
│   ├── EPI-PCN-CT-001.md   # GET /api/state
│   ├── EPI-PCN-CT-002.md   # PUT /api/volume
│   ├── EPI-PCN-CT-003.md   # PUT /api/brightness
│   ├── EPI-PCN-CT-004.md   # POST /api/display
│   ├── EPI-PCN-CT-005.md   # POST /api/mic
│   ├── EPI-PCN-CT-006.md   # POST /api/camera
│   ├── EPI-PCN-CT-007.md   # GET /screen.png + panel assets
│   └── EPI-PCN-CT-008.md   # em-pi /pcnode/* proxy mapping
└── tasks.md
```

### Source Code (repository root)

```text
~/Develop/pcnode/                 # separate repo (git init done)
├── Cargo.toml                    # topcoat, tokio rt-multi-thread, serde, serde_json
└── src/
    ├── main.rs                   # env (PCNODE_TOKEN/PORT/HOST) + router build + serve
    ├── exec.rs                   # argv runner: timeout, no shell; safe_device/safe_monitor
    └── app/
        ├── mod.rs                # AppToken, module router, layer order
        ├── auth.rs               # #[layer("/")] bearer-or-cookie gate
        ├── respond.rs            # deny/json/bytes/text/redirect builders
        ├── health.rs             # GET /health (ungated)
        ├── unlock.rs             # GET/POST /unlock (cookie set)
        ├── layout.rs             # html shell + CSS
        ├── index.rs              # GET / panel page
        ├── screen.rs             # GET /screen.png (grim)
        ├── panel_js.rs           # GET /panel.js (raw include_str)
        ├── panel.js              # client behaviour (relative URLs)
        └── api/
            ├── mod.rs
            ├── state.rs          # GET /api/state snapshot (+ parse_volume test)
            ├── volume.rs         # PUT /api/volume
            ├── brightness.rs     # PUT /api/brightness
            ├── display.rs        # POST /api/display
            ├── mic.rs            # POST /api/mic (+ clamp test)
            └── camera.rs         # POST /api/camera

em-pi seam (this repo):
├── mobile/pcnode-routes.ts       # handlePcnode(req, url, token): proxy family
├── mobile/route-chain.ts         # mount /pcnode when EM_PCNODE_URL set
└── mobile/tests/pcnode.test.ts   # stub-upstream proxy tests
```

**Structure Decision**: two repos, one seam. pcnode owns everything
peripheral; em-pi only forwards authenticated traffic and injects the bearer.

## Contracts (frozen for implementation)

All routes: `Authorization: Bearer <PCNODE_TOKEN>` **or** cookie `pcnode=<token>`.
Base: `http://127.0.0.1:4792` (4791 belongs to the collab relay proxy). Under the dashboard every path gains the
`/pcnode` prefix and the bearer is injected by the proxy. Details per route in
`contracts/`.

## Phases

- **Phase 0 (research)**: topcoat router/layer/cookie API confirmed from its
  llms.txt (done — layer signature, module_router, CookieLayer ordering).
- **Phase 1 (design)**: this plan + contracts (done).
- **Phase 2 (sidecar)**: scaffold written; remaining = build, fix, run, smoke.
- **Phase 3 (seam)**: pcnode-routes.ts + chain entry + tab + tests.
- **Phase 4 (deploy)**: systemd user unit + env wiring + dashboard restart.

## Complexity Tracking

No constitution violations to justify.
