"""Run plan steps; optionally separate failures that already exist on a base ref."""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

# One regex per runner; each yields the identity of a failed test.
FAIL_NAME = [
    re.compile(r"^test (\S+) \.\.\. FAILED$"),  # cargo test
    re.compile(r"^(?:FAIL|ERROR): (.+)$"),  # unittest
    re.compile(r"^FAILED (\S+?)(?: - .*)?$"),  # pytest
]
FAILURE_LINE = re.compile(r"FAILED|panicked at|^error|^FAIL\b|Traceback|AssertionError|\bfailed\b")


def failing_tests(out: str) -> set:
    names = set()
    for line in out.splitlines():
        for rx in FAIL_NAME:
            m = rx.match(line.rstrip())
            if m:
                names.add(m.group(1))
    return names


def summarize(out: str) -> str:
    passed = sum(int(n) for n in re.findall(r"(\d+) passed", out))
    failed = sum(int(n) for n in re.findall(r"(\d+) failed", out))
    if passed or failed:
        return f"{passed} passed, {failed} failed"
    ran = re.findall(r"Ran (\d+) tests?", out)
    return f"ran {ran[-1]}" if ran else "no summary"


def excerpt(out: str, limit: int) -> list:
    """Failure-marker lines (compiler warnings otherwise bury them), else the tail."""
    lines = out.splitlines()
    marked = [ln for ln in lines if FAILURE_LINE.search(ln)]
    return (marked or lines)[-limit:]


def step_env() -> dict:
    return {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}


def run_one(cwd: Path, cmd: list, env: dict) -> tuple:
    """Return (bad, combined output); a missing program counts as bad."""
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, env=env)
    except FileNotFoundError:
        return True, f"command not found: {cmd[0]}"
    out = r.stdout + r.stderr
    # unittest on Python < 3.12 exits 0 when it discovers nothing: false green.
    return r.returncode != 0 or ("unittest" in cmd and "Ran 0 tests" in out), out


class Baseline:
    """A clean checkout of `ref` in a temporary git worktree, created only when a step fails."""

    def __init__(self, root: Path, ref: str, copy: list = ()):
        self.root, self.ref, self.copy = root, ref, list(copy)
        # Share the build cache: third-party crates are not recompiled for the baseline.
        self.env = {**step_env(), "CARGO_TARGET_DIR": os.environ.get("CARGO_TARGET_DIR", str(root / "target"))}
        self.dir: Path | None = None
        self._cache: dict = {}

    def _checkout(self) -> Path:
        if self.dir is None:
            d = Path(tempfile.mkdtemp(prefix="ti-base-"))
            r = subprocess.run(["git", "worktree", "add", "--detach", str(d), self.ref], cwd=self.root, capture_output=True, text=True)
            if r.returncode != 0:
                shutil.rmtree(d, True)
                raise SystemExit(f"test-impact: cannot check out {self.ref} for the baseline: {r.stderr.strip()}")
            self.dir = d
            self._copy_ignored_inputs()
        return self.dir

    def failing(self, step) -> set | None:
        """Failed test names for `step` on the base ref; None when they cannot be determined
        (the base does not build, or the runner prints no per-test names)."""
        key = (tuple(step.cmd), step.cwd)
        if key not in self._cache:
            bad, out = run_one(self._checkout() / step.cwd, step.cmd, self.env)
            names = failing_tests(out)
            self._cache[key] = names if names else (None if bad else set())
        return self._cache[key]

    def _copy_ignored_inputs(self) -> None:
        """Gitignored build inputs (e.g. sqlx offline caches) that a fresh checkout lacks."""
        for pattern in self.copy:
            for src in self.root.glob(pattern):
                dst = self.dir / src.relative_to(self.root)
                dst.parent.mkdir(parents=True, exist_ok=True)
                if src.is_dir():
                    shutil.copytree(src, dst, dirs_exist_ok=True)
                else:
                    shutil.copy2(src, dst)

    def close(self) -> None:
        if self.dir is not None:
            subprocess.run(["git", "worktree", "remove", "--force", str(self.dir)], cwd=self.root, capture_output=True)
            shutil.rmtree(self.dir, True)
            subprocess.run(["git", "worktree", "prune"], cwd=self.root, capture_output=True)
            self.dir = None


def _new_failures(step, out: str, baseline: Baseline | None) -> set | None:
    """Failures absent on the base ref; None when they cannot be attributed (treated as new)."""
    if baseline is None:
        return None
    names = failing_tests(out)
    old = baseline.failing(step) if names else None
    return None if old is None else names - old


def run_steps(root: Path, steps: list, tail: int = 25, baseline: Baseline | None = None) -> int:
    env = step_env()
    failed = tolerated = 0
    for i, s in enumerate(steps, 1):
        print(f"[{i}/{len(steps)}] {' '.join(s.cmd)}", flush=True)
        bad, out = run_one(root / s.cwd, s.cmd, env)
        print(f"  {'FAIL' if bad else 'ok'} ({summarize(out)})")
        if not bad:
            continue
        new = _new_failures(s, out, baseline)
        if new is not None and not new:
            tolerated += 1
            print(f"    every failing test also fails on {baseline.ref}: pre-existing, not a regression")
            continue
        failed += 1
        if new:
            print(f"    NEW failures (pass on {baseline.ref}):")
            print("\n".join(f"      {n}" for n in sorted(new)[:20]))
        else:
            print("\n".join("    " + ln for ln in excerpt(out, tail)))
    note = f" ({tolerated} with only pre-existing failures)" if tolerated else ""
    print(f"{len(steps) - failed}/{len(steps)} commands passed{note}")
    return 1 if failed else 0
