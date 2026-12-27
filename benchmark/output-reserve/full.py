#!/usr/bin/env python3
"""Actual installed check/build with fixed real and synthetic asset-heavy inputs."""
from pathlib import Path
import hashlib,json,os,statistics,subprocess,sys,tempfile

old,new,real,mounted=map(lambda s:Path(s).resolve(),sys.argv[1:5]);measure=Path(__file__).with_name('measure.py').resolve()
def tree(path):
    rows=[]
    for file in sorted(path.rglob('*')):
        if file.is_file():rows.append([file.relative_to(path).as_posix(),hashlib.sha256(file.read_bytes()).hexdigest()])
    return rows

def run(cli,command,cwd):
    r=subprocess.run([sys.executable,str(measure),'node',str(cli),command],cwd=cwd,capture_output=True,text=True,timeout=130,check=True)
    data=json.loads(r.stdout);assert data['status']==0,data
    return data

with tempfile.TemporaryDirectory(prefix='lume-output-reserve-') as tmp:
    root=Path(tmp);scenarios=[('real-root',real),('real-mounted',mounted)]
    for n in (1000,5000,10000):
        cwd=root/f'assets-{n}';(cwd/'docs').mkdir(parents=True);(cwd/'docs/index.md').write_text('# Local asset index\n\nA single reading page with distinct tiny local text assets.\n')
        for i in range(n):
            folder=cwd/'docs'/'assets'/f'group-{i//50:04d}';folder.mkdir(parents=True,exist_ok=True)
            (folder/f'asset-{i:05d}.txt').write_text(f'Local fixture asset {i:05d}\n')
        scenarios.append((f'assets-{n}',cwd))
    result={'node':subprocess.check_output(['node','--version'],text=True).strip(),'cases':{}}
    for label,cwd in scenarios:
        source_dirs=cwd/'content' if label.startswith('real') else cwd/'docs';source_before=tree(source_dirs)
        if not label.startswith('real'):assert len(source_before)==int(label.split('-')[1])+1
        receipts={};frozen=None
        for command in ('check','build'):
            rows=[]
            for pair in range(4):
                order=[('old',old),('new',new)] if pair%2==0 else [('new',new),('old',old)]
                for variant,cli in order:
                    data=run(cli,command,cwd);data.update(pair=pair,variant=variant,warmup=pair==0);rows.append(data)
                    if command=='build':
                        files=tree(cwd/'dist-docs')
                        if frozen is None:frozen=files
                        else:assert files==frozen,(label,variant,pair)
                    print(label,command,pair,variant,round(data['wallMs']),file=sys.stderr,flush=True)
            receipts[command]=rows
        assert tree(source_dirs)==source_before
        manifest=hashlib.sha256(json.dumps(frozen,separators=(',',':')).encode()).hexdigest()
        result['cases'][label]={'sourceCount':len(source_before),'outputCount':len(frozen),'outputManifestSha256':manifest,'samples':receipts}
    print(json.dumps(result,indent=2))
