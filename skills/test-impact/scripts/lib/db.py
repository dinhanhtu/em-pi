"""Database adapter: a schema or migration change selects the code and tests that touch the same tables."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

from .gitdiff import Change, git
from .plan import matches

NAME = r"""(?:[\w"`\[\]]+\.)?["`\[]?(\w+)"""
SQL = [re.compile(p, re.I) for p in (
    r"\b(?:create|alter|drop|truncate)\s+(?:\w+\s+)*?table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?" + NAME,
    r"\binsert\s+into\s+" + NAME,
    r"\breferences\s+" + NAME,
    r"\bcreate\s+(?:unique\s+)?index\s+[^;]*?\bon\s+(?:only\s+)?" + NAME,
    r"\bcreate\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+" + NAME,
    # ORM migration DSLs (Rails, Alembic, Knex/Sequelize/TypeORM) and model table names
    r"\b(?:create_table|drop_table|rename_table|alter_table|add_column|remove_column|change_column|add_index|add_foreign_key"
    r"|createTable|dropTable|renameTable|alterTable|addColumn|removeColumn|changeColumn|addIndex)\s*\(?\s*[:'\"]+(\w+)",
    r"\b(?:tableName|table_name|db_table|__tablename__)\s*[:=]\s*['\"](\w+)",
)]
MODEL = re.compile(r"^\s*(?:model|view)\s+(\w+)\s*\{(.*?)^\}", re.M | re.S)
MAP = re.compile(r'@@map\(\s*"(\w+)"\s*\)')
CODE = {".rs", ".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".go", ".java", ".kt", ".rb", ".php", ".cs"}
MIGRATION_DIRS = {"migrations", "migrate", "migration"}
MAX_READ = 1_000_000


def sql_tables(text: str) -> set:
    return {m for rx in SQL for found in rx.findall(text) for m in ([found] if isinstance(found, str) else found) if len(m) >= 3}


def prisma_tables(old: str, new: str) -> set:
    """Models whose block differs between the two versions (added, removed or edited)."""
    def blocks(text):
        return {n: (b, set(MAP.findall(b))) for n, b in MODEL.findall(text)}
    a, b = blocks(old), blocks(new)
    out = set()
    for name in a.keys() | b.keys():
        if a.get(name, ("",))[0] != b.get(name, ("",))[0]:
            out |= {name} | a.get(name, ("", set()))[1] | b.get(name, ("", set()))[1]
    return out


def is_test_path(path: str) -> bool:
    p = Path(path)
    return bool(set(p.parts[:-1]) & {"tests", "test", "__tests__", "e2e", "spec"}) or \
        p.name.startswith("test_") or ".test." in p.name or ".spec." in p.name or p.stem.endswith("_test")


class DbAdapter:
    def __init__(self, root: Path, ignore: list = ()):
        self.root, self.ignore = root, list(ignore)
        self.changes: list = []

    def claims(self, path: str) -> bool:
        p = Path(path)
        return p.suffix in (".sql", ".prisma") or bool(set(p.parts[:-1]) & MIGRATION_DIRS)

    def add(self, c, plan) -> None:
        self.changes.append(c)

    def _tables(self, c, base: str) -> set:
        if c.path.endswith(".prisma"):
            old = subprocess.run(["git", "show", f"{base}:{c.path}"], cwd=self.root, capture_output=True, text=True)
            new = (self.root / c.path).read_text(errors="ignore") if (self.root / c.path).is_file() else ""
            return prisma_tables(old.stdout if old.returncode == 0 else "", new)
        found = sql_tables("\n".join(c.lines))
        p = self.root / c.path
        if not found and p.is_file() and p.stat().st_size <= MAX_READ:
            found = sql_tables(p.read_text(errors="ignore"))
        return found

    def expand(self, plan) -> list:
        """Return the source/test files that mention a changed table, as if they had changed."""
        names: dict = {}
        for c in self.changes:
            tables = self._tables(c, plan.base)
            if not tables:
                plan.full_reasons.append(f"{c.path}: database change, no table could be identified")
                plan.note(c.path, "db: no table identified -> full suite")
                continue
            plan.note(c.path, f"db: tables {', '.join(sorted(tables))}")
            for t in tables:
                names.setdefault(t, []).append(c.path)
        if not names:
            return []
        rx = re.compile(r"\b(?:%s)\b" % "|".join(map(re.escape, sorted(names))), re.I)
        listed = git(self.root, "ls-files", "--cached", "--others", "--exclude-standard").split("\n")
        hits, touched = [], set()
        for f in listed:
            p = self.root / f
            if not f or Path(f).suffix not in CODE or self.claims(f) or matches(f, self.ignore) or not p.is_file() or p.stat().st_size > MAX_READ:
                continue
            found = {m.lower() for m in rx.findall(p.read_text(errors="ignore"))}
            if found:
                touched |= found
                plan.note(f, f"db: mentions table {', '.join(sorted(found)[:3])}")
                hits.append(Change(f, "M"))
        for t in sorted(names):
            if t.lower() not in touched:
                plan.note(names[t][0], f"db: no code or test mentions '{t}' (new table?); add a 'map' rule if a test applies migrations")
        return hits

    def finish(self, plan) -> None:
        pass
