---
name: ws-daily
description: Summarise what happened in this repo today and suggest next steps
---

# Daily summary

```bash
em daily                  # since local midnight, your commits (git user.name)
em daily --days 2         # include yesterday
em daily --all-authors    # whole team
```

It prints, from git and the task board only (nothing inferred): commits grouped by conventional-commit
type, files touched by top-level directory, tasks marked done in the window, uncommitted files, a
status table per feature, and up to three next actions chosen in a fixed order — failed/blocked tasks,
in-progress tasks, then the first todo of each feature that saw work today.

Then write the reply from that output:

1. A 3–5 bullet summary of what was accomplished. Merge related commits into one bullet in plain words;
   cite commit hashes, task IDs and file names from the output, never from memory.
2. The top 1–3 next actions. Start from the command's **Next** list; reorder or drop items only for a
   reason visible in the output (e.g. an uncommitted file that belongs to a listed task).

If the output says `no task board`, say so and base next steps on the uncommitted files and commits only.
Commits by other authors, or work not yet committed, are not in the summary: mention that when `--all-authors`
or a look at `git status` would change the picture.
