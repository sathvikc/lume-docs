import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../src/index.js';
import { rankSearch, searchEntries } from '../src/search-client.js';

const samples = {
    'index': '# Home\n\nChoose a guide.',
    tight: [
        '# Tight list', '', 'Page prose.', '',
        '- Lead-in before first heading.',
        '  ## First section',
        '  tightsectionterm and `tightinline`.',
        '  ```text',
        '  excludedfence',
        '  ```',
        '  ## Second section',
        '  secondsectionterm.',
        '- Other list prose.',
        '',
        '## Outside',
        'outsidelistterm.',
    ].join('\n'),
    loose: [
        '# Loose list', '', 'Page prose.', '',
        '- Lead-in before heading.', '',
        '  ## Loose section', '',
        '  loosesectionterm.', '',
        '  Another loose paragraph.',
    ].join('\n'),
    nested: [
        '# Nested list', '',
        '- Outer lead-in.',
        '  - Inner lead-in.',
        '    ## Inner section',
        '    innersectionterm.',
        '    - Child list prose.',
        '',
        '## Outside',
        'nestedcontrolterm.',
    ].join('\n'),
    control: [
        '# Normal page', '', 'ordinarypageterm.', '',
        '## Normal section', '', 'ordinarysectionterm and `ordinaryinline`.', '',
        '```text', 'ordinaryfenceonly', '```', '',
        'Prose with a note.[^note]', '',
        '[^note]: ordinaryfootnoteterm.',
    ].join('\n'),
};

function records(html) {
    return Array.from(html.matchAll(/<li[^>]*data-body="([^"]*)"[^>]*><a href="([^"]*)">([^<]*)(?: <span>› ([^<]*)<\/span>)?<\/a><\/li>/g),
        ([, body, url, title, heading]) => ({
            url, title: title.trim(), heading: heading ?? '',
            blocks: JSON.parse(body.replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
        }));
}

function hits(rows, query) {
    const entries = searchEntries(rows.map(row => ({
        text: [row.title, row.heading].join(' '), label: row.heading || row.title, blocks: row.blocks
    })), true);
    return rankSearch(entries,query,true).ordered.filter(row=>!row.hidden).map(row=>rows[row.id].url);
}

test('body search sends words beneath headings in tight, loose and nested lists to their sections',async t=>{
    const root=await mkdtemp(path.join(tmpdir(),'lume-docs-search-sections-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    for(const [name,body] of Object.entries(samples))await writeFile(path.join(root,'docs',name+'.md'),body);

    for(const [base,mode] of [['/','body'],['/project/','body-words']]){
        await build({base,search:mode},root);
        const html=await readFile(path.join(root,'dist-docs/_search/index.html'),'utf8');
        const rows=records(html);
        const prefix=base.slice(0,-1);
        for(const [query,route] of [
            ['tightsectionterm','/tight/#user-content-first-section'],
            ['tightinline','/tight/#user-content-first-section'],
            ['secondsectionterm','/tight/#user-content-second-section'],
            ['outsidelistterm','/tight/#user-content-outside'],
            ['loosesectionterm','/loose/#user-content-loose-section'],
            ['innersectionterm','/nested/#user-content-inner-section'],
            ['nestedcontrolterm','/nested/#user-content-outside'],
            ['ordinarypageterm','/control/'],
            ['ordinarysectionterm','/control/#user-content-normal-section'],
            ['ordinaryinline','/control/#user-content-normal-section'],
            ['ordinaryfootnoteterm','/control/#user-content-footnote-label'],
        ]){
            assert.deepEqual(hits(rows,query),[prefix+route],query+' at '+base);
        }
        for(const query of ['excludedfence','ordinaryfenceonly','tightsectionterm secondsectionterm'])assert.deepEqual(hits(rows,query),[],query);

        const scoped=route=>rows.find(row=>row.url===prefix+route).blocks;
        assert.ok(scoped('/tight/').includes('Lead-in before first heading.'));
        assert.ok(scoped('/tight/#user-content-second-section').includes('Other list prose.'));
        assert.ok(scoped('/loose/').includes('Lead-in before heading.'));
        assert.ok(scoped('/nested/').includes('Outer lead-in.'));
        assert.ok(scoped('/nested/').includes('Inner lead-in.'));
        assert.ok(scoped('/nested/#user-content-inner-section').includes('Child list prose.'));
    }
});
