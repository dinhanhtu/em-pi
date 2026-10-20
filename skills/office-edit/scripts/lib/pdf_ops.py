"""PDF operations on top of poppler (pdfinfo, pdftotext, pdfseparate, pdfunite, pdftoppm).

PDF has no editable text model: text and layout cannot be changed in place. Change the source
(docx/md) and re-export instead. What this module does is read, split, merge, extract and render.
"""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from .package import OfficeError


def _run(*cmd):
    if not shutil.which(cmd[0]):
        raise OfficeError(f"{cmd[0]} not found on PATH (install poppler-utils / poppler)")
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise OfficeError(f"{cmd[0]} failed: {(r.stderr or r.stdout).strip()}")
    return r.stdout


def pages_spec(spec, total):
    """'1-3,7' -> [1, 2, 3, 7], checked against the page count."""
    out = []
    for part in spec.split(","):
        m = re.fullmatch(r"\s*(\d+)(?:-(\d+))?\s*", part)
        if not m:
            raise OfficeError(f"bad page spec {part!r} (expected like 1-3,7)")
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        if not 1 <= a <= b <= total:
            raise OfficeError(f"pages {part.strip()} outside 1-{total}")
        out += range(a, b + 1)
    return out


def page_count(path):
    m = re.search(r"^Pages:\s+(\d+)", _run("pdfinfo", str(path)), re.M)
    if not m:
        raise OfficeError(f"{path}: cannot read page count (encrypted or not a PDF?)")
    return int(m.group(1))


def info(path):
    return _run("pdfinfo", str(path)).rstrip()


def text(path, pages=None, layout=True):
    cmd = ["pdftotext"] + (["-layout"] if layout else [])
    if pages:
        nums = pages_spec(pages, page_count(path))
        cmd += ["-f", str(nums[0]), "-l", str(nums[-1])]
    return _run(*cmd, str(path), "-")


def split(path, outdir):
    Path(outdir).mkdir(parents=True, exist_ok=True)
    _run("pdfseparate", str(path), str(Path(outdir) / "page-%d.pdf"))
    return sorted(Path(outdir).glob("page-*.pdf"))


def extract(path, pages, out):
    nums = pages_spec(pages, page_count(path))
    with tempfile.TemporaryDirectory() as tmp:
        files = []
        for n in nums:
            f = str(Path(tmp) / f"{len(files)}.pdf")
            _run("pdfseparate", "-f", str(n), "-l", str(n), str(path), f)
            files.append(f)
        if len(files) == 1:
            shutil.move(files[0], out)
        else:
            _run("pdfunite", *files, str(out))
    return out


def merge(out, inputs):
    if len(inputs) < 2:
        raise OfficeError("merge needs at least two input PDFs")
    _run("pdfunite", *map(str, inputs), str(out))
    return out


def render(path, pages, outdir, dpi=110):
    Path(outdir).mkdir(parents=True, exist_ok=True)
    nums = pages_spec(pages, page_count(path)) if pages else [1]
    for n in nums:
        _run("pdftoppm", "-png", "-r", str(dpi), "-f", str(n), "-l", str(n), str(path), str(Path(outdir) / f"page-{n}"))
    return sorted(Path(outdir).glob("page-*.png"))
