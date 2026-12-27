#!/usr/bin/env python3
"""Render actual measured medians; no simulated data or screenshots."""
from pathlib import Path
from html import escape
import json
here=Path(__file__).parent;r=json.loads((here.parent/'summary.json').read_text())
parts=['<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="620" viewBox="0 0 1280 620">','<rect width="100%" height="100%" fill="#111827"/>']
def text(x,y,value,color='#d1d5db',size=19,font='DejaVu Sans Mono'):
    parts.append(f'<text x="{x}" y="{y}" fill="{color}" font-family="{font}" font-size="{size}">{escape(str(value))}</text>')
text(30,46,'Lume Docs · Indexed output collision checks','#f9fafb',30,'DejaVu Sans')
text(30,78,'Actual installed 0.44.6 vs 0.44.7 · three paired fresh-process medians per workload','#cbd5e1',18,'DejaVu Sans')
parts.append('<rect x="25" y="105" width="1230" height="292" rx="12" fill="#1f2937"/>')
text(45,139,'Workload','#93c5fd');text(390,139,'Check old → new (ms)','#93c5fd');text(825,139,'Build old → new (ms)','#93c5fd')
labels={'real-root':'403 docs · root','real-mounted':'403 docs · mount','assets-1000':'1,000 assets · 1 page','assets-5000':'5,000 assets · 1 page','assets-10000':'10,000 assets · 1 page'}
for i,(key,label) in enumerate(labels.items()):
    y=180+i*46;case=r['full'][key]['commands'];text(45,y,label)
    for x,command in [(390,'check'),(825,'build')]:
        m=case[command];v=f"{m['old']['wallMs']:.0f} → {m['new']['wallMs']:.0f}   ({m['wallReductionPercent']:.1f}%)"
        text(x,y,v,'#86efac' if m['wallReductionPercent']>=10 else '#d1d5db')
parts.append('<rect x="25" y="414" width="1230" height="130" rx="12" fill="#1f2937"/>')
text(45,450,'Isolated registry only (not complete check/build)','#93c5fd',20)
for i,key in enumerate(['real-paths','assets-10000']):
    c=r['isolated'][key];text(45,482+i*38,f"{c['paths']:,} paths: {c['old']:.2f} → {c['new']:.2f} ms per sequence")
text(30,583,'All generated files matched byte-for-byte. Asset-heavy scaling is not a 10,000-page benchmark.', '#cbd5e1',17,'DejaVu Sans')
text(30,605,'Shared cloud host; no claim of universal speed or memory improvement.', '#cbd5e1',17,'DejaVu Sans')
parts.append('</svg>');(here/'measurements.svg').write_text('\n'.join(parts)+'\n')
