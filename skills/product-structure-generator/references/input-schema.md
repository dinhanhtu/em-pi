# Input JSON — data contract

Build this JSON from the client feature list, then pass it to the workbook generator.

## Top-level structure

```jsonc
{
  "title":    "HBA Nexus MVP1 — Product Structure (v1.1)",
  "subtitle": "Built from v1.1 feature list. Supersedes v1.0.",

  "api_base": { "EP04": "/api/leave" },   // optional: REST base path per module/sub-module
  "overview": [ ... ],                    // optional: extra narrative blocks on Overview tab
  "functions": [ ... ],                   // REQUIRED
  "data_objects": [ ... ],               // optional: triggers Data Object Coverage tab
  "scope_change": [ ... ]                // optional: triggers Scope Change tab
}
```

Only `functions` is required.

## `functions` array — one object per row

```jsonc
{
  "layer":        "Employee Portal (EP)",  // drives row colour — see conventions.md
  "module":       "EP04",                  // short module code
  "module_name":  "Leave Request",
  "sub":          "EP04",                  // sub-module code (defaults to module if omitted)
  "sub_name":     "Leave Request",
  "fid":          "EP04.5",               // stable Function ID — never renumber
  "function":     "Quick-notify (MC / urgent)",
  "description":  "Fast-path MC/urgent absence notification; no approval gate.",
  "source":       "Client request (post-v1.1)",  // see source taxonomy in conventions.md
  "actor":        "Staff / Mgr / HR",

  // Optional overrides — omit to let the generator compute from keywords:
  "estimate_profile": "CPX",             // INT | RPT | CPX | CRUD | SIMPLE | PLATFORM
  "be_only":          false,             // true → FE 0, Design 0
  "api":              "POST /api/leave/quick-notify"  // override auto API/Jobs string
}
```

## `data_objects` array — triggers Data Object Coverage tab

```jsonc
{
  "object":     "Leave type",
  "module":     "CFG07",
  "in_scope":   "Referenced by routing/policy rules",
  "missing":    "No CRUD for the leave-type object itself",
  "added_ids":  "CFG07.1–CFG07.4",
  "verdict":    "Added"   // Added | Gap closed | OK as-is
}
```

Verdict options:

| Verdict | Meaning |
|---|---|
| `Added` | Missing verbs were added and tagged `Added – data-object rule` |
| `Gap closed` | Client list already covered everything after review |
| `OK as-is` | Object is read-only by design (external system of record) |

## `scope_change` array — triggers Scope Change tab

```jsonc
{
  "item":   "WF – Approval Workflow Engine",
  "prev":   63,
  "status": "PARTIAL (BE only)",
  "now":    "WF.1–WF.8 (8 fn)",
  "note":   "Reinstated backend-only; no admin UI."
}
```

## `overview` array — extra narrative on Overview tab

```jsonc
{
  "heading": "Dropped from v1.0",
  "lines": [
    ["Whole modules", "WF, RN, Offboarding, Calendar, Dashboards"]
  ]
}
```

## `api_base` map — REST path prefix per module

```jsonc
{
  "EP04":  "/api/leave",
  "CFG07": "/api/config/leave-types"
}
```

The generator appends verb-derived path segments to this base when computing the API / Jobs column.
