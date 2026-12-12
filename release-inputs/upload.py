from pathlib import Path
import re
import subprocess
import sys
folder, tag = Path(sys.argv[1]), sys.argv[2]
labels={'Playbox-All-Userscripts.zip':'14 份中文文件名脚本（可直接导入）',
        'Playbox-Odoo-Universal.zip':'完整包（含 HR27 配置工具）',
        'Playbox-HR27-Stocktake.zip':'HR27 盘点表配置工具',
        'Playbox-POS-Tools.zip':'商品折扣和内部调拨',
        'Playbox-Inventory-Tools.zip':'配货、补货和内部调拨',
        'usage-0.2.2.txt':'优惠与调货旧版说明'}
assets=[]
for f in sorted(folder.iterdir()):
    if f.name.endswith('.user.js'):
        head=f.read_text(encoding='utf8').split('// ==/UserScript==',1)[0]
        label=re.search(r'^// @name:zh-CN\s+([^\r\n]+)',head,re.M)[1]
    else: label=labels[f.name]
    assets.append(str(f)+'#'+label)
assert len(assets)==20
subprocess.run(['gh','release','upload',tag,'--clobber',*assets],check=True)
