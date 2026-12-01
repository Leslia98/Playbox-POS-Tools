"""Build public release downloads from the checkout and its localized userscript headers."""
import io
import re
import runpy
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]


def zip_files(entries):
    result = io.BytesIO()
    with ZipFile(result, 'w') as archive:
        for name, data in entries.items():
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(result) as archive:
        assert archive.testzip() is None and archive.namelist() == list(entries)
        assert all(archive.read(name) == data for name, data in entries.items())
    return result.getvalue()


def build(output):
    output.mkdir(exist_ok=True, parents=True)
    sources = sorted(ROOT.glob('playbox-*.user.js'))
    localized = {}
    content = {}
    for source in sources:
        data = source.read_bytes()
        header = data.decode().split('// ==/UserScript==', 1)[0]
        name = re.search(r'^// @name:zh-CN\s+([^\r\n]+)', header, re.M)[1]
        if re.search(r'[<>:"/\\|?*\x00-\x1f]', name) or name + '.user.js' in localized.values():
            raise ValueError('Ambiguous localized filename: '+name)
        localized[source.stem.removeprefix('playbox-').removesuffix('.user')] = name + '.user.js'
        content[name + '.user.js'] = data
        (output / source.name).write_bytes(data)
    full = 'Playbox-All-Userscripts.zip'
    (output / full).write_bytes(zip_files(dict(sorted(content.items()))))
    for bundle, keys in [('Playbox-Inventory-Tools.zip', ['fulfillment','replenishment','transfer']),
                         ('Playbox-POS-Tools.zip', ['discount','transfer'])]:
        (output / bundle).write_bytes(zip_files({localized[k]: content[localized[k]] for k in keys}))
    hr_zip = output / 'Playbox-HR27-Stocktake.zip'
    pack_stocktake = runpy.run_path(str(ROOT / 'hr27-stocktake/package.py'))['build']
    pack_stocktake(hr_zip)
    with ZipFile(hr_zip) as hr:
        complete = {full: (output / full).read_bytes()}
        for name in hr.namelist():
            complete['HR27-Stocktake/' + name] = hr.read(name)
    (output / 'Playbox-Odoo-Universal.zip').write_bytes(zip_files(complete))
    (output / 'usage-0.2.2.txt').write_bytes((ROOT / 'usage-0.2.2.txt').read_bytes())


if __name__ == '__main__':
    build(Path(sys.argv[1]).resolve())
