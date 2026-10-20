#!/usr/bin/env python3
"""test-impact: select, and optionally run, the smallest safe set of tests for a change.

  impact.py plan [--base REF] [--files F ...] [--json]        what would run, and why
  impact.py run  [--base REF] [--files F ...] [--full]        run it
  impact.py full                                              the full-suite commands

Default scope is the working tree, index and untracked files against HEAD.
Run from inside the repo, or pass --root.

Caller overrides (plan and run):
  --only cargo,python3           keep only commands whose program is listed (CI that gates Rust only)
  --cargo-args=--no-default-features   extra flags placed right after `cargo test` (note the `=`)
  --tier unit,integration        keep only steps of these tiers; default is every tier except e2e
                                 (e2e needs a running app); `all` runs e2e too

  impact.py hook install [--hook pre-push|pre-commit] [--tier unit]   run affected tests before push/commit
  impact.py hook uninstall [--hook pre-push|pre-commit]

Baseline (run only):
  --compare-base [REF]           re-run each failing command on a clean checkout of REF (default: --base)
                                 and fail only on tests that pass there; the worktree is removed afterwards

Exit codes: 0 pass, 1 a test command failed, 2 the planner itself failed (bad ref, no git,
bad config, cargo metadata). Callers that gate on tests should fall back to the full suite on 2.
"""
import argparse
import shlex
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hook  # noqa: E402
from lib.plan import adjust, full_plan, load_config, render, to_json  # noqa: E402
from lib.router import build  # noqa: E402
from lib.runner import Baseline, run_steps  # noqa: E402


def repo_root(arg: str | None) -> Path:
    if arg:
        return Path(arg).resolve()
    r = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit("test-impact: not inside a git repo; pass --root")
    return Path(r.stdout.strip())


def parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="impact.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("plan", "run", "full"):
        sp = sub.add_parser(name)
        sp.add_argument("--root")
        sp.add_argument("--only", type=lambda v: v.split(","), help="comma-separated programs to keep")
        sp.add_argument("--cargo-args", type=shlex.split, help="extra flags after `cargo test`, use --cargo-args=...")
        sp.add_argument("--tier", type=lambda v: v.split(","), help="comma-separated tiers to keep (default: all but e2e; `all`)")
        if name != "full":
            sp.add_argument("--base", default="HEAD", help="compare against this ref (default HEAD)")
            sp.add_argument("--files", nargs="+", help="treat exactly these paths as changed")
        if name == "plan":
            sp.add_argument("--json", action="store_true")
        if name == "run":
            sp.add_argument("--full", action="store_true", help="skip selection, run the whole suite")
            sp.add_argument("--compare-base", nargs="?", const="", metavar="REF", help="ignore failures that also fail on REF")
    hk = sub.add_parser("hook")
    hk.add_argument("action", choices=("install", "uninstall"))
    hk.add_argument("--root")
    hk.add_argument("--hook", default="pre-push", choices=sorted(hook.BASES))
    hk.add_argument("--tier", default="unit", help="tiers the hook runs, comma-separated (default unit)")
    return ap


def manage_hook(root: Path, args) -> int:
    if args.action == "install":
        path = hook.install(root, args.hook, args.tier, Path(__file__).resolve())
        print(f"installed {args.hook} hook: {path}\nbypass once with SKIP_TEST_IMPACT=1")
    else:
        path = hook.uninstall(root, args.hook)
        print(f"removed test-impact from {path}" if path else f"no test-impact block in the {args.hook} hook")
    return 0


def execute(args) -> int:
    root = repo_root(args.root)
    if args.cmd == "hook":
        return manage_hook(root, args)
    only, cargo_args, tiers = getattr(args, "only", None), getattr(args, "cargo_args", None), getattr(args, "tier", None)
    if args.cmd == "full" or getattr(args, "full", False):
        steps, _ = adjust(full_plan(root), only, cargo_args, tiers)
        if args.cmd == "full":
            print("\n".join(" ".join(s.cmd) + (f"   (cwd {s.cwd})" if s.cwd != "." else "") for s in steps))
            return 0
    else:
        plan = build(root, args.base, args.files)
        plan.steps, skipped = adjust(plan.steps, only, cargo_args, tiers)
        if args.cmd == "plan" and args.json:
            print(to_json(plan))
            return 0
        print(render(plan))
        for s in skipped:
            print(f"not run (--only/--tier): [{s.tier}] {' '.join(s.cmd)}")
        if args.cmd == "plan":
            return 0
        steps = plan.steps
    if not steps:
        return 0
    baseline = None
    if args.compare_base is not None:
        baseline = Baseline(root, args.compare_base or args.base, load_config(root)["baseline_copy"])
    try:
        return run_steps(root, steps, baseline=baseline)
    finally:
        if baseline:
            baseline.close()


def main(argv: list) -> int:
    args = parser().parse_args(argv)
    try:
        return execute(args)
    except SystemExit as e:
        if isinstance(e.code, str):  # planner failures raise with a message; test failures return 1
            print(e.code, file=sys.stderr)
            return 2
        raise


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
