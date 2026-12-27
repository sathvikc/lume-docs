#!/usr/bin/env python3
"""Check the exact vendored closure against the approved upstream packed artifact."""
import hashlib,json,re,sys,tarfile
from pathlib import Path
archive=Path(sys.argv[1]); root=Path(sys.argv[2]); meta=json.loads((root/'provenance.json').read_text());sha=lambda d:hashlib.sha256(d).hexdigest()
assert sha(archive.read_bytes())==meta['tarballSha256']
with tarfile.open(archive) as t:
    pkg=json.load(t.extractfile('package/package.json'));assert pkg['version']==meta['version']
    for key,name in meta['exports'].items():assert pkg['exports'][key]['default']=='./'+name
    closure=set();pending=list(meta['exports'].values())
    while pending:
        name=pending.pop()
        if name in closure:continue
        closure.add(name);data=t.extractfile('package/'+name).read().decode()
        # Pinned closure has ordinary static relative imports only.
        for dep in re.findall(r"^import .*? from ['\"]([^'\"]+)['\"]",data,re.M):
            assert dep.startswith('./');pending.append(str(Path(name).parent/dep))
    assert closure|{'LICENSE'}==set(meta['sha256'])
    for name,digest in meta['sha256'].items():
        data=t.extractfile('package/'+name).read();assert sha(data)==digest and (root/name).read_bytes()==data
    actual={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()};assert actual==closure|{'LICENSE','provenance.json'}
print(json.dumps(meta,indent=2))
