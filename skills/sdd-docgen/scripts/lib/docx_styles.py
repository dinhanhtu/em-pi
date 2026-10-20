"""WordprocessingML style definitions that replace pandoc's reference.docx defaults."""
import re

TEXT_W = 9638  # A4 width 11906 minus 2 x 1134 margins, in twips


def _style(sid, name, based="Normal", ppr="", rpr="", nxt="", kind="paragraph", custom=False, extra=""):
    attrs = f'w:type="{kind}" w:styleId="{sid}"' + (' w:customStyle="1"' if custom else "")
    based_x = f'<w:basedOn w:val="{based}"/>' if based else ""
    nxt_x = f'<w:next w:val="{nxt}"/>' if nxt else ""
    ppr_x = f"<w:pPr>{ppr}</w:pPr>" if ppr else ""
    rpr_x = f"<w:rPr>{rpr}</w:rPr>" if rpr else ""
    return f'<w:style {attrs}><w:name w:val="{name}"/>{based_x}{nxt_x}<w:qFormat/>{ppr_x}{rpr_x}{extra}</w:style>'


def _heading(n, sz, color, brand_accent, before, after, h1_break=False):
    border = f'<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="{brand_accent}"/></w:pBdr>' if n == 1 else ""
    brk = "<w:pageBreakBefore/>" if (n == 1 and h1_break) else ""
    ppr = f'<w:keepNext/><w:keepLines/>{brk}{border}<w:spacing w:before="{before}" w:after="{after}"/><w:outlineLvl w:val="{n - 1}"/>'
    rpr = f'<w:b/><w:color w:val="{color}"/><w:sz w:val="{sz}"/><w:szCs w:val="{sz}"/>'
    return _style(f"Heading{n}", f"heading {n}", ppr=ppr, rpr=rpr, nxt="BodyText")


def _table_style(accent):
    line = "BFC8D2"
    borders = "".join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="{line}"/>'
                      for s in ("top", "left", "bottom", "right", "insideH", "insideV"))
    return (
        '<w:style w:type="table" w:default="1" w:styleId="Table"><w:name w:val="Table"/>'
        '<w:basedOn w:val="TableNormal"/><w:qFormat/>'
        f'<w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>'
        f'<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblBorders>{borders}</w:tblBorders>'
        '<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>'
        '<w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>'
        '<w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr>'
        f'<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="{accent}"/></w:tcPr></w:tblStylePr></w:style>'
    )


