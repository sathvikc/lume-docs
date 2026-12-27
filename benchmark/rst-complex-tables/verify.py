#!/usr/bin/env python3
"""Probe a single reviewed Docutils source; not a general converter."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from lxml import html

PIN = '2cfdc3fa4004522c20f582f7365e8f774b36d903'
SOURCE = 'docutils/docs/user/rst/cheatsheet.rst'
BLOB = '5cae0efcd98fb71712b7cff45d0020044cbaf9ba'
SOURCE_URL = f'https://github.com/docutils/docutils/blob/{PIN}/{SOURCE}'


def run(args, cwd, input=None, base='/'):
    result = subprocess.run(args, cwd=cwd, input=input, capture_output=True,
                            timeout=30, env={**os.environ, 'DOCUTILSCONFIG': '', 'BASE': base})
    if len(result.stdout) > 2 * 1024 * 1024 or len(result.stderr) > 128 * 1024:
        raise ValueError('Unexpected output size')
    return result


def metrics(data, container):
    root = html.fromstring(data).xpath(f'//{container}')[0]
    return dict(tables=len(root.xpath('.//table')), cells=len(root.xpath('.//th|.//td')),
                rowspan=len(root.xpath('.//*[@rowspan]')), colspan=len(root.xpath('.//*[@colspan]')),
                placeholders=root.text_content().count('[TABLE]'),
                native_ids={key: len(root.xpath('.//*[@id=$key]', key=key))
                            for key in ('footnote-1', 'cit2002', 'inline-internal-target')})


def main():
    source = Path(sys.argv[1])
    cli = Path(sys.argv[2]).resolve()
    if not source.is_file() or source.stat().st_size > 128 * 1024:
        raise ValueError('Expected a reviewed small source file')
    data = source.read_bytes()
    if hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest() != BLOB:
        raise ValueError('Source differs from the reviewed exact Git blob')
    with tempfile.TemporaryDirectory(prefix='rst-complex-') as tmp:
        work = Path(tmp)
        native = run([sys.executable, '-m', 'docutils', '--writer=html5', '--no-file-insertion',
                      '--no-raw', '--halt=warning'], work, data)
        assert native.returncode == 0, native.stderr.decode()
        direct = run(['pandoc', '--sandbox', '--fail-if-warnings', '-f', 'rst', '-t', 'gfm-raw_html',
                      '--wrap=none'], work, data)
        assert direct.returncode == 3 and not direct.stdout
        converted = run(['pandoc', '--sandbox', '--fail-if-warnings', '-f',
                         'html-native_divs-native_spans', '-t', 'gfm-raw_html', '--wrap=none'], work, native.stdout)
        assert converted.returncode == 0 and not converted.stderr
        original = converted.stdout.decode()
        source_dir = work / 'docs'
        source_dir.mkdir()
        page = source_dir / 'index.md'
        page.write_text(original)
        (work / 'lume.config.mjs').write_text("export default {title:'RST proof',source:'docs',outDir:'dist',base:process.env.BASE||'/'};\n")
        result = dict(source_commit=PIN, source_blob=BLOB, direct_status=direct.returncode,
                      direct_warnings=direct.stderr.decode().splitlines(), native=metrics(native.stdout, 'main'),
                      html_to_gfm_status=converted.returncode, mounts={})
        for base in ('/', '/manual/'):
            page.write_text(original)
            refusal = run(['node', str(cli), 'check', '--all-links'], work, base=base)
            assert refusal.returncode == 1 and not (work / 'dist').exists()
            # Intentional loss-only control; this is NOT a publishing recipe.
            # Replace the source-text link with its pinned source URL and make
            # the two now-dangling references plain text, not fake targets.
            edited = original.replace('(cheatsheet.rst)', f'({SOURCE_URL})')
            edited = edited.replace(r'[\[1\]](#footnote-1)', r'\[1\]').replace(r'[\[CIT2002\]](#cit2002)', r'\[CIT2002\]')
            assert edited != original
            page.write_text(edited)
            check = run(['node', str(cli), 'check', '--all-links'], work, base=base)
            build = run(['node', str(cli), 'build'], work, base=base)
            assert check.returncode == build.returncode == 0, (check.stderr, build.stderr)
            result['mounts'][base] = dict(unadapted_check=refusal.returncode,
                                           diagnostics=refusal.stderr.decode().splitlines(),
                                           loss_control_check=check.returncode, loss_control_build=build.returncode,
                                           article=metrics((work/'dist/index.html').read_bytes(), 'article'))
            # The next mount's negative control must start without output.
            import shutil
            shutil.rmtree(work/'dist')
        assert result['native'] == dict(tables=5, cells=124, rowspan=1, colspan=1, placeholders=0,
                                        native_ids={'footnote-1':1, 'cit2002':1, 'inline-internal-target':1})
        for mount in result['mounts'].values():
            assert mount['article'] == dict(tables=2, cells=90, rowspan=0, colspan=0, placeholders=3,
                                            native_ids={'footnote-1':0, 'cit2002':0, 'inline-internal-target':0})
        print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
