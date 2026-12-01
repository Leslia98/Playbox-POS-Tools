"""Build the offline configuration download from the public source templates."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import json
import sys

def public_client(template):
    replacements = {
        "__PB_SCRIPT_NAMESPACE__": "playbox.hr27.stocktake",
        "__PB_ODOO_MATCHES__": "// @match        https://*/odoo*\n// @match        https://*/web*",
        "__PB_GOOGLE_MATCH__": "*",
        "__PB_UPDATE_URL__": "https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/playbox-hr27-stocktake.user.js",
        "__PB_SITE_BINDING__": "null",
    }
    for key, value in replacements.items():
        assert key in template, key
        template = template.replace(key, value)
    assert "__PB_" not in template
    return template

def build(destination):
    directory = Path(__file__).resolve().parent
    templates = {key: (directory / name).read_text(encoding="utf-8") for key, name in
                 (("client", "client.user.js.in"), ("receiver", "receiver.gs.in"))}
    assert public_client(templates["client"]) == (directory.parent / "playbox-hr27-stocktake.user.js").read_text(encoding="utf-8")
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
    if sys.argv[1:] == ['--write-client']:
        folder = Path(__file__).resolve().parent
        client = public_client((folder / 'client.user.js.in').read_text(encoding='utf-8'))
        (folder.parent / 'playbox-hr27-stocktake.user.js').write_bytes(client.encode())
    else:
        build(sys.argv[1])
