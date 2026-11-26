# .docx Python Snippets

## §1 — Create a document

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

After saving, `read` the `.docx` path to verify tables and headings rendered before presenting.

## §2 — Read an existing document

```python
from docx import Document
doc = Document("existing.docx")
for para in doc.paragraphs:
    print(para.style.name, repr(para.text))
for tbl in doc.tables:
    for row in tbl.rows:
        print([c.text for c in row.cells])
```
