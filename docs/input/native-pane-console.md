# A pane's own Console on the phone, native

## Problem
The global Console is a native screen, but a pane's own Console (the tray's "Console (N)") still opened the dashboard in a browser view.

## Goal
The same native Console, run in the folder that pane works in, with Back to the pane and a way to hand a run to that pane's agent.

## Scope
- `ConsoleScreen` takes a pane mode: `/api/panes/<id>/console` replaces the project's routes, the project picker is not shown, Back reads "Pane".
- "Ask agent" on a run with output: `POST /api/panes/<id>/reply` with the web's `agentAsk` text (`ConsoleLogic.agentAsk`: command, exit, output flattened, its end kept, 4000 characters).
- `NativeHomeActivity` opens it as an overlay over the pane (as Git and the Explorer) when the pane page asks for `console/<id>`.
- Not carried over, as in the global Console: terminal view, find, share links, labels, uploads. A button opens the dashboard's.

## Constraints
No new route and no new dependency. A closed pane shows the server's refusal in the banner.
