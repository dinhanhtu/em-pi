"""Paragraph-level text edits that keep run formatting (Word splits one sentence over many runs)."""
import bisect
from xml.etree import ElementTree as ET

from .package import OfficeError

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"
P, TBL, TR, TC, R, T = (W + n for n in ("p", "tbl", "tr", "tc", "r", "t"))
FIELD_TAGS = {W + "fldChar", W + "instrText", W + "fldSimple"}
WRAPPERS = {R, W + "hyperlink", W + "ins", W + "del", W + "smartTag"}


def par_text(p):
    out = []
    for run in p.iter(R):
        for e in run:
            if e.tag == T:
                out.append(e.text or "")
            elif e.tag == W + "tab":
                out.append("\t")
            elif e.tag in (W + "br", W + "cr"):
                out.append("\n")
    return "".join(out)


def _set_t(t, text):
    t.text = text
    t.set(XML_SPACE, "preserve")


def replace_in_par(p, pattern, rep, limit=0, t_tag=T):
    """Replace matches of `pattern` in paragraph `p`; the replacement lands in the run holding the
    match start, so that run's formatting wins. Returns the number of replacements."""
    ts = list(p.iter(t_tag))
    texts = [t.text or "" for t in ts]
    offs, pos = [], 0
    for s in texts:
        offs.append(pos)
        pos += len(s)
    matches = [m for m in pattern.finditer("".join(texts)) if m.end() > m.start()]
    if limit:
        matches = matches[:limit]
    original = list(texts)
    for m in reversed(matches):
        s, e = m.span()
        i0 = bisect.bisect_right(offs, s) - 1
        i1 = bisect.bisect_right(offs, e - 1) - 1
        a, b = s - offs[i0], e - offs[i1]
        if i0 == i1:
            texts[i0] = texts[i0][:a] + rep(m) + texts[i0][b:]
        else:
            texts[i0] = texts[i0][:a] + rep(m)
            for k in range(i0 + 1, i1):
                texts[k] = ""
            texts[i1] = texts[i1][b:]
    for t, new, old in zip(ts, texts, original):
        if new != old:
            if t_tag == T:
                _set_t(t, new)
            else:  # a:t (PowerPoint) takes no xml:space
                t.text = new
    return len(matches)


def set_par_text(p, text):
    """Replace the whole paragraph text, keeping paragraph properties and the first run's formatting."""
    if any(e.tag in FIELD_TAGS for e in p.iter()):
        raise OfficeError("paragraph holds a field (contents entry, page number, formula); use replace instead")
    runs = list(p.iter(R))
    first = next((r for r in runs if r.find(T) is not None), runs[0] if runs else None)
    if first is None:
        first = ET.SubElement(p, R)
    container = next((c for c in p if c is first or any(x is first for x in c.iter())), first)
    for child in list(p):
        if child is not container and child.tag in WRAPPERS:
            p.remove(child)
    for node in list(container.iter()):
        for child in list(node):
            if child.tag == R and child is not first:
                node.remove(child)
    for child in list(first):
        if child.tag != W + "rPr":
            first.remove(child)
    for i, line in enumerate(text.split("\n")):
        if i:
            ET.SubElement(first, W + "br")
        _set_t(ET.SubElement(first, T), line)


def set_cell_text(tc, text):
    paragraphs = tc.findall(P)
    if not paragraphs:
        paragraphs = [ET.SubElement(tc, P)]
    set_par_text(paragraphs[0], text)
    for extra in paragraphs[1:]:
        tc.remove(extra)
