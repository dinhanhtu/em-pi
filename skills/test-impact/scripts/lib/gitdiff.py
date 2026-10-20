"""Changed files and the identifiers they touch, read from git."""
from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

DEF = re.compile(r"\b(?:fn|struct|enum|trait|type|const|static|mod|union|def|class|function|interface)\s+([A-Za-z_]\w*)")
IMPL = re.compile(r"^\s*(?:unsafe\s+)?impl\b")
CAMEL = re.compile(r"\b([A-Z]\w*)\b")
FIELD = re.compile(r"^\s*(?:pub(?:\([^)]*\))?\s+)?([A-Za-z_]\w*)\s*:(?!:)\s*\S")
HUNK = re.compile(r"^@@ -\S+ \+\S+ @@ ?(.*)$")

# Never useful as "this test references the change" evidence.
STOP = {
    "pub", "let", "mut", "self", "Self", "async", "await", "use", "for", "where", "true", "false",
    "else", "try", "finally", "case", "return", "String", "Vec", "Option", "Result", "Box", "Arc",
    "Some", "None", "Ok", "Err", "From", "Into", "Debug", "Clone", "Display", "Send", "Sync", "Drop",
}
# Method names so common that matching on them selects every test. Dropped when the
# enclosing type is known, because `Type` then carries the real signal.
GENERIC = {
    "new", "default", "from", "into", "fmt", "drop", "clone", "eq", "hash", "len", "next",
    "build", "run", "main", "get", "set", "init", "test", "with", "start", "stop", "load", "save",
}
HASH_COMMENT = (".py", ".sh", ".rb", ".toml", ".yml", ".yaml")
MAX_READ = 1_000_000


@dataclass
class Change:
    path: str
    status: str  # A, M or D
    symbols: set = field(default_factory=set)
    trivial: bool = False  # only blank or comment lines changed
    lines: list = field(default_factory=list)  # changed lines (whole file when untracked)


def git(root: Path, *args: str) -> str:
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"test-impact: git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def _tokens(line: str) -> set:
    out = set(DEF.findall(line))
    if IMPL.match(line):
        out |= set(CAMEL.findall(line))
    m = FIELD.match(line)
    if m:
        out.add(m.group(1))
    return out


def scan(lines: list, headers: list) -> set:
    toks = set()
    for line in headers + lines:
        toks |= _tokens(line)
    if any(t[0].isupper() for t in toks):
        toks -= GENERIC
    return {t for t in toks if len(t) >= 3 and t not in STOP}


def parse_diff(text: str) -> tuple:
    """Return (hunk-header contexts, changed lines); contexts name the enclosing definition."""
    headers, changed, in_hunk = [], [], False
    for line in text.splitlines():
        m = HUNK.match(line)
        if m:
            in_hunk = True
            headers.append(m.group(1))
        elif in_hunk and line[:1] in ("+", "-"):
            changed.append(line[1:])
    return headers, changed


def is_trivial(lines: list, ext: str) -> bool:
    prefixes = ("#",) if ext in HASH_COMMENT else ("//", "/*", "*")
    return bool(lines) and all(not ln.strip() or ln.strip().startswith(prefixes) for ln in lines)


def _whole_file(root: Path, path: str) -> list:
    p = root / path
    if not p.is_file() or p.stat().st_size > MAX_READ:
        return []
    return p.read_text(errors="ignore").splitlines()


def collect(root: Path, base: str = "HEAD", files: list | None = None) -> list:
    """Working tree + index + untracked vs `base`, or exactly `files` when given."""
    untracked = set(git(root, "ls-files", "--others", "--exclude-standard").split("\n")) - {""}
    changes: dict = {}
    if files is None:
        for row in git(root, "diff", "--name-status", "--no-renames", base).splitlines():
            status, path = row.split("\t", 1)
            changes[path] = status[0]
        changes.update({p: "A" for p in sorted(untracked)})
    else:
        changes = {f: ("M" if (root / f).exists() else "D") for f in files}
    out = []
    for path, status in changes.items():
        if path in untracked and status != "D":
            headers, lines = [], _whole_file(root, path)
        else:
            headers, lines = parse_diff(git(root, "diff", "-U0", "--no-color", base, "--", path))
        out.append(Change(path, status, scan(lines, headers), is_trivial(lines, Path(path).suffix), lines))
    return out
