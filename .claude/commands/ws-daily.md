---
name: ws-daily
description: Summarise what happened in this repo today and suggest next steps
---

Today's commits:
!`git log --since="yesterday" --oneline`

Files changed today:
!`git diff --name-only HEAD@{yesterday} HEAD 2>/dev/null || git diff --name-only HEAD~5 HEAD`

Current task board state:
!`sqlite3 -column .ai-workspace/data/lifecycle.db "SELECT feature_slug, status, COUNT(*) FROM sdd_tasks GROUP BY feature_slug, status ORDER BY feature_slug;" 2>/dev/null || cat specs/*/tasks.md 2>/dev/null | grep -E '^\- \[' | head -20 || echo "(no task board found)"`

Write a short daily summary (3–5 bullets) of what was accomplished today. Then suggest the top 1–3 next actions based on in-progress and todo tasks. Be specific — reference actual task IDs or file names where possible.
