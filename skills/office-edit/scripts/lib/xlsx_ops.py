"""xlsx ops (JSON `{"op": ...}` objects) and the read-only views."""
import json
import re
from xml.etree import ElementTree as ET

from .package import OfficeError
from .xlsx_model import M, XML_SPACE, col_name, col_num, parse_range, split_ref


def _row(sd, r, create=False):
    rows = sd.findall(M + "row")
    for i, row in enumerate(rows):
        if int(row.get("r")) == r:
            return row
        if int(row.get("r")) > r:
            break
    else:
        i = len(rows)
    if not create:
        return None
    new = ET.Element(M + "row")
    new.set("r", str(r))
    sd.insert(list(sd).index(rows[i]) if i < len(rows) else len(sd), new)
    return new


def _cell(sd, ref, create=False):
    c, r = split_ref(ref)
    row = _row(sd, r, create)
    if row is None:
        return None
    cells = row.findall(M + "c")
    for i, cell in enumerate(cells):
        have = split_ref(cell.get("r"))[0]
        if have == c:
            return cell
        if have > c:
            break
    else:
        i = len(cells)
    if not create:
        return None
    row.attrib.pop("spans", None)  # optional layout hint; stale once a cell is added
    new = ET.Element(M + "c")
    new.set("r", f"{col_name(c)}{r}")
    row.insert(list(row).index(cells[i]) if i < len(cells) else len(row), new)
    return new


def _write(cell, value):
    f = cell.find(M + "f")
    if f is not None and (f.get("t") == "array" or (f.get("t") == "shared" and f.get("ref"))):
        raise OfficeError(f"{cell.get('r')} anchors a shared/array formula; editing it would break the cells it feeds")
    for child in list(cell):
        cell.remove(child)
    cell.attrib.pop("t", None)
    if value is None:
        return
    if isinstance(value, bool):
        cell.set("t", "b")
        ET.SubElement(cell, M + "v").text = "1" if value else "0"
    elif isinstance(value, (int, float)):
        ET.SubElement(cell, M + "v").text = repr(value)
    elif isinstance(value, str) and value.startswith("="):
        ET.SubElement(cell, M + "f").text = value[1:]
    elif isinstance(value, str):
        cell.set("t", "inlineStr")
        t = ET.SubElement(ET.SubElement(cell, M + "is"), M + "t")
        t.text = value
        t.set(XML_SPACE, "preserve")
    else:
        raise OfficeError(f"unsupported value {value!r}: use string, number, boolean or null")


def _grow_dimension(root, ref):
    dim = root.find(M + "dimension")
    if dim is None:
        return
    c1, r1, c2, r2 = parse_range(dim.get("ref"))
    c, r = split_ref(ref)
    dim.set("ref", f"{col_name(min(c1, c))}{min(r1, r)}:{col_name(max(c2, c))}{max(r2, r)}")


def op_set(wb, op):
    part, root = wb.sheet(op.get("sheet"))
    sd = root.find(M + "sheetData")
    for ref, value in op["cells"].items():
        _write(_cell(sd, ref, create=True), value)
        _grow_dimension(root, ref)
    wb.pkg.touch(part)
    wb.edited = True
    return f"set {len(op['cells'])} cell(s) on {op.get('sheet') or part}"


def op_clear(wb, op):
    part, root = wb.sheet(op.get("sheet"))
    sd = root.find(M + "sheetData")
    n = 0
    for rng in op["ranges"]:
        c1, r1, c2, r2 = parse_range(rng)
        for row in sd.findall(M + "row"):
            if r1 <= int(row.get("r")) <= r2:
                for cell in row.findall(M + "c"):
                    if c1 <= split_ref(cell.get("r"))[0] <= c2:
                        _write(cell, None)
                        n += 1
    wb.pkg.touch(part)
    wb.edited = True
    return f"clear {n} cell(s)"


def op_append_row(wb, op):
    """New row under the last one; cell styles are copied from it so number/date formats carry over."""
    part, root = wb.sheet(op.get("sheet"))
    sd = root.find(M + "sheetData")
    rows = sd.findall(M + "row")
    last = int(rows[-1].get("r")) if rows else 0
    like = _row(sd, op.get("like_row", last))
    new = last + 1
    start = col_num(op.get("start", "A"))
    for i, value in enumerate(op["values"]):
        cell = _cell(sd, f"{col_name(start + i)}{new}", create=True)
        src = _cell(sd, f"{col_name(start + i)}{like.get('r')}") if like is not None else None
        if src is not None and src.get("s"):
            cell.set("s", src.get("s"))
        _write(cell, value)
        _grow_dimension(root, cell.get("r"))
    wb.pkg.touch(part)
    wb.edited = True
    return f"append_row -> row {new}"


def op_replace(wb, op):
    regex = op.get("regex", False)
    pattern = re.compile(op["find"] if regex else re.escape(op["find"]))
    rep = (lambda m: m.expand(op["replace"])) if regex else (lambda m: op["replace"])
    total = 0
    for name in [op["sheet"]] if "sheet" in op else list(wb.sheets):
        part, root = wb.sheet(name)
        for cell in root.iter(M + "c"):
            value = wb.value(cell)
            if isinstance(value, str) and cell.find(M + "f") is None and pattern.search(value):
                _write(cell, pattern.sub(rep, value))
                wb.pkg.touch(part)
                total += 1
    if not total and not op.get("optional"):
        raise OfficeError(f"{op['find']!r} not found in any text cell")
    wb.edited = wb.edited or total > 0
    return f"replace {op['find']!r} -> {op['replace']!r}: {total} cell(s) (rich-text formatting inside a replaced cell is flattened)"


OPS = {f.__name__[3:]: f for f in (op_set, op_clear, op_append_row, op_replace)}


def sheets(wb):
    for name in wb.sheets:
        _, root = wb.sheet(name)
        dim = root.find(M + "dimension")
        yield f"{name}\t{dim.get('ref') if dim is not None else '-'}"


def dump(wb, sheet=None, rng=None, limit=500):
    """One line per non-empty cell: ref, value (JSON, so text and numbers stay distinguishable), formula."""
    _, root = wb.sheet(sheet)
    box = parse_range(rng) if rng else None
    shown = 0
    for cell in root.iter(M + "c"):
        c, r = split_ref(cell.get("r"))
        if box and not (box[0] <= c <= box[2] and box[1] <= r <= box[3]):
            continue
        value, f = wb.value(cell), cell.find(M + "f")
        if value is None and f is None:
            continue
        if shown >= limit:
            yield f"... stopped at {limit} cells; narrow with --range or raise --limit"
            return
        shown += 1
        formula = f"\t={f.text}" if f is not None and f.text else ("\t(shared formula)" if f is not None else "")
        yield f"{cell.get('r')}\t{json.dumps(value, ensure_ascii=False)}{formula}"
