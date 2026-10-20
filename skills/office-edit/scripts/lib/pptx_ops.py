"""pptx ops (JSON `{"op": ...}` objects), read-only views, and `build` (markdown -> deck via pandoc)."""
import re
import shutil
import subprocess
from pathlib import Path

from .docx_text import replace_in_par
from .package import OfficeError
from .pptx_model import PML, Deck
from .pptx_struct import op_delete_slide, op_duplicate_slide, op_move_slide
from .pptx_text import A, P, T, body_text, fill_body, par_text


def op_replace(deck, op):
    find, repl = op["find"], op["replace"]
    if "\n" in repl:
        raise OfficeError("replace text cannot contain a newline; use set_text")
    regex = op.get("regex", False)
    pattern = re.compile(find if regex else re.escape(find))
    rep = (lambda m: m.expand(repl)) if regex else (lambda m: repl)
    left, total = op.get("count"), 0
    for name, root in deck.text_roots(op.get("scope", "all")):
        for p in root.iter(P):
            if left is not None and left <= 0:
                break
            n = replace_in_par(p, pattern, rep, left or 0, t_tag=T)
            if n:
                deck.pkg.touch(name)
                total += n
                left = None if left is None else left - n
    if not total and not op.get("optional"):
        raise OfficeError(f"{find!r} not found (use find to see how the text is split)")
    return f"replace {find!r} -> {repl!r}: {total} hit(s)"


def op_set_text(deck, op):
    part, root = deck.slide(op["slide"])
    sp = deck.shape(root, op["shape"], op.get("nth"))
    fill_body(sp.find(PML + "txBody"), op["text"])
    deck.pkg.touch(part)
    return f"set_text slide {op['slide']} shape {op['shape']!r}"


def op_set_cell(deck, op):
    part, root = deck.slide(op["slide"])
    rows = deck.table(root, op.get("table", 1)).findall(A + "tr")
    if not isinstance(op["row"], int) or not 1 <= op["row"] <= len(rows):
        raise OfficeError(f"table has {len(rows)} rows, no row {op['row']!r}")
    cells = rows[op["row"] - 1].findall(A + "tc")
    if not isinstance(op["col"], int) or not 1 <= op["col"] <= len(cells):
        raise OfficeError(f"row has {len(cells)} cells, no column {op['col']!r}")
    fill_body(cells[op["col"] - 1].find(A + "txBody"), op["text"])
    deck.pkg.touch(part)
    return f"set_cell slide {op['slide']} r{op['row']} c{op['col']}"


def op_set_notes(deck, op):
    part, _ = deck.slide(op["slide"])
    notes, sp = deck.notes(part)
    if sp is None:
        raise OfficeError(f"slide {op['slide']} has no speaker-notes page; add notes in PowerPoint first")
    fill_body(sp.find(PML + "txBody"), op["text"])
    deck.pkg.touch(notes)
    return f"set_notes slide {op['slide']}"


OPS = {f.__name__[3:]: f for f in (op_replace, op_set_text, op_set_cell, op_set_notes,
                                   op_duplicate_slide, op_move_slide, op_delete_slide)}


# -- views -------------------------------------------------------------------
def _clip(s, n=80):
    s = s.replace("\n", " / ")
    return s if len(s) <= n else s[: n - 1] + "…"


def _cells(tr):
    return [" ".join(par_text(p) for p in tc.iter(P)) for tc in tr.findall(A + "tc")]


def outline(deck):
    for n in range(1, len(deck.sldids()) + 1):
        part, root = deck.slide(n)
        yield f"slide {n}  [{deck.layout_name(part)}]"
        empty = 0
        for i, sp in enumerate(deck.shapes(root), 1):
            text = body_text(sp.find(PML + "txBody"))
            if text.strip():  # numbers stay the shape numbers set_text uses
                yield f"  [{i}] {deck.shape_name(sp)}: {_clip(text)}"
            else:
                empty += 1
        if empty:
            yield f"  ({empty} empty text shape{'s' if empty > 1 else ''}; `show {n}` lists them)"
        for k, tbl in enumerate(deck.tables(root), 1):
            rows = tbl.findall(A + "tr")
            yield f"  T{k} {len(rows)}x{len(rows[0].findall(A + 'tc')) if rows else 0}  {_clip(' | '.join(_cells(rows[0])) if rows else '')}"
        pics = len(list(root.iter(PML + "pic")))
        if pics:
            yield f"  ({pics} picture{'s' if pics > 1 else ''})"
        _, sp = deck.notes(part)
        if sp is not None and body_text(sp.find(PML + "txBody")).strip():
            yield f"  notes: {_clip(body_text(sp.find(PML + 'txBody')))}"


def show(deck, n, table=None):
    part, root = deck.slide(n)
    if table:
        for r, tr in enumerate(deck.table(root, table).findall(A + "tr"), 1):
            yield f"r{r}: " + " | ".join(f"c{c}={t!r}" for c, t in enumerate(_cells(tr), 1))
        return
    for i, sp in enumerate(deck.shapes(root), 1):
        yield f"[{i}] {deck.shape_name(sp)}\n{body_text(sp.find(PML + 'txBody'))}"
    _, sp = deck.notes(part)
    if sp is not None:
        yield f"notes\n{body_text(sp.find(PML + 'txBody'))}"


def find(deck, pattern, regex=False):
    rx = re.compile(pattern if regex else re.escape(pattern))
    for n in range(1, len(deck.sldids()) + 1):
        part, root = deck.slide(n)
        for i, sp in enumerate(deck.shapes(root), 1):
            text = body_text(sp.find(PML + "txBody"))
            if rx.search(text):
                yield f"slide {n} [{i}]  {_clip(text)}"
        for k, tbl in enumerate(deck.tables(root), 1):
            for r, tr in enumerate(tbl.findall(A + "tr"), 1):
                for c, text in enumerate(_cells(tr), 1):
                    if rx.search(text):
                        yield f"slide {n} T{k} r{r} c{c}  {_clip(text)}"
        _, sp = deck.notes(part)
        if sp is not None and rx.search(body_text(sp.find(PML + "txBody"))):
            yield f"slide {n} notes  {_clip(body_text(sp.find(PML + 'txBody')))}"


def build(md, out, template=None, slide_level=None):
    """Markdown -> .pptx with pandoc: `#`/`##` start slides, bullets, tables, images, `::: notes`."""
    if not shutil.which("pandoc"):
        raise OfficeError("pandoc not found on PATH")
    md = Path(md)
    if not md.is_file():
        raise OfficeError(f"{md}: no such file")
    cmd = ["pandoc", str(md), "-o", str(out), f"--resource-path={md.resolve().parent}"]
    if template:
        cmd.append(f"--reference-doc={template}")
    if slide_level:
        cmd.append(f"--slide-level={slide_level}")
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise OfficeError(f"pandoc failed: {r.stderr.strip()}")
    return f"built {out}: {len(Deck(out).sldids())} slides"
