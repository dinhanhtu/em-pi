"""Markdown pre-pass: number figures/tables, expand docgen markers, collect headings.

Output is plain pandoc markdown plus @@TOKENS@@ that the docx/html builders resolve after
diagrams are rendered. Authoring guidance in HTML comments is stripped here.
"""
import re
from dataclasses import dataclass, field

FENCE = re.compile(r"^(\s*)(`{3,}|~{3,})\s*([\w-]*)\s*(.*)$")
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
TABLE_SEP = re.compile(r"^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$")
COMMENT = re.compile(r"<!--(?!\s*docgen:).*?-->", re.S)
MARKER = re.compile(r"^\s*<!--\s*docgen:(\w+)\s*-->\s*$")
BOLD_ONLY = re.compile(r"^\*\*([^*].*?)\*\*\s*:?\s*$")
FIGURE_LINE = re.compile(r"^\*{0,2}Figure\s+\d+[.:]\s*(.+?)\*{0,2}$", re.I)
TABLE_LABEL = re.compile(r"^Table:\s*(.+)$")
ATTR_CAPTION = re.compile(r'caption="([^"]*)"')
PAGEBREAK_XML = '```{=openxml}\n<w:p><w:r><w:br w:type="page"/></w:r></w:p>\n```'


@dataclass
class Prepared:
    md: str = ""
    figures: list = field(default_factory=list)
    tables: list = field(default_factory=list)
    headings: list = field(default_factory=list)
    reviews: dict = field(default_factory=dict)


def plain(text):
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)
    return re.sub(r"[*_`]", "", text).strip()


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def _index_table(rows, label, mode):
    if not rows:
        return ""
    title = f"List of {label}s"
    head = f'::: {{custom-style="TOC Heading"}}\n{title}\n:::\n\n' if mode == "docx" else f"### {title}\n\n"
    esc = lambda s: s.replace("|", "/")  # noqa: E731
    if all(r["caption"] == r["section"] for r in rows):
        lines = [f"| No. | {label} |", "|---|---|"] + [f"| {r['n']} | {esc(r['caption'])} |" for r in rows]
    else:
        lines = [f"| No. | {label} | Section |", "|---|---|---|"]
        lines += [f"| {r['n']} | {esc(r['caption'])} | {esc(r['section'])} |" for r in rows]
    return head + "\n".join(_balanced(lines)) + "\n"


def _pop_label(out, pattern):
    """Drop and return the last non-blank output line when it matches pattern."""
    i = len(out) - 1
    while i >= 0 and not out[i].strip():
        i -= 1
    if i >= 0:
        m = pattern.match(out[i].strip())
        if m:
            del out[i:]
            return m.group(1).strip()
    return None


def _mermaid(p, out, lines, i, j, attrs, section, mode):
    """Emit one figure; return the line index to resume at. A trailing 'Figure N. title' line is consumed as caption."""
    n = len(p.figures) + 1
    nxt = j + 1
    while nxt < len(lines) and not lines[nxt].strip():
        nxt += 1
    trailing = FIGURE_LINE.match(lines[nxt].strip()) if nxt < len(lines) else None
    am = ATTR_CAPTION.search(attrs)
    cap = (am.group(1) if am else None) or (trailing.group(1) if trailing else None) \
        or _pop_label(out, BOLD_ONLY) or section or f"Diagram {n}"
    p.figures.append({"n": n, "caption": plain(cap), "section": section, "source": "\n".join(lines[i + 1:j])})
    if mode == "docx":
        out += ["", f"![Figure {n}. {plain(cap)}](@@FIG:{n}@@){{width=@@W:{n}@@}}", ""]
    else:
        out += ["", f"<!--@@FIG:{n}@@-->", ""]
    return nxt + 1 if trailing else j + 1


