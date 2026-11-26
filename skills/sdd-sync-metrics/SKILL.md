---
name: sdd-sync-metrics
description: Sync real measured metrics (git timestamps, Claude session tokens) into project-hub — task time/tokens, timeline plugin, unit-test-coverage plugin, and project report. Reads git log and JSONL session files; never uses estimates when real data exists.
tags: [sdd, tracking, metrics, timeline, coverage, tokens, git, session]
---

# SDD Sync Metrics — Backfill Real Data from Git + Sessions

Push measured, real data into all four project-hub data surfaces:

1. **Task tracking** — `time_spent_mins`, `total_tokens`, `implementer_type/model`
2. **Timeline plugin** — `actualStart`, `actualEnd`, `actualCost` per feature
3. **Unit-test-coverage plugin** — run records and per-module detail
4. **Project report** — coverage % and test counts come from the above automatically

All data must be **measured, not estimated**:
- Time → git commit timestamps (`git log --format="%ai" -- <submodule>`)
- Tokens → Claude session JSONL files at `~/.claude/projects/<project-slug>/*.jsonl`
- Coverage → actual test runner output or explicit 0% with a reason

## Input

`$ARGUMENTS` — optional feature slug(s) or `all`. If empty, sync all features found in `specs/features.json`.

## PHASE 1 — Gather raw data

### 1a. Identify features

Read `specs/features.json` to get the feature list (slugs, names, complexity).

### 1b. Git timestamps per submodule

For each git submodule, find the first and last commit in the feature's branch window:

```bash
git log --format="%ai" --reverse -- <submodule-path> | head -1  # first commit
git log --format="%ai" -- <submodule-path> | head -1             # last commit
git log --oneline --format="%ai %s" -- <submodule-path> | head -30  # range
```

If work spans multiple submodules, use the earliest `firstCommit` and latest `lastCommit` across all.

### 1c. Session tokens from JSONL

Locate session files:
```bash
ls ~/.claude/projects/<project-slug-with-dashes-as-hyphens-in-dirname>/*.jsonl 2>/dev/null
# The directory uses the absolute path with slashes → hyphens, e.g.:
# ~/.claude/projects/-home-<user>-Develop-<project>/
```

Parse session tokens using `em session-tokens` — read `references/api-payloads.md` for the command variants and token-reliability warning.

Match sessions to features by date range: sessions whose timestamps fall within the feature's git window belong to that feature. When a session overlaps multiple features, attribute proportionally by task count.

### 1d. Identify test state

For each feature, determine actual test status:
```bash
find <submodule>/src -name "*.spec.ts" -o -name "*.test.ts" -o -name "*.spec.tsx" | wc -l
cd <submodule> && npx jest --passWithNoTests 2>&1 | tail -10  # or npx vitest run
```

Record: tests written, passed, failed, and the actual blocker if tests fail.

## PHASE 2 — Update task tracking

Use `bash em tasks -f <feature-slug> -s all` to list tasks, then for each **done** task call the CLI:

```bash
em update-task <slug>-<ID> \
  --time <measured_from_git_window_divided_by_task_count> \
  --tokens <proportional_share_of_session_tokens> \
  --implementer claude \
  --model <model-from-session>
```

Fallback MCP (if CLI unavailable):
```
update_task({ task_id: "<slug>-<ID>", time_spent_mins: N, total_tokens: N, tokens_estimated: 0, implementer_type: "claude", implementer_model: "<model>" })
```

**Time attribution**: divide git-window minutes by done-task count; weight by complexity tags if tasks vary significantly (XL vs S).

**Token attribution**: sum all sessions in the feature's window; divide by task count (or weight by complexity).

**Write the quotient, never the session total.** Stamping a session total on each row inflates any later `SUM()` by the row count. Observed on a real project: one 218-min / 24,314-tok session written to 26 rows (5,668 phantom minutes); 80% of recorded minutes were duplicates, making the ledger unusable for `/sdd-estimate`.

**Idempotency**: if a task already has `tokens_estimated=0` (real data), skip it.

## PHASE 3 — Update Timeline plugin

For each feature, call the timeline REST API via the em proxy:

### Check for existing record
```bash
curl -s "http://127.0.0.1:<PORT>/api/timeline?project=<slug>" | jq .
```

Get the PORT: `em status 2>/dev/null | grep port` or `ss -tlnp | grep em`.

### Create or update the record

Create or update the timeline record via the em proxy. Read `references/api-payloads.md` for the full POST and PATCH curl payloads and cost formula.

## PHASE 4 — Update Unit-test-coverage plugin

Post run records through the em proxy. Verify the proxy URL first:
```bash
curl -s "http://127.0.0.1:<PORT>/api/plugins/unit-test-coverage/summary?project=<project-slug>"
```

If this returns `{"error": "Plugin unit-test-coverage not running"}`, run `em restart` and retry.

### Post a coverage run

Post coverage via the em proxy. Read `references/api-payloads.md` for the full POST payload including the `modules` array schema.

Use `run_id` format: `<feature-slug>-<scope>-<YYYY-MM-DD>`.

### Idempotency
If a `run_id` already exists, the backend updates in place (no duplicate rows).

### Trigger sync from lifecycle.db (optional)
If `unit_test_runs` were inserted directly into lifecycle.db, trigger the sync endpoint:
```bash
curl -s -X POST "http://127.0.0.1:<PORT>/api/plugins/unit-test-coverage/sync?project=<project-slug>"
```

## PHASE 5 — Verify

```bash
# Task tracking (tokens_estimated=0 = real data)
bash em tasks -f <slug> -s all --json | jq '.[].tokens_estimated'

# Smearing check — MUST exit 0 before reporting success
em metrics && echo "ledger clean" || echo "SMEARED — sync is wrong, do not report success"

curl -s "http://127.0.0.1:<PORT>/api/timeline?project=<slug>" | jq .
curl -s "http://127.0.0.1:<PORT>/api/plugins/unit-test-coverage/summary?project=<project-slug>" | jq .
curl -s "http://127.0.0.1:<PORT>/api/project-report" | jq .
```

## Report when done

Report. Read `references/api-payloads.md` for the exact report format.

## Rules

- **Real data wins** — if `tokens_estimated=0` already on a task, skip it; never overwrite real with estimated
- **Never fabricate** — if you can't measure a value (no JSONL file, no git history), say so; use `tokens_estimated=1` and note the source is unavailable
- **Never stamp a session total on multiple task rows** — always divide by done-task count. Verify with `em metrics`: it exits 1 when it detects stamped totals. A nonzero exit means the sync is wrong and `/sdd-estimate` would silently calibrate on inflated data
- **PROJECT_SLUG** — the coverage proxy scopes data by slug. Always include `?project=<slug>` in all plugin API calls, or verify `PROJECT_SLUG` env var is set in the backend process
- **Plugin not running** — if the proxy returns `"Plugin unit-test-coverage not running"`, run `em restart` once; if still not running, post directly to the plugin's port (check `ss -tlnp | grep node` after restart)
- **Test blockers** — record known blockers (e.g. Jest path alias mis-config, Vitest not installed) in the `notes` field; set `coverage_pct=0`, do NOT fake a passing run
- **Timeline PORT** — get em's port dynamically; do not hardcode. Default is 42631 but it may differ
