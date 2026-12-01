---
name: sdd-sync-metrics
description: Sync real measured metrics (git timestamps, Claude session tokens) into project-hub — task time/tokens, timeline plugin, unit-test-coverage plugin, and project report. Reads git log and JSONL session files; never uses estimates when real data exists.
tags: [sdd, tracking, metrics, timeline, coverage, tokens, git, session]
---

# SDD Sync Metrics — Backfill Real Data from Git + Sessions

Push measured, real data into the project-hub data surfaces:

1. **Task tracking** — `time_spent_mins`, `total_tokens`, `implementer_type/model` → `em sync-metrics`
2. **Timeline plugin** — `actualStart`, `actualEnd`, `actualCost` per feature → `em sync-metrics`
3. **Unit-test-coverage plugin** — run records and per-module detail → `em coverage` / Phase 3
4. **Project report** — coverage % and test counts come from the above automatically

All data must be **measured, not estimated**: time from git commits, tokens from Claude session
JSONL, coverage from real test-runner output (or an explicit 0% with a reason).

## Input

`$ARGUMENTS` — optional feature slug(s). Empty = every feature that has done tasks.

## PHASE 1 — Tasks + timeline (`em sync-metrics`)

```bash
em sync-metrics [<slug>...]            # dry run: prints the plan, writes nothing
em sync-metrics [<slug>...] --apply    # writes task rows and timeline actuals
# --sessions <dir>   session JSONL dir (default ~/.claude/projects/<project path>)
# --project <slug>   timeline project (default: project directory name)
```

Always run the dry run first and read it: each feature shows its commit window, measured minutes,
attributed tokens and task count, or why it was skipped. Then `--apply`.

What it does, so you can judge the numbers:

- **Window** — commits touching `specs/<slug>/`, or whose message names the slug or the feature's
  task-id prefix (`PROJ-FEAT-`). Merge commits are ignored. No commits → feature skipped, nothing guessed.
- **Time** — active minutes, not calendar span: commits under 2 h apart form one sitting, and each
  sitting is credited 30 min before its first commit. This is a git-hours measure, so say "active
  time from commits" when reporting it.
- **Tokens** — `total_tokens` of each session whose start date falls inside the window. A session
  inside several windows is shared by done-task count, never copied. Sessions record only a start
  date, so a session that runs past midnight is attributed to the day it began.
- **Per task** — the feature's pool (window time, attributed tokens) is split by each task's own
  estimate (`ai_time_estimate_mins`, `ai_token_estimate`) with exact integer tokens, so the rows sum
  to the pool. Equal estimates get equal shares, which is why written rows carry a `[sync-metrics]`
  note: `em metrics` treats them as slices of a pool, not as a stamped session total.
- **Real data wins** — a done task with `tokens_estimated=0` and tokens recorded is left alone, and
  its amounts leave the pool, so re-running is a no-op.
- **No sessions matched** — time is written, tokens stay untouched (never an estimate flagged as real).
- **Timeline** — an existing row for the feature gets `actualStart`/`actualEnd` and
  `actualCost = tokens × $0.000003`. A feature with no timeline row is reported, not created: create
  it first (POST payload in `references/api-payloads.md` §2) because its planned dates are not
  measurable.

Session `input_tokens`/`output_tokens` are not trustworthy (cache tokens fold into output); only
`total_tokens` is used.

## PHASE 2 — Unit-test-coverage plugin

Run the project's real tests with `em coverage` (it measures and records). To post a run by hand
(e.g. per `(feature, scope)`), use the POST payload in `references/api-payloads.md` §3 against
`http://127.0.0.1:<PORT>/api/plugins/unit-test-coverage/record?project=<project-slug>`.
`run_id` = `<feature-slug>-<scope>-<YYYY-MM-DD>`; an existing `run_id` updates in place.

- Get `<PORT>` from `em status`; never hardcode it.
- `{"error": "Plugin unit-test-coverage not running"}` → `em restart` once and retry.
- Known blockers (Jest alias mis-config, Vitest missing) go in `notes`; set `coverage_pct=0`. Never fake a passing run.

## PHASE 3 — Verify

```bash
em metrics          # MUST exit 0 before you report success
```

Exit 1 means smearing was detected: the sync is wrong, do not report success.

## Report

Read `references/api-payloads.md` §4 for the report format.

## Rules

- **Never fabricate** — no JSONL or no git history means say so; leave the value untouched.
- **Never stamp a session total on several rows** — `em sync-metrics` writes slices of the pool; do
  not hand-write per-task values with `em update-task` for a whole session.
- **Always pass `?project=<slug>`** to plugin API calls.
