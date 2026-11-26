# Build the workbook

## §1 — openpyxl build script

Tier table, keyword classifier, and row-append loop for the Product Breakdown tab.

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