def build_styles(brand, h1_page_break):
    a = brand.get("accent", "0B5CAD")
    mono = brand.get("mono_font", "Consolas")
    grey = "52606D"
    toc_tabs = f'<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="{TEXT_W}"/></w:tabs>'
    styles = {
        "Normal": _style("Normal", "Normal", based=""),
        "BodyText": _style("BodyText", "Body Text", ppr='<w:spacing w:before="0" w:after="120"/>'),
        "FirstParagraph": _style("FirstParagraph", "First Paragraph", based="BodyText", nxt="BodyText"),
        "Compact": _style("Compact", "Compact", based="BodyText", ppr='<w:spacing w:before="40" w:after="40"/>', custom=True),
        "Heading1": _heading(1, 36, a, a, 240, 160, h1_page_break),
        "Heading2": _heading(2, 28, a, a, 280, 100),
        "Heading3": _heading(3, 24, "1F2933", a, 200, 80),
        "Heading4": _heading(4, 22, "1F2933", a, 160, 60),
        "Caption": _style("Caption", "Caption", ppr='<w:spacing w:before="60" w:after="160"/>',
                          rpr=f'<w:i/><w:color w:val="{grey}"/><w:sz w:val="18"/>'),
        "ImageCaption": _style("ImageCaption", "Image Caption", based="Caption", ppr='<w:jc w:val="center"/>', custom=True),
        "TableCaption": _style("TableCaption", "Table Caption", based="Caption", ppr="<w:keepNext/>", custom=True),
        "CaptionedFigure": _style("CaptionedFigure", "Captioned Figure", ppr="<w:keepNext/>", custom=True),
        "Figure": _style("Figure", "Figure", ppr='<w:jc w:val="center"/>', custom=True),
        "BlockText": _style("BlockText", "Block Text", based="BodyText",
                            ppr=f'<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="{a}"/></w:pBdr><w:ind w:left="240"/>',
                            rpr=f'<w:color w:val="{grey}"/>'),
        "SourceCode": _style("SourceCode", "Source Code", custom=True,
                             ppr='<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:spacing w:before="40" w:after="40"/>',
                             rpr=f'<w:rFonts w:ascii="{mono}" w:hAnsi="{mono}" w:cs="{mono}"/><w:sz w:val="17"/>'),
        "VerbatimChar": _style("VerbatimChar", "Verbatim Char", based="DefaultParagraphFont", kind="character", custom=True,
                               rpr=f'<w:rFonts w:ascii="{mono}" w:hAnsi="{mono}" w:cs="{mono}"/><w:sz w:val="19"/>'),
        "Hyperlink": _style("Hyperlink", "Hyperlink", based="DefaultParagraphFont", kind="character",
                            rpr=f'<w:color w:val="{a}"/><w:u w:val="single"/>'),
        "TOCHeading": _style("TOCHeading", "TOC Heading", ppr='<w:keepNext/><w:spacing w:before="240" w:after="160"/>',
                             rpr=f'<w:b/><w:color w:val="{a}"/><w:sz w:val="32"/>'),
        "TOC1": _style("TOC1", "toc 1", ppr=f'{toc_tabs}<w:spacing w:before="100" w:after="20"/>', rpr="<w:b/>"),
        "TOC2": _style("TOC2", "toc 2", ppr=f'{toc_tabs}<w:spacing w:before="0" w:after="20"/><w:ind w:left="280"/>'),
        "CoverLogo": _style("CoverLogo", "Cover Logo", custom=True, ppr='<w:spacing w:before="600" w:after="600"/><w:jc w:val="center"/>'),
        "CoverTitle": _style("CoverTitle", "Cover Title", custom=True, ppr='<w:spacing w:before="1600" w:after="160"/><w:jc w:val="center"/>',
                             rpr=f'<w:b/><w:color w:val="{a}"/><w:sz w:val="52"/><w:szCs w:val="52"/>'),
        "CoverSubtitle": _style("CoverSubtitle", "Cover Subtitle", custom=True, ppr='<w:spacing w:before="0" w:after="900"/><w:jc w:val="center"/>',
                                rpr=f'<w:i/><w:color w:val="{grey}"/><w:sz w:val="32"/>'),
        "CoverMeta": _style("CoverMeta", "Cover Meta", custom=True, ppr='<w:spacing w:before="0" w:after="40"/><w:jc w:val="center"/>',
                            rpr='<w:sz w:val="22"/>'),
        "Header": _style("Header", "header", ppr='<w:spacing w:after="0"/>', rpr=f'<w:color w:val="{grey}"/><w:sz w:val="17"/>'),
        "Footer": _style("Footer", "footer", ppr='<w:spacing w:after="0"/>', rpr=f'<w:color w:val="{grey}"/><w:sz w:val="17"/>'),
        "Table": _table_style(a),
    }
    return styles


def apply_styles(styles_xml, styles, brand):
    """Replace matching styles and docDefaults; append styles that the base file lacks."""
    font = brand.get("font", "Calibri")
    defaults = (
        "<w:docDefaults><w:rPrDefault><w:rPr>"
        f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:eastAsia="{font}" w:cs="{font}"/>'
        '<w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-GB" w:eastAsia="en-US" w:bidi="ar-SA"/>'
        '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/>'
        "</w:pPr></w:pPrDefault></w:docDefaults>"
    )
    xml = re.sub(r"<w:docDefaults>.*?</w:docDefaults>", lambda m: defaults, styles_xml, flags=re.S)
    extra = []
    for sid, definition in styles.items():
        pat = re.compile(r'<w:style [^>]*w:styleId="%s".*?</w:style>' % sid, re.S)
        if pat.search(xml):
            xml = pat.sub(lambda m: definition, xml, count=1)
        else:
            extra.append(definition)
    return xml.replace("</w:styles>", "".join(extra) + "</w:styles>")
