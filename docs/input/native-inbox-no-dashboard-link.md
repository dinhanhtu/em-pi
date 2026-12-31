# Drop the Inbox's link to the dashboard

## Problem
The native Inbox header had a More chip that opened "More in the dashboard", which went to the web Inbox. The README said a routine's plan, steps, history and editing stayed there, but they are native now (`RoutineSteps`, `RoutineHistory`, `RoutineEditor`, `RoutineNew`), and so are the questions, Answered, the PC's notices, the Autopilot card and the project folders. The chip led to nothing the native page lacks.

## Goal
The Inbox header is the count and Refresh; no dead end to the dashboard.

## Scope
`InboxScreen` loses the chip and its button; the README no longer lists it. The screen still opens a session in the dashboard from a routine run.

## Constraints
No behaviour of the questions, notices or routines changes.
