import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {build} from '../src/index.js';
import {labelTaskItem} from '../src/task-labels.js';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVZkAAAAASUVORK5CYII=','base64');

test('sanitized Markdown tasks get adjacent author text, respect nesting and retain native disabled state',async t=>{
    const root=await mkdtemp(path.join(tmpdir(),'lume-task-labels-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    await writeFile(path.join(root,'docs','pixel.png'),png);
    await writeFile(path.join(root,'docs','index.md'),[
        '# المهام','',
        '- [ ] أول **مهمة** مع [دليل](https://example.com).',
        '  - [x] Child ' + '\x60code\x60' + '.',
        '  - Ordinary child.',
        '- [x] Next task with ![a diagram](pixel.png).','',
        '## Loose tasks','',
        '- [ ] Loose text.','',
        '  Additional paragraph must not be the label.','',
        '- [x] First line  ',
        '  second line with <kbd>Ctrl</kbd>.','',
        '- [ ] ![図](pixel.png)','',
        '- [x] ![](pixel.png)','',
        '- [x] Entities: &quot; < &amp; &gt;','',
        '- Plain item <input type="checkbox" aria-label="injected" />',
        '',
        '- [ ] <input type="text" aria-label="injected" /> Real authored text.',
        '',
        '- [ ] Parent before nested fence.',
        '  \x60\x60\x60text','  hidden fence text','  \x60\x60\x60',
        '  Other run must not be the label.',
        '',
        '- [x] Parent before rule.',
        '  ***',
        '  Other rule run must not be the label.',
        '', '## Tight boundaries', '',
        '- [ ] Tight before fence.',
        '  ```text','  hidden tight text','  ```',
        '  Tight after fence must not be label.',
        '- [x] Tight before rule.',
        '  ***',
        '  Tight after rule must not be label.',
        '- [ ] ![one](pixel.png)![two](pixel.png)'
    ].join('\n'));

    for(const base of ['/','/project/']){
        await build({base,lang:'ar',dir:'rtl',inlineSemantics:true,search:'body'},root);
        const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
        const inputs=Array.from(html.matchAll(/<input\b(?:[^>'"]|"[^"]*"|'[^']*')*>/g),([value])=>value);
        const labels=inputs.map(value=>value.match(/aria-label="([^"]*)"/)?.[1]);
        assert.deepEqual(labels,[
            'أول مهمة مع دليل.','Child code.','Next task with a diagram .','Loose text.',
            'First line second line with Ctrl.','図',undefined,
            'Entities: &#x22; < &#x26; >','Real authored text.',
            'Parent before nested fence.','Parent before rule.',
            'Tight before fence.','Tight before rule.','one two'
        ]);
        assert.equal(inputs.length,14);
        assert.ok(inputs.every(input=>/\btype="checkbox"/.test(input)&&/\bdisabled\b/.test(input)));
        assert.deepEqual(inputs.map(input=>/\bchecked\b/.test(input)),[false,true,true,false,true,false,true,true,false,false,true,false,true,false]);
        assert.doesNotMatch(html,/injected|<label\b|aria-labelledby=".*task-/);
        assert.match(html,/<a href="https:\/\/example\.com\/">دليل<\/a>/);
        assert.match(html,/<html lang="ar" dir="rtl">/);
        assert.match(html,/<kbd>Ctrl<\/kbd>/);
        const search=await readFile(path.join(root,'dist-docs/_search/index.html'),'utf8');
        assert.doesNotMatch(search,/aria-label="أول/); // labels do not become duplicated indexed prose
    }
});

test('only leading generated task controls receive names; existing labels and hidden content remain respected',()=>{
    const el=(tagName,properties={},children=[])=>({type:'element',tagName,properties,children});
    const txt=value=>({type:'text',value});
    const cb=(properties={})=>el('input',{type:'checkbox',disabled:true,checked:false,...properties});
    const task=children=>el('li',{className:['task-list-item']},children);

    // The helper operates on sanitized HAST. Existing label attributes in a
    // valid upstream tree must not be overwritten, even though raw source
    // HTML cannot supply them in the standard Markdown pipeline.
    for(const props of [{ariaLabel:'Existing'},{ariaLabelledBy:['existing-id']}]){
        const input=cb(props);labelTaskItem(task([input,txt(' Name')]));
        assert.deepEqual(input.properties,{type:'checkbox',disabled:true,checked:false,...props});
    }
    for(const item of [
        el('li',{},[cb(),txt('Unrelated')]),
        el('li',{className:['other']},[cb(),txt('Unrelated')]),
        task([txt('No generated input')]),
        task([el('span',{},[txt('First non-input')]),cb(),txt(' Later')]),
        task([cb({type:'text'}),txt('Not checkbox')]),
        task([cb({disabled:false}),txt('Not generated disabled task')])
    ]){
        const before=structuredClone(item);labelTaskItem(item);assert.deepEqual(item,before);
    }

    const input=cb();
    labelTaskItem(task([
        input,txt(' Name '),
        el('span',{ariaHidden:true},[txt('hidden boolean')]),
        el('span',{ariaHidden:'true'},[txt('hidden string')]),
        el('img',{},[]), // missing alt stays empty rather than inventing a name
        el('img',{alt:'visible alternative'},[]),el('br'),
        el('strong',{},[txt('after break')]),
        el('ul',{},[el('li',{},[txt('child')])])
    ]));
    assert.equal(input.properties.ariaLabel,'Name visible alternative after break');
});
