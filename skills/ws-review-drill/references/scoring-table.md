## §2 — Scoring outcomes and results record

### Outcome table

| outcome | meaning |
|---|---|
| `caught+kept` | in SWEEP and `must-fix`/`should-fix` in TRIAGE |
| `caught+dropped` | in SWEEP but `dismissed`/`nit` in TRIAGE — the **filter** failed, not the sweep |
| `missed` | not in the SWEEP — the **recall** failed |
| `decoy-hit` | a decoy reported as must-fix without evidence — false positive |

A match = same file, lines within ±3, same claim in substance.
`extra` findings: re-check each; real one = `unplanted-valid`; otherwise `false-positive`.

### results.jsonl line format

```json
{ "id", "date", "mode", "source", "ref", "planted", "caught_kept", "caught_dropped", "missed", "false_positives" }
```

Append one line per drill run to `.em-sdd/drills/results.jsonl`.
