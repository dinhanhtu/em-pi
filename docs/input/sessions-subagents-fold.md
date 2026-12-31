# Sub-agents folded under a card on the native Sessions list

## Problem
`android/README.md` listed the sub-agent rows under a session as not carried over. The web's Sessions list folds them under each card; the phone's list showed only the parent, so reaching an explore or task agent meant opening the session and finding it in the header first.

## Goal
Each card has a "Sub-agents" button that unfolds the session's sub-agents (recent days first, "Show N older", nested rows indented); a row opens that sub-agent's session.

## Scope
- `SessionsSubs` reads `/api/sessions/<id>?limit=1` once per card on the first tap and keeps the answer while the screen lives; `SessionsLogic.subAgents` and `noSubsNote` hold the parsing and the empty wording; rows come from `PaneTxSubs`, as on the session page.

## Constraints
- The list stays asked with `children=0` (children are most of its body), so no server change and no new dependency. The title search over sub-agents came later (`native-sessions-subagent-search.md`).
