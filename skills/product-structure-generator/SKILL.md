---
name: product-structure-generator
description: Generate a Product Structure document (multi-tab Excel) from a client feature list using the HBA Nexus v1.1 method. Use when the user says "generate a product structure", "build the product breakdown", "product structure document", "PBS", or hands over a feature/scope spreadsheet and wants a Layer > Module > Sub-module > Function breakdown with API/Jobs and FE/BE/QC/BA/Design/PM estimates.
tags: [product-structure, pbs, estimation, excel, xlsx]
---

# Product Structure Generator (v1.1 method)

Produces a multi-tab Product Structure workbook from a client feature list: **Overview**, **Product Breakdown** (function-level with indicative API/Jobs and man-day estimates), **Module Map**, **Data Object Coverage**, and optional **Scope Change**.

## Reference files — load before acting

| File | Read when |
|---|---|
| `references/conventions.md` | Always — source taxonomy, layer colours, column spec, tabs, flags |
| `references/data-object-rule.md` | Always — audit procedure, exemptions, common gaps |
| `references/estimation-model.md` | When classifying functions or overriding tiers |
| `references/input-schema.md` | When building the JSON input |

## Golden rules

| Rule | Detail |
|---|---|
| Every data object needs a management surface | view/list + add + edit + remove/deactivate + bulk-import (master data). Add missing verbs; tag `Added – data-object rule`. Full procedure in `references/data-object-rule.md`. |
| Read-only-by-design objects are exempt | External system of record (e.g. D365 project, JCR) — mark "OK as-is" with reason. |
| Every row carries a Source value | Keeps additions visible and trimmable. Taxonomy in `references/conventions.md`. |
| Estimates are indicative | Man-days from complexity tiers; never a costed quote. `be_only: true` zeros FE + Design. |

## Workflow

**Step 1 — Extract input**

Read the client spreadsheet with `openpyxl` (install: `pip install openpyxl --break-system-packages`) or the `read` tool if it's a plain table. Identify the grouping: Layer → Module → Sub-module → Function.

**Step 2 — Map to function rows**

One client feature = one function row. Preserve the client's wording in `description`. Flag copy-paste artifacts: `"Source row reads X — treated as Y; confirm"`.

**Step 3 — Apply the data-object rule**

List every data object. Check each has view/add/edit/remove(/import). Add what's missing. Record additions in the `data_objects` array.

**Step 4 — Tag sources**

Use the taxonomy from `references/conventions.md`. Every added row must have a non-client source tag.

**Step 5 — Assemble the input JSON**

Schema in `references/input-schema.md`. Only `functions` is required; add `data_objects` and `scope_change` when applicable.

**Step 6 — Build the workbook with openpyxl**

```python
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment
from openpyxl.utils import get_column_letter

wb = openpyxl.Workbook()

# --- Product Breakdown tab ---
ws = wb.active
ws.title = "Product Breakdown"
headers = ["Layer","Module","Module Name","Sub-module","Sub-module Name",
           "Function ID","Function","Description","Source","API / Jobs",
           "Actor","FE","BE","QC","BA","Design","PM","Total (md)"]
ws.append(headers)

TIERS = {
    "INT":      {"FE":1,"BE":7,"QC":3,"BA":2,"Design":0.5,"PM":1.5},
    "RPT":      {"FE":5,"BE":5,"QC":3,"BA":2,"Design":3,"PM":1.5},
    "CPX":      {"FE":4,"BE":6,"QC":3,"BA":2.5,"Design":2,"PM":1.5},
    "CRUD":     {"FE":3,"BE":3,"QC":2,"BA":1,"Design":1.5,"PM":1},
    "SIMPLE":   {"FE":2,"BE":1.5,"QC":1,"BA":0.5,"Design":1,"PM":0.5},
    "PLATFORM": {"FE":12,"BE":6,"QC":6,"BA":1.5,"Design":4,"PM":2},
}
INT_KW    = {"migration","sync","cdc","import","ingest","load","write-back","integration","encrypt","entra","sso","mfa","rbac"}
RPT_KW    = {"dashboard","report","chart","burn rate","fee","ledger","metrics","calculate","policy engine"}
CPX_KW    = {"workflow","routing","escalation","sla","approval","policy","validate","hierarchy","engine"}
SIMPLE_KW = {"view","list","search","filter","tracker","inbox","status","display","feed"}

def classify(fn: dict) -> dict:
    if ep := fn.get("estimate_profile"):
        t = TIERS.get(ep.upper(), TIERS["CRUD"])
    else:
        text = (fn.get("function","") + " " + fn.get("description","")).lower()
        if any(k in text for k in INT_KW):    t = TIERS["INT"]
        elif any(k in text for k in RPT_KW):  t = TIERS["RPT"]
        elif any(k in text for k in CPX_KW):  t = TIERS["CPX"]
        elif any(k in text for k in SIMPLE_KW): t = TIERS["SIMPLE"]
        else:                                  t = TIERS["CRUD"]
    if fn.get("be_only"):
        t = {**t, "FE": 0, "Design": 0}
    return t

LAYER_COLOURS = {
    "foundation":   "5B9BD5",
    "project":      "ED7D31",
    "employee":     "70AD47",
    "financial":    "7030A0",
}

for fn in functions:  # your parsed list
    t = classify(fn)
    total = sum(t.values())
    ws.append([fn["layer"], fn["module"], fn["module_name"],
               fn.get("sub", fn["module"]), fn.get("sub_name", fn["module_name"]),
               fn["fid"], fn["function"], fn["description"], fn["source"],
               fn.get("api",""), fn.get("actor",""),
               t["FE"], t["BE"], t["QC"], t["BA"], t["Design"], t["PM"], total])

# Freeze header, autofilter
ws.freeze_panes = "A2"
ws.auto_filter.ref = ws.dimensions

wb.save("Product Structure.xlsx")
```

**Step 7 — Verify and present**

Open the saved file with `read` tool to confirm tab names and row count. Present with: total functions, functions added by the data-object rule (count rows tagged `Added – data-object rule`), and total man-days per source tag.

## Notes

- Keep the workbook the single source; regenerate from input JSON rather than hand-editing cells.
- Flags to always raise in your summary: see `references/conventions.md` → "Flags to always raise".
