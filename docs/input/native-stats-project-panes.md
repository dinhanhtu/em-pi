# Agents working under a project on the native Stats page

## Problem
On the web Stats page each row of "By project" lists the agents running in that folder, with what each is doing, and a tap opens the pane. The native page listed only the numbers, and its README said the pane links were not ported.

## Goal
Under a project's row, see which agents work there now and open one with a tap, as on the web.

## Scope
`GatePanes.inProject` picks the agents (up to two, needs-you first, only those with an activity strip or jobs) whose folder name equals the row's label; `GatePanes.under` draws them with the strip the Inbox uses under a routine's question. `StatsRead` reads `/api/panes` with the stats, and `StatsScreen` redraws when a strip appears or goes (`GatePanes.digest`).

## Constraints
The pane list is read with every 30 s refresh; if it fails the stats still draw without the strips. Only the By project ranking has them, as on the web.
