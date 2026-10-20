#!/usr/bin/env python3
"""office: read and edit .docx / .xlsx / .pptx in place, build .pptx from markdown, and split/merge/read .pdf, without ad-hoc scripts.

  office.py docx  outline|show|find|replace|apply FILE ...
  office.py xlsx  sheets|dump|set|replace|apply   FILE ...
  office.py pptx  build|outline|show|find|replace|apply ...
  office.py pdf   info|text|split|extract|merge|render ...

Edits go through JSON ops (`apply FILE OPS|-`); see SKILL.md for the op list. Every command that
writes accepts --out (write elsewhere) and --dry-run (validate only). Python stdlib only.
"""
import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import docx_ops, pdf_ops, pptx_ops, xlsx_ops  # noqa: E402
from lib.docx_model import Docx  # noqa: E402
from lib.pptx_model import Deck  # noqa: E402
from lib.package import OfficeError  # noqa: E402
from lib.runner import commit, load_ops, run_ops  # noqa: E402
from lib.xlsx_model import Workbook  # noqa: E402


def emit(lines):
    for line in lines:
        print(line)


def edit(model, ops, table, a):
    emit(f"  {r}" for r in run_ops(model, ops, table))
    if hasattr(model, "finish"):
        model.finish()
    commit(model, a.out, a.dry_run)


def docx_cmd(a):
    d = Docx(a.file)
    if a.cmd == "outline":
        emit(docx_ops.outline(d))
    elif a.cmd == "show":
        emit(docx_ops.show_table(d, a.table) if a.table else docx_ops.show_block(d, a.block))
    elif a.cmd == "find":
        emit(docx_ops.find(d, a.pattern, a.regex))
    elif a.cmd == "replace":
        op = {"op": "replace", "find": a.find, "replace": a.repl, "regex": a.regex, "scope": a.scope}
        edit(d, [dict(op, count=a.count) if a.count else op], docx_ops.OPS, a)
    else:
        edit(d, load_ops(a.ops), docx_ops.OPS, a)


def xlsx_cmd(a):
    wb = Workbook(a.file)
    if a.cmd == "sheets":
        emit(xlsx_ops.sheets(wb))
    elif a.cmd == "dump":
        emit(xlsx_ops.dump(wb, a.sheet, a.range, a.limit))
    elif a.cmd == "set":
        try:
            value = json.loads(a.value)  # 42 -> number, '"007"' -> text, =SUM(A1:A3) -> formula
        except json.JSONDecodeError:
            value = a.value
        edit(wb, [{"op": "set", "sheet": a.sheet, "cells": {a.cell: value}}], xlsx_ops.OPS, a)
    elif a.cmd == "replace":
        op = {"op": "replace", "find": a.find, "replace": a.repl, "regex": a.regex}
        edit(wb, [dict(op, sheet=a.sheet) if a.sheet else op], xlsx_ops.OPS, a)
    else:
        edit(wb, load_ops(a.ops), xlsx_ops.OPS, a)


def pptx_cmd(a):
    if a.cmd == "build":
        print(pptx_ops.build(a.md, a.out, a.template, a.slide_level))
        return
    deck = Deck(a.file)
    if a.cmd == "outline":
        emit(pptx_ops.outline(deck))
    elif a.cmd == "show":
        emit(pptx_ops.show(deck, a.slide, a.table))
    elif a.cmd == "find":
        emit(pptx_ops.find(deck, a.pattern, a.regex))
    elif a.cmd == "replace":
        op = {"op": "replace", "find": a.find, "replace": a.repl, "regex": a.regex, "scope": a.scope}
        edit(deck, [dict(op, count=a.count) if a.count else op], pptx_ops.OPS, a)
    else:
        edit(deck, load_ops(a.ops), pptx_ops.OPS, a)


def pdf_cmd(a):
    if a.cmd == "info":
        print(pdf_ops.info(a.file))
    elif a.cmd == "text":
        print(pdf_ops.text(a.file, a.pages, not a.raw), end="")
    elif a.cmd == "split":
        emit(map(str, pdf_ops.split(a.file, a.out)))
    elif a.cmd == "extract":
        print(pdf_ops.extract(a.file, a.pages, a.out))
    elif a.cmd == "merge":
        print(pdf_ops.merge(a.out, a.inputs))
    else:
        emit(map(str, pdf_ops.render(a.file, a.pages, a.out, a.dpi)))


