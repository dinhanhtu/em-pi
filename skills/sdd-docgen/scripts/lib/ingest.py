"""Convert source files (csv quotation, xlsx, docx, pptx, pdf, md ...) into markdown the author can read."""
import csv
import re
import shutil
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from . import pandoc

PANDOC_TYPES = {".docx", ".pptx", ".odt", ".rtf", ".html", ".htm", ".epub"}
WBS_NO = re.compile(r"^\d+(\.\d+)*$")
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def md_cell(text):
    return text.replace("|", "\\|").replace("\n", "<br>").strip()


def md_table(rows):
    width = max(len(r) for r in rows)
    rows = [r + [""] * (width - len(r)) for r in rows]
    out = ["| " + " | ".join(md_cell(c) for c in rows[0]) + " |", "|" + "---|" * width]
    out += ["| " + " | ".join(md_cell(c) for c in r) + " |" for r in rows[1:]]
    return "\n".join(out)


def _find_header(rows):
    for i, r in enumerate(rows):
        up = [c.strip().upper().rstrip(".") for c in r]
        if "NO" in up and any("DESCRIPTION" in c for c in up):
            return i, up
    return None, None


def _col(up, *keys):
    for i, c in enumerate(up):
        if any(k in c for k in keys):
            return i
    return None


def _preamble(rows):
    """Label/value pairs ('Date:', '6 October 2026') and the first free text line above the table."""
    facts, title = [], None
    for r in rows:
        cells = [c.strip() for c in r if len(c.strip()) > 1 or c.strip().endswith(":")]
        for k, c in enumerate(cells):
            if c.endswith(":") and k + 1 < len(cells):
                facts.append(f"- {c.rstrip(':')}: {cells[k + 1]}")
        if cells and not any(c.endswith(":") for c in cells) and not title:
            title = " ".join(cells)
    return title, facts


def csv_to_md(path):
    with open(path, encoding="utf-8-sig", newline="") as fh:
        rows = [r for r in csv.reader(fh) if any(c.strip() for c in r)]
    h, up = _find_header(rows)
    if h is None:
        return md_table(rows) if rows else ""
    no_c, desc_c = up.index("NO"), _col(up, "DESCRIPTION")
    qty_c, uom_c = _col(up, "QUANTITY", "QTY"), _col(up, "UOM")
    price_cs = [i for i in (_col(up, "UNIT"), _col(up, "AMOUNT")) if i is not None]
    title, facts = _preamble(rows[:h])
    out = ["## Document header", ""] + ([f"- Title: {title}"] if title else []) + facts + ["", "## Work breakdown and scope", ""]
    items, seen, dupes = 0, set(), []
    for r in rows[h + 1:]:
        r = r + [""] * (len(up) - len(r))
        no, desc = r[no_c].strip(), r[desc_c].strip()
        if not desc:
            continue
        first, *rest = desc.split("\n")
        if WBS_NO.match(no):
            depth = no.count(".")
            qty = " ".join(x for x in (r[qty_c].strip() if qty_c is not None else "", r[uom_c].strip() if uom_c is not None else "") if x)
            price = " ".join(r[i].strip() for i in price_cs if r[i].strip())
            tail = " | ".join(x for x in (qty, price) if x)
            pad = "  " * depth
            out.append(f"{pad}- **{no}** {first.strip()}" + (f" ({tail})" if tail else ""))
            out += [f"{pad}  {line.strip()}" for line in rest if line.strip()]
            items += 1
            dupes += [no] if no in seen else []
            seen.add(no)
        else:
            out += ["", desc, ""]
    note = f"\n_{items} numbered line items._\n"
    if dupes:
        note += f"\n_Duplicate numbering in source (check before relying on it): {', '.join(sorted(set(dupes)))}._\n"
    return "\n".join(out) + note


def _col_index(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


def xlsx_to_md(path):
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        shared = ["".join(t.text or "" for t in si.iter(S + "t")) for si in ET.fromstring(z.read("xl/sharedStrings.xml"))]
    names = [s.get("name") for s in ET.fromstring(z.read("xl/workbook.xml")).iter(S + "sheet")]
    sheets = sorted((n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)),
                    key=lambda n: int(re.search(r"(\d+)\.xml", n).group(1)))
    out = []
    for name, part in zip(names, sheets):
        rows = []
        for row in ET.fromstring(z.read(part)).iter(S + "row"):
            cells = {}
            for c in row.iter(S + "c"):
                v = c.find(S + "v")
                text = (shared[int(v.text)] if c.get("t") == "s" and v is not None else
                        "".join(t.text or "" for t in c.iter(S + "t")) if c.get("t") == "inlineStr" else
                        (v.text if v is not None else ""))
                cells[_col_index(c.get("r"))] = text or ""
            if cells:
                rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
        if rows:
            out += [f"## Sheet: {name}", "", md_table(rows), ""]
    return "\n".join(out)


def convert(src, media_dir):
    ext = src.suffix.lower()
    if ext == ".csv":
        return "quotation/table", csv_to_md(src)
    if ext in (".xlsx", ".xlsm"):
        return "spreadsheet", xlsx_to_md(src)
    if ext in PANDOC_TYPES:
        return "document", pandoc.run([str(src), "-t", "gfm", "--wrap=none", f"--extract-media={media_dir}"])
    if ext == ".pdf":
        if not shutil.which("pdftotext"):
            raise SystemExit("pdftotext not found (install poppler) - needed for .pdf")
        r = subprocess.run(["pdftotext", "-layout", str(src), "-"], capture_output=True, text=True, check=True)
        return "pdf text", r.stdout
    if ext in (".md", ".txt", ".markdown"):
        return "text", src.read_text(encoding="utf-8")
    raise SystemExit(f"{src}: unsupported type {ext}")


def ingest(sources, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    rows = [["Source", "Converted", "Kind", "Characters", "First headings"]]
    for raw in sources:
        src = Path(raw)
        kind, text = convert(src, out_dir / "media")
        dest = out_dir / (src.stem.replace(" ", "-") + ".md")
        dest.write_text(f"<!-- source: {src.name} -->\n\n{text}", encoding="utf-8")
        heads = [m.group(1).strip() for m in re.finditer(r"^#{1,3}\s+(.+)$", text, re.M)][:4]
        rows.append([src.name, dest.name, kind, str(len(text)), "; ".join(heads)])
        print(f"{src.name} -> {dest} ({kind}, {len(text)} chars)")
    (out_dir / "_sources.md").write_text("# Ingested sources\n\n" + md_table(rows) + "\n", encoding="utf-8")
    print(f"index: {out_dir / '_sources.md'}")
