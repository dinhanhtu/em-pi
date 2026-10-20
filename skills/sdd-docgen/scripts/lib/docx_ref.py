"""Build the pandoc reference.docx: brand styles, A4 page, header with logo, footer with page numbers."""
import re
import struct
import zipfile
from pathlib import Path

from . import meta as M
from . import pandoc
from .docx_styles import TEXT_W, apply_styles, build_styles

NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"')
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
EMU_IN = 914400


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def image_size(path):
    """(width_px, height_px) for PNG or JPEG; None when unreadable."""
    data = Path(path).read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return None


def _logo_run(rid, w_in, size):
    px_w, px_h = size
    cx, cy = int(w_in * EMU_IN), int(w_in * EMU_IN * px_h / px_w)
    return (
        f'<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
        '<wp:docPr id="1" name="Logo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
        '<pic:nvPicPr><pic:cNvPr id="1" name="logo"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>'
        "</wp:inline></w:drawing></w:r>"
    )


def _run(text, color="52606D", sz=17):
    return f'<w:r><w:rPr><w:color w:val="{color}"/><w:sz w:val="{sz}"/></w:rPr><w:t xml:space="preserve">{esc(text)}</w:t></w:r>'


def _field(instr):
    return (f'<w:r><w:rPr><w:color w:val="52606D"/><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>'
            f'<w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:instrText xml:space="preserve"> {instr} </w:instrText></w:r>'
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r>'
            '<w:r><w:fldChar w:fldCharType="end"/></w:r>')


def header_xml(text, accent, logo_rid=None, logo_size=None):
    logo = _logo_run(logo_rid, 0.38 * logo_size[0] / logo_size[1], logo_size) if logo_rid else ""
    ppr = (f'<w:pPr><w:pStyle w:val="Header"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="{accent}"/></w:pBdr>'
           f'<w:tabs><w:tab w:val="right" w:pos="{TEXT_W}"/></w:tabs><w:spacing w:after="0"/></w:pPr>')
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr {NS}><w:p>{ppr}{logo}<w:r><w:tab/></w:r>{_run(text)}</w:p></w:hdr>'


def footer_xml(text, accent):
    """text uses a literal '{PAGE}' marker which becomes the page field; ' of NUMPAGES' follows."""
    left = re.sub(r"[\s|\-]*(Page)?\s*$", "", text.partition("{PAGE}")[0])
    ppr = (f'<w:pPr><w:pStyle w:val="Footer"/><w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="{accent}"/></w:pBdr>'
           f'<w:tabs><w:tab w:val="right" w:pos="{TEXT_W}"/></w:tabs><w:spacing w:after="0"/></w:pPr>')
    body = f'{_run(left)}<w:r><w:tab/></w:r>{_run("Page ")}{_field("PAGE")}{_run(" of ")}{_field("NUMPAGES")}'
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr {NS}><w:p>{ppr}{body}</w:p></w:ftr>'


def empty_part(tag):
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:{tag} {NS}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:{tag}>'


def build_reference(out_path, meta, doctype, brand, logo):
    base = pandoc.run(["--print-default-data-file", "reference.docx"], binary=True)
    tmp = Path(out_path).with_suffix(".base.docx")
    tmp.write_bytes(base)
    with zipfile.ZipFile(tmp) as z:
        parts = {n: z.read(n) for n in z.namelist()}
    tmp.unlink()
    accent = brand.get("accent", "0B5CAD")
    styles = build_styles(brand, doctype.get("h1_page_break", False))
    parts["word/styles.xml"] = apply_styles(parts["word/styles.xml"].decode("utf-8"), styles, brand).encode("utf-8")

    size = None
    rels, ctypes = [], []
    if logo:
        size = image_size(logo)
        if size:
            ext = Path(logo).suffix.lower().lstrip(".").replace("jpg", "jpeg")
            parts[f"word/media/docgen_logo.{ext}"] = Path(logo).read_bytes()
            parts["word/_rels/header1.xml.rels"] = (
                f'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                f'<Relationship Id="rIdLogo" Type="{REL}/image" Target="media/docgen_logo.{ext}"/></Relationships>').encode()
            ctypes.append(f'<Default Extension="{ext}" ContentType="image/{ext}"/>')
    header_text = M.fill(doctype.get("header", "{title}"), meta, brand)
    footer_text = M.fill(doctype.get("footer", "{title}  |  Page {page}"), meta, brand, page="{PAGE}")
    parts["word/header1.xml"] = header_xml(header_text, accent, "rIdLogo" if size else None, size).encode()
    parts["word/footer1.xml"] = footer_xml(footer_text, accent).encode()
    parts["word/header2.xml"] = empty_part("hdr").encode()
    parts["word/footer2.xml"] = empty_part("ftr").encode()
    for n, kind in ((1, "header"), (2, "header"), (1, "footer"), (2, "footer")):
        part = f"{kind}{n}.xml"
        rels.append(f'<Relationship Id="rIdDg{kind}{n}" Type="{REL}/{kind}" Target="{part}"/>')
        ctypes.append(f'<Override PartName="/word/{part}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.{kind}+xml"/>')
    parts["word/_rels/document.xml.rels"] = parts["word/_rels/document.xml.rels"].decode().replace(
        "</Relationships>", "".join(rels) + "</Relationships>").encode()
    parts["[Content_Types].xml"] = parts["[Content_Types].xml"].decode().replace(
        "</Types>", "".join(ctypes) + "</Types>").encode()

    first = '<w:headerReference w:type="first" r:id="rIdDgheader2"/><w:footerReference w:type="first" r:id="rIdDgfooter2"/>'
    sect = ('<w:sectPr><w:headerReference w:type="default" r:id="rIdDgheader1"/>'
            '<w:footerReference w:type="default" r:id="rIdDgfooter1"/>' + (first if doctype.get("cover") else "") +
            '<w:footnotePr><w:numRestart w:val="eachSect"/></w:footnotePr>'
            '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1247" w:left="1134" '
            'w:header="567" w:footer="567" w:gutter="0"/>' + ("<w:titlePg/>" if doctype.get("cover") else "") + "</w:sectPr>")
    doc = parts["word/document.xml"].decode("utf-8")
    parts["word/document.xml"] = re.sub(r"<w:sectPr>.*?</w:sectPr>", lambda m: sect, doc, flags=re.S).encode("utf-8")
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in parts.items():
            z.writestr(name, data)
    return Path(out_path)
