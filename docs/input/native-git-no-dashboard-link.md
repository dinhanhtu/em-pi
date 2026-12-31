# Drop the Git page's link to the dashboard

## Problem
The native Git page had a More chip that opened "Diagram pages and commit help on the dashboard". Diagram pages are native since the Docs tab opens them (TJ), and the web's Git view has no commit-message help at all (`GitCommit.tsx` is a ghost box and a button), so the chip led to a page with nothing more than the native one.

## Goal
The Git header is Back and the title; no dead end to the dashboard.

## Scope
`GitScreen` loses the chip and `Hooks.openWeb`; `NativeHomeActivity` loses its implementation; the README no longer lists a button.

## Constraints
No behaviour of Changes, History or Docs changes.
