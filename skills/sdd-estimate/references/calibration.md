# Calibration Reference

## 0a-1. Mode A — borrow a comparable project

```bash
em metrics -r /path/to/comparable-delivered-project
```

Take `Tasks per feature`, `Tokens / task`, and `BE days / task` from that report. Name the
reference project and its `N` in the Assumptions Register. A borrowed baseline is a documented
analogue, never a measurement of the project being bid.

## 0a-2. Mode C — integrity findings

| Finding | Meaning | Action |
|---|---|---|
| `ERROR session smearing` | Session totals stamped onto every task row; raw `SUM()` is inflated by row count | **Blocking** (exit 1). Repair with `/sdd-sync-metrics`, re-run |
| `WARN … flagged tokens_estimated=1` | Rows self-declare as estimates | Non-blocking; already excluded from `Tokens / task` |
| `WARN … /sdd-track default token constants` | Counts sitting exactly on 2000 / 6000 / 21000 / 22000 — priors, not measurements | Non-blocking; discount the token figure |

On exit 1, do not calibrate on the ledger. Run `/sdd-sync-metrics` to backfill, then re-run. If
unrepairable (no session JSONL, no git history), drop to Mode A and document the path taken.

## 0b. Session JSONL token measurement

```bash
em session-tokens ~/.claude/projects/-<project-abs-path-with-slashes-as-hyphens>/ --json \
  | jq '{sessions: length, total: ([.[].total_tokens]|add),
         first: ([.[].start_date]|min), last: ([.[].start_date]|max)}'
```

Divide by done-task count for a measured tokens-per-task figure. Use `total_tokens` only —
`input_tokens`/`output_tokens` split is unreliable (cache tokens fold into output, giving ratios
of 30–458×). Price with a blended rate, never per-direction. Sum all session directories including
submodules (each submodule has its own directory named after its absolute path).

## 0c. Reference baseline — internal SDD project (n=591 done tasks)

Default prior when the target project has no usable ledger. Replace with the target project's own
figures once its ledger passes 0a.

| Metric | Measured | Confidence |
|---|---|---|
| Tokens / task | **~18.3k** (10,812,100 real tokens over 118 sessions ÷ 591 done tasks) | High — from session JSONL; upper bound, sessions also covered planning and todo work |
| Tasks per feature | median **19** (p25 10 · p75 42 · range 3–94, 22 features) | High — from `em tasks --status done --json` grouped by feature |
| Human sizing / task | median 45 min · mean 54.5 (n=341) | Convention only — see hard limit |
| → BE days per task | **~0.11** | Derived from sizing convention |
| Tasks per session | ~2.5 (188 sessions / 479 tasks) | Medium |
| Agent min / task | ~4.4 after session dedup | Low — interruption-inflated, do not plan on it |

Granularity cross-check: 0.11 BE days/task × 19 tasks ≈ **2.1 BE days per feature**, landing
inside the "Standard CRUD module" band in Step 2. The spread is wide (p25 10 → p75 42 tasks);
use median only for a first pass. If your decomposition lands far from 0.1 BE days/task, fix the
decomposition, not the rate.

Token cost: the original referenced a "per-category tokens-per-AI-dev-day model (Step 7)" but
that model has no definition in any sibling file and "Step 7" is HTML completeness, not a token
cost step — **⚠ unresolved**. Use 18.3k/task as a lower-bound floor. The `tab-tokens` section
of `html-report-spec.md` covers how to display cost once total tokens are computed; it does not
define the per-category computation formula. Real projects routinely land 30–50× higher at the
project level. When measuring actuals, divide the token total by **all** done tasks — the total
covers planning and abandoned work too.

## 0d. Hard limit detail

`human_time_mins` holds ~15 distinct round values (5/10/15/20/25/30/40/45/50/60/90/120/150/180)
matching `/sdd-track`'s phase-type default table. Dividing measured agent time by an estimated
human time yields nonsense: 52.7% on raw sums, 88.5% after session dedup. Neither is evidence.

Two further reasons the agent side is not comparable:
- **Interrupted sessions.** A task started, abandoned, and resumed hours later records the whole
  span — an upper bound on active model time.
- **Human supervision is unrecorded.** Prompting, review, correction, re-runs never enter
  `time_spent_mins`, simultaneously under-counting real delivery cost.

## 0e. Wall-clock from git (weak signal)

```bash
git log --format='%ct' --grep="(<NNN-" | sed -n '1p;$p'   # newest and oldest commit → span
```

In repos where FE/BE are submodules the parent holds only spec churn: observed spans were 0–1 days
for most features against real multi-day delivery. Never use parent-repo commit or insertion counts
as a size proxy.

## Mode gate

Read the `Mode:` line before any figure. Never quote a calibration from zero rows.

| N | Mode | What to calibrate from |
|---|---|---|
| **0** | **A — no history** | A comparable delivered project (`em metrics -r <ref>`), else the 0c baseline |
| 1–29 | B — thin | 0c baseline as the figure; ledger as sanity check only. State `n=<N>` in the Assessment |
| ≥30 | C — usable | The project's own ledger, provided integrity is clean |

## 0c baseline

Tokens/task ~18.3k (10,812,100 real / 118 sessions ÷ 591 tasks) · tasks/feature median 19 (p25 10, p75 42, range 3–94, 22 features) · BE d/task ~0.11 (median 45 min, n=341) · tasks/session ~2.5 (188 / 479) · agent min/task ~4.4 (deduped, do not plan on it). Cross-check: 0.11 × 19 ≈ 2.1 BE d/feature. 18.3k/task is a floor; complex projects land 30–50× higher — ⚠ per-category tokens-per-AI-dev-day model is unresolved (see `references/calibration.md` 0c). Full table: `references/calibration.md` 0c.

## 0b — session-token bash block

Measure tokens from session JSONL:

```bash
em session-tokens ~/.claude/projects/-<project-abs-path-with-slashes-as-hyphens>/ --json \
  | jq '{sessions: length, total: ([.[].total_tokens]|add),
         first: ([.[].start_date]|min), last: ([.[].start_date]|max)}'
```

Use `total_tokens` only (30–458× split ratio); blended rate; sum all submodule session dirs. See `references/calibration.md` 0b.
