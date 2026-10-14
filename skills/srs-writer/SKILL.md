---
name: srs-writer
description: Write, structure, and review System Requirement Specifications (SRS) following our BA standard. Use when the user wants to draft an SRS or any of its parts — use case, use case list, permission matrix, business rules, mockup specs — or review/audit an existing SRS. Trigger on "write an SRS", "create the use case list", "draft use cases", "review this SRS", "system requirement specification", or when a .docx SRS is the intended deliverable.
tags: [srs, ba, requirements, use-case, docx]
---

# SRS Writer (BA Standard)

Produces SRS documents following the company BA standard (reverse-engineered from the approved "Flash Report" SRS v1.1). Every mode — from a single use case to a full document review — must apply the conventions in the reference files exactly.

Human-facing overview for BAs (pipeline, intake self-check, handover): `docs/BA_SRS_GUIDE.md`.

## Reference files — load before acting

| File | Read when |
|---|---|
| `references/conventions-and-messages.md` | **Every mode** — field notation, message types, prefix rules, standard wording |
| `references/use-case-template.md` | `single-uc`, `full-srs`, `review` |
| `references/document-structure.md` | `full-srs`, `uc-list`, `review` |
| `references/review-checklist.md` | `review` |

## Mode selection

| Mode | Trigger | Deliverable |
|---|---|---|
| `uc-list` | "use case list", "UC inventory", "actor list" | Grouped UC list + actor list + permission matrix skeleton |
| `single-uc` | "write use case", "spec this feature", one UC needed | One fully-specified use case block |
| `full-srs` | "full SRS", "complete document", "write the SRS" | Complete `.docx` Introduction → Appendices |
| `review` | "review this SRS", "audit", "does this meet the standard" | Structured finding report + optional corrected `.docx` |

Requests often blend modes — sequence them.

## Inputs to gather before writing

Ask for anything not supplied. Infer standard CRUD + auth use cases (login, logout, change password, forgot password, view/create/update/delete each object) without asking — they are always expected.

| Input | Required for |
|---|---|
| System purpose + actors | All modes |
| Data objects and their states | `uc-list`, `full-srs`, `single-uc` |
| Workflow / approval flow | `uc-list`, `full-srs` |
| Screen list / mockups | `full-srs`, `single-uc` |
| **Header** — software/product name | Any `.docx` output |
| **Footer** — vendor name | Any `.docx` output |
| Version (default `0.1.0`) | Any `.docx` output |

Do not proceed with a `.docx` until header and footer are confirmed — wrong branding on a delivered document is embarrassing.

## Producing the .docx

Use `python-docx` (always available):
```bash
pip install python-docx --break-system-packages
```

```python
from docx import Document

doc = Document()

# Header / footer
doc.sections[0].header.paragraphs[0].text = "<Product Name> System Requirement Specification"
doc.sections[0].footer.paragraphs[0].text = "Prepared By <Vendor>    v0.1.0"

# Headings
doc.add_heading("Introduction", level=1)
doc.add_heading("Purpose", level=2)

# Paragraph / bullets
doc.add_paragraph("This document defines the functional requirements for ...")
doc.add_paragraph("Development team", style="List Bullet")

# Two-column table (info table, abbreviations)
tbl = doc.add_table(rows=0, cols=2); tbl.style = "Table Grid"
row = tbl.add_row(); row.cells[0].text = "Objective:"; row.cells[1].text = "..."

# Multi-column table (BR table, screen description)
headers = ["Step", "BR Code", "Description"]
tbl = doc.add_table(rows=1, cols=3); tbl.style = "Table Grid"
for i, h in enumerate(headers): tbl.rows[0].cells[i].text = h
for step, code, desc in br_rows:
    r = tbl.add_row(); r.cells[0].text = step; r.cells[1].text = code; r.cells[2].text = desc

doc.save("output.docx")
```

Build in `eval` Python cells. After saving, `read` the `.docx` path to verify tables and headings rendered before presenting.

