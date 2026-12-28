import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {searchNavigation} from '../src/search-navigation.js';

// Exercise the shared helper's state contract and degraded browser mode.
// Real browser history and focus are tested by the separate installed probe.
function model(body,state=null,nav='back_forward',restricted=false){
    const source=`
    const history={state:${JSON.stringify(state)},writes:[],replaceState(...args){
        if(${restricted})throw Error('Not allowed');
        this.writes.push(args);this.state=args[0];
    }};
    const location={pathname:'/docs/_search/'};
    const performance={getEntriesByType:()=>[{type:${JSON.stringify(nav)}}]};
    const listeners={},addEventListener=(name,fn)=>listeners[name]=fn;
    const input={value:'',focus(){this.focused=true;},addEventListener(name,fn){this[name]=fn;}};
    const clear={addEventListener(name,fn){this[name]=fn;}};
    const document={body:{},getElementById:()=>clear};document.activeElement=document.body;
    const link={target:'',hasAttribute:()=>false,getAttribute:()=>'/docs/page/#part',closest:selector=>selector==='a'?link:row,focus(){document.activeElement=this;}};
    const row={hidden:false,querySelector:()=>link};
    const list={children:[row],contains:()=>true,addEventListener(name,fn){this[name]=fn;}};
    const filtered=[];let query='';
    const store={get query(){return query;},set query(value){if(value!==query){query=value;input.value=value;filtered.push(value);}}};
    const click=(options={})=>list.click({target:link,button:0,detail:0,...options});
    ${searchNavigation.toString()}
    const adapter=searchNavigation(input,list,store);
    const rememberInput=input.input;input.input=()=>{rememberInput();store.query=input.value;};
    clear.click=()=>{adapter.clear();store.query='';input.focus();};
    ${body}
    `;
    return JSON.parse(vm.runInNewContext(source));
}
const path='/docs/_search/';
test('only ordinary result activation stores a bounded history entry; editing and clearing remove it',()=>{
    const result=model(`
        input.value='repeat() & +';input.input();click({ctrlKey:true});click({button:1});
        const typing=history.writes.length;
        click({detail:1});const mouse=history.state;
        click();const keyboard=history.state;
        input.value='other';input.input();input.value='again';input.input();
        const edits=history.writes.length;
        click();clear.click();
        JSON.stringify({typing,mouse,keyboard,edits,final:history.state,focused:input.focused,
            writes:history.writes.map(a=>a.length),filtered});
    `,{custom:'keep'});
    assert.equal(result.typing,0);
    assert.deepEqual(result.mouse,{custom:'keep',lumeDocsSearch:{path,query:'repeat() & +'}});
    assert.deepEqual(result.keyboard,{custom:'keep',lumeDocsSearch:{path,query:'repeat() & +',link:'/docs/page/#part'}});
    assert.equal(result.edits,3);assert.deepEqual(result.final,{custom:'keep'});
    assert.equal(result.focused,true);assert.ok(result.writes.every(n=>n===2));
});
test('cold and cached traversal restore the query, keyboard focus only on traversal',()=>{
    const saved={lumeDocsSearch:{path,query:'日本語',link:'/docs/page/#part'}};
    for(const nav of ['back_forward','reload']){
        const value=model(`
            const initial=[...filtered];input.value='';listeners.pageshow({persisted:false});
            JSON.stringify({initial,query:input.value,filtered,focused:document.activeElement===link});
        `,saved,nav);
        assert.deepEqual(value.initial,['日本語']);assert.equal(value.query,'日本語');
        assert.equal(value.focused,nav==='back_forward');
    }
    assert.deepEqual(model(`
        input.value='';listeners.pageshow({persisted:true});
        JSON.stringify({query:input.value,focused:document.activeElement===link});
    `,saved,'navigate'),{query:'日本語',focused:true});
});
test('unrecognized state and restricted history leave ordinary search usable',()=>{
    for(const saved of [
        {lumeDocsSearch:{path:'/other/_search/',query:'wrong'}},
        {lumeDocsSearch:{path,query:'x'.repeat(129)}},
        {lumeDocsSearch:{path,query:{bad:true}}},
        {lumeDocsSearch:{path,query:'   '}},
        'opaque'
    ]){
        const r=model(`JSON.stringify({query:input.value,filtered})`,saved);
        assert.deepEqual(r,{query:'',filtered:[]});
    }
    const r=model(`
        input.value='شيء';input.input();click();clear.click();
        JSON.stringify({filtered,focused:input.focused,writes:history.writes.length});
    `,null,'navigate',true);
    assert.deepEqual(r,{filtered:['شيء',''],focused:true,writes:0});
});

