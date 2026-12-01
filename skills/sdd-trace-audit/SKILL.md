---
name: sdd-trace-audit
description: Audit the SRS → spec → testcases → tasks traceability chain for a feature. Produces specs/<slug>/trace-matrix.md flagging orphan REQs, orphan FRs, uncovered TCs, and untested tasks — both forward and backward — at every hop. Run any time; mandatory before closing a feature that has a requirements-inventory.json.
tags: [sdd, audit, traceability, requirements, tdd]
---

# SDD Trace Audit — Requirement Chain Coverage

Given a feature slug, walk the full traceability chain and report every broken link, in both
directions, at every hop:

```
REQ (SRS)  →  FR (spec.md)  →  TC (testcases.json)  →  Task (tasks.md)
```

**Scope boundary — this skill owns the chain, not the code:**
- `sdd-ac-verify` verifies spec ACs against the **implementation** (code-level).
- `sdd-behavior-audit` verifies the behavior ledger against the **implementation** (code-level).
- `sdd-trace-audit` verifies the **documents** against each other — the layer both of those skills
  assume is already correct. Run this first; run the other two after implementation.

## Input

`$ARGUMENTS` = feature slug (e.g. `027-project-config-dashboard`)

## Run

```bash
em trace-audit <slug>              # REQs from the spec's own source docs
em trace-audit <slug> --all-reqs   # every active REQ in the inventory
```

The command does the whole audit mechanically — it reads `docs/input/requirements-inventory.json`,
`spec.md`, `testcases.json`, `behaviors-snapshot.jsonl` and `tasks.md`, writes
`specs/<slug>/trace-matrix.md`, and prints:

```
Trace Audit: Hop1 N/N · Hop2 N/N · Hop3 N/N
Critical gaps (dropped/invented requirements): N
Artifact: specs/<slug>/trace-matrix.md
```

Exit code **1** means at least one Critical finding; **0** otherwise. A missing artifact degrades
its hop to `N/A` (shown in the matrix) — it is not a gap.

## What it checks

| Hop | Forward | Backward |
|-----|---------|----------|
| REQ ↔ FR | `❌ ORPHANED` — REQ not cited by any FR (dropped from the spec) | `❌ UNBACKED` — FR without a `[REQ-...]` citation to an active REQ (invented) |
| FR ↔ TC | `❌ UNCOVERED` — FR in no TC's `Notes` | `❌ ORPHANED` — TC whose `Notes` cite no FR in the spec |
| TC/BH ↔ Task | `❌ UNIMPLEMENTED` — no task carries its `[TC:...]`/`[BH:...]` tag | `⚠️ UNTESTED` — `[US#]` task on a BE/FE/AND/IOS layer with no TC/BH tag |

Superseded FRs and REQs are excluded. Without `--all-reqs`, a REQ counts for this feature only if an
FR cites it or its source document is named in `spec.md`; the matrix notes how many were left out.

## Act on the result

- **REQ ORPHANED or FR UNBACKED** (Critical) → the feature is NOT trace-complete. Fix the spec
  (`sdd-specify`) before `/sdd-implement` runs, not after.
- **TC/BH UNIMPLEMENTED** → nothing will ever run `sdd-implement`'s red/green loop for it; fix in
  `sdd-tasks`.
- **TASK UNTESTED** is advisory — INFRA/DOC/config tasks legitimately have no test linkage. Judge
  whether the pattern is by design or a coverage hole.

## Rules

- Never invent a REQ, FR, TC, or task to "fill" a gap — report the gap, let a human or the owning
  skill (`sdd-specify`, `sdd-testcases`, `sdd-tasks`) fix it.
- Never infer a link from prose similarity; only explicit IDs and bracket citations count.
- Re-run after any of `spec.md`, `testcases.json`, or `tasks.md` change — this is a point-in-time
  snapshot, not a live view.

When finished, report: the three hop pass ratios, count of Critical findings, and the path to
`trace-matrix.md`.

▶ Next: fix Critical findings first (dropped/invented requirements), then `/sdd-implement <slug>`.