To read an existing `.docx` for review:
```python
from docx import Document
doc = Document("existing.docx")
for para in doc.paragraphs:
    print(para.style.name, repr(para.text))
for tbl in doc.tables:
    for row in tbl.rows:
        print([c.text for c in row.cells])
```

## Mode: uc-list

Produce: grouped UC inventory + actor list + permission matrix skeleton.

**Grouping:**

| Group | Typical use cases |
|---|---|
| Manage | View <X> List, Create <X>, Update <X>, Delete <X> — for each master-data entity |
| Workflow | Create, Submit, Approve, Reject, View Details, Update, Delete, Export, Consolidate |
| Other | Login, Logout, Change Password, Forgot Password, Deactivate/Reactivate User, Remind User |

Name: `UC <n>: <Verb> <Object>`. Numbers sequential across the full list. Consistent verb set: View … List, View … Details, Create, Update, Delete, Submit, Approve, Reject, Export.

Deliver as `.docx` table or paste-ready Markdown. Include actor list (role + one-line responsibility) and permission matrix skeleton: rows = `Data Object | Function | Status`, columns = actors + System Admin + Super Admin + Remarks. Cell values: `O` / `O*` / `O**` / `X`.

## Mode: single-uc

Read `references/use-case-template.md`. Write the six blocks in order:
1. H3 heading: `UC <n>: <Verb> <Object>`
2. 6-row info table: Objective / Actor / Trigger / Pre-condition / Post-condition / tracker-link
3. Activity Flows: `(1)` … `(n)` with `(n.m)` branches
4. Screen Description: list-screen shape or form-screen shape (see template)
5. Business Rules: `Step | BR Code | Description` — each description opens with a category label
6. Impact Analysis: `No. | Dependency | Module | Impact Description | JIRA Ticket`

Number BR codes sequentially within the use case. Cite `CBR n` for shared rules.

## Mode: full-srs

Read `references/document-structure.md` for the section-by-section outline.

Build order:
1. Ask for header (product name) and footer (vendor name) — confirm before writing
2. Scaffold all headings first (`add_heading`)
3. Fill Introduction → High Level Requirements → Use Case Specifications → Appendices
4. Write use cases per `single-uc` above
5. Build System Messages appendix: `<Process>` value table first, then one `Table Grid` table per message type used (IEM → EM → EB → HM → SM → CM)
6. Cross-check: every message code cited in the body must be defined in the appendix exactly once; no code has the wrong prefix; no rule pastes message text inline

For large documents: do `uc-list` first, confirm with the user, then expand each use case.

## Mode: review

Read `references/review-checklist.md`. Extract the document text with python-docx (paragraphs + tables). Work through every checklist area.

Report format per finding:
```
[Must-fix | Should-fix | Nice-to-have]
Location: <section> → <use case> → <table>
Problem:  <one sentence>
Found:    "<quoted text>"
Fix:      "<corrected form>"
```

Close: one-line verdict + top 3 fixes. Offer corrected `.docx`.

## SDD pipeline handoff

The SRS is the upstream source for the SDD pipeline. Once the `.docx` is approved:

| Next step | When | What it does with the SRS |
|---|---|---|
| `/sdd-intake <path-to-srs.docx>` | SRS is approved, ready to implement | Scores readiness dimensions, extracts every atomic requirement into `docs/input/requirements-inventory.json` (REQ-NNN entries with source citations) |
| `/sdd-clarify <slug>` | After intake passes | Resolves remaining open decisions before spec authoring — paste the SRS as input |
| `/sdd-specify <slug>` | After clarify passes | Reads the SRS use case flows, activity steps, and business rules to produce `spec.md` (user stories, FRs, ACs) |
| `/sdd-trace-audit <slug>` | After implementation | Audits the full chain `REQ (SRS) → FR (spec.md) → TC → Task` — the SRS is the chain's root |

The SRS `.docx` should live in `docs/input/` so `sdd-intake`, `sdd-clarify`, and `sdd-specify` can find it with `em doc map docs/input/<ticket>`.
