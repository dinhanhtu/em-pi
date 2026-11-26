# SDD Sync Metrics — API Payloads & Reference

## Section 1 — Session-token command variants (Phase 1c)

```bash
# Single file
em session-tokens ~/.claude/projects/<dir>/<session>.jsonl

# All sessions in a project dir (with totals)
em session-tokens ~/.claude/projects/<dir>/

# JSON output for scripting
em session-tokens ~/.claude/projects/<dir>/ --json
```

The output includes `start_date`, `input_tokens`, `output_tokens`, and `total_tokens` per file.

`input_tokens` / `output_tokens` from this tool are **not trustworthy** — observed output/input
ratios of 30–458× indicate cache tokens are folded into `output`. Use `total_tokens` only, and
price it with a blended rate (see PHASE 3); never bill input and output separately from these figures.

## Section 2 — Phase 3 Timeline POST + PATCH payloads

**POST** (new record):
```bash
curl -s -X POST "http://127.0.0.1:<PORT>/api/timeline" \
  -H "Content-Type: application/json" \
  -d '{
    "featureName": "<feature name>",
    "estStart":    "<planned start YYYY-MM-DD>",
    "estEnd":      "<planned end YYYY-MM-DD>",
    "owner":       "claude",
    "status":      "in-progress",
    "source":      "git"
  }'
```

**PATCH** (update with real dates and cost):
```bash
curl -s -X PATCH "http://127.0.0.1:<PORT>/api/timeline/<id>" \
  -H "Content-Type: application/json" \
  -d '{
    "featureSlug": "<slug>",
    "actualStart": "<first-commit-date YYYY-MM-DD>",
    "actualEnd":   "<last-commit-date YYYY-MM-DD>",
    "estCost":     <estimated USD — tokens * $0.003 / 1000>,
    "actualCost":  <same formula applied to real token count>
  }'
```

Cost formula: `total_tokens * 0.000003` (blended Sonnet/Opus rate, $3/Mtok).

## Section 3 — Phase 4 Coverage POST payload

```bash
curl -s -X POST "http://127.0.0.1:<PORT>/api/plugins/unit-test-coverage/record?project=<project-slug>" \
  -H "Content-Type: application/json" \
  -d '{
    "feature_slug":    "<feature-slug>",
    "run_id":          "<feature-slug>-<scope>-<YYYY-MM-DD>",
    "tests_written":   <count>,
    "passed":          <count>,
    "failed":          <count>,
    "coverage_pct":    <0..100 — use 0 if tests fail to run>,
    "est_coverage_pct":<estimated % if tests ran; null if unknown>,
    "agent_model":     "<model>",
    "scope":           "typescript-be|typescript-fe|typescript|rust|python",
    "source":          "manual",
    "notes":           "<brief status — blocker reason if 0%, QA tasks remaining>",
    "modules": [
      {
        "module":       "<path/to/module>",
        "layer":        "backend|frontend",
        "coverage_pct": 0,
        "lines_total":  <wc -l estimate>,
        "lines_covered": 0,
        "tests":        <test count for this module>
      }
    ]
  }'
```

Post one run per `(feature, scope)` pair — e.g. separate runs for BE and FE of the same feature.

## Section 4 — Report format

```
📊 /sdd-sync-metrics: <project>

Features synced: N

Per feature:
  <slug>
    Tasks:    N done, N todo — tokens backfilled, time_spent set
    Timeline: actualStart=YYYY-MM-DD, actualEnd=YYYY-MM-DD, actualCost=$X.XX
    Coverage: <BE|FE> — N tests written, N passed, N failed — 0.0% (reason if 0%)
              Modules: N recorded

Coverage plugin: run_count=N, module_count=N
Project report:  SDD Progress N/N, Coverage 0.0%
```
