"""Post-process the pandoc .docx: full-width tables, repeating header rows, core properties."""
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from .docx_ref import esc
from .docx_styles import TEXT_W


def _scale_grid(t):
    """Scale pandoc's gridCol widths so they sum to the text width (pandoc sizes them for a 6in page)."""
    cols = [int(w) for w in re.findall(r'<w:gridCol w:w="(\d+)"', t)]
    if not cols:
        return t
    total = sum(cols)
    it = iter(max(300, round(w * TEXT_W / total)) for w in cols)
    return re.sub(r'<w:gridCol w:w="\d+" ?/>', lambda m: f'<w:gridCol w:w="{next(it)}"/>', t)


def _tables(xml):
    def fix(m):
        t = _scale_grid(m.group(0))
        t = re.sub(r"<w:tblW [^>]*/>", '<w:tblW w:type="pct" w:w="5000"/><w:tblLayout w:type="fixed"/>', t, count=1)
        # rows must not split across pages; pandoc already marks the header row to repeat
        t = re.sub(r"<w:tr>(?!<w:trPr>)", "<w:tr><w:trPr><w:cantSplit/></w:trPr>", t)
        t = re.sub(r"<w:trPr>(?!<w:cantSplit/>)", "<w:trPr><w:cantSplit/>", t)
        return t
    return re.sub(r"<w:tbl>.*?</w:tbl>", fix, xml, flags=re.S)


def _core(meta, brand):
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    creator = meta.get("author") or brand.get("company", "")
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
        'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
        f'<dc:title>{esc(meta["title"])}{esc(" - " + meta["subtitle"]) if meta.get("subtitle") else ""}</dc:title>'
        f'<dc:creator>{esc(creator)}</dc:creator><cp:version>{esc(meta["version"])}</cp:version>'
        f'<dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created>'
        f'<dcterms:modified xsi:type="dcterms:W3CDTF">{now}</dcterms:modified></cp:coreProperties>'
    )


def postprocess(path, meta, brand):
    path = Path(path)
    with zipfile.ZipFile(path) as z:
        parts = {n: z.read(n) for n in z.namelist()}
    doc = parts["word/document.xml"].decode("utf-8")
    parts["word/document.xml"] = _tables(doc).encode("utf-8")
    parts["docProps/core.xml"] = _core(meta, brand).encode("utf-8")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in parts.items():
            z.writestr(name, data)
