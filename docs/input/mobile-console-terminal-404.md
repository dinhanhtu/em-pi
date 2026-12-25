# The Console's Terminal button 404s when the console's project left the library

## Problem
`POST /api/projects/open` 404 ×6 in the week's usage log (Dec 23, two bursts): in the phone's Console the person tapped `Terminal` repeatedly — the label logged taps at 519703, 526031, 527399 ms apart — and every tap failed the same way. The console remembers the project it was opened from (row JH); when that folder has left omp's library (row GZ), the open request 404s every time and the button does nothing the person can see except a line they keep re-tapping past. JG made an unknown project show as `(no project)` on the pane list, but the console path still offers a Terminal that cannot work.

## Goal
A console whose project is not in the library does not send a doomed open: it opens the terminal at the console's own folder path if the server accepts a path, or says why the button is off, so no failed request and no repeat-tapping.

## Scope
`mobile/web/src/views/ConsoleView.tsx` (Terminal button state and reason line), `mobile/project-routes.ts` (accept the console's folder as a fallback, or keep 404 with a clearer error), tests in `mobile/tests/`.

## Constraints
- Both files are another agent's dirty work right now — implement when clean.
- Keep row JH's rule: a console opened from a pane's shell still inherits that pane's project.
