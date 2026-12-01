"""Create three single-userscript imports from private bindings. Uses the Python standard library."""

import argparse
import io
import json
import os
import re
from pathlib import Path
import tempfile
from urllib.parse import urlsplit
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED


STORES = ("HR31", "PB12", "PB14")
HERE = Path(__file__).resolve().parent
ID = re.compile(r"[A-Za-z0-9_-]+")


def origin(value):
    if not isinstance(value, str):
        raise ValueError("Odoo 站点地址无效。")
    parts = urlsplit(value)
    if (parts.scheme != "https" or not re.fullmatch(r"[a-z0-9.-]+(?::[0-9]+)?", parts.netloc)
            or parts.hostname in {"script.google.com", "docs.google.com"}
            or parts.path or parts.query or parts.fragment or value != "https://" + parts.netloc):
        raise ValueError("请填写以 https 开头的 Odoo 站点根地址。")
    return value


def load_bindings(records, url, source, preview):
    source = origin(source)
    preview = origin(preview) if preview else ""
    if preview == source:
        raise ValueError("正式站和测试站地址相同。")
    matched = re.fullmatch(r"https://script\.google\.com/macros/(?:u/\d+/)?s/([a-zA-Z0-9_-]+)/exec/?", url.strip())
    if not matched:
        raise ValueError("请提供已部署的 Google Web 应用 /exec 地址。")
    if not isinstance(records, list) or len(records) != len(STORES):
        raise ValueError("绑定资料需要包含三家门店。")
    by_store = {}
    sheets = set()
    for row in records:
        if not isinstance(row, dict):
            raise ValueError("门店资料格式无效。")
        store, sheet, tab = (row.get(k) for k in ("store", "sheet", "tab"))
        if (store not in STORES or store in by_store or not isinstance(sheet, str)
                or not ID.fullmatch(sheet) or sheet in sheets or type(tab) is not int or not 0 <= tab <= 2**53-1):
            raise ValueError("请核对门店编号、独立表格及分页编号。")
        config = {"source": source, "preview": preview, "sheet": sheet, "tab": tab, "deployment": matched[1]}
        if any(key in row and row[key] != config[key] for key in ("source", "preview", "deployment")):
            raise ValueError("绑定文件中的站点或部署与当前打包参数不一致。")
        by_store[store] = config
        sheets.add(sheet)
    return by_store


def build_archive(template, store, binding):
    token = "const preset = null;"
    if template.count(token) != 1 or "__STORE_LOWER__" not in template or "__STORE__" not in template:
        raise ValueError("盘点脚本模板与当前打包器不匹配。")
    js = template.replace("__STORE__", store).replace("__STORE_LOWER__", store.lower())
    js = js.replace(token, "const preset = " + json.dumps(binding, separators=(",", ":")) + ";")
    if (any(other in js for other in STORES if other != store) or "__STORE" in js or
            not all(marker in js for marker in (f"const STORE = '{store}';",
                    f"// @namespace    playbox.{store.lower()}.stocktake",
                    "['code','=',STORE]", "['location_id','=',warehouse.id]",
                    "'x_studio_outgoing_qty','x_studio_actual_available'", "q.x_studio_actual_available"))):
        raise ValueError("门店筛选或系统字段校验未通过。")
    entry = ZipInfo(f"盘点｜{store} 实盘同步到表格.user.js")
    entry.compress_type = ZIP_DEFLATED
    contents = js.encode("utf-8")
    buffer = io.BytesIO()
    with ZipFile(buffer, "w") as archive:
        archive.writestr(entry, contents)
    with ZipFile(buffer) as archive:
        if archive.testzip() or archive.namelist() != [entry.filename] or archive.read(entry.filename) != contents:
            raise ValueError("脚本包完整性校验失败。")
    return buffer.getvalue()


def write_packages(bindings, directory):
    template = (HERE / "client" / "client.user.js.in").read_text(encoding="utf-8")
    archives = {directory / f"Playbox-{s}-每日盘点-已绑定-1.0.0.zip": build_archive(template, s, bindings[s]) for s in STORES}
    directory.mkdir(parents=True, exist_ok=True)
    for name, content in archives.items():
        if name.exists() and name.read_bytes() != content:
            raise ValueError("文件夹已有同名但绑定或版本不同的包，请指定其他输出文件夹。")
    for name, content in archives.items():
        if name.exists():
            continue
        with tempfile.NamedTemporaryFile(dir=directory, delete=False) as temp:
            temp.write(content)
            scratch = Path(temp.name)
        try:
            # Both operations publish a complete file and refuse to overwrite a concurrently created one.
            try:
                if os.name == "nt":
                    scratch.rename(name)
                else:
                    os.link(scratch, name)
            except FileExistsError:
                if name.read_bytes() != content:
                    raise ValueError("输出目录有并发写入，已有文件未覆盖。")
        finally:
            scratch.unlink(missing_ok=True)
    return archives.keys()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bindings", type=Path, required=True)
    parser.add_argument("--deployment-file", type=Path, required=True)
    parser.add_argument("--source", required=True)
    parser.add_argument("--preview", default="")
    parser.add_argument("--out", type=Path, default=Path.home() / "Downloads")
    args = parser.parse_args()
    configs = load_bindings(json.loads(args.bindings.read_text(encoding="utf-8-sig")),
                            args.deployment_file.read_text(encoding="utf-8-sig"), args.source, args.preview)
    for filename in write_packages(configs, args.out):
        print(filename)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as exc:
        raise SystemExit(str(exc))
