"""Run: python3 -m unittest discover -s .claude/skills/office-edit/scripts/tests"""
import json
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import docx_ops, pdf_ops, pptx_ops, xlsx_ops  # noqa: E402
from lib.docx_model import Docx  # noqa: E402
from lib.pptx_model import Deck  # noqa: E402
from lib.package import OfficeError  # noqa: E402
from lib.runner import run_ops  # noqa: E402
from lib.xlsx_model import Workbook  # noqa: E402

WNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
ROOT = (f'<w:document xmlns:w="{WNS}" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" '
        'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14">')
DOC = (
    '\ufeff<?xml version="1.0" encoding="utf-8" standalone="yes"?>' + ROOT + "<w:body>"
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Release v0.1 notes</w:t></w:r></w:p>'
    # "v0.1" is split over three runs; the middle one is bold
    '<w:p><w:r><w:t xml:space="preserve">Version </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>0.</w:t></w:r>'
    '<w:r><w:t>1 is current</w:t></w:r></w:p>'
    '<w:p><w:r><w:t>Same twice, same twice</w:t></w:r></w:p>'
    '<w:tbl><w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc><w:p><w:r><w:t>Env</w:t></w:r></w:p></w:tc>'
    '<w:tc><w:p><w:r><w:t>URL</w:t></w:r></w:p></w:tc></w:tr>'
    '<w:tr><w:tc><w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Sandbox</w:t></w:r></w:p></w:tc>'
    '<w:tc><w:p><w:r><w:t>http://a</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
    '<w:sectPr/></w:body></w:document>'
)
STYLES = (f'<w:styles xmlns:w="{WNS}"><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>'
          '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>')
HEADER = f'<w:hdr xmlns:w="{WNS}"><w:p><w:r><w:t>Guide v0.1</w:t></w:r></w:p></w:hdr>'


def make_zip(path, parts):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in parts.items():
            z.writestr(name, data)
    return path


class TmpCase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def read(self, path, name):
        with zipfile.ZipFile(path) as z:
            return z.read(name).decode("utf-8")


class DocxTests(TmpCase):
    def setUp(self):
        super().setUp()
        self.path = make_zip(self.dir / "a.docx", {
            "[Content_Types].xml": "<Types/>", "word/document.xml": DOC.encode("utf-8"),
            "word/styles.xml": STYLES, "word/header1.xml": HEADER, "customXml/item1.xml": "<x/>"})

    def apply(self, ops):
        d = Docx(self.path)
        run_ops(d, ops, docx_ops.OPS)
        d.pkg.save()

    def test_replace_across_runs_keeps_first_run_formatting_and_all_scopes(self):
        self.apply([{"op": "replace", "find": "v0.1", "replace": "v0.2"}])
        body = self.read(self.path, "word/document.xml")
        self.assertIn("Release v0.2 notes", body)
        self.assertNotIn("0.1", body)
        self.assertIn("Guide v0.2", self.read(self.path, "word/header1.xml"))
        # "0.1 is current" spanned a bold run and a plain one: replacement sits in the run that held the match start
        self.assertIn("<w:b />", body)
        self.assertIn(">Version </w:t>", body)

    def test_rewrite_keeps_bom_declaration_root_tag_and_untouched_parts(self):
        before = self.read(self.path, "customXml/item1.xml")
        self.apply([{"op": "replace", "find": "Same", "replace": "Both", "count": 1}])
        raw = zipfile.ZipFile(self.path).read("word/document.xml")
        self.assertTrue(raw.startswith("\ufeff".encode() + b'<?xml version="1.0" encoding="utf-8" standalone="yes"?>' + ROOT.encode()))
        self.assertEqual(self.read(self.path, "customXml/item1.xml"), before)
        self.assertEqual(raw.decode().count("Both"), 1)  # count=1 stops after the first hit

    def test_failed_batch_writes_nothing(self):
        original = self.path.read_bytes()
        with self.assertRaisesRegex(OfficeError, r"op 2 \(set_cell\).*out of range"):
            self.apply([{"op": "replace", "find": "Release", "replace": "Build"},
                        {"op": "set_cell", "table": 5, "row": 1, "col": 1, "text": "x"}])
        self.assertEqual(self.path.read_bytes(), original)

    def test_unmatched_replace_is_an_error_unless_optional(self):
        with self.assertRaisesRegex(OfficeError, "not found"):
            self.apply([{"op": "replace", "find": "nope", "replace": "x"}])
        self.apply([{"op": "replace", "find": "nope", "replace": "x", "optional": True}])

    def test_add_row_clones_formatting_and_does_not_copy_header_flag(self):
        self.apply([{"op": "add_row", "table": 1, "cells": ["Prod", "http://b"]}])
        body = self.read(self.path, "word/document.xml")
        self.assertEqual(body.count("<w:tblHeader"), 1)
        self.assertEqual(body.count("<w:i />"), 2)  # italic first-column run cloned from the last row
        self.assertIn("Prod", body)

    def test_set_cell_and_too_many_values(self):
        self.apply([{"op": "set_cell", "table": 1, "row": 2, "col": 2, "text": "https://x"}])
        self.assertIn("https://x", self.read(self.path, "word/document.xml"))
        with self.assertRaisesRegex(OfficeError, "3 values for a row of 2"):
            self.apply([{"op": "add_row", "table": 1, "cells": ["a", "b", "c"]}])

    def test_insert_para_style_by_name_and_ambiguous_anchor(self):
        self.apply([{"op": "insert_para", "after": "Release", "text": "New section", "style": "Heading 2"}])
        d = Docx(self.path)
        self.assertEqual(list(docx_ops.outline(d))[1], "[2] Heading2  New section")
        with self.assertRaisesRegex(OfficeError, "matches 2 paragraphs"):
            self.apply([{"op": "delete_block", "at": "0.1"}])  # in the title and the version line
        with self.assertRaisesRegex(OfficeError, "unknown paragraph style"):
            self.apply([{"op": "insert_para", "after": 1, "text": "x", "style": "Nope"}])

    def test_unstyled_insert_after_heading_is_body_text(self):
        self.apply([{"op": "insert_para", "before": 2, "text": "Body"}])
        self.assertEqual(list(docx_ops.outline(Docx(self.path)))[1], "[2] -  Body")

    def test_newline_in_set_text_becomes_line_break(self):
        self.apply([{"op": "set_text", "at": 3, "text": "a\nb"}])
        self.assertEqual(self.read(self.path, "word/document.xml").count("<w:br />"), 1)


XNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
SHEET = (f'<worksheet xmlns="{XNS}"><dimension ref="A1:B2"/><sheetData>'
         '<row r="1" spans="1:2"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" s="3"><v>1</v></c></row>'
         '<row r="2"><c r="A2" s="2"><v>5</v></c><c r="B2"><f t="shared" ref="B2:B3" si="0">A2*2</f><v>10</v></c></row>'
         '</sheetData></worksheet>')
WORKBOOK = (f'<workbook xmlns="{XNS}" xmlns:r="{RNS}"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets>'
            '<definedNames/></workbook>')
RELS = ('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/>'
        '<Relationship Id="rId9" Type="x/calcChain" Target="calcChain.xml"/></Relationships>')
CTYPES = ('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Override PartName="/xl/calcChain.xml" ContentType="x"/><Override PartName="/xl/workbook.xml" ContentType="y"/></Types>')


class XlsxTests(TmpCase):
    def setUp(self):
        super().setUp()
        self.path = make_zip(self.dir / "a.xlsx", {
            "[Content_Types].xml": CTYPES, "xl/workbook.xml": WORKBOOK, "xl/_rels/workbook.xml.rels": RELS,
            "xl/worksheets/sheet1.xml": SHEET, "xl/calcChain.xml": "<calcChain/>", "xl/media/logo.png": "PNG"})

    def apply(self, ops):
        wb = Workbook(self.path)
        run_ops(wb, ops, xlsx_ops.OPS)
        wb.finish()
        wb.pkg.save()

    def dump(self):
        return dict(line.split("\t", 1) for line in xlsx_ops.dump(Workbook(self.path)))

    def test_set_keeps_style_types_values_and_sorts_new_cells_into_place(self):
        self.apply([{"op": "set", "cells": {"B1": 7, "C1": "text", "A3": "=A2+1", "A2": "007"}}])
        sheet = self.read(self.path, "xl/worksheets/sheet1.xml")
        self.assertIn('<c r="B1" s="3"><v>7</v></c>', sheet)                  # style survived
        self.assertLess(sheet.index('r="B1"'), sheet.index('r="C1"'))          # column order kept
        self.assertLess(sheet.index('r="A2"'), sheet.index('r="A3"'))          # row order kept
        self.assertNotIn("spans", sheet)
        self.assertIn('ref="A1:C3"', sheet)
        values = self.dump()
        self.assertEqual(values["A2"], '"007"')                                # string stays text
        self.assertEqual(values["B1"], "7")

    def test_edit_forces_recalc_and_drops_calc_chain_everywhere(self):
        self.apply([{"op": "set", "cells": {"A1": "x"}}])
        with zipfile.ZipFile(self.path) as z:
            self.assertNotIn("xl/calcChain.xml", z.namelist())
            self.assertEqual(z.read("xl/media/logo.png"), b"PNG")
        self.assertIn('fullCalcOnLoad="1"', self.read(self.path, "xl/workbook.xml"))
        self.assertNotIn("calcChain", self.read(self.path, "xl/_rels/workbook.xml.rels"))
        self.assertNotIn("calcChain", self.read(self.path, "[Content_Types].xml"))

    def test_shared_formula_anchor_is_refused_and_file_untouched(self):
        original = self.path.read_bytes()
        with self.assertRaisesRegex(OfficeError, "shared/array formula"):
            self.apply([{"op": "set", "cells": {"A1": "x", "B2": 1}}])
        self.assertEqual(self.path.read_bytes(), original)

    def test_append_row_copies_styles_from_last_row(self):
        self.apply([{"op": "append_row", "values": ["n", 9]}])
        sheet = self.read(self.path, "xl/worksheets/sheet1.xml")
        self.assertIn('<row r="3"><c r="A3" s="2"', sheet)

    def test_ambiguous_or_unknown_sheet_and_bad_reference(self):
        with self.assertRaisesRegex(OfficeError, "no sheet 'Nope'"):
            self.apply([{"op": "set", "sheet": "Nope", "cells": {"A1": 1}}])
        with self.assertRaisesRegex(OfficeError, "bad cell reference"):
            self.apply([{"op": "set", "cells": {"1A": 1}}])

    def test_replace_skips_formula_cells_and_clear_keeps_style(self):
        self.apply([{"op": "replace", "find": "Name", "replace": "Title"}, {"op": "clear", "ranges": ["B1"]}])
        values = self.dump()
        self.assertEqual(values["A1"], '"Title"')
        self.assertNotIn("B1", values)
        self.assertIn('<c r="B1" s="3" />', self.read(self.path, "xl/worksheets/sheet1.xml"))


