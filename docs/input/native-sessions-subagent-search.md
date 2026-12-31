# Search the sub-agents' titles on the native Sessions list

## Problem
`android/README.md` and `sessions-subagents-fold.md` left the title search over sub-agents on the web: the phone asks the list with `children=0`, because the sub-agent rows are most of its body (up to 160 KB a row). A word that only a sub-agent's title holds (an explore or task agent named after the thing looked for) found nothing on the phone.

## Goal
The Sessions search matches the titles of a session's sub-agents at any depth, as the web's does, and a card that matched only through one names it ("Sub-agent: ...").

## Scope
- `GET /api/sessions?children=titles` keeps no `children` on a row and adds `subTitles`, a flat list of the titles (`mobile/sub-titles.ts`). `children=0` and no parameter answer as before.
- `SessionsLogic.Session.subTitles`, the filter and `subHit` read it; `SessionsCard` shows the hit line.

## Constraints
- A title list is a few lines a row, so the poll stays as light as before. No new dependency.
