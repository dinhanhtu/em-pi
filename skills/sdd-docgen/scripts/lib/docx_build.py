"""markdown -> .docx via pandoc, with brand reference doc, rendered diagrams, cover and TOC."""
from pathlib import Path

from . import mermaid, pandoc
from .docx_post import postprocess
from .docx_ref import build_reference, esc, image_size
from .meta import truthy
from .prep import PAGEBREAK_XML, prepare

MAX_W_IN, MAX_H_IN, PX_PER_IN = 6.6, 8.2, 96 * 2  # PNGs are rendered at 2x


def cover_md(meta, brand, logo):
    def div(style, text):
        return f'::: {{custom-style="{style}"}}\n{text}\n:::\n'
    parts = []
    if logo:
        parts.append(div("CoverLogo", f"![]({logo}){{width={brand.get('logo_width_in', 1.7)}in}}"))
    parts.append(div("CoverTitle", meta["title"]))
    if meta.get("subtitle"):
        parts.append(div("CoverSubtitle", meta["subtitle"]))
    if brand.get("team"):
        parts.append(div("CoverMeta", f"**{brand['team']}**"))
    if brand.get("company"):
        parts.append(div("CoverMeta", brand["company"]))
    parts += [div("CoverMeta", line) for line in brand.get("address", [])]
    facts = [f"Version {meta['version']}", meta["date"]] + ([meta["status"]] if meta.get("status") else [])
    parts.append(div("CoverMeta", "\n\n&nbsp;\n\n" + "  |  ".join(facts)))
    return "\n".join(parts) + "\n" + PAGEBREAK_XML + "\n\n"


def toc_block(headings, depth):
    """Real Word TOC field; static entries are its cached result so non-updating viewers still show headings."""
    entries = [(lvl, txt) for lvl, txt in headings if lvl <= depth]
    if not entries:
        return ""
    paras = ['<w:p><w:pPr><w:pStyle w:val="TOCHeading"/></w:pPr><w:r><w:t>Table of Contents</w:t></w:r></w:p>']
    last = len(entries) - 1
    for i, (lvl, txt) in enumerate(entries):
        begin = ('<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
                 f'<w:r><w:instrText xml:space="preserve"> TOC \\o "1-{depth}" \\h \\z \\u </w:instrText></w:r>'
                 '<w:r><w:fldChar w:fldCharType="separate"/></w:r>') if i == 0 else ""
        end = '<w:r><w:fldChar w:fldCharType="end"/></w:r>' if i == last else ""
        paras.append(f'<w:p><w:pPr><w:pStyle w:val="TOC{min(lvl, 2)}"/></w:pPr>{begin}'
                     f'<w:r><w:t xml:space="preserve">{esc(txt)}</w:t></w:r>{end}</w:p>')
    return "```{=openxml}\n" + "\n".join(paras) + "\n```"


def _figure_width(png):
    size = image_size(png)
    if not size:
        return MAX_W_IN
    w, h = size[0] / PX_PER_IN, size[1] / PX_PER_IN
    scale = min(1.0, MAX_W_IN / w, MAX_H_IN / h)
    return round(w * scale, 2)


def build_docx(doc_path, meta, body, doctype, brand, logo, out_path, work_dir):
    work = Path(work_dir)
    work.mkdir(parents=True, exist_ok=True)
    p = prepare(body, "docx", table_captions=truthy(meta.get("table_captions"), doctype.get("table_captions", True)))
    md = p.md
    if p.figures:
        pngs = mermaid.render_all([(f["n"], f["source"]) for f in p.figures], work / "diagrams", "png")
        for f in p.figures:
            md = md.replace(f"@@FIG:{f['n']}@@", str(pngs[f["n"]])).replace(f"@@W:{f['n']}@@", f"{_figure_width(pngs[f['n']])}in")
    md = md.replace("@@TOC@@", toc_block(p.headings, doctype.get("toc_depth", 2)))
    if doctype.get("cover") and meta.get("cover", "true").lower() != "false":
        md = cover_md(meta, brand, logo) + md
    src = work / "doc.pandoc.md"
    src.write_text(md, encoding="utf-8")
    ref = build_reference(work / "reference.docx", meta, doctype, brand, logo)
    pandoc.run([str(src), "-f", pandoc.READER, "-t", "docx", "--reference-doc", str(ref), "--wrap=none", "--columns=40",
                "--resource-path", str(Path(doc_path).resolve().parent), "-o", str(out_path)])
    postprocess(out_path, meta, brand)
    return p