def _cells(line):
    s = line.strip()
    s = s[1:] if s.startswith("|") else s
    s = s[:-1] if s.endswith("|") and not s.endswith("\\|") else s
    return [c.strip() for c in re.split(r"(?<!\\)\|", s)]


def _balanced(rows):
    """Rewrite the separator row so dash counts track content length; pandoc turns them into column widths."""
    seps = _cells(rows[1])
    body = [_cells(r) for r in rows if r is not rows[1]]
    widths = []
    for k in range(len(seps)):
        cells_k = [c[k] for c in body if k < len(c)]
        longest = max((len(c) for c in cells_k), default=0)
        longest_word = max((len(w) for c in cells_k for w in c.split()), default=0)
        widths.append(max(min(longest_word, 30) + 4, 8, min(longest, 60)))
    cells = []
    for s, w in zip(seps, widths):
        cells.append((":" if s.startswith(":") else "") + "-" * w + (":" if s.endswith(":") else ""))
    return [rows[0], "|" + "|".join(cells) + "|"] + rows[2:]


def _table(p, out, lines, i, section, auto_caption=True):
    """Emit one pipe table starting at i; return the index after it."""
    j = i
    while j < len(lines) and lines[j].lstrip().startswith("|"):
        j += 1
    header = [c.strip() for c in lines[i].strip().strip("|").split("|")]
    if not any(header):  # blank-header tables are key/value blocks, not numbered tables
        out += _balanced(lines[i:j])
        return j
    label = _pop_label(out, TABLE_LABEL)
    if not label and not auto_caption:
        out += _balanced(lines[i:j])
        return j
    n = len(p.tables) + 1
    cap = plain(label or section or f"Table {n}")
    p.tables.append({"n": n, "caption": cap, "section": section})
    out += _balanced(lines[i:j]) + ["", f"Table: Table {n}. {cap}", ""]
    return j


def _marker(kind, mode):
    if kind == "pagebreak":
        return PAGEBREAK_XML if mode == "docx" else '<div class="pb"></div>'
    if kind == "toc":
        return "@@TOC@@" if mode == "docx" else "<!--@@TOC@@-->"
    if kind in ("figures", "tables"):
        return f"@@IDX:{kind}@@"
    return None


def prepare(body, mode, review=False, table_captions=True):
    """mode is 'docx' or 'html'."""
    p, out = Prepared(), []
    lines = COMMENT.sub("", body).split("\n")
    section, i = "", 0
    while i < len(lines):
        line = lines[i]
        fm = FENCE.match(line)
        if fm:
            j = i + 1
            while j < len(lines) and not lines[j].lstrip().startswith(fm.group(2)):
                j += 1
            if fm.group(3) == "mermaid":
                i = _mermaid(p, out, lines, i, j, fm.group(4), section, mode)
            else:
                out += lines[i:j + 1]
                i = j + 1
            continue
        hm = HEADING.match(line)
        if hm:
            section = plain(hm.group(2))
            p.headings.append((len(hm.group(1)), section))
        mk = MARKER.match(line)
        if mk and _marker(mk.group(1), mode):
            out.append(_marker(mk.group(1), mode))
        elif review and mode == "html" and line.startswith("☐"):
            key = f"R{len(p.reviews) + 1}"
            p.reviews[key] = {"section": section, "items": [s.strip() for s in line.split("☐") if s.strip()]}
            out.append(f"<!--@@REV:{key}@@-->")
        elif line.lstrip().startswith("|") and i + 1 < len(lines) and TABLE_SEP.match(lines[i + 1].strip()):
            i = _table(p, out, lines, i, section, table_captions)
            continue
        else:
            out.append(line)
        i += 1
    text = "\n".join(out)
    for kind, rows, label in (("figures", p.figures, "Figure"), ("tables", p.tables, "Table")):
        text = text.replace(f"@@IDX:{kind}@@", _index_table(rows, label, mode))
    p.md = re.sub(r"\n{3,}", "\n\n", text)
    return p
