## Step 5 — Build the XLSX estimate

Use `openpyxl` (Python) to produce a styled multi-sheet XLSX. Use `bash` to run the script if needed.

### Sheet structure

| Sheet | Content |
|---|---|
| **WBS Estimate** | One row per task: WBS ID · Task · Category · Source Ref · Human FE · Human BE · Human Total · AI FE · AI BE · AI Self-Test · AI Total · AI Save% (raw) · AI Save% (effective) · Days Saved · AI-Filled? · Notes |
| **Phase Summary** | Subtotals per module/phase: source dev · AI-filled dev · Human FE · Human BE · Human Total · AI Total · saving % · days saved |
| **Summary Dashboard** | Overall totals · FE/BE split · role breakdown · calendar months (3/5/8/10 people) · token cost · risk table · next steps |

### Colour conventions
- **Blue** cells: figures taken directly from source WBS
- **Yellow** cells: estimates filled by AI for rows the source left blank — label with ⚠️ note
- **Phase header rows**: distinct background per phase (rotating palette)
- **AI Save % colour**: green ≥50% · orange 35–49% · red <35%

### Totals rows
Add two totals rows at the bottom of the WBS sheet:
- `TOTALS (ALL)` — sum all tasks
- `TOTALS (CORE excl. OPTIONAL)` — sum excluding optional/value-add tasks

### Live formulas, not baked numbers

Write **Excel formulas** for every derived cell. The reason is not token cost — it is that an
internal estimate gets argued with. A reviewer changes one saving rate or one BE figure and the
phase subtotals, role table, calendar, and cost all move. A literals-only workbook is a dead
snapshot: the reviewer edits a cell, the totals lie, and nobody notices.

| Cell class | Write | Example |
|---|---|---|
| Source figures (Human FE, Human BE, category, owner) | literal | `1.5` · `1.5` |
| Saving rates | literal, **once**, on a `Rates` sheet | `Rates!B7 = 0.55` |
| Self-test rates | literal, **once**, on `Rates` sheet | `Rates!D7 = 0.03` (one row per complexity band) |
| AI FE | formula | `=FE_col*(1-VLOOKUP(cat_col,Rates!$A:$B,2,FALSE))` |
| AI BE | formula | `=BE_col*(1-VLOOKUP(cat_col,Rates!$A:$B,2,FALSE))` |
| AI Self-Test | formula | `=VLOOKUP(complexity_col,Rates!$D:$E,2,FALSE)` — from self-test table on Rates sheet |
| Human Total | formula | `=FE_col+BE_col` |
| AI Total (incl. self-test) | formula | `=AI_FE_col+AI_BE_col+AI_SelfTest_col` |
| Save % raw (impl. only) | formula | `=1-(AI_FE_col+AI_BE_col)/Human_Total_col` |
| Save % effective (incl. self-test) | formula | `=1-AI_Total_col/Human_Total_col` |
| Days saved | formula | `=Human_Total_col-AI_Total_col` |
| Phase subtotals · totals rows | formula | `=SUBTOTAL(109,F12:F84)` |
| Role table · calendar · token cost | formula off the totals | `=(FE_total+BE_total)*2.5` (self-test total NOT multiplied) |

Rates belong on their own sheet and are referenced by lookup, never re-typed per row — the whole
point is that one edit repropagates.

**Token cost is a wash.** `f"=F{r}*(1-{rate})"` and `be * (1 - rate)` are the same line of script;
the model computes the same figures anyway for the HTML and the Assessment MD. Choose formulas for
the live-model property, not for savings that do not exist.

### The formula trap — no cached values

`openpyxl` writes the formula string and **no cached result**. Verified: a formula cell carries
`<f>` with no `<v>` in `xl/worksheets/sheet*.xml`, so every machine reader sees a blank:

| Reader | Sees |
|---|---|
| `openpyxl.load_workbook(data_only=True)` | `None` |
| `pandas.read_excel` | `NaN` |
| `convert_office` / RAG indexing (calamine, `rust-core/src/converter/xlsx.rs` → `Data::Empty`) | empty string |
| Excel / LibreOffice | the correct number, on open |

So the XLSX is for humans and must never be the machine-readable source. Consequences, all required:

- Set `wb.calculation.fullCalcOnLoad = True` so the file recalculates the moment it opens
  (writes `<calcPr fullCalcOnLoad="1"/>` — verified). Without it a reader may show blanks.
- Keep the computed figures in Python and emit them to the HTML (inline JSON). The HTML is the artefact that gets indexed, diffed, and quoted.
- Never point a later step, script, or `convert_office` call at the formula cells of the workbook
  you just wrote — it will read empty and silently report zeros.
- If Excel or LibreOffice is available, bake the cache once so the file is also machine-readable:
  `soffice --headless --convert-to xlsx --outdir <dir> <file>`. Optional, not assumed present.

---

