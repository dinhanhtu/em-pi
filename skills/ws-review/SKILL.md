---
name: ws-review
description: Review staged or recent changes for issues, style, and improvements
tags: [workspace, review, quality]
---

Here is the current diff (staged + unstaged):
!`git diff HEAD`

Recent commit history for context:
!`git log --oneline -8`

Two passes, in this order. **Recall first, filtering second.** Never merge them: a reviewer that
decides what matters while reading reports less. Opus 5 follows "only report what's important"
literally, and its extra findings are mostly real issues — so sweep wide, then filter with evidence.

## Pass 0 — ground truth before opinions

Run the cheap external signals and paste their real output. Never review from the diff alone.

- build / typecheck for the changed languages (`cargo check`, `tsc --noEmit`, …)
- tests that touch the changed files (not the whole suite)
- `lsp diagnostics` on each changed file
- `graphify impact "<changed symbol>"` for any exported symbol in the diff
- `git log -S '<removed line>' --oneline` for each non-trivial deletion (a fence you did not build)
- `.em-sdd/inventory/inventory.json` — does a new symbol duplicate an existing one?
- `em design-check --base <base>` — the mechanical findings for the diff; copy each into the SWEEP with its rule id (judgement-only items are yours to find)
- for a bug fix: `em bugs list` shows whether the bug is `fixed` with a proven guard; a fix with no guard is a `tests` finding

State the review surface: **N files, M hunks, K lines**. A review with no coverage line is not a review.

## Pass 1 — SWEEP (maximize recall)

List **every** observation. No severity words, no prioritising, no dropping. If you are unsure, list
it with `confidence: low` — deciding is Pass 2's job, not this pass's.

Walk all thirteen categories explicitly and say `none` where you found nothing, so a skipped category
is visible:

`correctness` · `tacit-contract` (name the Layer 1 axiom or IP-00N) · `security` (OWASP) ·
`data/migration` · `concurrency` · `error handling at boundaries` · `API/contract compatibility` ·
`tests` (genuine regression test? `engineering_principles.testing`) · `design` (cite principle id: SOLID-S/O/L/I/D, CA-1..4, distributed_design, api_design, data_modeling, twelve_factor, observability, accountability.reject_plausible) · `performance/allocation` · `convention drift` · `scope creep` · `docs/changelog drift`

One row per finding:

```
| id   | category | location            | claim                          | evidence                     | confidence |
| F-01 | tests    | src/foo.rs:120-128 | new branch has no test         | no test names `parse_empty`  | high       |
```

`evidence` must be something observed — a tool output, a line of code, a missing name. "Looks
risky" is not evidence.

## Pass 2 — TRIAGE (own the filter)

Every `F-NN` from Pass 1 appears here **exactly once** with a verdict:

- `must-fix` — breaks a contract, loses data, or ships a defect
- `should-fix` — real problem, not blocking
- `nit` — preference, no behavioural impact
- `dismissed` — **requires evidence**: the test that covers it, the line that already handles it, or
  the convention it follows

**Conservation check:** `count(Pass 1) == count(Pass 2)`. If the counts differ, the review is invalid
— restore the missing rows. This is the whole point of the split: dropping a finding must be a
visible, justified act, never a silent one.

## Output

1. Coverage line (files / hunks / lines, and which external signals ran).
2. Pass 1 table.
3. Pass 2 verdict table.
4. `must-fix` items only, each with the smallest concrete fix a developer could apply by hand.
5. If Pass 2 has no `must-fix` and no `should-fix`, say so explicitly — after showing the tables,
   never instead of them.

## Rules

- Do not add a "double-check" or verification-subagent step; run a real signal instead.
- Do not review code you did not read. Quote `file:line` for every claim.
- Report findings only. This skill never edits code.
