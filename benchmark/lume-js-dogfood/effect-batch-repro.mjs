// Minimal actual upstream 2.8.0 runtime reproduction (not a proposed patch).
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const logs=[],ctx=vm.createContext({console:{warn:(...a)=>logs.push(a.join(' ')),error:(...a)=>logs.push(a.join(' '))},queueMicrotask,setTimeout});
vm.runInContext(await readFile(new URL('../../vendor/lume-js/lume.global.js',import.meta.url),'utf8'),ctx);
vm.runInContext(`const store=Lume.state({query:'',items:[]});let calls=0,reads=0;
store.$subscribe('items',()=>{void store.items;reads++});
Lume.effect(()=>{const q=store.query;calls++;Lume.batch(()=>{store.items=[q]})});
store.query='value';queueMicrotask(()=>{globalThis.observed={calls,reads,items:store.items}})`,ctx);
await new Promise(resolve=>setTimeout(resolve,20));
console.log(JSON.stringify({observed:ctx.observed,logs,total:logs.length},null,2));
