"""Python and JS/TS adapters: pick tests by naming, references and runner support."""
from __future__ import annotations

import importlib.util
import json
import re
from pathlib import Path

from .gitdiff import git
from .plan import Step, matches

JS_EXT = (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs")


def is_test(path: str) -> bool:
    name = Path(path).name
    return name.startswith("test_") or name.endswith("_test.py") or name == "tests.py"


class PyAdapter:
    def __init__(self, root: Path, ignore: list = ()):
        self.root = root
        listed = git(root, "ls-files", "--cached", "--others", "--exclude-standard", "*.py").split("\n")
        self.tests = sorted(f for f in listed if f and is_test(f) and (root / f).exists() and not matches(f, list(ignore)))
        self.changes: list = []
        self.has_pytest = importlib.util.find_spec("pytest") is not None

    def claims(self, path: str) -> bool:
        return path.endswith(".py")

    def add(self, c, plan) -> None:
        self.changes.append(c)

    def _scope(self, path: str) -> str | None:
        for parent in Path(path).parents:
            if str(parent) != "." and any(t.startswith(parent.as_posix() + "/") for t in self.tests):
                return parent.as_posix()
        return None

    def _select(self, c, plan) -> list:
        if is_test(c.path):
            plan.note(c.path, "python: changed test file")
            return [c.path] if c.status != "D" else []
        scope = self._scope(c.path)
        if scope is None:
            plan.note(c.path, "python: no tests found near this file -> nothing selected")
            return []
        pool = [t for t in self.tests if t.startswith(scope + "/")]
        stem = Path(c.path).stem
        if stem not in ("__init__", "conftest"):
            rx = re.compile(rf"\b{re.escape(stem)}\b")
            hit = [t for t in pool if Path(t).stem in (f"test_{stem}", f"{stem}_test")
                   or rx.search((self.root / t).read_text(errors="ignore"))]
            if hit:
                plan.note(c.path, f"python: {len(hit)} test file(s) reference '{stem}' in {scope}")
                return hit
        plan.note(c.path, f"python: relation unclear -> all {len(pool)} test file(s) in {scope}")
        return pool

    def finish(self, plan) -> None:
        plan.total += len(self.tests)
        picked = sorted({t for c in self.changes for t in self._select(c, plan)})
        if not picked:
            return
        why = "python tests referencing the changed modules"
        if self.has_pytest:
            plan.add(Step(["python3", "-m", "pytest", "-q", *picked], why, targets=len(picked)))
        else:
            for f in picked:
                p = Path(f)
                plan.add(Step(["python3", "-m", "unittest", "discover", "-s", p.parent.as_posix(), "-p", p.name], why, targets=1))


class JsAdapter:
    def __init__(self, root: Path):
        self.root = root
        self.changes: list = []

    def claims(self, path: str) -> bool:
        return path.endswith(JS_EXT)

    def add(self, c, plan) -> None:
        self.changes.append(c)

    def _package(self, path: str):
        for parent in Path(path).parents:
            pj = self.root / parent / "package.json"
            if pj.exists():
                try:
                    return parent.as_posix(), json.loads(pj.read_text())
                except ValueError:
                    return None
        return None

    def finish(self, plan) -> None:
        groups: dict = {}
        for c in self.changes:
            pkg = self._package(c.path)
            if pkg is None:
                plan.full_reasons.append(f"{c.path}: no package.json found")
                continue
            groups.setdefault(pkg[0], (pkg[1], []))[1].append(c)
        for d, (meta, changes) in groups.items():
            deps = {**meta.get("dependencies", {}), **meta.get("devDependencies", {})}
            files = sorted(Path(c.path).relative_to(d).as_posix() if d != "." else c.path for c in changes)
            for c in changes:
                plan.note(c.path, f"js: related tests in {d}")
            if "vitest" in deps:
                plan.add(Step(["npx", "vitest", "related", "--run", *files], "vitest related", cwd=d, targets=1))
            elif "jest" in deps:
                plan.add(Step(["npx", "jest", "--findRelatedTests", *files, "--no-coverage"], "jest related", cwd=d, targets=1))
            else:
                plan.full_reasons.append(f"{d}: package.json has neither jest nor vitest")
