# Talking about the Monitor's plan in the text client

Backlog row RG in `mobile-next-features.md`.

## Need

The phone's plan has a *Talk about the plan* box (`POST /api/monitor/plan/discuss`): the person says what to change (what runs first, what in parallel, which pane), the model answers and may revise the lines.
The text client's plan (rows RA, RE, RF) read the answer but said the talk "stays on the phone", so a change that needed words meant picking up the phone.

## Goal

`c` in the text client's Monitor plan types a message and Enter sends it; the answer shows under the plan as "Last answer about the plan", as it already did for answers given on the phone.

## Scope

- Only the message. Moving a line's pane and choosing the panes of the plan stay on the phone.
- No plan yet: `c` says to write one first, as the server does, and sends nothing.
- An empty message is refused. The text stops at the 1000 characters the server takes.
- The server drops a message sent while a plan is being written (`started: false`); the text stays typed so it can be sent again.

## Constraints

No new server route, no new dependency. `monitor-plan.ts` stays under 200 lines.
