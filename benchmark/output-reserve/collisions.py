#!/usr/bin/env python3
"""Compare actual installed first errors and previous output retention."""
import hashlib,json,subprocess,sys,tempfile
from pathlib import Path
old,new=map(lambda s:Path(s).resolve(),sys.argv[1:])

def run(cli,cwd,command):
    r=subprocess.run(['node',str(cli),command],cwd=cwd,capture_output=True,text=True,timeout=20)
    return dict(status=r.returncode,stdout=r.stdout,stderr=r.stderr)

def tree(root):
    return [(p.relative_to(root).as_posix(),hashlib.sha256(p.read_bytes()).hexdigest()) for p in sorted(root.rglob('*')) if p.is_file()]

cases=[
 ('file-first',{'A.TXT':'Asset','a.txt/index.md':'# Directory'},{}),
 ('directory-first',{'A.TXT/index.md':'# Directory','a.txt':'Asset'},{}),
 ('case-duplicate',{'Case.md':'# Upper','case.md':'# Lower'},{}),
 ('reserved-404',{'404.html/index.md':'# Reserved'},{}),
 ('reserved-manifest',{'manifest.json/index.md':'# Reserved'},{}),
 ('reserved-css',{'_lume/site.css/index.md':'# Reserved'},{}),
 ('search-collision',{'_search.md':'# Search'}, {'search':True}),
 ('redirect-collision',{'old.md':'# Old'}, {'redirects':{'/old/':'/'}}),
 ('download-collision',{'_downloads/sample.txt/source.txt':'duplicate'}, {'downloads':['sample.txt']}),
 ('unicode-path',{'café.md':'# Unsupported filename'},{}),
 ('sibling-control',{'alpha.txt':'Asset','alpha.txt-extra/index.md':'# Sibling','alpha2.txt':'Other'},{}),
]
result={}
for base in ('/','/project/'):
    rows={}
    for name,files,opts in cases:
        variants={}
        for label,cli in [('old',old),('new',new)]:
            with tempfile.TemporaryDirectory(prefix='lume-reserve-collision-') as d:
                root=Path(d);docs=root/'docs';docs.mkdir();(docs/'index.md').write_text('# Home\n');cfg=root/'lume.config.mjs';cfg.write_text('export default '+json.dumps({'base':base})+';\n')
                assert run(cli,root,'build')['status']==0
                before=tree(root/'dist-docs')
                for file,text in files.items():
                    output=docs/file;output.parent.mkdir(parents=True,exist_ok=True);output.write_text(text)
                (root/'sample.txt').write_text('Source download\n')
                cfg.write_text('export default '+json.dumps({'base':base,**opts})+';\n')
                check=run(cli,root,'check');build=run(cli,root,'build');after=tree(root/'dist-docs')
                expected=0 if name=='sibling-control' else 1
                assert check['status']==build['status']==expected,(name,check,build)
                if expected:assert before==after and check['stderr']==build['stderr'],(name,check,build)
                variants[label]=dict(check=check,build=build,retained=before==after,files=after)
        assert variants['old']==variants['new'],(base,name,variants)
        rows[name]=variants['new']
    result[base]=rows
print(json.dumps(result,indent=2))
