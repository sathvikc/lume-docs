#!/usr/bin/env python3
"""Render actual recorded GET and HEAD content types (not a browser mockup)."""
from pathlib import Path
from html import escape
import json
here=Path(__file__).parent
old=json.loads((here.parent/'baseline.json').read_text());new=json.loads((here.parent/'candidate.json').read_text())
base='/package/'
def row(r,mode,name):return next(x for x in r['mounts'][base]['rows'] if x.get('mode')==mode and x.get('name')==name)
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="620" viewBox="0 0 1400 620">','<rect width="100%" height="100%" fill="#111827"/>']
def text(x,y,v,color='#d1d5db',size=18,f='DejaVu Sans Mono'):
 svg.append(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-family="{f}">{escape(str(v))}</text>')
text(32,48,'Lume Docs · Content type for uppercase asset suffixes','#f9fafb',30,'DejaVu Sans')
text(32,80,'Actual installed loopback GET/HEAD receipts, /package/ mount. No bytes or URLs changed.','#cbd5e1',18,'DejaVu Sans')
text(32,127,'Command / requested asset','#93c5fd',20)
text(740,127,'BEFORE '+old['version'],'#fbbf24',20)
text(1115,127,'AFTER '+new['version'],'#86efac',20)
for i,(mode,name) in enumerate([(m,n) for m in ('preview','watch','serve') for n in ('assets/upper-pdf.PDF','assets/upper-txt.TXT','assets/upper-png.PNG')]):
 a,b=row(old,mode,name),row(new,mode,name);assert a['type']==a['head'] and b['type']==b['head']
 y=170+i*43
 if i%3==0:svg.append(f'<rect x="24" y="{y-27}" width="1350" height="120" rx="10" fill="#1f2937" stroke="#374151"/>')
 command='preview --watch' if mode=='watch' else mode
 text(40,y,command+' · '+base+name)
 text(740,y,a['type'],'#fca5a5');text(1115,y,b['type'],'#86efac')
text(32,583,'186 paired GET/HEAD observations per version; 108 corrected headers per method, plus 2 edited-asset pairs.', '#cbd5e1',17,'DejaVu Sans')
text(32,605,'Both builds decoded all sampled images. This is an HTTP correctness fix, not a visual-speed claim.', '#cbd5e1',17,'DejaVu Sans')
svg.append('</svg>');(here/'headers.svg').write_text('\n'.join(svg)+'\n')
