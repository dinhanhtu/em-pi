"""Open an OOXML zip, edit chosen XML parts, write it back leaving every other byte untouched.

ElementTree drops namespace declarations that no element uses, which corrupts Word/Excel files
(`mc:Ignorable` names prefixes that must stay declared). A part therefore keeps its original root
start tag verbatim and only the children are re-serialised.
"""
import io
import os
import re
import shutil
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

DECL = re.compile(rb"(?:\xef\xbb\xbf)?\s*<\?xml[^>]*\?>\s*")
ROOT_OPEN = re.compile(rb"<[A-Za-z_][^>]*>")
ROOT_OPEN_STR = re.compile(r"<[A-Za-z_][^>]*>")
NS_DECL_ALL = re.compile(r'\sxmlns(?::[\w.-]+)?="[^"]*"')
NS_DECL = re.compile(r'\s(xmlns(?::[\w.-]+)?)=')
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
PKG_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
CT = "{http://schemas.openxmlformats.org/package/2006/content-types}"


class OfficeError(Exception):
    """A user-facing failure: bad address, missing text, unsupported content."""


class Part:
    def __init__(self, raw):
        m = DECL.match(raw)
        self.decl = m.group(0) if m else b""
        self.root_open = ROOT_OPEN.search(raw[len(self.decl):]).group(0).decode("utf-8")
        self.ns = []
        for event, value in ET.iterparse(io.BytesIO(raw), events=("start-ns", "end")):
            if event == "start-ns":
                self.ns.append(value)
            else:
                self.root = value
        self.dirty = False

    def to_bytes(self):
        for prefix, uri in self.ns:
            try:
                ET.register_namespace(prefix, uri)
            except ValueError:
                pass
        text = ET.tostring(self.root, encoding="unicode")
        generated = ROOT_OPEN_STR.match(text).group(0)
        text = ROOT_OPEN_STR.sub(lambda _: self._root_open_with(generated), text, count=1)
        return self.decl + text.encode("utf-8")

    def _root_open_with(self, generated):
        """Original root tag plus any xmlns ET hoisted from child elements (e.g. `loext` declared
        on an <ext>): ET declares them only on the root, which the original tag would otherwise lack."""
        have = {NS_DECL.match(d).group(1) for d in NS_DECL_ALL.findall(self.root_open)}
        extra = "".join(d for d in NS_DECL_ALL.findall(generated) if NS_DECL.match(d).group(1) not in have)
        stem, tail = (self.root_open[:-2], "/>") if self.root_open.endswith("/>") else (self.root_open[:-1], ">")
        return stem + extra + tail


class Package:
    def __init__(self, path):
        self.path = Path(path)
        if not self.path.is_file():
            raise OfficeError(f"{path}: no such file")
        try:
            with zipfile.ZipFile(self.path) as z:
                self.infos = z.infolist()
                self.raw = {i.filename: z.read(i) for i in self.infos}
        except zipfile.BadZipFile:
            raise OfficeError(f"{path}: not an OOXML (zip) file") from None
        self.parts = {}
        self.removed = set()
        self.added = set()

    def has(self, name):
        return name in self.raw and name not in self.removed

    def root(self, name):
        if name not in self.parts:
            if not self.has(name):
                raise OfficeError(f"{self.path.name}: missing part {name}")
            self.parts[name] = Part(self.raw[name])
        return self.parts[name].root

    def touch(self, name):
        self.root(name)
        self.parts[name].dirty = True

    def remove(self, name):
        if self.has(name):
            self.removed.add(name)

    def add(self, name, data):
        info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        self.infos.append(info)
        self.raw[name] = data
        self.added.add(name)
        self.removed.discard(name)

    def current(self, name):
        """Bytes of a part as it would be saved now (includes edits made earlier in this session)."""
        part = self.parts.get(name)
        return part.to_bytes() if part and part.dirty else self.raw[name]

    @property
    def changed(self):
        return bool(self.removed or self.added) or any(p.dirty for p in self.parts.values())

    def save(self, out=None):
        out = Path(out or self.path)
        dirty = [n for n in [*self.parts, *self.added] if n not in self.removed and (n in self.added or self.parts[n].dirty)]
        fd, tmp = tempfile.mkstemp(dir=out.parent, suffix=".tmp")
        os.close(fd)
        try:
            with zipfile.ZipFile(tmp, "w") as z:
                for info in self.infos:
                    if info.filename in self.removed:
                        continue
                    part = self.parts.get(info.filename)
                    data = part.to_bytes() if part and part.dirty else self.raw[info.filename]
                    z.writestr(info, data, compress_type=info.compress_type)
            with zipfile.ZipFile(tmp) as z:  # re-read what was written before replacing the original
                if z.testzip():
                    raise OfficeError("written archive failed its CRC check")
                for name in dirty:
                    ET.fromstring(z.read(name))
            shutil.copymode(self.path, tmp)
            os.replace(tmp, out)
        except BaseException:
            if os.path.exists(tmp):
                os.unlink(tmp)
            raise
        return out
