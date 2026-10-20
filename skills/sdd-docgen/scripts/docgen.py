#!/usr/bin/env python3
"""docgen: build branded .docx / .html deliverables from markdown.

  docgen.py init   <doc_type> <dir> --title T [--version 1.0]   scaffold from a template
  docgen.py ingest <source>... --out DIR                        convert csv/docx/pdf/xlsx/... to markdown
  docgen.py check  <doc.md>                                     lint before building
  docgen.py build  <doc.md> [--formats docx,html] [--out DIR]   render
"""
import argparse
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import meta as M  # noqa: E402


def load(doc):
    text = Path(doc).read_text(encoding="utf-8")
    fm, body = M.split_front_matter(text)
    missing = [k for k in M.REQUIRED if not fm.get(k)]
    if missing:
        raise SystemExit(f"{doc}: front matter missing {', '.join(missing)}")
    return fm, body, M.doctype_for(fm)


def cmd_build(a):
    for tool in ("pandoc",):
        if not shutil.which(tool):
            raise SystemExit(f"{tool} not found on PATH")
    doc = Path(a.doc)
    fm, body, dt = load(doc)
    brand = M.find_brand(doc, fm, a.brand)
    logo = M.resolve_logo(brand, fm, doc)
    if (fm.get("logo") or brand.get("logo")) and not logo:
        print("warn: logo file not found, building without logo", file=sys.stderr)
    out_dir = Path(a.out or doc.parent)
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = fm.get("output_name") or doc.stem
    work = out_dir / ".docgen-work"
    formats = [f.strip() for f in (a.formats or ",".join(dt["outputs"])).split(",") if f.strip()]
    for fmt in formats:
        target = out_dir / f"{stem}.{fmt}"
        if fmt == "docx":
            from lib.docx_build import build_docx
            build_docx(doc, fm, body, dt, brand, logo, target, work)
        elif fmt == "html":
            from lib.html_build import build_html
            build_html(doc, fm, body, dt, brand, logo, target, work, render=not a.no_render)
        else:
            raise SystemExit(f"unknown format {fmt}")
        print(f"wrote {target} ({target.stat().st_size // 1024} KB)")
    if not a.keep:
        shutil.rmtree(work, ignore_errors=True)


def cmd_init(a):
    from lib.scaffold import scaffold
    print(f"created {scaffold(a)}")


def cmd_ingest(a):
    from lib.ingest import ingest
    ingest(a.sources, Path(a.out))


def cmd_check(a):
    from lib.check import check
    sys.exit(check(Path(a.doc)))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("doc")
    b.add_argument("--formats")
    b.add_argument("--out")
    b.add_argument("--brand")
    b.add_argument("--no-render", action="store_true", help="html: keep mermaid as live blocks instead of pre-rendered SVG")
    b.add_argument("--keep", action="store_true", help="keep .docgen-work (reference.docx, diagram cache)")
    b.set_defaults(fn=cmd_build)
    i = sub.add_parser("init")
    i.add_argument("doc_type")
    i.add_argument("dir")
    i.add_argument("--title", required=True)
    i.add_argument("--subtitle")
    i.add_argument("--version", default="1.0")
    i.add_argument("--author")
    i.set_defaults(fn=cmd_init)
    g = sub.add_parser("ingest")
    g.add_argument("sources", nargs="+")
    g.add_argument("--out", required=True)
    g.set_defaults(fn=cmd_ingest)
    c = sub.add_parser("check")
    c.add_argument("doc")
    c.set_defaults(fn=cmd_check)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
