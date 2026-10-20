"""Excel workbook model: sheet lookup, cell addressing and value read/write on the raw sheet XML.

Edits touch only the cells named, so charts, images, styles, validation and macros survive.
"""
import re
from xml.etree import ElementTree as ET

from .package import CT, PKG_REL, REL, OfficeError, Package

M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REF = re.compile(r"^([A-Za-z]{1,3})(\d+)$")
WORKBOOK = "xl/workbook.xml"
WB_RELS = "xl/_rels/workbook.xml.rels"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"


def col_num(letters):
    n = 0
    for ch in letters.upper():
        n = n * 26 + ord(ch) - 64
    return n


def col_name(n):
    s = ""
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def split_ref(ref):
    m = REF.match(ref)
    if not m:
        raise OfficeError(f"bad cell reference {ref!r} (expected like B12)")
    return col_num(m.group(1)), int(m.group(2))


def parse_range(rng):
    a, _, b = rng.partition(":")
    (c1, r1), (c2, r2) = split_ref(a), split_ref(b or a)
    return min(c1, c2), min(r1, r2), max(c1, c2), max(r1, r2)


class Workbook:
    def __init__(self, path):
        self.pkg = Package(path)
        rels = {r.get("Id"): r.get("Target") for r in self.pkg.root(WB_RELS)}
        self.sheets = {}
        for s in self.pkg.root(WORKBOOK).iter(M + "sheet"):
            target = rels[s.get(REL)]
            self.sheets[s.get("name")] = target.lstrip("/") if target.startswith("/") else "xl/" + target
        self.shared = self._shared_strings()
        self.edited = False

    def _shared_strings(self):
        if not self.pkg.has("xl/sharedStrings.xml"):
            return []
        out = []
        for si in self.pkg.root("xl/sharedStrings.xml").findall(M + "si"):
            texts = [t.text or "" for t in si.findall(M + "t")]
            texts += [t.text or "" for r in si.findall(M + "r") for t in r.findall(M + "t")]  # skip phonetic runs
            out.append("".join(texts))
        return out

    def sheet(self, name=None):
        """(part name, root) for `name`; `name` may be omitted when there is one sheet."""
        if name is None:
            if len(self.sheets) != 1:
                raise OfficeError(f"workbook has sheets {list(self.sheets)}; say which with 'sheet'")
            name = next(iter(self.sheets))
        if name not in self.sheets:
            raise OfficeError(f"no sheet {name!r}; sheets: {list(self.sheets)}")
        part = self.sheets[name]
        return part, self.pkg.root(part)

    def value(self, c):
        t, v = c.get("t"), c.find(M + "v")
        if t == "inlineStr":
            return "".join(x.text or "" for x in c.iter(M + "t"))
        if v is None or v.text is None:
            return None
        if t == "s":
            return self.shared[int(v.text)]
        if t == "b":
            return v.text == "1"
        if t in ("str", "e", "d"):
            return v.text
        return float(v.text) if re.search(r"[.eE]", v.text) else int(v.text)

    def finish(self):
        """Excel must recompute and rebuild its calc chain once cells changed outside it."""
        if not self.edited:
            return
        wb = self.pkg.root(WORKBOOK)
        calc = wb.find(M + "calcPr")
        if calc is None:
            calc = ET.Element(M + "calcPr")
            anchors = [i for i, c in enumerate(wb) if c.tag in {M + n for n in ("sheets", "functionGroups", "externalReferences", "definedNames")}]
            wb.insert(anchors[-1] + 1 if anchors else len(wb), calc)
        calc.set("fullCalcOnLoad", "1")
        self.pkg.touch(WORKBOOK)
        if self.pkg.has("xl/calcChain.xml"):
            self.pkg.remove("xl/calcChain.xml")
            for root, tag, attr, ends in (
                (self.pkg.root("[Content_Types].xml"), CT + "Override", "PartName", "/xl/calcChain.xml"),
                (self.pkg.root(WB_RELS), PKG_REL + "Relationship", "Target", "calcChain.xml"),
            ):
                for e in [e for e in root.findall(tag) if e.get(attr, "").endswith(ends)]:
                    root.remove(e)
            self.pkg.touch("[Content_Types].xml")
            self.pkg.touch(WB_RELS)
