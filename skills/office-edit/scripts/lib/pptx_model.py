"""PowerPoint model: slide order, slide/notes/layout parts and shape addressing."""
import posixpath

from .package import REL, OfficeError, Package
from .pptx_text import A, body_text

PML = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
PRES = "ppt/presentation.xml"
PRES_RELS = "ppt/_rels/presentation.xml.rels"
SECTIONS = "{http://schemas.microsoft.com/office/powerpoint/2010/main}sectionLst"
REL_BASE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"


def rels_name(part):
    d, _, f = part.rpartition("/")
    return f"{d}/_rels/{f}.rels"


def resolve(base_part, target):
    if target.startswith("/"):
        return target[1:]
    return posixpath.normpath(posixpath.join(posixpath.dirname(base_part), target))


class Deck:
    def __init__(self, path):
        self.pkg = Package(path)
        self.pres = self.pkg.root(PRES)
        self.sldlst = self.pres.find(PML + "sldIdLst")

    # -- slides -------------------------------------------------------------
    def sldids(self):
        return list(self.sldlst) if self.sldlst is not None else []

    def related(self, part, kind):
        """Target part of the first relationship of `part` whose type ends with `kind`."""
        rels = rels_name(part)
        if not self.pkg.has(rels):
            return None
        for r in self.pkg.root(rels):
            if r.get("Type", "").endswith("/" + kind):
                return resolve(part, r.get("Target"))
        return None

    def slide_part(self, n):
        ids = self.sldids()
        if not isinstance(n, int) or not 1 <= n <= len(ids):
            raise OfficeError(f"slide {n!r} out of range (deck has {len(ids)} slides)")
        rid = ids[n - 1].get(REL)
        for r in self.pkg.root(PRES_RELS):
            if r.get("Id") == rid:
                return resolve(PRES, r.get("Target"))
        raise OfficeError(f"slide {n}: dangling relationship {rid}")

    def slide(self, n):
        part = self.slide_part(n)
        return part, self.pkg.root(part)

    def layout_name(self, part):
        layout = self.related(part, "slideLayout")
        if not layout:
            return "-"
        cs = self.pkg.root(layout).find(PML + "cSld")
        return cs.get("name", "-") if cs is not None else "-"

    def notes(self, part):
        """(notes part, text shape holding the notes) or (None, None)."""
        notes = self.related(part, "notesSlide")
        if not notes:
            return None, None
        for sp in self.pkg.root(notes).iter(PML + "sp"):
            ph = sp.find(f"{PML}nvSpPr/{PML}nvPr/{PML}ph")
            if ph is not None and ph.get("type") == "body" and sp.find(PML + "txBody") is not None:
                return notes, sp
        return notes, None

    def has_sections(self):
        return self.pres.find(f".//{SECTIONS}") is not None

    # -- shapes -------------------------------------------------------------
    @staticmethod
    def shapes(root):
        """Shapes that carry text, in z-order; the number `outline` shows."""
        return [sp for sp in root.iter(PML + "sp") if sp.find(PML + "txBody") is not None]

    @staticmethod
    def shape_name(sp):
        c = sp.find(f"{PML}nvSpPr/{PML}cNvPr")
        return c.get("name", "") if c is not None else ""

    @staticmethod
    def tables(root):
        return list(root.iter(A + "tbl"))

    def shape(self, root, sel, nth=None):
        """`sel`: shape number, shape name, or a text fragment unique to one shape."""
        shapes = self.shapes(root)
        if isinstance(sel, int):
            if not 1 <= sel <= len(shapes):
                raise OfficeError(f"shape {sel} out of range (slide has {len(shapes)} text shapes)")
            return shapes[sel - 1]
        hits = [s for s in shapes if self.shape_name(s) == sel] or [
            s for s in shapes if sel in body_text(s.find(PML + "txBody"))]
        if not hits:
            raise OfficeError(f"no shape named or containing {sel!r}")
        if nth:
            if not 1 <= nth <= len(hits):
                raise OfficeError(f"{sel!r} matches {len(hits)} shapes, no nth={nth}")
            return hits[nth - 1]
        if len(hits) > 1:
            raise OfficeError(f"{sel!r} matches {len(hits)} shapes; give nth or a shape number")
        return hits[0]

    def table(self, root, n):
        tables = self.tables(root)
        if not isinstance(n, int) or not 1 <= n <= len(tables):
            raise OfficeError(f"slide has {len(tables)} tables, no table {n!r}")
        return tables[n - 1]

    def text_roots(self, scope="all"):
        """(part name, root) of every slide, plus its notes page when scope is 'all'."""
        for n in range(1, len(self.sldids()) + 1):
            part = self.slide_part(n)
            yield part, self.pkg.root(part)
            notes = self.related(part, "notesSlide") if scope == "all" else None
            if notes:
                yield notes, self.pkg.root(notes)
