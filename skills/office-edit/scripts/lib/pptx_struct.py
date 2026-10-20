"""Slide membership and order: duplicate, delete, move. Each keeps presentation.xml, its rels and
[Content_Types].xml consistent, because PowerPoint refuses (or silently repairs) a deck where they disagree."""
import re
from xml.etree import ElementTree as ET

from .package import CT, PKG_REL, REL, OfficeError, Part
from .pptx_model import PML, PRES, PRES_RELS, REL_BASE, rels_name, resolve

CTYPES = "[Content_Types].xml"
SLIDE_CT = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"
SHARED_KINDS = ("chart", "oleObject", "package", "diagramData")  # parts that cannot be shared by two slides


def _guard(deck):
    if deck.sldlst is None:
        raise OfficeError("deck has no slides")
    if deck.has_sections():
        raise OfficeError("deck has sections; duplicate_slide/move_slide would leave them inconsistent (delete_slide is supported)")


def _position(deck, value, upper):
    if not isinstance(value, int) or not 1 <= value <= upper:
        raise OfficeError(f"position {value!r} outside 1-{upper}")
    return value


def op_duplicate_slide(deck, op):
    _guard(deck)
    n, pkg = op["slide"], deck.pkg
    part = deck.slide_part(n)
    to = _position(deck, op.get("to", n + 1), len(deck.sldids()) + 1)
    rels = rels_name(part)
    copied = Part(pkg.current(rels)) if pkg.has(rels) else None
    if copied is not None:
        if any(r.get("Type", "").endswith(tuple("/" + k for k in SHARED_KINDS)) for r in copied.root):
            raise OfficeError(f"slide {n} holds a chart or embedded object that cannot be shared; not duplicated")
        for r in [r for r in copied.root if r.get("Type", "").endswith("/notesSlide")]:
            copied.root.remove(r)  # a notes page belongs to exactly one slide
    nums = [int(m.group(1)) for name in pkg.raw if (m := re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name))]
    new = f"ppt/slides/slide{max(nums) + 1}.xml"
    pkg.add(new, pkg.current(part))
    if copied is not None:
        pkg.add(rels_name(new), copied.to_bytes())
    ET.SubElement(pkg.root(CTYPES), CT + "Override", {"PartName": "/" + new, "ContentType": SLIDE_CT})
    rel_root = pkg.root(PRES_RELS)
    rid = "rId%d" % (max([int(re.sub(r"\D", "", r.get("Id")) or 0) for r in rel_root] + [0]) + 1)
    ET.SubElement(rel_root, PKG_REL + "Relationship", {"Id": rid, "Type": REL_BASE + "slide", "Target": new[len("ppt/"):]})
    sid = max([int(s.get("id")) for s in deck.sldids()] + [255]) + 1
    deck.sldlst.insert(to - 1, ET.Element(PML + "sldId", {"id": str(sid), REL: rid}))
    for name in (CTYPES, PRES_RELS, PRES):
        pkg.touch(name)
    return f"duplicate_slide {n} -> new slide {to} (speaker notes are not copied)"


def op_move_slide(deck, op):
    _guard(deck)
    n = op["slide"]
    deck.slide_part(n)
    to = _position(deck, op["to"], len(deck.sldids()))
    sld = deck.sldids()[n - 1]
    deck.sldlst.remove(sld)
    deck.sldlst.insert(to - 1, sld)
    deck.pkg.touch(PRES)
    return f"move_slide {n} -> {to}"


def op_delete_slide(deck, op):
    n, pkg = op["slide"], deck.pkg
    part = deck.slide_part(n)
    for name in pkg.raw:  # a link on another slide that jumps here would dangle
        if name.startswith("ppt/slides/_rels/") and name.endswith(".rels") and name != rels_name(part) and pkg.has(name):
            for r in pkg.root(name):
                if r.get("Type", "").endswith("/slide") and resolve("ppt/slides/x.xml", r.get("Target", "")) == part:
                    raise OfficeError(f"slide {n} is the target of a link on another slide; remove the link first")
    sld = deck.sldids()[n - 1]
    rid, sid = sld.get(REL), sld.get("id")
    notes = deck.related(part, "notesSlide")
    doomed = [part, rels_name(part)] + ([notes, rels_name(notes)] if notes else [])
    for parent in deck.pres.iter():  # the slide list and any section list name the slide by id
        for child in [c for c in parent if c.tag.endswith("}sldId") and c.get("id") == sid]:
            parent.remove(child)
    rel_root = pkg.root(PRES_RELS)
    for r in [r for r in rel_root if r.get("Id") == rid]:
        rel_root.remove(r)
    ct_root = pkg.root(CTYPES)
    for o in [o for o in ct_root if o.get("PartName", "").lstrip("/") in doomed]:
        ct_root.remove(o)
    for name in doomed:
        pkg.remove(name)
    for name in (CTYPES, PRES_RELS, PRES):
        pkg.touch(name)
    return f"delete_slide {n}"
