"""docx ops (JSON `{"op": ...}` objects) and the read-only views that tell you what to address."""
import copy
import re
from xml.etree import ElementTree as ET

from .docx_model import MAIN
from .docx_text import P, R, TBL, TC, TR, W, par_text, replace_in_par, set_cell_text, set_par_text
from .package import OfficeError


def _cells_text(tr):
    return [" ".join(par_text(p) for p in tc.findall(P)) for tc in tr.findall(TC)]


# -- edits -------------------------------------------------------------------
def op_replace(d, op):
    find, repl = op["find"], op["replace"]
    if "\n" in repl:
        raise OfficeError("replace text cannot contain a newline; use set_text or set_cell")
    regex = op.get("regex", False)
    pattern = re.compile(find if regex else re.escape(find))
    rep = (lambda m: m.expand(repl)) if regex else (lambda m: repl)
    left, total = op.get("count"), 0
    for name, root in d.text_roots(op.get("scope", "all")):
        for p in root.iter(P):
            if left is not None and left <= 0:
                break
            n = replace_in_par(p, pattern, rep, left or 0)
            if n:
                d.pkg.touch(name)
                total += n
                left = None if left is None else left - n
    if not total and not op.get("optional"):
        raise OfficeError(f"{find!r} not found (text split by tabs/fields will not match; use find to look)")
    return f"replace {find!r} -> {repl!r}: {total} hit(s)"


def op_set_text(d, op):
    p = d.anchor(op, "at")
    if p.tag != P:
        raise OfficeError("set_text needs a paragraph; use set_cell for tables")
    set_par_text(p, op["text"])
    d.pkg.touch(MAIN)
    return f"set_text {op['at']!r}"


def op_set_cell(d, op):
    set_cell_text(d.cell(op["table"], op["row"], op["col"]), op["text"])
    d.pkg.touch(MAIN)
    return f"set_cell table {op['table']} r{op['row']} c{op['col']}"


def _fill_row(tr, cells):
    tcs = tr.findall(TC)
    if len(cells) > len(tcs):
        raise OfficeError(f"{len(cells)} values for a row of {len(tcs)} cells (merged cells count once)")
    for tc, text in zip(tcs, list(cells) + [""] * (len(tcs) - len(cells))):
        set_cell_text(tc, str(text))


def _clone_row(tr):
    clone = copy.deepcopy(tr)
    for hdr in clone.iter(W + "tblHeader"):  # a copied header row would repeat on every page
        for parent in clone.iter():
            if hdr in list(parent):
                parent.remove(hdr)
    return clone


def op_add_row(d, op):
    tbl = d.table(op["table"])
    rows = tbl.findall(TR)
    after = op.get("after", len(rows))
    ref = d.row(op["table"], after)
    clone = _clone_row(ref)
    _fill_row(clone, op["cells"])
    tbl.insert(list(tbl).index(ref) + 1, clone)
    d.pkg.touch(MAIN)
    return f"add_row table {op['table']} after row {after}"


def op_delete_row(d, op):
    row = d.row(op["table"], op["row"])
    d.table(op["table"]).remove(row)
    d.pkg.touch(MAIN)
    return f"delete_row table {op['table']} row {op['row']}"


def _place(d, key, ref, element):
    parent = d.parent_of(ref)
    if element.tag == TBL and parent is not d.body:
        raise OfficeError("a table can only be inserted next to a top-level paragraph or table")
    parent.insert(list(parent).index(ref) + (1 if key == "after" else 0), element)
    d.pkg.touch(MAIN)


