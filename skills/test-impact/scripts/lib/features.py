"""Feature overlay: a changed file that a feature's tasks.md names selects that feature's e2e suite."""
from __future__ import annotations

import re
import shlex
from pathlib import Path

from .plan import Step

BACKTICK = re.compile(r"`([^`\s]+)`")


def looks_like_path(token: str) -> bool:
    return "/" in token or bool(Path(token).suffix)


class FeatureOverlay:
    """Only features that already have an e2e directory (written by sdd-e2e) take part. A feature is
    `specs/<slug>/`; its e2e directory is `dir_template` with {slug} filled in."""

    def __init__(self, root: Path, dir_template: str, run_template: str):
        self.dir_template, self.run_template = dir_template, run_template
        self.owned: dict = {}
        self.hit: dict = {}
        for spec in sorted(root.glob("specs/*/")):
            if not (root / dir_template.format(slug=spec.name)).is_dir():
                continue
            tasks = spec / "tasks.md"
            toks = BACKTICK.findall(tasks.read_text(errors="ignore")) if tasks.exists() else []
            self.owned[spec.name] = {t.removeprefix("./").rstrip("/") for t in toks if looks_like_path(t)}

    def observe(self, c, plan) -> None:
        for slug, paths in self.owned.items():
            if c.path.startswith(self.dir_template.format(slug=slug) + "/") or any(c.path == t or c.path.startswith(t + "/") for t in paths):
                self.hit.setdefault(slug, []).append(c.path)

    def finish(self, plan) -> None:
        plan.total += len(self.owned)
        for slug, files in sorted(self.hit.items()):
            cmd = shlex.split(self.run_template.format(slug=slug, dir=self.dir_template.format(slug=slug)))
            plan.add(Step(cmd, f"feature {slug}: its tasks.md names {len(files)} changed file(s), e.g. {files[0]}", targets=1, tier="e2e"))
