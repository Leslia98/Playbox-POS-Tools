"""Build browser-importable bundles and the complete offline download from one Git tree."""
from io import BytesIO
from pathlib import Path
import json
import re
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

def archive(files):
    stream=BytesIO()
    with ZipFile(stream,'w') as z:
        for name,data in files.items():
            entry=ZipInfo(name,(2026,11,30,0,0,0))
            entry.create_system=3
            entry.external_attr=0o100644<<16
            z.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=9)
    stream.seek(0)
    with ZipFile(stream) as z:
        assert z.testzip() is None and z.namelist()==list(files)
        assert all(z.read(n)==data for n,data in files.items())
    return stream.getvalue()

def build(repo, tree, dest):
    dest.mkdir(parents=True,exist_ok=True)
    def git(*args): return subprocess.check_output(['git','-C',str(repo),*args])
    def read(name): return git('show',tree+':'+name)
    names=sorted(n for n in git('ls-tree','--name-only',tree).decode().splitlines() if n.endswith('.user.js'))
    assert len(names)==13
    scripts={n:read(n) for n in names}
    for n,data in scripts.items():
        subprocess.run(['node','--check'],check=True,input=data)
        header=data.decode().split('// ==/UserScript==',1)[0]
        assert re.findall(r'^// @(?:updateURL|downloadURL)\s+(\S+)',header,re.M)==['https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/'+n]*2
        matches=re.findall(r'^// @match\s+(\S+)',header,re.M)
        assert matches and all(re.fullmatch(r'https://\*/(?:odoo|web|pos/ui)\*',p) for p in matches)
    def hr(name): return read('hr27-stocktake/'+name)
    models={key:hr(source).decode().replace('\r\n','\n') for key,source in [('client','client.user.js.in'),('receiver','receiver.gs.in')]}
    embedded=json.dumps(models,ensure_ascii=False).replace('<',r'\u003c')
    template=hr('configure.html.in').decode().replace('\r\n','\n')
    assert template.count('__PB_EMBEDDED_TEMPLATES__')==1
    hr_files={'configure.html':template.replace('__PB_EMBEDDED_TEMPLATES__',embedded).encode()}
    for name in ['README.md','background.gs','repair-formulas.gs']:
        hr_files[name]=hr(name)
    all_zip='Playbox-All-Userscripts.zip'
    bundles={all_zip:archive(scripts),'Playbox-HR27-Stocktake.zip':archive(hr_files)}
    for name,slugs in [('Playbox-POS-Tools.zip',['discount','transfer']),('Playbox-Inventory-Tools.zip',['fulfillment','replenishment','transfer'])]:
        files=['playbox-'+s+'.user.js' for s in slugs]
        bundles[name]=archive({f:scripts[f] for f in files})
    bundles['Playbox-Odoo-Universal.zip']=archive({all_zip:bundles[all_zip],**{'HR27-Stocktake/'+n:b for n,b in hr_files.items()}})
    assets={**scripts,**bundles,'usage-0.2.2.txt':read('usage-0.2.2.txt')}
    for n,b in assets.items(): (dest/n).write_bytes(b)
    assert len(assets)==19
    print('Verified',len(scripts),'userscripts and',len(bundles),'ZIP downloads.')

if __name__=='__main__':
    build(Path(sys.argv[1]).resolve(),sys.argv[2],Path(sys.argv[3]).resolve())
