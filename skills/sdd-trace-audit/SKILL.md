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

## Step 1 — Load artifacts

Read whatever exists (missing artifacts degrade that hop's check to `N/A`, not a failure):

1. `docs/input/requirements-inventory.json` — REQ-NNN entries with `source` citations
2. `specs/<slug>/spec.md` — FR-NNN lines, each expected to carry a `[REQ-...]` citation
3. `specs/<slug>/testcases.json` and `specs/<slug>/tc-coverage.md` — TC-NNN entries, `Notes` field cites FR-NNN
4. `specs/<slug>/behaviors-snapshot.jsonl` — BH/domain-prefixed IDs for this feature
5. `specs/<slug>/tasks.md` — task lines with `[TC:...]`/`[BH:...]` tags

If `requirements-inventory.json` doesn't exist, skip the REQ↔FR hop entirely and note it as `N/A —
no requirements inventory (intake/specify never built one)`, not a gap — don't invent REQ IDs.

## Step 2 — Compute each hop, both directions

### Hop 1 — REQ ↔ FR

- **Forward**: every REQ whose `source` document belongs to this feature — is it cited by ≥1 FR?
  Uncited → `❌ REQ ORPHANED` (SRS requirement silently dropped from the spec).
- **Backward**: every FR in spec.md — does it carry a `[REQ-...]` citation to an active REQ?
  No citation → `❌ FR UNBACKED` (invented requirement, not traceable to the SRS).

### Hop 2 — FR ↔ TC

Reuse `tc-coverage.md` if present and current (regenerate only if `spec.md` was edited since).
Otherwise recompute: every FR — cited by ≥1 TC's `Notes` field? Every TC — does its `Notes` field
cite a real FR that exists in `spec.md`?

### Hop 3 — TC/BH ↔ Task

- **Forward**: every `TC-NNN` (and every active `BH`/domain ID in the feature's behaviors snapshot)
  — does ≥1 task in `tasks.md` carry the matching `[TC:...]`/`[BH:...]` tag?
  No task → `❌ TC/BH UNIMPLEMENTED` (nothing will ever run `sdd-implement`'s red/green loop for it).
- **Backward**: every task under a User Story phase (tag `[US#]`) with layer `BE`/`FE`/`AND`/`IOS`
  — does it carry a `[TC:...]` or `[BH:...]` tag? No tag → `⚠️ TASK UNTESTED` (falls back to
  code-first/test-after in `sdd-implement`; flag, don't hard-fail — some tasks legitimately have none).

## Step 3 — Write trace-matrix.md

Write `specs/<slug>/trace-matrix.md`. Read `references/trace-matrix-template.md` §1 for the exact structure: title/date header, Summary 3×2 table, per-hop detail tables (REQ↔FR, FR↔TC, TC/BH↔Task with ✅/❌/⚠️ status), and Gap Findings format with Severity/What/Fix fields.

## Step 4 — Return verdict

```
Trace Audit: Hop1 N/N · Hop2 N/N · Hop3 N/N
Critical gaps (dropped/invented requirements): N
Artifact: specs/<slug>/trace-matrix.md
```

Exit condition for callers:
- **Any REQ ORPHANED or FR UNBACKED** → feature is NOT trace-complete. A dropped SRS requirement or
  an invented FR is a Critical finding — surface it before `/sdd-implement` runs, not after.
- **Any TC/BH UNIMPLEMENTED** → the test case will never be exercised by the implementation loop.
- **TASK UNTESTED** is advisory (⚠️), not blocking — some tasks (INFRA/DOC/config) legitimately have
  no test linkage. Caller judges whether the pattern is by-design or a coverage hole.

## Rules

- Never invent a REQ, FR, TC, or task to "fill" a gap — report the gap, let a human or the owning
  skill (`sdd-specify`, `sdd-testcases`, `sdd-tasks`) fix it.
- A missing artifact (no `requirements-inventory.json`, no `testcases.json`) degrades that hop to
  `N/A` with a one-line note — it is not itself a gap finding.
- Re-run after any of `spec.md`, `testcases.json`, or `tasks.md` change — this is a point-in-time
  snapshot, not a live view.
- If you cannot find a citation you'd expect (e.g. a REQ clearly matches an FR's wording but has no
  bracket), report it as a gap — don't infer the link from prose similarity.

When finished, report: the three hop pass ratios, count of Critical findings, and the path to
`trace-matrix.md`.

▶ Next: fix Critical findings first (dropped/invented requirements), then `/sdd-implement <slug>`.
