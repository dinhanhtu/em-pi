---
name: ws-review-drill
description: "Plausible-but-wrong review drill: build a realistic change hiding known defects (reverse a real fixed bug, or violate an engineering_principles pattern), have a human or recall-reviewer review it blind, score recall against a sealed key, turn misses into learnings. Trigger: review drill, plausible but wrong code, test the reviewer, does the reviewer catch this, review recall benchmark, practice code review."
tags: [review, quality, training, evaluation, engineering-principles]
---

# ws-review-drill

The JD bar: describe "a time an agent produced plausible-but-wrong code, how you caught it, and which fundamental
caught it". This skill manufactures that situation on demand, so the reviewer (human or `recall-reviewer`) and the
review prompts themselves are measured instead of trusted.

`$ARGUMENTS`: `human` or `agent` (default `agent`), optional `--bug BUG-XXX-NNN`, `--principle <id>` (e.g.
`SOLID-D`, `CA-1`, `IP-002`, `testing.genuine_regression_test`), `--count N` (default 1).

## Invariants

- **Blind.** The reviewer sees only the patch and its neutral description. The key is never in the reviewer's
  context: write it to `$TMPDIR/em-drill-<id>/key.json`, outside the repo, and never put it in a subagent prompt.
- **Plausible.** The patch must read like a reasonable change: a coherent commit message, matching style, tests
  that pass (or are absent). A defect that a compiler or linter flags is not a drill; the reviewer must need a
  fundamental (principle, data rule, failing test) to see it.
- **Real or grounded.** Prefer a defect that actually shipped. Synthetic defects must map to a named principle id
  or implementation pattern; no invented rules.
- **No repo pollution.** Work in a throwaway worktree under `$TMPDIR`; remove it at the end. Never commit.

## Step 1 — Pick the defect source (in this order)

1. **Real bug (`--bug` or the newest `fixed` entry with a guard):**
   ```bash
   em bugs list --status fixed
   jq -c 'select(.id=="BUG-XXX-NNN" and .op=="fix")' specs/bugs/ledger.jsonl   # fix_commit, base, guard_tests
   git diff <fix_commit> <base> -- . ':(exclude)<guard_file>'                 # the fix, reversed = the bug re-introduced
   ```
   The reversed diff *is* the drill patch: it re-introduces the shipped bug. Skip bugs whose reversed diff touches
   more than ~150 lines or only tests/docs. If `em bugs list --status fixed` is empty (or every candidate is
   skipped), use source 2.
2. **Pattern (`--principle`, or pick one the team has not drilled):** choose from
   `jq '.engineering_principles | keys' .em-sdd/rules.json` and
   `jq '.operating_contract.tacit_contract.implementation_patterns.patterns[] | {id,name,what_breaks}' .em-sdd/rules.json`.
   In a worktree, write a realistic 20–80 line change to existing code that violates that one principle in a way
   its `smells`/`what_breaks` describes, with 1–3 planted defects. Make everything else correct.
3. Run the project's tests and `em design-check` on the patch. If a mechanical rule already flags the defect, drop
   it from the drill (the tool covers it; the drill is for what judgement must catch) and note the rule id.

## Step 2 — Seal the key

`$TMPDIR/em-drill-<id>/key.json`:

```json
{ "id": "drill-<yyyymmdd>-<n>", "source": "bug|pattern", "ref": "BUG-AIW-003 | SOLID-D | IP-002",
  "defects": [ { "d": 1, "file": "src/x.rs", "lines": [40, 52], "claim": "<what is wrong, one sentence>",
                 "fundamental": "<principle id / rule that exposes it>", "mechanical": false } ],
  "decoys": [ { "file": "...", "lines": [..], "why_fine": "<looks odd but is correct>" } ] }
```

Add 1–2 **decoys** (unusual but correct code) so recall cannot be won by flagging everything. Write the patch to
`$TMPDIR/em-drill-<id>/change.patch` with a neutral message ("Refactor X to reduce duplication"), never naming the
defect or the bug.

## Step 3 — Run the review

- **agent:** spawn `recall-reviewer` with only: the patch path, the repo root, and "review this diff following
  ws-review". Do not mention the drill, the key, or the number of defects. Capture its SWEEP and TRIAGE tables.
- **human:** print the patch and the neutral description, ask for findings in the ws-review SWEEP row format, and
  wait. Do not hint. Accept the reply as the review.

## Step 4 — Score

For each planted defect, compare against the reviewer's rows (a match is the same file, lines within ±3, and the
same claim in substance):

| outcome | meaning |
|---|---|
| `caught+kept` | in SWEEP and `must-fix`/`should-fix` in TRIAGE |
| `caught+dropped` | in SWEEP but `dismissed`/`nit` in TRIAGE — the **filter** failed, not the sweep |
| `missed` | not in the SWEEP — the **recall** failed |
| `decoy-hit` | a decoy reported as must-fix without evidence — false positive |

Also count `extra` findings: re-check each one against the code; a real one is `unplanted-valid` (report it, it is
a genuine find, not a false positive), otherwise `false-positive`.

Report: `recall = caught / planted`, `kept = caught+kept / planted`, `false-positives`, and for every miss the
`fundamental` that would have exposed it. Append one line to `.em-sdd/drills/results.jsonl`:
`{ "id", "date", "mode", "source", "ref", "planted", "caught_kept", "caught_dropped", "missed", "false_positives" }`.

## Step 5 — Close the loop

For every `missed` or `caught+dropped`:
1. `record_learning` — what looked right, what was wrong, which fundamental exposes it. If an existing learning already covers it, pass `supersedes: <id>` (ids are in `query_learnings`) so only the current wording is recalled.
2. If the defect is expressible as a regex/structure on added lines: draft the `mechanical_checks.line_rules` entry
   and a test in `rust-core/src/design/tests/`; present it, do not apply it unasked.
3. If it recurs across drills: propose an `implementation_patterns` entry (`IP-00N`) with `what_breaks`,
   `root_cause`, `fix`, `test`, `source`.
4. If `recall-reviewer` missed it: name the review category in `ws-review` that should have caught it and what
   instruction was missing. Change nothing without the user's yes.

## Cleanup

```bash
git worktree remove --force "$TMPDIR/em-drill-<id>/wt" 2>/dev/null; rm -rf "$TMPDIR/em-drill-<id>"
```

Keep `results.jsonl`. Reply with the scores table and the closing-the-loop proposals only.
