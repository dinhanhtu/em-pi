# Remote control plane for agent sessions

## Problem
`aven` (tasks + phone app over tailnet) only manages tasks. `em-pi/mobile` lists tmux panes and launches omp `/collab`, but it cannot show `em` tasks, cannot drive non-omp agents (agy, claude), and cannot tell the phone when an agent finishes.

## Goal
Grow `em-pi/mobile` into a phone-reachable control plane: see `em` tasks, watch and type into any agent's tmux pane, and get a push notification when an agent finishes a run.

## Scope (slice 1)
- `em` task list from the task board.
- Live, interactive view of an agent pane (omp, agy, claude): screen text + send line / allowed keys.
- Web Push notification when an agent finishes (omp `agent_end` hook; idle heuristic for other agents).

## Constraints
- Write actions (send keys, notify) require `MOBILE_DASHBOARD_TOKEN`; refused when no token is set.
- Only panes running a known agent accept input; raw shell panes do not.
- No new native app: PWA served by the existing Bun server.

## Out of scope (later)
Session transcript history (`~/.omp/agent/sessions`), allowlisted `em` command runner, `aven` bridge, xterm.js colour terminal.