test('native search history may be absent, preserve other entries, and refuse alternate targets', t => {
    let clicked, typed, shown, writes = 0;
    const anchor = {
        target: '',
        hasAttribute(name) { return name === 'download' && this.download; },
        closest(selector) { return selector === 'a' ? this : row; },
        getAttribute() { return '/docs/page/'; },
        focus() { document.activeElement = this; }
    };
    const row = { hidden: false, querySelector: () => anchor };
    const list = {
        children: [row], contains: item => item === anchor,
        addEventListener: (event, fn) => { assert.equal(event, 'click'); clicked = fn; }
    };
    const input = { value: 'term', addEventListener: (event, fn) => { assert.equal(event, 'input'); typed = fn; } };
    const history = { state: null, replaceState(next) { this.state = next; writes++; } };
    const host = {
        history, location: { pathname: path }, performance: {},
        document: { body: {}, activeElement: {} },
        addEventListener(event, fn) { assert.equal(event, 'pageshow'); shown = fn; }
    };
    for (const [key, value] of Object.entries(host)) {
        const original = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
        t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    }
    const store = { query: '' };
    globalThis.history = undefined;
    const fallback = searchNavigation(input, list, store);
    typed();
    fallback.clear();
    assert.equal(clicked, undefined);
    assert.equal(shown, undefined);
    assert.equal(writes, 0);
    globalThis.history = history;

    const controller = searchNavigation(input, list, store);
    assert.equal(store.query, 'term');
    const click = options => clicked({ button: 0, detail: 1, target: anchor, ...options });
    for (const opts of [{ defaultPrevented: true }, { button: 1 }, { metaKey: true }, { ctrlKey: true },
        { shiftKey: true }, { altKey: true }, { target: {} }, { target: { closest: () => ({}) } }]) click(opts);
    row.hidden = true;
    click();
    row.hidden = false;
    anchor.download = true;
    click();
    anchor.download = false;
    anchor.target = '_blank';
    click();
    assert.equal(writes, 0);

    anchor.target = '_self';
    history.state = ['history owned by the host'];
    click();
    assert.equal(writes, 0);
    history.state = null;
    click({ detail: 0 });
    assert.deepEqual(history.state, { lumeDocsSearch: { path, query: 'term', link: '/docs/page/' } });
    input.value = '';
    shown({ persisted: true });
    assert.equal(input.value, 'term');
    assert.notEqual(document.activeElement, anchor, 'do not steal focus outside the document body');
    document.activeElement = document.body;
    shown({ persisted: true });
    assert.equal(document.activeElement, anchor);
    controller.clear();
    assert.equal(history.state, null);
    click({ target: { closest: () => null } });
    shown({ persisted: false });
    assert.equal(store.query, 'term');

    history.state = { retained: 'another feature', lumeDocsSearch: { path, query: 'term' } };
    input.value = '   ';
    click();
    assert.deepEqual(history.state, { retained: 'another feature' });
    Object.defineProperty(history, 'state', { get() { throw new Error('History is restricted'); } });
    assert.doesNotThrow(() => { controller.clear(); typed(); shown({ persisted: false }); });
});
