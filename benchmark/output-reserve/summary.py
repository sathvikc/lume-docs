#!/usr/bin/env python3
import json,statistics,sys
from pathlib import Path
full=json.loads(Path(sys.argv[1]).read_text());isolated=json.loads(Path(sys.argv[2]).read_text())
summary={'full':{},'isolated':{}}
for name,case in full['cases'].items():
    out=dict(sourceCount=case['sourceCount'],outputCount=case['outputCount'],commands={})
    for command,rows in case['samples'].items():
        med={}
        for variant in ('old','new'):
            measured=[r for r in rows if not r['warmup'] and r['variant']==variant];assert len(measured)==3
            med[variant]={key:statistics.median(values) for key,values in [('wallMs',[r['wallMs'] for r in measured]),('cpuMs',[r['userMs']+r['systemMs'] for r in measured]),('maxRssKiB',[r['maxRssKiB'] for r in measured])]}
        med['wallReductionPercent']=100*(1-med['new']['wallMs']/med['old']['wallMs'])
        out['commands'][command]=med
    summary['full'][name]=out
for name,case in isolated.items():
    summary['isolated'][name]={'paths':case['paths'],**{variant:statistics.median(r['msPerSequence'] for r in case['samples'] if not r['warmup'] and r['variant']==variant) for variant in ('old','new')}}
print(json.dumps(summary,indent=2))
