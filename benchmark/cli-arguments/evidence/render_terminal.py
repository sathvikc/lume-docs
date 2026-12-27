#!/usr/bin/env python3
"""Render the captured installed-CLI receipt as a legible terminal transcript."""
from html import escape
import json
from pathlib import Path
import textwrap

here = Path(__file__).parent
r = json.loads((here.parent / 'results.json').read_text())
width, height = 1400, 890
parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
         '<rect width="100%" height="100%" fill="#111827"/>']


def text(x, y, value, color='#d1d5db', size=19, family='DejaVu Sans Mono'):
    parts.append(f'<text x="{x}" y="{y}" fill="{color}" font-family="{family}" font-size="{size}">{escape(str(value))}</text>')


def panel(y, version, key):
    parts.append(f'<rect x="28" y="{y}" width="1344" height="355" rx="14" fill="#1f2937" stroke="#374151"/>')
    text(52, y+36, ("BEFORE  " if key=='before' else 'AFTER   ')+version, '#fbbf24' if key=='before' else '#86efac', 23)
    init = r['init'][key]
    build = r['mounts']['/'][key]
    row = y+76
    for cmd, entry in [('init docs-new', init), ('build --unknown', build['badBuild'])]:
        text(52, row, '$ lume-docs '+cmd, '#93c5fd'); row += 28
        for line in textwrap.wrap(entry['stdout'] or entry['stderr'], width=106, break_long_words=False, break_on_hyphens=False):
            text(52, row, line); row += 26
        text(52, row, f"exit: {entry['status']}", '#fca5a5' if entry['status'] else '#e5e7eb'); row += 25
        if cmd.startswith('init'):
            text(52, row, 'Files present: '+', '.join(init['files']), '#e5e7eb'); row += 36
        else:
            text(52, row, 'Config loaded: '+str(build['buildLoaded']).lower()+'   Previous output unchanged: '+str(build['unchanged']).lower(), '#86efac' if build['unchanged'] else '#fca5a5')

text(32, 48, 'Lume Docs · Reject unexpected CLI arguments', '#f9fafb', 30, 'DejaVu Sans')
text(32, 80, 'Captured installed CLI stdout/stderr and observed filesystem state; disposable projects.', '#cbd5e1', 18, 'DejaVu Sans')
panel(102, r['versions']['before'], 'before')
panel(477, r['versions']['after'], 'after')
text(32, 869, 'Actual root-mount receipt; long usage lines wrapped. The subpath replay produced the same outcomes.', '#cbd5e1', 17, 'DejaVu Sans')
parts.append('</svg>')
(here / 'terminal.svg').write_text('\n'.join(parts)+'\n')
