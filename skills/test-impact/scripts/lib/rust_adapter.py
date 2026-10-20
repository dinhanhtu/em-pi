"""Rust adapter: cargo workspace graph, reverse dependents, test-target selection."""
from __future__ import annotations

import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

from .plan import Step

MANIFESTS = ("Cargo.toml", "build.rs")
NO_LEAF = ("mod", "lib", "main")


@dataclass
class Pkg:
    name: str
    dir: str  # repo-relative, "" for a root package
    lib: bool = False
    bins: list = field(default_factory=list)
    tests: dict = field(default_factory=dict)  # test target -> repo-relative source path
    deps: set = field(default_factory=set)  # workspace packages this one depends on

    @property
    def count(self) -> int:
        return int(self.lib) + len(self.bins) + len(self.tests)


def _metadata(root: Path) -> dict:
    r = None
    for extra in (["--offline"], []):
        r = subprocess.run(["cargo", "metadata", "--format-version", "1", *extra], cwd=root, capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout)
    raise SystemExit("test-impact: cargo metadata failed: " + r.stderr.strip()[-300:])


def load(root: Path) -> dict | None:
    if not (root / "Cargo.toml").exists():
        return None
    meta = _metadata(root)
    members = set(meta["workspace_members"])
    found = [p for p in meta["packages"] if p["id"] in members]
    names = {p["name"] for p in found}
    base = os.path.realpath(root)

    def rel(path: str) -> str:
        r = os.path.relpath(os.path.realpath(path), base).replace(os.sep, "/")
        return "" if r == "." else r

    pkgs = {}
    for p in found:
        deps = {d["name"] for d in p["dependencies"] if d["name"] in names and d["name"] != p["name"]}
        pk = Pkg(p["name"], rel(os.path.dirname(p["manifest_path"])), deps=deps)
        for t in p["targets"]:
            kinds = t["kind"]
            if "lib" in kinds or "proc-macro" in kinds:
                pk.lib = True
            elif "bin" in kinds:
                pk.bins.append(t["name"])
            elif "test" in kinds:
                pk.tests[t["name"]] = rel(t["src_path"])
        pkgs[pk.name] = pk
    return pkgs


class RustAdapter:
    def __init__(self, root: Path, pkgs: dict):
        self.root, self.pkgs = root, pkgs
        self.by_path = {path: (pk.name, t) for pk in pkgs.values() for t, path in pk.tests.items()}
        self.src, self.whole_self, self.whole_down = set(), set(), set()
        self.direct: dict = {}
        self.words: set = set()
        self.unknown = False
        self._text: dict = {}

    @classmethod
    def create(cls, root: Path):
        pkgs = load(root)
        return cls(root, pkgs) if pkgs else None

    def owner(self, path: str):
        best = None
        for pk in self.pkgs.values():
            if pk.dir == "" or path == pk.dir or path.startswith(pk.dir + "/"):
                if best is None or len(pk.dir) > len(best.dir):
                    best = pk
        return best

    @staticmethod
    def _rel(pk: Pkg, path: str) -> str:
        return path[len(pk.dir) + 1:] if pk.dir else path

    def claims(self, path: str) -> bool:
        pk = self.owner(path)
        if not pk:
            return False
        rel = self._rel(pk, path)
        return rel in MANIFESTS or rel.startswith(("src/", "tests/"))

    def add(self, c, plan) -> None:
        pk = self.owner(c.path)
        rel = self._rel(pk, c.path)
        if rel in MANIFESTS:
            self.whole_down.add(pk.name)
            plan.note(c.path, f"{pk.name}: manifest/build script -> package and its dependents")
        elif rel.startswith("tests/") and c.status == "D":
            plan.note(c.path, f"{pk.name}: deleted test file, nothing to run")
        elif c.path in self.by_path:
            self.direct.setdefault(pk.name, set()).add(self.by_path[c.path][1])
            plan.note(c.path, f"{pk.name}: changed test target")
        elif rel.startswith("tests/"):
            self.whole_self.add(pk.name)
            plan.note(c.path, f"{pk.name}: shared test helper/fixture -> all its tests")
        elif rel.endswith(".rs"):
            if c.trivial:
                plan.note(c.path, f"{pk.name}: comment/blank-only change")
                return
            self.src.add(pk.name)
            stem = Path(rel).stem
            leaf = Path(rel).parent.name if stem in NO_LEAF else stem
            self.words |= c.symbols | {leaf}
            self.unknown |= not c.symbols
            shown = ", ".join(sorted(c.symbols)[:4]) or "no symbols found -> unnarrowed"
            plan.note(c.path, f"{pk.name}: source ({shown})")
        else:
            self.whole_down.add(pk.name)
            plan.note(c.path, f"{pk.name}: embedded asset -> package and its dependents")

    def _rdeps(self, names: set) -> set:
        seen, todo = set(), set(names)
        while todo:
            n = todo.pop()
            for pk in self.pkgs.values():
                if n in pk.deps and pk.name not in seen:
                    seen.add(pk.name)
                    todo.add(pk.name)
        return seen

    def _read(self, path: str) -> str:
        if path not in self._text:
            try:
                self._text[path] = (self.root / path).read_text(errors="ignore")
            except OSError:
                self._text[path] = ""
        return self._text[path]

    def _src_mentions(self, pk: Pkg, rx) -> bool:
        base = self.root / pk.dir / "src"
        return any(rx.search(self._read(f.relative_to(self.root).as_posix())) for f in base.rglob("*.rs"))

    def finish(self, plan) -> None:
        plan.total += sum(p.count for p in self.pkgs.values())
        down = self.whole_down | self._rdeps(self.whole_down)
        impacted = self.src | self._rdeps(self.src)
        words = sorted(self.words)
        rx = re.compile(r"\b(?:%s)\b" % "|".join(map(re.escape, words))) if words else None
        sample = ", ".join(words[:4])
        for name in sorted(impacted | down | self.whole_self | set(self.direct)):
            pk = self.pkgs[name]
            if name in down or name in self.whole_self or (self.unknown and name in impacted):
                plan.add(Step(["cargo", "test", "-p", name], "whole package (manifest, asset, helper or unnarrowed change)", targets=pk.count))
                continue
            tests = set(self.direct.get(name, ()))
            if rx:
                tests |= {t for t, path in pk.tests.items() if rx.search(self._read(path))}
            units = name in self.src or bool(name in impacted and rx and self._src_mentions(pk, rx))
            cmd = ["cargo", "test", "-p", name]
            if units and pk.lib:
                cmd.append("--lib")
            if units:
                cmd += [x for b in pk.bins for x in ("--bin", b)]
            cmd += [x for t in sorted(tests) for x in ("--test", t)]
            if len(cmd) == 4:
                continue
            n = int(units and pk.lib) + (len(pk.bins) if units else 0) + len(tests)
            parts = []
            if name in self.direct:
                parts.append("changed test target(s)")
            if units:
                parts.append("unit tests" + ("" if name in self.src else " (src references changed code)"))
            if tests - self.direct.get(name, set()):
                parts.append(f"tests referencing: {sample}")
            plan.add(Step(cmd, "; ".join(parts), targets=n))
