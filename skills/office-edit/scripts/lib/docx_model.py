"""Word document model: how an op addresses a paragraph, table, row or cell."""
import re

from .docx_text import P, TBL, TC, TR, W, par_text
from .package import OfficeError, Package

MAIN = "word/document.xml"
EXTRA = re.compile(r"word/(header|footer|footnotes|endnotes)\d*\.xml$")


class Docx:
    def __init__(self, path):
        self.pkg = Package(path)
        self.root = self.pkg.root(MAIN)
        self.body = self.root.find(W + "body")

    # -- addressing -------------------------------------------------------
    def blocks(self):
        """Top-level paragraphs and tables in reading order; 1-based numbers in the outline."""
        return [c for c in self.body if c.tag in (P, TBL)]

    def block(self, n):
        blocks = self.blocks()
        if not isinstance(n, int) or not 1 <= n <= len(blocks):
            raise OfficeError(f"block {n!r} out of range (document has {len(blocks)} blocks)")
        return blocks[n - 1]

    def tables(self):
        return [c for c in self.body if c.tag == TBL]

    def table(self, n):
        tables = self.tables()
        if not isinstance(n, int) or not 1 <= n <= len(tables):
            raise OfficeError(f"table {n!r} out of range (document has {len(tables)} tables)")
        return tables[n - 1]

    def row(self, n, r):
        rows = self.table(n).findall(TR)
        if not isinstance(r, int) or not 1 <= r <= len(rows):
            raise OfficeError(f"table {n} has {len(rows)} rows, no row {r!r}")
        return rows[r - 1]

    def cell(self, n, r, c):
        cells = self.row(n, r).findall(TC)
        if not isinstance(c, int) or not 1 <= c <= len(cells):
            raise OfficeError(f"table {n} row {r} has {len(cells)} cells, no column {c!r}")
        return cells[c - 1]

    def anchor(self, op, key):
        """`key` holds a block number or a text fragment that must identify exactly one paragraph
        (`nth` picks among several)."""
        sel = op[key]
        if isinstance(sel, int):
            return self.block(sel)
        hits = [p for p in self.root.iter(P) if sel in par_text(p)]
        if not hits:
            raise OfficeError(f"no paragraph contains {sel!r}")
        nth = op.get("nth")
        if nth:
            if not 1 <= nth <= len(hits):
                raise OfficeError(f"{sel!r} matches {len(hits)} paragraphs, no nth={nth}")
            return hits[nth - 1]
        if len(hits) > 1:
            raise OfficeError(f"{sel!r} matches {len(hits)} paragraphs; give nth or a block number")
        return hits[0]

    def parent_of(self, node):
        for parent in self.root.iter():
            if any(c is node for c in parent):
                return parent
        raise OfficeError("element has no parent")

    def style_id(self, value):
        styles = self.pkg.root("word/styles.xml")
        for s in styles.iter(W + "style"):
            name = s.find(W + "name")
            if value == s.get(W + "styleId") or (name is not None and name.get(W + "val", "").lower() == value.lower()):
                return s.get(W + "styleId")
        known = ", ".join(sorted({s.get(W + "styleId") for s in styles.iter(W + "style") if s.get(W + "type") == "paragraph"}))
        raise OfficeError(f"unknown paragraph style {value!r}; paragraph styles: {known}")

    # -- text roots -------------------------------------------------------
    def text_roots(self, scope="all"):
        yield MAIN, self.root
        if scope == "all":
            for name in sorted(self.pkg.raw):
                if EXTRA.match(name) and self.pkg.has(name):
                    yield name, self.pkg.root(name)
