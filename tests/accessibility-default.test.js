// Static default guards, not a browser/assistive-technology conformance test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build} from '../src/index.js';

function luminance(hex){
    const rgb=hex.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16)/255);
    const linear=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
}
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
test('default light and dark theme text and focus token contrast meet static thresholds',async()=>{
    const css=await readFile(new URL('../src/theme.css',import.meta.url),'utf8');
    const themes=[...css.matchAll(/:root\{([^}]+)\}/g)].map(match=>Object.fromEntries([...match[1].matchAll(/--(bg|text|muted|accent|panel):#([a-f0-9]{3}|[a-f0-9]{6})(?=;|$)/gi)].map(([,key,value])=>[key,value.length===3?[...value].map(v=>v+v).join(''):value])));
    assert.equal(themes.length,2);
    for(const theme of themes){
        for(const background of ['bg','panel'])for(const foreground of ['text','muted','accent'])assert.ok(contrast(theme[foreground],theme[background])>=4.5,`${foreground} on ${background}`);
        for(const background of ['bg','panel'])assert.ok(contrast(theme.accent,theme[background])>=3,'focus outline');
    }
    for(const selector of ['a:focus-visible','summary:focus-visible','pre:focus-visible','table:focus-visible','.search-controls :focus-visible'])assert.ok(css.includes(selector));
});

test('accessibility markup and keyboard-native controls do not need locale configuration',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-a11y-default-'));t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    await writeFile(path.join(root,'docs','index.md'),'# Home\n\n## Details\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nconsole.log(1)\n```\n');
    await writeFile(path.join(root,'docs','guide.md'),'# Guide\n');
    await build({search:true,navigation:[{title:'Start',pages:[{file:'index.md'},{file:'guide.md'}]}]},root);
    const read=file=>readFile(path.join(root,'dist-docs',file),'utf8');
    const page=await read('index.html'),search=await read('_search/index.html');
    assert.match(page,/<html lang="en">/);
    assert.match(page,/<a class="skip" href="#content">Skip to content<\/a>/);
    assert.equal((page.match(/id="content"/g)??[]).length,1);assert.match(page,/<main id="content">/);
    assert.match(page,/<nav aria-label="Documentation">/);assert.match(page,/<details open><summary>Start<\/summary>/);
    assert.match(page,/aria-current="page"/);assert.match(page,/<pre tabindex="0">/);assert.match(page,/<table tabindex="0">/);
    assert.match(search,/<label for="search-query">/);assert.match(search,/<input id="search-query" type="search"/);
    assert.match(search,/<button id="search-clear" type="button" data-onclick="clear">Clear<\/button>/);assert.match(search,/aria-live="polite" role="status"/);
    assert.match(search,/<div id="search-controls" hidden data-hidden="hideControls">/);assert.match(search,/<ul id="search-results">/);
});

test('version disclosure stays in flow and grouped navigation indentation follows inline direction',async()=>{
    const css=await readFile(new URL('../src/theme.css',import.meta.url),'utf8');
    const group=css.match(/\.nav-group ul\{([^}]+)\}/)[1],menu=css.match(/\.versions ul\{([^}]+)\}/)[1];
    assert.match(group,/padding-inline-start:\.6rem/);assert.doesNotMatch(group,/padding-left|padding-right/);
    assert.match(menu,/max-inline-size:100%/);assert.doesNotMatch(menu,/position:absolute|inset-inline|z-index|(^|;)\s*(left|right):/);
});

// A custom cross-axis alignment must not widen a mobile layout to the
// preferred size of a code/table/iframe child. Real browser fixture tests
// this separately; this is a deliberately small CSS contract guard.
test('mobile direct layout regions stay within the available inline size',async()=>{
    const css=await readFile(new URL('../src/theme.css',import.meta.url),'utf8');
    assert.match(css,/@media\(max-width:620px\)\{\.layout\{[^}]*display:flex[^}]*flex-direction:column[^}]*\}\.layout>nav,\.layout>main,\.layout>aside\{min-inline-size:0;max-inline-size:100%\}/);
});
