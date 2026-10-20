"""Lint a docgen markdown file before building. Errors fail the exit code; warnings do not."""
import re
from pathlib import Path

from . import meta as M
from .prep import FENCE, HEADING, TABLE_SEP

DIAGRAMS = ("sequenceDiagram", "flowchart", "graph", "stateDiagram", "classDiagram", "erDiagram", "gantt", "pie",
            "journey", "mindmap", "timeline", "C4Context", "C4Container", "C4Component", "C4Dynamic", "C4Deployment",
            "gitGraph", "quadrantChart", "sankey", "block", "architecture")
PLACEHOLDER = re.compile(r"«.*?»|\bTODO\b|\bTBD\b|\bFIXME\b|lorem ipsum", re.I)
QID = re.compile(r"\bQ-[A-Z]\d{2,3}\b")
NUMBERED = re.compile(r"^(\d+(?:\.\d+)*)\.?\s")
COMMENT = re.compile(r"<!--.*?-->", re.S)


def _row_cols(line):
    s = line.strip().strip("|")
    return len(re.split(r"(?<!\\)\|", s))


def _scan(body):
    """Yield (lineno, kind, payload) for headings, mermaid blocks, tables and plain lines, skipping other fences."""
    lines, i = body.split("\n"), 0
    while i < len(lines):
        fm = FENCE.match(lines[i])
        if fm:
            j = i + 1
            while j < len(lines) and not lines[j].lstrip().startswith(fm.group(2)):
                j += 1
            if fm.group(3) == "mermaid":
                yield i + 1, "mermaid", "\n".join(lines[i + 1:j])
            i = j + 1
            continue
        if lines[i].lstrip().startswith("|") and i + 1 < len(lines) and TABLE_SEP.match(lines[i + 1].strip()):
            j = i
            while j < len(lines) and lines[j].lstrip().startswith("|"):
                j += 1
            yield i + 1, "table", lines[i:j]
            i = j
            continue
        hm = HEADING.match(lines[i])
        yield i + 1, ("heading" if hm else "line"), (hm.groups() if hm else lines[i])
        i += 1


def _numbering(headings):
    """Warn on duplicated or skipped section numbers among headings that carry a numeric prefix."""
    issues, last = [], {}
    for line, level, text in headings:
        m = NUMBERED.match(text)
        if not m:
            continue
        parts = [int(x) for x in m.group(1).split(".")]
        key = tuple(parts[:-1])
        prev = last.get(key)
        if prev is not None and parts[-1] != prev + 1:
            issues.append(f"line {line}: section '{m.group(1)}' follows {'.'.join(map(str, key + (prev,)))}")
        last[key] = parts[-1]
    return issues


def check(path):
    path = Path(path)
    text = path.read_text(encoding="utf-8")
    fm, body = M.split_front_matter(text)
    errors, warns = [], []
    for k in M.REQUIRED:
        if not fm.get(k):
            errors.append(f"front matter: missing '{k}'")
    dt = None
    if fm.get("doc_type"):
        try:
            dt = M.doctype_for(fm)
        except SystemExit as e:
            errors.append(str(e))
    headings, base = [], len(text.split("\n")) - len(body.split("\n"))
    for line, kind, payload in _scan(body):
        ln = line + base
        if kind == "heading":
            headings.append((ln, len(payload[0]), re.sub(r"[*`]", "", payload[1])))
        elif kind == "mermaid":
            if not payload.strip():
                errors.append(f"line {ln}: empty mermaid block")
            elif not payload.strip().startswith(DIAGRAMS):
                warns.append(f"line {ln}: mermaid block does not start with a known diagram type")
        elif kind == "table":
            counts = {_row_cols(r) for r in payload if not TABLE_SEP.match(r.strip())}
            if len(counts) > 1:
                errors.append(f"line {ln}: table rows have different column counts {sorted(counts)}")
        else:
            for img in re.findall(r"!\[[^\]]*\]\(([^)\s]+)", payload):
                if not img.startswith(("http", "data:", "@@")) and not (path.parent / img).is_file():
                    errors.append(f"line {ln}: image not found: {img}")
    blanked = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), body)
    for k, line in enumerate(blanked.split("\n"), 1):
        hit = PLACEHOLDER.search(line)
        if hit:
            errors.append(f"line {k + base}: unresolved placeholder: {hit.group(0)}")
    warns += _numbering(headings)
    if not any(h[1] == 1 for h in headings) and (dt and dt["name"].startswith("flow")):
        warns.append("no H1 heading; the page has no visible title")
    if dt and dt.get("cover") and re.match(r"\s*\*\*[A-Z0-9 ]{6,}\*\*", body.lstrip()):
        warns.append("body starts with a hand-typed cover; the generated cover will duplicate it")
    if dt and "docx" in dt["outputs"] and "docgen:toc" not in body:
        warns.append("no <!-- docgen:toc --> marker; the docx will have no table of contents")
    if fm.get("questions"):
        qfile = path.parent / fm["questions"]
        if qfile.is_file():
            known = set(QID.findall(qfile.read_text(encoding="utf-8")))
            for q in sorted(set(QID.findall(body)) - known):
                warns.append(f"{q} is referenced but not defined in {fm['questions']}")
        else:
            warns.append(f"questions file not found: {fm['questions']}")
    for w in warns:
        print(f"warn:  {w}")
    for e in errors:
        print(f"error: {e}")
    print(f"{len(errors)} error(s), {len(warns)} warning(s), {len(headings)} headings")
    return 1 if errors else 0
