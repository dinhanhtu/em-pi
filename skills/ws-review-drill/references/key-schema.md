## §1 — Sealed key format (`key.json`)

```json
{ "id": "drill-<yyyymmdd>-<n>", "source": "bug|pattern", "ref": "BUG-AIW-003 | SOLID-D | IP-002",
  "defects": [ { "d": 1, "file": "src/x.rs", "lines": [40, 52], "claim": "<what is wrong, one sentence>",
                 "fundamental": "<principle id / rule that exposes it>", "mechanical": false } ],
  "decoys": [ { "file": "...", "lines": [..], "why_fine": "<looks odd but is correct>" } ] }
```

Fields: `id` (unique per run), `source` (`bug` or `pattern`), `ref` (bug id or principle id),
`defects[]` with `d` index, `file`, `lines` range, `claim`, `fundamental`, `mechanical` flag,
`decoys[]` with `file`, `lines`, `why_fine`.
