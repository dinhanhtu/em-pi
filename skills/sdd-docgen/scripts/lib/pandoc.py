"""Thin pandoc wrapper that reports pandoc's own error text instead of a bare traceback."""
import subprocess

READER = "markdown-smart-tex_math_dollars-raw_tex-yaml_metadata_block"


def run(args, binary=False):
    r = subprocess.run(["pandoc", *args], capture_output=True)
    if r.returncode != 0:
        raise SystemExit("pandoc failed: " + r.stderr.decode("utf-8", "replace").strip())
    return r.stdout if binary else r.stdout.decode("utf-8")
