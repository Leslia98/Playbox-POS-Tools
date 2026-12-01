"""Rebuild the reviewed Git trees from the public patch, preserving existing script bytes."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

BASES = {
    'main': '283d00a668ada480a2358036e2a92b113d068339',
    'develop': 'cd776c5957063f444b0b846254c694f80314327d',
}
TREES = {
    'main': '2f95cb7175640c2b5bb5db9cea19987a044a13f7',
    'develop': '5c90b97c98a3ccbaecc595ca58a9e2df577ef8a0',
}

def prepare(repo, patch, indices):
    def git(*args, index=None, data=None):
        env = os.environ.copy()
        if index is not None:
            env['GIT_INDEX_FILE'] = str(indices / index)
        return subprocess.check_output(['git','-C',str(repo),*args], input=data, env=env)

    def revision(name):
        return git('rev-parse',name).decode().strip()

    def put(index, target, blob):
        git('update-index','--add','--cacheinfo','100644,'+blob+','+target,index=index)

    git('read-tree',BASES['main'],index='main')
    git('-c','core.autocrlf=false','apply','--cached','--whitespace=nowarn','--unidiff-zero','-',index='main',data=patch.read_bytes())
    names = git('diff','--cached','--name-only','-z',BASES['main'], index='main').decode().split('\0')[:-1]
    scripts = [n for n in names if '/' not in n and n.endswith('.user.js')]
    assert len(scripts) == 14
    assert set(names) == set(scripts) | {'README.md','hr27-stocktake/README.md','hr27-stocktake/client.user.js.in','hr27-stocktake/configure.html.in','hr27-stocktake/package.py','tools/package-suite.py'}
    roots = {n: git('rev-parse',':'+n,index='main').decode().strip() for n in names}
    git('read-tree',BASES['develop'],index='develop')
    for name, blob in roots.items():
        put('develop',name,blob)
    for branch in BASES:
        aliases = git('ls-tree','-r','--name-only',BASES[branch],'test').decode().splitlines()
        for alias in aliases:
            if alias.startswith('test/playbox-') and alias.endswith('.user.js'):
                put(branch,alias,roots[alias.split('/')[1]])
        tree = git('write-tree',index=branch).decode().strip()
        if tree != TREES[branch]:
            raise ValueError(f'{branch}: constructed tree {tree}, expected {TREES[branch]}')
        print(branch,tree)
    return git, revision

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('repo',type=Path); parser.add_argument('patch',type=Path)
    parser.add_argument('--publish',action='store_true')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        git,revision=prepare(args.repo.resolve(),args.patch.resolve(),Path(tmp).resolve())
        if args.publish:
            commits = {}
            for branch,base in BASES.items():
                tip=revision('refs/remotes/origin/'+branch)
                if tip == base:
                    commits[branch] = git('commit-tree',TREES[branch],'-p',base,'-m','Include HR27 stocktakes and clarify localized names across the userscript suite').decode().strip()
                elif revision(tip+'^{tree}') == TREES[branch] and revision(tip+'^') == base:
                    commits[branch] = tip
                else:
                    raise RuntimeError(f'{branch} changed since review')
            with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as output:
                for branch,commit in commits.items():
                    print(f'{branch}={commit}',file=output)
