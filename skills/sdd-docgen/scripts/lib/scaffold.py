"""`docgen.py init`: copy a doc-type template into a project and fill the front matter."""
import re
import shutil
from datetime import date
from pathlib import Path

from . import meta as M


def scaffold(a):
    types = M.load_doctypes()
    if a.doc_type not in types:
        raise SystemExit(f"unknown doc_type '{a.doc_type}'; choose one of: {', '.join(types)}")
    cfg = types[a.doc_type]
    dest_dir = Path(a.dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    brand_file = dest_dir / "brand.json"
    if not brand_file.is_file() and not (dest_dir.parent / "brand.json").is_file():
        shutil.copy(M.TEMPLATES / "brand.json", brand_file)
    brand = M.find_brand(dest_dir / "x.md", {})
    vals = {
        "title": a.title,
        "subtitle": a.subtitle or cfg["label"],
        "version": a.version,
        "date": date.today().strftime("%d-%b-%Y"),
        "author": a.author or brand.get("company", ""),
    }
    text = (M.TEMPLATES / cfg["template"]).read_text(encoding="utf-8")
    text = re.sub(r"\{\{(title|subtitle|version|date|author)\}\}", lambda m: vals[m.group(1)], text)
    safe = re.sub(r'[\\/:*?"<>|]', "", f"{a.title} {vals['subtitle']} v{a.version}").strip()
    out = dest_dir / f"{safe}.md"
    if out.exists():
        raise SystemExit(f"{out} already exists; not overwriting")
    out.write_text(text, encoding="utf-8")
    return out
