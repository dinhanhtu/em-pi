---
artifact: plan
feature: 001-remote-control-plane
feat_code: RCP
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Implementation Plan: Remote control plane for agent sessions

**Branch**: `main` (em-pi) | **Date**: 2026-12-03 | **Spec**: `specs/001-remote-control-plane/spec.md`

## Summary

Extend the existing Bun server in `mobile/` with three capabilities: (1) Web Push notifications fed by an omp extension (`agent_end`) plus an idle watcher for other agents, (2) an interactive pane view with an allowlisted key set, (3) an `em tasks` list read through the CLI. The front end stays plain ES modules served as a PWA, with a service worker for push.

## Technical Context

**Language/Version**: TypeScript on Bun (existing `mobile/` setup, `mobile/tsconfig.json`)

**Primary Dependencies**: `web-push` (new; RFC 8030/8291/8292 encryption and VAPID signing). Justification: re-implementing payload encryption and VAPID JWT signing is about 150 lines of security-sensitive code; the library is the standard implementation.

**Storage**: JSON files in `~/.config/em-pi/` (`vapid.json`, `push-subs.json`, optional `mobile-token`), mode 0600.

**Testing**: `bun test` for pure logic (key allowlist, pane gating, task parsing, idle state machine, dedupe, auth gate, push expiry handling); manual device check for real delivery.

**Target Platform**: Linux host; Android Chrome and iOS 16.4+ home-screen PWA clients.

**Project Type**: Single project (server + static client)

**Performance Goals**: finish event to push request under 5 s; screen refresh every 1-2 s while a pane is open.

**Constraints**: every source file at most 200 lines (repo rule); no new native app; write endpoints fail closed without a token.

**Scale/Scope**: one owner, a handful of panes and devices.

## Constitution Check

No constitution file exists in em-pi; the em rules apply: tests for changed behavior, files at most 200 lines, no new dependency without justification (above).

## Design decisions

| Decision | Choice | Why |
|---|---|---|
| Notification channel | Web Push from the existing PWA | No third-party service, works on Android and iOS PWA, reuses the HTTPS tunnel. `ntfy` would need an extra app and topic secrecy. |
| Finish signal for omp | Extension on `agent_end` (main agent only) posting to `/api/notify` | Exact, no heuristics. |
| Finish signal for others | Idle watcher: active at least 10 s, then quiet for 20 s | agy and claude expose no hook here. Heuristic: a long silent tool call can produce a false "idle"; thresholds are env-tunable. |
| Dedupe | Per pane 30 s window shared by both sources | Spec FR-003. |
| Input transport | `tmux send-keys` to the pane id (existing `sendLiteralLine` plus key allowlist) | Works for every terminal agent. |
| Screen transport | Polling `GET /api/panes/:id/screen` | Simple; SSE/WebSocket can follow if polling proves heavy. |
| Task source | `em tasks --json --status <s>` with `cwd` at the em root | The em HTTP server is not always running. |
| Auth | Existing token; new `auth.ts` adds `requireWrite` (token must be configured) and `isDirect` (no proxy headers) | Spec FR-010, FR-011. |
| Nested nvim omp | Interactive, via `sendToChannel` (nvim RPC) with the same key set as raw bytes | Most of the owner's omp sessions run inside nvim `:terminal` buffers; `mobile/detect.ts` already writes to them. |

## Project Structure

```text
mobile/
  auth.ts          token load, isAuthed, requireWrite, isDirect
  agents.ts        known agent commands, pane gating, key allowlist
  screen.ts        capture + send (line / key) for an agent pane
  emtasks.ts       run em tasks --json, parse, group
  push.ts          VAPID + subscription store + sendToAll (prune 404/410)
  notify.ts        finish-event handling, dedupe, idle watcher
  routes.ts        /api/panes/:id/screen|send|key, /api/em/tasks, /api/push/*, /api/notify
  server.ts        wires routes (existing)
  public/
    index.html     tabs: Panes, Tasks, Pane view
    app.js         panes tab + tab switching (existing)
    tasks.js       Tasks tab
    pane.js        pane view + input bar
    push.js        enable-notifications button, subscribe
    sw.js          push + notificationclick
extensions/
  em-mobile-notify.ts   agent_end hook -> POST /api/notify
tests/mobile/           bun tests
```

## Contracts

See `contracts/api.md` (EPI-RCP-CT-001).

Data model: none (JSON files for VAPID keys and subscriptions only; shapes in `mobile/push.ts`).

Contracts: see contracts

## Reuse Table

| Existing element | Reused for |
|---|---|
| `mobile/tmux.ts` `listPanes`, `capturePane`, `sendLiteralLine` | Pane discovery, screen capture, literal line send |
| `mobile/detect.ts` `resolveOmpTargets`, `captureTarget` | omp and nested-omp detection |
| `MOBILE_DASHBOARD_TOKEN` cookie/bearer auth in `server.ts` | All new routes (moved to `auth.ts`) |
| `em-pi.ninosh.us` Cloudflare tunnel | HTTPS origin for service worker and push |
| `em tasks --json` CLI | Task list source |
