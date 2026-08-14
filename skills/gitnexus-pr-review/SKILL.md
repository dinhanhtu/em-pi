---
name: gitnexus-pr-review
description: "Use when the user wants to review a pull request, understand what a PR changes, assess risk of merging, or check for missing test coverage. Examples: \"Review this PR\", \"What does PR #42 change?\", \"Is this PR safe to merge?\""
---

# PR Review with GitNexus

Analyse a pull request using the code knowledge graph: what changed, what it depends on, what might break, and whether tests cover the modified paths.

## When to Use

- "Review this PR"
- "What does PR #N change?"
- "Is this PR safe to merge?"
- "Check for missing test coverage in this PR"
- "Assess the risk of merging this branch"
- Understanding the blast radius of a diff before approving

## Workflow

```
1. Get the PR diff (gh pr diff <N> or git diff <base>..<branch>)
2. READ gitnexus://repos                     → find the indexed repo
3. For each changed symbol, use gitnexus impact analysis to find dependents
4. Check whether changed paths have corresponding test changes in the diff
5. Report: summary of changes, risk rating, untested paths, suggested reviewers
```

## Instructions

1. **Get the diff** — `gh pr diff <N>` or `git diff main..<branch>` if local.
2. **Extract changed symbols** — functions, classes, exports touched by the diff.
3. **Impact check** — for each key symbol: `gitnexus impact <symbol>` to find callers/consumers outside the PR.
4. **Coverage gap** — list files changed with no corresponding test changes.
5. **Report** with:
   - One-paragraph summary of what the PR does
   - Risk rating: Low / Medium / High (based on impact breadth and test coverage)
   - Untested changed paths
   - Callers outside the PR that may be affected

## Rules

- Never approve or merge — analysis only.
- Flag risk honestly even if the PR looks benign.
- If GitNexus is not indexed for the repo, fall back to `git log --oneline` and static grep for impact.
