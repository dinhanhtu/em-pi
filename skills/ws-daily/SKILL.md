---
name: ws-daily
description: Summarise what happened in this repo today and suggest next steps
---

Today's commits:
!`git log --since="yesterday" --oneline --author="$(git config user.name)" 2>/dev/null || git log --since="yesterday" --oneline`

Files changed today:
!`git diff --name-only HEAD@{yesterday} HEAD 2>/dev/null || git diff --name-only HEAD~5 HEAD`

Current task board state:
!`sqlite3 -column .em-sdd/data/lifecycle.db "SELECT feature_slug, status, COUNT(*) FROM sdd_tasks GROUP BY feature_slug, status ORDER BY feature_slug;" 2>/dev/null || echo "(no lifecycle.db found)"`

Write a short daily summary (3–5 bullets) of what was accomplished. Then suggest the top 1–3 next actions based on in-progress and todo tasks visible above. Be specific — reference actual task IDs or file names where possible.