def op_insert_para(d, op):
    key = "after" if "after" in op else "before"
    ref = d.anchor(op, key)
    p = ET.Element(P)
    if "style" in op:
        ppr = ET.SubElement(p, W + "pPr")
        ET.SubElement(ppr, W + "pStyle").set(W + "val", d.style_id(op["style"]))
        rpr = None
    else:  # no style given: look like the neighbour (list item, body text), but never like a heading
        ppr = ref.find(W + "pPr") if ref.tag == P else None
        style = ppr.find(W + "pStyle") if ppr is not None else None
        heading = style is not None and style.get(W + "val", "").lower().startswith(("heading", "title"))
        if ppr is not None and not heading:
            p.append(copy.deepcopy(ppr))
        first = next(ref.iter(R), None) if ref.tag == P and not heading else None
        rpr = first.find(W + "rPr") if first is not None else None
    run = ET.SubElement(p, R)
    if rpr is not None:
        run.append(copy.deepcopy(rpr))
    set_par_text(p, op["text"])
    _place(d, key, ref, p)
    return f"insert_para {key} {op[key]!r}"


def op_delete_block(d, op):
    target = d.anchor(op, "at")
    d.parent_of(target).remove(target)
    d.pkg.touch(MAIN)
    return f"delete_block {op['at']!r}"


def op_insert_table(d, op):
    """Clone table `like` (keeps its borders, widths, header style) and fill it with `rows`."""
    rows = op["rows"]
    if not rows:
        raise OfficeError("insert_table needs at least one row")
    clone = copy.deepcopy(d.table(op["like"]))
    trs = clone.findall(TR)
    for extra in trs[len(rows):]:
        clone.remove(extra)
    while len(clone.findall(TR)) < len(rows):
        clone.append(_clone_row(clone.findall(TR)[-1]))
    for tr, cells in zip(clone.findall(TR), rows):
        _fill_row(tr, cells)
    key = "after" if "after" in op else "before"
    _place(d, key, d.anchor(op, key), clone)
    return f"insert_table like table {op['like']}: {len(rows)} row(s)"


OPS = {f.__name__[3:]: f for f in (op_replace, op_set_text, op_set_cell, op_add_row, op_delete_row,
                                   op_insert_para, op_delete_block, op_insert_table)}


# -- views -------------------------------------------------------------------
def _clip(s, n=90):
    s = s.replace("\n", " / ").replace("\t", " ")
    return s if len(s) <= n else s[: n - 1] + "…"


def outline(d):
    tnum = 0
    for i, b in enumerate(d.blocks(), 1):
        if b.tag == TBL:
            tnum += 1
            rows = b.findall(TR)
            width = len(rows[0].findall(TC)) if rows else 0
            head = " | ".join(_cells_text(rows[0])) if rows else ""
            yield f"[{i}] TABLE T{tnum} {len(rows)}x{width}  {_clip(head)}"
        else:
            style = b.find(f"{W}pPr/{W}pStyle")
            label = style.get(W + "val") if style is not None else "-"
            yield f"[{i}] {label}  {_clip(par_text(b))}"


def show_table(d, n):
    for r, tr in enumerate(d.table(n).findall(TR), 1):
        yield f"r{r}: " + " | ".join(f"c{c}={t!r}" for c, t in enumerate(_cells_text(tr), 1))


def show_block(d, n):
    b = d.block(n)
    if b.tag == TBL:
        raise OfficeError(f"block {n} is a table; use --table with its T number")
    yield par_text(b)


def find(d, pattern, regex=False):
    rx = re.compile(pattern if regex else re.escape(pattern))
    tnum = 0
    for i, b in enumerate(d.blocks(), 1):
        if b.tag == TBL:
            tnum += 1
            for r, tr in enumerate(b.findall(TR), 1):
                for c, text in enumerate(_cells_text(tr), 1):
                    if rx.search(text):
                        yield f"T{tnum} r{r} c{c}  {_clip(text)}"
        elif rx.search(par_text(b)):
            yield f"[{i}]  {_clip(par_text(b))}"
    for name, root in d.text_roots("all"):
        if name != MAIN:
            for p in root.iter(P):
                if rx.search(par_text(p)):
                    yield f"{name.split('/')[-1]}  {_clip(par_text(p))}"
