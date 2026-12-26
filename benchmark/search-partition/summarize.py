"""Summarize browser receipts, independently check native ranking from static HTML."""
import hashlib, json, math, statistics, sys, unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from lxml import html
root=Path(sys.argv[1])
summary={}
def norm(s):
    return unicodedata.normalize('NFKC',s).lower()
def label(s):
    return norm(s).strip().removesuffix('()')
def median(values):
    return round(statistics.median(values),1)
for mount in ['root','project']:
    report=json.loads((root/(mount+'.json')).read_text())
    summary[mount]={'base':report['base'],'queries':report['queries'],'scopes':{}}
    for scope,modes in report['scopes'].items():
        path=root/('stage-'+mount)/scope/'_search/index.html'
        rows=[]
        for li in html.parse(str(path)).xpath('//*[@id="search-results"]/li'):
            a=li.xpath('./a')[0]; spans=a.xpath('span')
            rows.append((a.get('href'),norm(a.text_content()),label(spans[0].text_content().removeprefix('› ') if spans else a.text_content())))
        hits=0
        for i,(q,target) in enumerate(report['queries']):
            nq=norm(q).strip()
            matches=[r for r in rows if all(t in r[1] for t in nq.split())]
            matches.sort(key=lambda r:not(nq and r[2]==label(nq)))
            for run in modes['native']:
                assert [r[0] for r in matches[:5]]==[l[0] for l in run['steps'][i]['links']],(mount,scope,q)
            unique=list(dict.fromkeys(urlsplit(r[0]).path for r in matches))[:5]
            if target:
                hits+=report['base']+scope+'/'+target in unique
        record=summary[mount]['scopes'][scope]={'nativeDistinctPageHits':hits}
        for mode,runs in modes.items():
            warm=[s['elapsed'] for run in runs for s in run['steps'][1:]]
            record[mode]={
                'readyMedianMs':median(x['ready'] for x in runs),
                'firstVisibleMedianMs':median(x['firstVisible'] for x in runs),
                'warmP95Ms':round(sorted(warm)[math.ceil(.95*len(warm))-1],1),
                'readyBytes':[x['bytesReady'] for x in runs],
                'firstBytes':[x['firstBytes'] for x in runs],
                'endSequenceBytes':[x['steps'][-1]['bytes'] for x in runs],
                'queryTaskHits':[sum(s['hit'] is True for s in x['steps']) for x in runs],
                'negativeStatus':[x['steps'][10]['status'] for x in runs],
                'overflowSteps':sum(s['wide'] for x in runs for s in x['steps']),
                'runs':[{'readyMs':round(x['ready'],1),'firstMs':round(x['firstVisible'],1),
                    'steps':[{'ms':round(s['elapsed'],1),'bytes':s['bytes'],'status':s['status'],'hit':s['hit'],
                        'linksSHA256':hashlib.sha256(json.dumps(s['links'],ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
                        for s in x['steps']]} for x in runs]
            }
print(json.dumps(summary,ensure_ascii=False,separators=(',',':')))
