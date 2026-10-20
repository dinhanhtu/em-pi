"""Front matter, brand and doc-type loading. Stdlib only (no PyYAML on target machines)."""
import json
import re
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parents[2]
TEMPLATES = SKILL_DIR / "templates"

FM_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*\n", re.S)
REQUIRED = ("doc_type", "title", "version", "date")


def split_front_matter(text):
    """Flat `key: value` front matter only; nested YAML is deliberately unsupported."""
    m = FM_RE.match(text)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).splitlines():
        if not line.strip() or line.lstrip().startswith("#") or ":" not in line:
            continue
        key, _, val = line.partition(":")
        val = val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in "\"'":
            val = val[1:-1]
        meta[key.strip()] = val
    return meta, text[m.end():]


def truthy(val, default=True):
    if val is None or val == "":
        return default
    return str(val).strip().lower() not in ("false", "no", "0", "off")


def load_doctypes():
    return json.loads((TEMPLATES / "doctypes.json").read_text(encoding="utf-8"))


def doctype_for(meta):
    types = load_doctypes()
    name = meta.get("doc_type", "")
    if name not in types:
        raise SystemExit(f"unknown doc_type '{name}'; choose one of: {', '.join(types)}")
    cfg = dict(types[name])
    cfg["name"] = name
    return cfg


def find_brand(doc_path, meta, explicit=None):
    """Brand lookup: --brand, front matter `brand:`, brand.json beside the doc or one level up, skill default."""
    doc_dir = Path(doc_path).resolve().parent
    cands = []
    if explicit:
        cands.append(Path(explicit))
    if meta.get("brand"):
        cands.append(doc_dir / meta["brand"])
    cands += [doc_dir / "brand.json", doc_dir.parent / "brand.json", TEMPLATES / "brand.json"]
    for c in cands:
        if c.is_file():
            brand = json.loads(c.read_text(encoding="utf-8"))
            brand["_dir"] = str(c.resolve().parent)
            return brand
    raise SystemExit("no brand.json found")


def resolve_logo(brand, meta, doc_path):
    """Return an existing logo path or None. A missing logo is skipped, never fatal."""
    raw = meta.get("logo") or brand.get("logo")
    if not raw:
        return None
    base = Path(doc_path).resolve().parent if meta.get("logo") else Path(brand["_dir"])
    p = (base / raw).resolve()
    return p if p.is_file() else None


def fill(template, meta, brand, page="{PAGE}"):
    """Expand {title}/{subtitle}/{version}/... in header/footer strings."""
    vals = {"company": brand.get("company", ""), "page": page, "code": "", "subtitle": "", "status": ""}
    vals.update(meta)
    return re.sub(r"\{(\w+)\}", lambda m: str(vals.get(m.group(1), "")), template)
