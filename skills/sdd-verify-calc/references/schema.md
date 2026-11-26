# sdd-verify-calc References

## §1 — CT-001 `formulas.json` field schema

```jsonc
{
  "id": "utilisation_pct",          // kebab-case, unique
  "name": "Utilisation %",
  "srs_ref": "SRS §3.2.1",
  "expression": "booked_hours / available_hours * 100",
  "inputs": [
    { "name": "booked_hours",    "table": "bookings", "column": "hours",
      "filter": "status = 'confirmed'" },
    { "name": "available_hours", "table": "members",  "column": "capacity_hours" }
  ],
  "rounding": 2,                    // decimal places; omit for full precision
  "unit": "%",
  "examples": [                     // from SRS acceptance-criteria examples
    { "given": "booked=80 available=160", "expected": "50.00" }
  ],
  "selector": ".metric-utilisation", // optional CSS selector hint for UI read
  "be_probe": "curl -s http://localhost:3000/api/members/{{entity_id}}/utilisation",
  "be_probe_jq": ".data.utilisation_pct",  // optional: jq path into JSON output
  "status": "draft"                 // change to "confirmed" when human-reviewed
}
```

**Required fields** (confirmed formulas only): `id`, `name`, `expression`, `inputs`, `status`.  
Set `status: "confirmed"` only after you have verified the expression against the SRS.  
Drafts produce `WARN` only; no verdict is issued and no DB query runs.

## §2 — UNVERIFIABLE reason codes

| Reason | Cause | Action |
|---|---|---|
| `db_unreachable` | No DB connection | Check `sql_targets`; register credentials |
| `no_credentials` | Env not in `~/.config/em/secrets.env` | Run `find_db_credentials` to locate or register |
| `formula_draft` | Formula not confirmed | Review expression vs SRS; set `status: confirmed` |
| `empty_sample` | Table has no rows | Seed fixture data or skip |
| `schema_mismatch` | Column in `inputs` does not exist | Fix column name in `formulas.json` |
| `be_probe_error(<exit>)` | Shell probe exited non-zero | Check BE service is running; fix probe command |
| `be_probe_error(jq_not_found)` | `jq` binary absent | Install `jq` |
| `ui_element_not_found` | Selector/label not found in DOM | Update `selector` hint in `formulas.json` |
| `ui_value_empty` | Element found but text is empty or spinner | Wait for page load; re-read |
| `ui_auth_required` | Page requires login | Authenticate the browser tab first |
| `invalid_entity_id` | Entity ID rejected (length > 128, control chars, or NUL/newline) | Check the sample data source; filter out invalid entity IDs |
