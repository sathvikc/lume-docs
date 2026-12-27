#!/usr/bin/env python3
"""Compare the frozen installed receipts, including exact output identities."""
import json
import sys
from pathlib import Path

a, b = [json.loads(Path(asserted).read_text()) for asserted in sys.argv[1:]]
assert a['fixtures'] == b['fixtures']
assert a['mounts'].keys() == b['mounts'].keys()
summary = {}
for base, x in a['mounts'].items():
    y = b['mounts'][base]
    assert x['files'] == y['files'] and len(x['rows']) == len(y['rows'])
    wrong = pairs = decoded = edits = 0
    for i, j in zip(x['rows'], y['rows']):
        if 'decodedImages' in i:
            assert i == j
            decoded += i['decodedImages']
            continue
        if 'editedAsset' in i:
            assert i['editedAsset'] == j['editedAsset'] and i['restored'] and j['restored']
            assert j['type'] == 'text/plain' and i['type'] == 'application/octet-stream'
            edits += 1
            continue
        pairs += 1
        assert {k:v for k,v in i.items() if k not in ('type','head')} == {k:v for k,v in j.items() if k not in ('type','head')}
        assert i['type'] == i['head'] and j['type'] == j['head']
        wrong += i['type'] != j['type']
    assert len(x['files']) == 36 and pairs == 93 and wrong == 54 and edits == 1
    assert decoded in (0, 63)
    summary[base] = dict(identicalFiles=len(x['files']),pairsPerVersion=pairs,correctedPairs=wrong,
                         editedAssetPairsCorrected=edits,decodedImagesPerVersion=decoded)
print(json.dumps(summary,indent=2))
