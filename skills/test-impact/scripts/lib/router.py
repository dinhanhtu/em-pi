"""Route each changed file to a rule or adapter, then build the plan."""
from __future__ import annotations

import shlex
from pathlib import Path

from .db import DbAdapter
from .features import FeatureOverlay
from .gitdiff import collect
from .other_adapters import JsAdapter, PyAdapter
from .plan import BUILTIN_FULL, BUILTIN_IGNORE, Plan, Step, full_plan, load_config, matches
from .rust_adapter import RustAdapter

# Ecosystems with no adapter: a code change there cannot be narrowed safely.
UNSUPPORTED = {".go", ".java", ".kt", ".c", ".cc", ".cpp", ".h", ".hpp", ".swift", ".rb", ".php", ".cs"}


def route(c, cfg: dict, adapters: list, plan: Plan) -> None:
    p = c.path
    if matches(p, BUILTIN_FULL + cfg["full"]):
        plan.full_reasons.append(f"{p}: matches a full-suite rule")
        plan.note(p, "full suite")
        return
    mapped = [r for r in cfg["map"] if matches(p, r["globs"])]
    for rule in mapped:
        plan.add(Step(shlex.split(rule["run"]), f"config map rule {rule['name'] or rule['globs'][0]}", targets=1, tier=rule["tier"]))
        plan.note(p, f"mapped [{rule['tier']}]: {rule['run']}")
    if mapped:
        return
    if matches(p, cfg["ignore"]):
        plan.note(p, "ignored by config (no tests)")
        return
    for a in adapters:
        if a.claims(p):
            a.add(c, plan)
            return
    if matches(p, BUILTIN_IGNORE):
        plan.note(p, "ignored (no tests)")
        return
    if Path(p).suffix in UNSUPPORTED:
        plan.full_reasons.append(f"{p}: no adapter for {Path(p).suffix} code")
        plan.note(p, "unsupported ecosystem -> full suite")
    else:
        plan.note(p, "unmapped: no tests selected (add a 'map' rule if this file affects behavior)")


def build(root: Path, base: str = "HEAD", files: list | None = None) -> Plan:
    cfg = load_config(root)
    plan = Plan(base=base)
    # DbAdapter goes first: a migration written in Python or TypeScript is still a database change.
    adapters = [a for a in (DbAdapter(root, cfg["ignore"]), RustAdapter.create(root), PyAdapter(root, cfg["ignore"]), JsAdapter(root)) if a]
    features = FeatureOverlay(root, cfg["feature_dir"], cfg["feature_run"])
    for change in collect(root, base, files):
        route(change, cfg, adapters, plan)
        if not matches(change.path, cfg["ignore"]):
            features.observe(change, plan)
    for extra in adapters[0].expand(plan):  # code and tests that touch the changed tables
        route(extra, cfg, adapters, plan)
        features.observe(extra, plan)
    for a in (*adapters, features):
        a.finish(plan)
    if plan.full:
        plan.steps = full_plan(root)
    return plan
