"""Plan model, config and rendering for test-impact."""
from __future__ import annotations

import fnmatch
import json
import re
import subprocess
from dataclasses import dataclass, field, replace
from pathlib import Path

CONFIG = ".em-sdd/test-impact.json"
# Globs use fnmatch semantics: `*` also crosses `/`, so `docs/*` covers the whole tree.
BUILTIN_FULL = ["Cargo.lock", "Cargo.toml", ".github/workflows/*", "*.proto"]
# A feature's e2e suite lives in `feature_dir` and runs with `feature_run`; {slug} and {dir} are
# substituted. Defaults follow the project's own Playwright when it has one (see feature_defaults).
FEATURE_DIR = "specs/{slug}/e2e"
FEATURE_RUN = "python3 -m pytest -q {dir}"
PW_CONFIGS = ("playwright.config.ts", "playwright.config.js", "playwright.config.mjs", "playwright.config.cjs")
TEST_DIR = re.compile(r"""testDir\s*:\s*['"`]\.?/?([^'"`]+?)/?['"`]""")
BUILTIN_IGNORE = ["*.md", "docs/*", "specs/*", "graphify-out/*", ".worktrees/*", "*.db", "LICENSE"]


@dataclass
class Step:
    cmd: list
    why: str
    cwd: str = "."
    targets: int = 0
    tier: str = "unit"  # unit | integration | regression | e2e (free-form; e2e runs only on request)


@dataclass
class Plan:
    base: str = "HEAD"
    decisions: list = field(default_factory=list)
    steps: list = field(default_factory=list)
    full_reasons: list = field(default_factory=list)
    total: int = 0

    @property
    def full(self) -> bool:
        return bool(self.full_reasons)

    @property
    def selected(self) -> int:
        return self.total if self.full else sum(s.targets for s in self.steps)

    def note(self, path: str, text: str) -> None:
        self.decisions.append((path, text))

    def add(self, step: Step) -> None:
        if all((s.cmd, s.cwd) != (step.cmd, step.cwd) for s in self.steps):
            self.steps.append(step)


def feature_defaults(root: Path) -> tuple:
    """(dir template, run command): `<testDir>/{slug}` with `npx playwright test` when the project has
    @playwright/test, else the Python harness `sdd-e2e` falls back to."""
    for name in PW_CONFIGS:
        if (root / name).is_file():
            found = TEST_DIR.search((root / name).read_text(errors="ignore"))
            return f"{found.group(1) if found else 'e2e'}/{{slug}}", "npx playwright test {dir}"
    return FEATURE_DIR, FEATURE_RUN


def load_config(root: Path) -> dict:
    cfg = {"ignore": [], "full": [], "map": [], "baseline_copy": []}
    cfg["feature_dir"], cfg["feature_run"] = feature_defaults(root)
    path = root / CONFIG
    if not path.exists():
        return cfg
    try:
        data = json.loads(path.read_text())
    except ValueError as e:
        raise SystemExit(f"test-impact: {CONFIG}: {e}")
    for key in ("ignore", "full", "baseline_copy"):
        val = data.get(key, [])
        if not isinstance(val, list) or not all(isinstance(g, str) for g in val):
            raise SystemExit(f"test-impact: {CONFIG}: '{key}' must be a list of globs")
        cfg[key] = val
    for rule in data.get("map", []):
        globs = rule.get("glob") if isinstance(rule, dict) else None
        globs = [globs] if isinstance(globs, str) else globs
        if not globs or not all(isinstance(g, str) for g in globs) or not isinstance(rule.get("run"), str):
            raise SystemExit(f"test-impact: {CONFIG}: each 'map' rule needs 'glob' (string or list) and string 'run'")
        cfg["map"].append({"globs": globs, "run": rule["run"], "tier": str(rule.get("tier", "unit")), "name": rule.get("name")})
    for key in ("feature_dir", "feature_run"):
        cfg[key] = data.get(key, cfg[key])
        if not isinstance(cfg[key], str) or (key == "feature_dir" and "{slug}" not in cfg[key]):
            raise SystemExit(f"test-impact: {CONFIG}: '{key}' must be a string" + (" containing {slug}" if key == "feature_dir" else ""))
    return cfg


def matches(path: str, globs: list) -> bool:
    return any(fnmatch.fnmatchcase(path, g) for g in globs)


def full_plan(root: Path) -> list:
    steps = []
    if (root / "Cargo.toml").exists():
        steps.append(Step(["cargo", "test", "--workspace"], "full Rust workspace"))
    for d in sorted(root.glob(".claude/skills/*/scripts/tests")):
        steps.append(Step(["python3", "-m", "unittest", "discover", "-s", d.relative_to(root).as_posix()], "skill script tests"))
    listed = subprocess.run(["git", "ls-files", "*package.json"], cwd=root, capture_output=True, text=True).stdout
    for pj in listed.split():
        try:
            has_test = "test" in json.loads((root / pj).read_text()).get("scripts", {})
        except (ValueError, OSError):
            continue
        if has_test:
            steps.append(Step(["npm", "test", "--silent"], "package test script", cwd=str(Path(pj).parent)))
    return steps


def tier_ok(tier: str, tiers: list | None) -> bool:
    """No selection means every tier except e2e, which needs a running app; `all` means everything."""
    return tier != "e2e" if tiers is None else tier in tiers or "all" in tiers


def adjust(steps: list, only: list | None = None, cargo_args: list | None = None, tiers: list | None = None) -> tuple:
    """Apply caller overrides: keep only commands whose program is in `only` and whose tier is
    selected, and put extra cargo flags right after `cargo test` (before any `--` test-binary arguments)."""
    kept, skipped = [], []
    for s in steps:
        if (only and s.cmd[0] not in only) or not tier_ok(s.tier, tiers):
            skipped.append(s)
            continue
        if cargo_args and s.cmd[:2] == ["cargo", "test"]:
            s = replace(s, cmd=s.cmd[:2] + list(cargo_args) + s.cmd[2:])
        kept.append(s)
    return kept, skipped


def render(plan: Plan) -> str:
    out = [f"base={plan.base}  changed={len(plan.decisions)}"]
    out += [f"  {p}  ->  {t}" for p, t in plan.decisions]
    if plan.full:
        out.append("FULL SUITE REQUIRED:")
        out += [f"  - {r}" for r in plan.full_reasons]
        if not plan.steps:
            out.append("  (no known full-suite command for this project: run its own test command)")
    elif not plan.steps:
        out.append("No tests affected by this change.")
    for i, s in enumerate(plan.steps, 1):
        out.append(f"{i}. [{s.tier}] {' '.join(s.cmd)}" + (f"   (cwd {s.cwd})" if s.cwd != "." else ""))
        out.append(f"     why: {s.why}")
    if plan.total:
        out.append(f"coverage: {plan.selected} of {plan.total} known test targets")
    return "\n".join(out)


def to_json(plan: Plan) -> str:
    return json.dumps({
        "base": plan.base, "full": plan.full, "full_reasons": plan.full_reasons,
        "selected": plan.selected, "total": plan.total,
        "changed": [{"path": p, "decision": t} for p, t in plan.decisions],
        "steps": [{"cmd": s.cmd, "tier": s.tier, "cwd": s.cwd, "why": s.why, "targets": s.targets} for s in plan.steps],
    }, indent=2)
