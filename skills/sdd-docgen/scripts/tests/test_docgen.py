"""Run: python3 -m unittest discover -s .claude/skills/sdd-docgen/scripts/tests"""
import json
import shutil
import struct
import sys
import tempfile
import unittest
import zlib
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import check, ingest, meta  # noqa: E402
from lib.prep import _balanced, prepare  # noqa: E402

HAVE_PANDOC = shutil.which("pandoc") is not None


def tiny_png(path, w=60, h=20):
    raw = b"".join(b"\x00" + b"\x0b\x5c\xad" * w for _ in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


class PrepTests(unittest.TestCase):
    def test_figure_caption_priority_and_numbering(self):
        body = ("## Sec\n\n**Bold label**\n\n```mermaid\nflowchart LR\nA-->B\n```\n\n"
                "```mermaid caption=\"Attr wins\"\nflowchart LR\nA-->B\n```\nFigure 9. Trailing ignored\n\n"
                "```mermaid\nflowchart LR\nA-->B\n```\n\nFigure 7. Trailing title\n")
        p = prepare(body, "docx")
        self.assertEqual([f["caption"] for f in p.figures], ["Bold label", "Attr wins", "Trailing title"])
        self.assertNotIn("Trailing title\n", p.md.replace("Figure 3. Trailing title", ""))
        self.assertIn("@@FIG:3@@", p.md)

    def test_tables_numbered_except_key_value_blocks(self):
        body = "## A\n\n| | |\n|---|---|\n| k | v |\n\n## B\n\nTable: Explicit\n\n| h1 | h2 |\n|---|---|\n| 1 | 2 |\n"
        p = prepare(body, "docx")
        self.assertEqual([t["caption"] for t in p.tables], ["Explicit"])
        self.assertIn("Table: Table 1. Explicit", p.md)

    def test_table_captions_off_keeps_only_explicit_labels(self):
        body = "## A\n\n| h |\n|---|\n| 1 |\n\nTable: Kept\n\n| h |\n|---|\n| 2 |\n"
        self.assertEqual([t["caption"] for t in prepare(body, "docx", table_captions=False).tables], ["Kept"])
        self.assertEqual(prepare("## A\n\n| h |\n|---|\n| 1 |\n", "docx", table_captions=False).tables, [])

    def test_markers_comments_and_review(self):
        body = "<!-- note -->\n<!-- docgen:toc -->\n\n## S\n\n☐ one  ☐ two\n"
        self.assertIn("@@TOC@@", prepare(body, "docx").md)
        self.assertNotIn("note", prepare(body, "docx").md)
        h = prepare(body, "html", review=True)
        self.assertEqual(h.reviews["R1"], {"section": "S", "items": ["one", "two"]})
        self.assertIn("☐", prepare(body, "docx").md)

    def test_balanced_widths_track_content(self):
        rows = ["| No. | Description |", "|---|---|", "| 1 | " + "word " * 12 + "|"]
        sep = _balanced(rows)[1].strip("|").split("|")
        self.assertLess(len(sep[0]), len(sep[1]))

    def test_front_matter(self):
        fm, body = meta.split_front_matter('---\ntitle: "A: B"\nversion: 1.0\n---\n\nBody\n')
        self.assertEqual(fm, {"title": "A: B", "version": "1.0"})
        self.assertEqual(body.strip(), "Body")


class CheckAndIngestTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_check_reports_defects_and_passes_clean_doc(self):
        bad = self.tmp / "bad.md"
        bad.write_text("---\ndoc_type: sad\ntitle: T\nversion: 1\ndate: d\n---\n\n# 1. A\n\nTODO «x»\n\n# 3. B\n\n"
                       "| a | b |\n|---|---|\n| 1 |\n\n![i](nope.png)\n\n```mermaid\n\n```\n")
        self.assertEqual(check.check(bad), 1)
        good = self.tmp / "good.md"
        good.write_text("---\ndoc_type: sad\ntitle: T\nversion: 1\ndate: d\n---\n\n<!-- docgen:toc -->\n\n# 1. A\n\nText\n")
        self.assertEqual(check.check(good), 0)

    def test_csv_quotation_becomes_indented_tree_and_flags_duplicates(self):
        csv_file = self.tmp / "q.csv"
        csv_file.write_text(',QUOTATION,,,\n,,Date:,1 Jan,\n,NO.,SERVICE DESCRIPTION,QUANTITY,UOM\n'
                            ',1,PHASE A,,\n,1.1,Task,1,LOT\n,1.1.1,"Sub\nextra",1,LOT\n,1.1.1,Dup,1,LOT\n')
        md = ingest.csv_to_md(csv_file)
        self.assertIn("- **1** PHASE A", md)
        self.assertIn("    - **1.1.1** Sub (1 LOT)", md)
        self.assertIn("Duplicate numbering", md)
        self.assertIn("- Date: 1 Jan", md)


@unittest.skipUnless(HAVE_PANDOC, "pandoc not installed")
class BuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        tiny_png(self.tmp / "logo.png")
        (self.tmp / "brand.json").write_text(json.dumps({"company": "Acme", "logo": "logo.png", "accent": "112233"}))
        self.doc = self.tmp / "d.md"
        self.doc.write_text('---\ndoc_type: sad\ntitle: Demo\nsubtitle: SAD\nversion: "2.0"\ndate: 1 Jan\n---\n\n'
                            "<!-- docgen:toc -->\n\n# 1. One\n\n## 1.1 Two\n\n| A | B |\n|---|---|\n| x | y |\n")

    def run_build(self, fmt):
        from lib.docx_build import build_docx
        from lib.html_build import build_html
        fm, body = meta.split_front_matter(self.doc.read_text())
        dt, brand = meta.doctype_for(fm), meta.find_brand(self.doc, fm)
        logo = meta.resolve_logo(brand, fm, self.doc)
        out = self.tmp / f"d.{fmt}"
        (build_docx if fmt == "docx" else build_html)(self.doc, fm, body, dt, brand, logo, out, self.tmp / "w")
        return out

    def test_docx_has_logo_header_footer_toc_and_full_width_table(self):
        z = zipfile.ZipFile(self.run_build("docx"))
        names = z.namelist()
        self.assertIn("word/media/docgen_logo.png", names)
        footer = z.read("word/footer1.xml").decode()
        self.assertIn("Demo - SAD v2.0 - Acme", footer)
        self.assertIn("NUMPAGES", footer)
        doc = z.read("word/document.xml").decode()
        self.assertIn('TOC \\o "1-2"', doc)
        self.assertIn('<w:tblW w:type="pct" w:w="5000"/>', doc)
        self.assertIn("<w:titlePg", doc)
        self.assertIn("Demo", z.read("docProps/core.xml").decode())

    def test_html_sidebar_head_logo_and_accent(self):
        page = self.run_build("html").read_text()
        aside = page[page.index("<aside>"):page.index("</aside>")]
        self.assertIn("1.1 Two</a>", aside)  # lone H1 is the title, so only H2 is indexed
        self.assertNotIn("1. One</a>", aside)
        self.assertIn("doc-head", page)
        self.assertIn("data:image/png;base64", page)
        self.assertIn("--accent:#112233", page)


if __name__ == "__main__":
    unittest.main()
