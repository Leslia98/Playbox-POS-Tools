"""Build the offline configuration download from the public source templates."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import json
import sys

def build(destination):
    directory = Path(__file__).resolve().parent
    templates = {key: (directory / name).read_text(encoding="utf-8") for key, name in
                 (("client", "client.user.js.in"), ("receiver", "receiver.gs.in"))}
    encoded = json.dumps(templates, ensure_ascii=False).replace("<", r"\u003c")
    page = (directory / "configure.html.in").read_text(encoding="utf-8")
    assert page.count("__PB_EMBEDDED_TEMPLATES__") == 1
    assets = {"configure.html": page.replace("__PB_EMBEDDED_TEMPLATES__", encoded).encode()}
    for name in ("README.md", "background.gs", "repair-formulas.gs"):
        assets[name] = (directory / name).read_bytes()
    with ZipFile(destination, "w") as archive:
        for name, content in assets.items():
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(destination) as archive:
        assert archive.testzip() is None and all(archive.read(k) == v for k, v in assets.items())

if __name__ == "__main__":
    build(sys.argv[1])