def writer(p):
    p.add_argument("--out", help="write here instead of overwriting FILE")
    p.add_argument("--dry-run", action="store_true", help="validate and report, write nothing")


def build():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    kinds = ap.add_subparsers(dest="kind", required=True)

    def kind(name, fn):
        k = kinds.add_parser(name)
        k.set_defaults(fn=fn)
        return k.add_subparsers(dest="cmd", required=True)

    def cmd(sub, name, *args, write=False):
        p = sub.add_parser(name)
        for spec, kw in args:
            p.add_argument(*spec if isinstance(spec, tuple) else (spec,), **kw)
        if write:
            writer(p)
        return p

    f = ("file", {})
    flag = {"action": "store_true"}
    dx = kind("docx", docx_cmd)
    cmd(dx, "outline", f)
    p = cmd(dx, "show", f, (("--block",), {"type": int}), (("--table",), {"type": int}))
    cmd(dx, "find", f, ("pattern", {}), (("--regex",), flag))
    cmd(dx, "replace", f, ("find", {}), ("repl", {}), (("--regex",), flag), (("--count",), {"type": int}),
        (("--scope",), {"choices": ["all", "body"], "default": "all"}), write=True)
    cmd(dx, "apply", f, ("ops", {"help": "JSON file or - for stdin"}), write=True)

    xs = kind("xlsx", xlsx_cmd)
    cmd(xs, "sheets", f)
    cmd(xs, "dump", f, (("--sheet",), {}), (("--range",), {}), (("--limit",), {"type": int, "default": 500}))
    cmd(xs, "set", f, ("sheet", {}), ("cell", {}), ("value", {}), write=True)
    cmd(xs, "replace", f, ("find", {}), ("repl", {}), (("--sheet",), {}), (("--regex",), flag), write=True)
    cmd(xs, "apply", f, ("ops", {"help": "JSON file or - for stdin"}), write=True)

    pp = kind("pptx", pptx_cmd)
    cmd(pp, "build", ("md", {}), (("--out",), {"required": True}),
        (("--template",), {"help": "reference .pptx/.potx supplying theme and layouts"}), (("--slide-level",), {"type": int}))
    cmd(pp, "outline", f)
    cmd(pp, "show", f, ("slide", {"type": int}), (("--table",), {"type": int}))
    cmd(pp, "find", f, ("pattern", {}), (("--regex",), flag))
    cmd(pp, "replace", f, ("find", {}), ("repl", {}), (("--regex",), flag), (("--count",), {"type": int}),
        (("--scope",), {"choices": ["all", "slides"], "default": "all"}), write=True)
    cmd(pp, "apply", f, ("ops", {"help": "JSON file or - for stdin"}), write=True)

    pf = kind("pdf", pdf_cmd)
    cmd(pf, "info", f)
    cmd(pf, "text", f, (("--pages",), {}), (("--raw",), {"action": "store_true", "help": "reading order instead of layout"}))
    cmd(pf, "split", f, (("--out",), {"required": True, "help": "directory"}))
    cmd(pf, "extract", f, (("--pages",), {"required": True}), (("--out",), {"required": True}))
    cmd(pf, "merge", (("--out",), {"required": True}), ("inputs", {"nargs": "+"}))
    cmd(pf, "render", f, (("--pages",), {}), (("--out",), {"required": True, "help": "directory"}), (("--dpi",), {"type": int, "default": 110}))
    return ap, p


def main():
    ap, show = build()
    a = ap.parse_args()
    if a.kind == "docx" and a.cmd == "show" and bool(a.block) == bool(a.table):
        show.error("give exactly one of --block / --table")
    try:
        a.fn(a)
    except OfficeError as e:
        raise SystemExit(f"office: {e}")
    except BrokenPipeError:  # `| head` closed the pipe: not an error
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())


if __name__ == "__main__":
    main()
