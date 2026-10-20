"""markdown -> self-contained .html: sidebar index, pre-rendered SVG diagrams with zoom, review checklists."""
import base64
import html
import json
import re
import sys
from pathlib import Path

from . import mermaid, pandoc
from .meta import TEMPLATES, truthy
from .prep import plain, prepare, slug

HEADING = re.compile(r"<h([1-6]) id=\"([^\"]+)\"[^>]*>(.*?)</h\1>", re.S)


def _tpl(name):
    return (TEMPLATES / "html" / name).read_text(encoding="utf-8")


def _fill(template, **vals):
    return re.sub(r"\{\{(\w+)\}\}", lambda m: vals.get(m.group(1), m.group(0)), template)


def nav_entries(fragment, depth):
    heads = [(int(m.group(1)), m.group(2), html.unescape(re.sub(r"<[^>]+>", "", m.group(3))).strip())
             for m in HEADING.finditer(fragment)]
    lone_h1 = sum(1 for h in heads if h[0] == 1) == 1
    return [h for h in heads if h[0] <= depth and not (lone_h1 and h[0] == 1)]


def _nav_html(entries):
    return "".join(f'<a class="{"l2" if lvl > 1 else ""}" href="#{i}">{html.escape(txt)}</a>' for lvl, i, txt in entries)


def _toc_html(entries):
    items = "".join(f'<li class="{"l2" if lvl > 1 else ""}"><a href="#{i}">{html.escape(t)}</a></li>' for lvl, i, t in entries)
    return f'<nav class="toc"><h2>Table of Contents</h2><ul>{items}</ul></nav>'


def _svg(path):
    svg = re.sub(r"^<\?xml[^>]*\?>\s*", "", Path(path).read_text(encoding="utf-8"))
    return svg.strip()


def _figure(f, svg):
    inner = svg if svg else f'<pre class="mermaid">{html.escape(f["source"])}</pre>'
    btn = '<button class="zoom" type="button">⤢ Full size</button>' if svg else ""
    cap = html.escape(f"Figure {f['n']}. {f['caption']}")
    return f'<figure class="diagram" id="fig-{f["n"]}">{btn}{inner}<figcaption>{cap}</figcaption></figure>'


def _review(section, items):
    boxes = "".join(
        f'<label><input type="checkbox" data-k="{slug(section)}:{slug(it)}"><span>{html.escape(it)}</span></label>' for it in items)
    return f'<div class="review"><strong>Review</strong>{boxes}</div>'


def _head(meta, brand, logo, dt):
    banner = ""
    if dt.get("draft"):
        banner = f'<div class="draft-banner"><strong>DRAFT</strong> {html.escape(meta.get("status", "For internal review"))}</div>'
    if not dt.get("cover") or meta.get("cover", "true").lower() == "false":
        return banner
    img = ""
    if logo:
        mime = "image/jpeg" if Path(logo).suffix.lower() in (".jpg", ".jpeg") else "image/png"
        img = f'<img alt="logo" src="data:{mime};base64,{base64.b64encode(Path(logo).read_bytes()).decode()}">'
    facts = " · ".join(x for x in (f"Version {meta['version']}", meta["date"], meta.get("status"), meta.get("author")) if x)
    sub = f'<p class="sub">{html.escape(meta["subtitle"])}</p>' if meta.get("subtitle") else ""
    return (f'<header class="doc-head">{img}<div><h1>{html.escape(meta["title"])}</h1>{sub}'
            f'<p class="meta">{html.escape(facts)}</p></div></header>{banner}')


def build_html(doc_path, meta, body, dt, brand, logo, out_path, work_dir, render=True):
    work = Path(work_dir)
    work.mkdir(parents=True, exist_ok=True)
    p = prepare(body, "html", review=dt.get("review", False),
                table_captions=truthy(meta.get("table_captions"), dt.get("table_captions", True)))
    svgs = {}
    if p.figures and render:
        ok, why = mermaid.available()
        if ok:
            files = mermaid.render_all([(f["n"], f["source"]) for f in p.figures], work / "diagrams", "svg")
            svgs = {n: _svg(path) for n, path in files.items()}
        else:
            print(f"warn: {why}; diagrams stay live (need network + CDN to display)", file=sys.stderr)
    src = work / "doc.pandoc.md"
    src.write_text(p.md, encoding="utf-8")
    fragment = pandoc.run([str(src), "-f", pandoc.READER, "-t", "html5", "--no-highlight", "--wrap=none", "--columns=40",
                           "--resource-path", str(Path(doc_path).resolve().parent)])
    for f in p.figures:
        fragment = fragment.replace(f"<!--@@FIG:{f['n']}@@-->", _figure(f, svgs.get(f["n"])))
    for key, r in p.reviews.items():
        fragment = fragment.replace(f"<!--@@REV:{key}@@-->", _review(r["section"], r["items"]))
    entries = nav_entries(fragment, dt.get("nav_depth", 2))
    fragment = fragment.replace("<!--@@TOC@@-->", _toc_html(entries))
    live = ""
    if p.figures and not svgs:
        cfg = (TEMPLATES / "mermaid-config.json").read_text(encoding="utf-8")
        live = '<script type="module">\n' + _fill(_tpl("mermaid-live.js"), mermaid_config=json.dumps(json.loads(cfg))) + "</script>"
    title = meta["title"] + (f" - {meta['subtitle']}" if meta.get("subtitle") else "")
    page = _fill(_tpl("page.html"), title=html.escape(title), css=_tpl("page.css"), accent=brand.get("accent", "0B5CAD"),
                 nav=_nav_html(entries), head=_head(meta, brand, logo, dt), body=fragment, live_mermaid=live,
                 js=_fill(_tpl("page.js"), storage_key="docgen-" + slug(plain(meta["title"])) + "-review"))
    Path(out_path).write_text(page, encoding="utf-8")
