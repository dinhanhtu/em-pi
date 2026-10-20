"""Run a list of ops atomically: validate and apply all of them, write only if every one succeeded."""
import json
import re
import sys
from pathlib import Path

from .package import OfficeError

EXPECTED = (OfficeError, KeyError, ValueError, TypeError, IndexError, AttributeError, re.error)


def load_ops(arg):
    raw = sys.stdin.read() if arg == "-" else Path(arg).read_text(encoding="utf-8")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise OfficeError(f"ops are not valid JSON: {e}") from None
    ops = data.get("ops") if isinstance(data, dict) else data
    if not isinstance(ops, list) or not all(isinstance(o, dict) for o in ops):
        raise OfficeError('ops must be a JSON list of objects, e.g. [{"op": "replace", "find": "a", "replace": "b"}]')
    return ops


def run_ops(model, ops, table):
    done = []
    for i, op in enumerate(ops, 1):
        name = op.get("op")
        fn = table.get(name)
        if fn is None:
            raise OfficeError(f"op {i}: unknown op {name!r}; known: {', '.join(table)}")
        try:
            done.append(fn(model, op))
        except KeyError as e:
            raise OfficeError(f"op {i} ({name}): missing field {e}") from None
        except EXPECTED as e:
            raise OfficeError(f"op {i} ({name}): {e}") from None
    return done


def commit(model, out, dry_run):
    if not model.pkg.changed:
        print("no change: nothing written")
    elif dry_run:
        print("dry run: nothing written")
    else:
        print(f"saved {model.pkg.save(out)}")
