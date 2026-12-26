"""Stage a disposable static host copy, with separate scoped Pagefind indexes."""
import json, shutil, subprocess, sys
from pathlib import Path
from html import escape
root, stage, pagefind, label = sys.argv[1:5]
root, stage, pagefind = map(lambda x: Path(x).resolve(), (root,stage,pagefind))
assert not stage.exists(), "Use a fresh staging directory"
config=json.loads((root/'search-configs.json').read_text())[label]
base=config['base']
assert base in ('/','/project/') and label.endswith('-title')
shutil.copytree(root/'dist-docs',stage)
script=Path(__file__).with_name('search.mjs').read_text()
for collection in config['collections']:
    scope=collection['entry'].strip('/')
    assert scope in ('py3140','py3130')
    subprocess.run([str(pagefind),'--site',str(stage),'--glob',scope+'/**/*.html','--root-selector','article','--output-subdir',scope+'/_pagefind'],check=True)
    folder=stage/scope
    (folder/'search.mjs').write_text(script)
    (folder/'full-search.html').write_text(f'''<!doctype html><html lang="en" data-base="{escape(base)}" data-scope="{scope}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Full-text search {escape(collection['label'])}</title><link rel="stylesheet" href="{base}_lume/site.css"><script type="module" src="./search.mjs"></script></head><body><main class="search-page"><h1>Full-text search {escape(collection['label'])}</h1><p><a href="./_search/">Browse or search titles and headings</a></p><div id="controls" hidden><label for="query">Search prose</label><div class="search-controls"><input id="query" type="search" maxlength="128" autocomplete="off"><button id="clear" type="button">Clear</button></div></div><p id="status" role="status" aria-live="polite">Enter a term</p><ul id="results"></ul></main></body></html>''')
