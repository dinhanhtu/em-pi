"""Render mermaid sources to PNG/SVG with mermaid-cli and the system Chrome. Cached by content hash."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .meta import TEMPLATES

CHROME_NAMES = ("google-chrome-stable", "google-chrome", "chromium", "chromium-browser", "chrome")


def find_chrome():
    env = os.environ.get("PUPPETEER_EXECUTABLE_PATH") or os.environ.get("CHROME_PATH")
    if env and Path(env).is_file():
        return env
    for name in CHROME_NAMES:
        p = shutil.which(name)
        if p:
            return p
    return None


def find_runner():
    """mmdc if installed, otherwise bunx/npx fetch it on demand."""
    if shutil.which("mmdc"):
        return ["mmdc"]
    if shutil.which("bunx"):
        return ["bunx", "@mermaid-js/mermaid-cli"]
    if shutil.which("npx"):
        return ["npx", "-y", "@mermaid-js/mermaid-cli"]
    return None


def available():
    """Return (ok, reason)."""
    if not find_runner():
        return False, "mermaid-cli runner not found (install mmdc, bun or node)"
    if not find_chrome():
        return False, "no Chrome/Chromium found (set PUPPETEER_EXECUTABLE_PATH)"
    return True, ""


def _render_one(runner, cfg_path, pp_path, src, dest, fmt, scale):
    with tempfile.TemporaryDirectory() as td:
        mmd = Path(td) / "d.mmd"
        mmd.write_text(src, encoding="utf-8")
        cmd = runner + ["-i", str(mmd), "-o", str(dest), "-c", str(cfg_path), "-p", str(pp_path),
                        "-b", "white", "-q"]
        if fmt == "png":
            cmd += ["-s", str(scale)]
        else:
            cmd += ["-I", "d" + dest.stem]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if r.returncode != 0 or not dest.is_file():
            raise RuntimeError((r.stderr or r.stdout).strip()[-600:])


def render_all(diagrams, cache_dir, fmt, scale=2):
    """diagrams: list of (index, source). Returns {index: Path}; raises RuntimeError listing failures."""
    ok, why = available()
    if not ok:
        raise RuntimeError(why)
    cache = Path(cache_dir)
    cache.mkdir(parents=True, exist_ok=True)
    cfg_path = TEMPLATES / "mermaid-config.json"
    pp_path = cache / "puppeteer.json"
    pp_path.write_text(json.dumps({"executablePath": find_chrome(), "args": ["--no-sandbox"]}))
    runner = find_runner()
    salt = cfg_path.read_text() + fmt + str(scale)
    jobs, out, errors = [], {}, []
    for idx, src in diagrams:
        key = hashlib.sha1((src + salt).encode()).hexdigest()[:16]
        dest = cache / f"{key}.{fmt}"
        out[idx] = dest
        if not dest.is_file():
            jobs.append((idx, src, dest))

    def run(job):
        idx, src, dest = job
        try:
            _render_one(runner, cfg_path, pp_path, src, dest, fmt, scale)
        except Exception as e:  # collected so one bad diagram reports alongside the rest
            errors.append(f"diagram #{idx}: {e}")

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(run, jobs))
    if errors:
        raise RuntimeError("mermaid render failed:\n" + "\n".join(errors))
    return out
