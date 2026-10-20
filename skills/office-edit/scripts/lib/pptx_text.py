"""DrawingML text edits for slides: paragraphs (a:p) made of runs (a:r) holding a:t."""
import copy
from xml.etree import ElementTree as ET

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
P, R, T, BR = A + "p", A + "r", A + "t", A + "br"
RUN_LIKE = {R, A + "fld", BR}


def par_text(p):
    out = []
    for e in p:
        if e.tag in (R, A + "fld"):
            out.append("".join(t.text or "" for t in e.findall(T)))
        elif e.tag == BR:
            out.append("\n")
    return "".join(out)


def body_text(txbody):
    return "\n".join(par_text(p) for p in txbody.findall(P))


def _set_par(p, line):
    """One line into paragraph `p`, keeping the first run's formatting (or the end-of-paragraph one)."""
    first = next((c for c in p if c.tag == R), None)
    for c in [c for c in p if c.tag in RUN_LIKE and c is not first]:
        p.remove(c)
    if first is None:
        first = ET.Element(R)
        end = p.find(A + "endParaRPr")
        if end is not None:
            rpr = ET.SubElement(first, A + "rPr")
            rpr.attrib.update(end.attrib)
            rpr.extend(copy.deepcopy(list(end)))
        at = list(p).index(end) if end is not None else len(p)
        p.insert(at, first)
    for t in first.findall(T):
        first.remove(t)
    ET.SubElement(first, T).text = line


def fill_body(txbody, text):
    """Replace a shape's text: each line becomes a paragraph cloned from the first one, so bullet
    level and font carry over."""
    old = txbody.findall(P)
    template = copy.deepcopy(old[0]) if old else ET.Element(P)
    for p in old:
        txbody.remove(p)
    for line in text.split("\n"):
        p = copy.deepcopy(template)
        _set_par(p, line)
        txbody.append(p)