MD = "\n".join([
    "---",
    "title: Demo deck",
    "author: Vinova",
    "---",
    "",
    "# Overview",
    "",
    "- Point one",
    "- Point two",
    "",
    "::: notes",
    "Speaker note here.",
    ":::",
    "",
    "# Closing",
    "",
    "Thanks for **all** the fish",
    "",
])


@unittest.skipUnless(shutil.which("pandoc"), "pandoc needed to build the fixture deck")
class PptxTests(TmpCase):
    def setUp(self):
        super().setUp()
        md = self.dir / "d.md"
        md.write_text(MD, encoding="utf-8")
        self.path = self.dir / "d.pptx"
        subprocess.run(["pandoc", str(md), "-o", str(self.path)], check=True)

    def apply(self, ops, path=None):
        d = Deck(path or self.path)
        run_ops(d, ops, pptx_ops.OPS)
        d.pkg.save()

    def outline(self):
        return list(pptx_ops.outline(Deck(self.path)))

    def assert_consistent(self):
        """Every relationship target and content-type override must exist, slide ids be unique."""
        with zipfile.ZipFile(self.path) as z:
            names = set(z.namelist())
            for n in [n for n in names if n.endswith(".rels")]:
                base = posixpath.dirname(posixpath.dirname(n))
                for r in ET.fromstring(z.read(n)):
                    if r.get("TargetMode") != "External":
                        t = r.get("Target")
                        self.assertIn(t.lstrip("/") if t.startswith("/") else posixpath.normpath(posixpath.join(base, t)), names, n)
            ct = ET.fromstring(z.read("[Content_Types].xml"))
            for o in ct:
                if o.get("PartName"):
                    self.assertIn(o.get("PartName").lstrip("/"), names)
            ids = re.findall(r'<p:sldId id="(\d+)"', z.read("ppt/presentation.xml").decode())
            self.assertEqual(len(ids), len(set(ids)))

    def test_replace_covers_notes_and_split_runs_but_slides_scope_skips_notes(self):
        self.apply([{"op": "replace", "find": "fish", "replace": "chips"}, {"op": "replace", "find": "Speaker", "replace": "Presenter"}])
        text = "\n".join(self.outline())
        self.assertIn("Thanks for all the chips", text)
        self.assertIn("notes: Presenter note here.", text)
        with self.assertRaisesRegex(OfficeError, "not found"):
            self.apply([{"op": "replace", "find": "Presenter", "replace": "x", "scope": "slides"}])

    def test_set_text_clones_paragraphs_per_line_and_writes_no_xml_space(self):
        self.apply([{"op": "set_text", "slide": 3, "shape": "Thanks", "text": "A\nB\nC"}])
        self.assertIn("Content Placeholder 2: A / B / C", "\n".join(self.outline()))
        self.assertNotIn("xml:space", self.read(self.path, "ppt/slides/slide3.xml"))

    def test_failed_batch_writes_nothing(self):
        before = self.path.read_bytes()
        with self.assertRaisesRegex(OfficeError, r"op 2 \(set_text\).*no shape named or containing"):
            self.apply([{"op": "replace", "find": "Overview", "replace": "Intro"}, {"op": "set_text", "slide": 1, "shape": "zzz", "text": "x"}])
        self.assertEqual(self.path.read_bytes(), before)

    def test_duplicate_move_delete_keep_the_package_consistent(self):
        self.apply([{"op": "duplicate_slide", "slide": 2}, {"op": "set_text", "slide": 3, "shape": 1, "text": "Copy"},
                    {"op": "move_slide", "slide": 3, "to": 1}])
        self.assert_consistent()
        titles = [line.split(": ", 1)[1] for line in self.outline() if "Title 1:" in line]
        self.assertEqual(titles, ["Copy", "Demo deck", "Overview", "Closing"])
        self.apply([{"op": "delete_slide", "slide": 3}])  # the one with speaker notes
        self.assert_consistent()
        with zipfile.ZipFile(self.path) as z:
            self.assertFalse([n for n in z.namelist() if "notesSlide" in n])
        self.assertEqual(sum(l.startswith("slide") for l in self.outline()), 3)

    def test_duplicate_does_not_copy_notes_page(self):
        self.apply([{"op": "duplicate_slide", "slide": 2}])
        self.assertEqual("\n".join(self.outline()).count("notes:"), 1)

    def test_sections_block_reordering_but_not_deletion(self):
        with zipfile.ZipFile(self.path) as src:
            parts = {n: src.read(n) for n in src.namelist()}
        pres = parts["ppt/presentation.xml"].decode()
        parts["ppt/presentation.xml"] = pres.replace(
            "</p:presentation>", '<p:extLst><p:ext uri="x"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"/>'
            "</p:ext></p:extLst></p:presentation>").encode()
        sectioned = make_zip(self.dir / "s.pptx", parts)
        with self.assertRaisesRegex(OfficeError, "has sections"):
            self.apply([{"op": "move_slide", "slide": 1, "to": 2}], sectioned)
        self.apply([{"op": "delete_slide", "slide": 1}], sectioned)
        self.assertEqual(len(Deck(sectioned).sldids()), 2)

    def test_zip_directory_entries_are_carried_through(self):
        with zipfile.ZipFile(self.path) as src:
            parts = {n: src.read(n) for n in src.namelist()}
        parts["ppt/slides/_rels/"] = b""  # PowerPoint-authored decks often contain bare directory entries
        withdir = make_zip(self.dir / "dir.pptx", parts)
        self.apply([{"op": "delete_slide", "slide": 3}], withdir)
        with zipfile.ZipFile(withdir) as z:
            self.assertIn("ppt/slides/_rels/", z.namelist())
        self.assertEqual(len(Deck(withdir).sldids()), 2)

    def test_set_notes_needs_an_existing_notes_page(self):
        with self.assertRaisesRegex(OfficeError, "no speaker-notes page"):
            self.apply([{"op": "set_notes", "slide": 1, "text": "x"}])


class PdfTests(unittest.TestCase):
    def test_page_spec_bounds_and_order(self):
        self.assertEqual(pdf_ops.pages_spec("1-3,7", 10), [1, 2, 3, 7])
        for bad in ("0", "3-2", "11", "a"):
            with self.assertRaises(OfficeError):
                pdf_ops.pages_spec(bad, 10)


class OpsInputTests(unittest.TestCase):
    def test_unknown_op_lists_known_ones(self):
        with self.assertRaisesRegex(OfficeError, "unknown op 'frob'; known: replace"):
            run_ops(None, [{"op": "frob"}], docx_ops.OPS)

    def test_missing_field_is_named(self):
        with self.assertRaisesRegex(OfficeError, r"op 1 \(replace\): missing field 'find'"):
            run_ops(None, [json.loads('{"op":"replace"}')], docx_ops.OPS)


if __name__ == "__main__":
    unittest.main()
