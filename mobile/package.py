"""Package the five phone userscripts for Edge and Violentmonkey."""

import json
import re
import runpy
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPTS = (
    "playbox-packaging-barcodes.user.js",
    "playbox-products-cart.user.js",
    "playbox-receipt-printing.user.js",
    "playbox-order-tools.user.js",
    "playbox-cart-keypad.user.js",
)
BASE = "https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/mobile-edge/mobile/"


def build():
    entries = {}
    settings = {}
    for filename in SCRIPTS:
        code = (HERE / filename).read_text(encoding="utf-8").encode("utf-8")
        header = code.decode("utf-8").split("// ==/UserScript==", 1)[0]
        meta = dict(re.findall(r"^// @(\S+)[ \t]+([^\r\n]+)", header, re.MULTILINE))
        name = meta["name:zh-CN"]
        url = BASE + filename
        if not name.startswith("手机专用｜") or name in settings:
            raise ValueError(f"Invalid mobile name in {filename}")
        if not all(value == name for key, value in meta.items() if key.startswith("name:")):
            raise ValueError(f"Inconsistent display names in {filename}")
        if meta["updateURL"] != url or meta["downloadURL"] != url:
            raise ValueError(f"Unexpected update channel in {filename}")
        entries[name + ".user.js"] = code
        # Override the displayed name in every browser locale while keeping the existing
        # @name and @namespace used by Violentmonkey to match the installed script.
        settings[name] = {"custom": {"name": name, "updateURL": url, "downloadURL": url}}
    entries["violentmonkey"] = json.dumps(
        {"scripts": settings}, ensure_ascii=False, indent=2
    ).encode("utf-8")
    zip_files = runpy.run_path(str(HERE.parent / "tools/package-suite.py"))["zip_files"]
    (HERE / "Playbox-Mobile-Edge.zip").write_bytes(zip_files(entries))


if __name__ == "__main__":
    build()
