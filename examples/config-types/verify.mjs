// Run in a disposable consumer with the packed lume-docs package and pinned
// TypeScript 5.9.3 and typescript54@npm:typescript@5.4.5 installed.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(resolve('package.json'));
const {defaultMessages}=await import(pathToFileURL(require.resolve('lume-docs')));
const keys=Object.keys(defaultMessages).sort();
assert(keys.length>0); // Exact key parity is checked against the declaration below.
writeFileSync('dictionary.mts',`import type { MessageKey } from 'lume-docs';\nconst exact: Record<MessageKey, true> = ${JSON.stringify(Object.fromEntries(keys.map(k=>[k,true])))};\nvoid exact;\n`);
for(const name of ['typescript','typescript54']){
    const ts=require(name),compiler=require.resolve(name+'/bin/tsc');
    for(const [module,resolution] of [['NodeNext','NodeNext'],['ESNext','Bundler']]){
        execFileSync(process.execPath,[compiler,'--strict','--target','ES2022','--exactOptionalPropertyTypes','--allowJs','--checkJs','--noEmit','--module',module,'--moduleResolution',resolution,'positive.mts','negative.mts','positive.mjs','negative.mjs','dictionary.mts'],{stdio:'inherit'});
    }
    for(const ext of ['mjs','mts']){
        const file=resolve('completion.'+ext);
        for(const [fragment,expected] of [
            ["defineConfig({|})",['title','search','theme','collections','headingAliases','inlineSemantics','versionTopics']],
            ["check({},undefined,{|})",['allLinks']],
            ["serve({},undefined,{|})",['port','prerender']],
            ["defineConfig({theme:{|}})",['brand','logo','favicon','pageLinks','links','sourceLink']],
            ["defineConfig({messages:{|}})",keys],
            ["defineConfig({theme:{pageLinks(page){page.|; return []}}})",['file','route','title','collection']]
        ]){
            const source="import { defineConfig, check, serve } from 'lume-docs';\n"+fragment,
                position=source.indexOf('|'),value=source.replace('|','');
            writeFileSync(file,value);
            const host={
                getScriptFileNames:()=>[file],getScriptVersion:()=> '0',
                getScriptSnapshot:f=>ts.sys.fileExists(f)?ts.ScriptSnapshot.fromString(readFileSync(f,'utf8')):undefined,
                getCurrentDirectory:()=>process.cwd(),
                getCompilationSettings:()=>({strict:true,allowJs:true,checkJs:true,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext}),
                getDefaultLibFileName:opts=>ts.getDefaultLibFilePath(opts),
                fileExists:ts.sys.fileExists,readFile:ts.sys.readFile,readDirectory:ts.sys.readDirectory,
                directoryExists:ts.sys.directoryExists,getDirectories:ts.sys.getDirectories,
            };
            const service=ts.createLanguageService(host);
            const entries=service.getCompletionsAtPosition(file,position,{}).entries.map(e=>e.name);
            for(const key of expected)assert(entries.includes(key),name+' '+ext+' '+fragment+' missing '+key);
            service.dispose();
        }
    }
    console.log(ts.version+': strict JS/TS in NodeNext/Bundler; both JS and TS completion probes passed');
}
