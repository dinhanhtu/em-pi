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

Read `references/build-workbook.md` §1 for the openpyxl script: Product Breakdown headers (18 columns Layer … Total (md)), the TIERS table (INT/RPT/CPX/CRUD/SIMPLE/PLATFORM), keyword classifier honouring `estimate_profile` and `be_only` (zeros FE + Design), layer colours, row-append loop, `freeze_panes = "A2"`, autofilter, save as `Product Structure.xlsx`.

**Step 7 — Verify and present**

Open the saved file with `read` tool to confirm tab names and row count. Present with: total functions, functions added by the data-object rule (count rows tagged `Added – data-object rule`), and total man-days per source tag.

## Notes

- Keep the workbook the single source; regenerate from input JSON rather than hand-editing cells.
- Flags to always raise in your summary: see `references/conventions.md` → "Flags to always raise".
