"""Install a git hook that runs the affected tests before a push (or commit)."""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

BEGIN, END = "# >>> test-impact >>>", "# <<< test-impact <<<"
BLOCK = re.compile(rf"\n?{re.escape(BEGIN)}.*?{re.escape(END)}\n?", re.S)

TEMPLATE = """{begin}
# Managed by test-impact; `impact.py hook uninstall` removes this block. SKIP_TEST_IMPACT=1 bypasses it.
if [ -z "${{SKIP_TEST_IMPACT:-}}" ]; then
  base={base}
  python3 "{script}" run --base "$base" --tier {tiers} && rc=0 || rc=$?
  if [ "$rc" -eq 1 ]; then
    echo "test-impact: affected tests failed; blocked (SKIP_TEST_IMPACT=1 to bypass)" >&2
    exit 1
  elif [ "$rc" -eq 2 ]; then
    echo "test-impact: planner failed; not blocking (CI is the gate)" >&2
  fi
fi
{end}
"""
# pre-push compares with what the remote already has; pre-commit with HEAD.
BASES = {
    "pre-push": "$(git rev-parse --verify -q '@{upstream}' || git rev-parse --verify -q origin/main || git rev-parse --verify -q origin/master || echo HEAD)",
    "pre-commit": "HEAD",
}


def hook_path(root: Path, name: str) -> Path:
    r = subprocess.run(["git", "rev-parse", "--git-path", f"hooks/{name}"], cwd=root, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"test-impact: {r.stderr.strip()}")
    p = Path(r.stdout.strip())
    return p if p.is_absolute() else root / p


def install(root: Path, name: str, tiers: str, script: Path) -> Path:
    path = hook_path(root, name)
    block = TEMPLATE.format(begin=BEGIN, end=END, base=BASES[name], script=script, tiers=tiers)
    old = path.read_text() if path.exists() else "#!/usr/bin/env bash\n"
    new = BLOCK.sub("", old).rstrip("\n") + "\n\n" + block
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(new)
        path.chmod(path.stat().st_mode | 0o111)
    except OSError as e:
        raise SystemExit(f"test-impact: cannot write {path}: {e.strerror}. If core.hooksPath points at a shared "
                         f"or read-only directory, set it per repo: git config core.hooksPath .git/hooks")
    return path


def uninstall(root: Path, name: str) -> Path | None:
    path = hook_path(root, name)
    if not path.exists() or BEGIN not in path.read_text():
        return None
    rest = BLOCK.sub("", path.read_text()).rstrip("\n") + "\n"
    if rest.strip() in ("", "#!/usr/bin/env bash"):
        path.unlink()
    else:
        path.write_text(rest)
    return path
