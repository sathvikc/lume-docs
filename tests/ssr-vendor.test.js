import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {renderDocument} from '../vendor/ssr/src/core/render.js';
import {escapeHtml} from '../vendor/ssr/src/core/utils.js';
import {localizedDocument} from '../src/language.js';

test('the vendored SSR closure matches its exact upstream provenance',async()=>{
    const root=new URL('../vendor/ssr/',import.meta.url);
    const meta=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
    const list=async(prefix='')=>{
        const files=[];
        for(const entry of await readdir(new URL(prefix,root),{withFileTypes:true})){
            const name=prefix+entry.name;
            if(entry.isDirectory())files.push(...await list(name+'/'));
            else{assert.ok(entry.isFile(),name);files.push(name);}
        }
        return files;
    };
    const files=(await list()).filter(file=>file!=='provenance.json').sort();
    // The four runtime modules and license are the entire vendor closure.
    assert.deepEqual(files,Object.keys(meta.sha256).sort());
    for(const [file,digest] of Object.entries(meta.sha256))assert.equal(createHash('sha256').update(await readFile(new URL(file,root))).digest('hex'),digest,file);
});

test('native SSR document direction and trusted slots retain the existing contract',()=>{
    const value='<img src=x onerror="alert(1)"> & \'';
    const expected=value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
    assert.equal(escapeHtml(value),expected);
    assert.equal(escapeHtml(value.repeat(512)),expected.repeat(512));
    const head='<title>'+escapeHtml(value)+'</title>',body='<main>'+escapeHtml(value.repeat(512))+'</main>';
    const doc=localizedDocument({lang:'ar',dir:'rtl'},{head,body});
    assert.equal(typeof doc,'string');
    assert.equal(doc,renderDocument({lang:'ar',htmlAttrs:{dir:'rtl'},head,body}));
    assert.match(doc,/^<!DOCTYPE html>\n<html lang="ar" dir="rtl">/);
    assert.ok(doc.includes(head)&&doc.includes(body));
    assert.doesNotMatch(doc,/<img|<script/);
    assert.equal(localizedDocument({lang:'en'},{head,body}),renderDocument({lang:'en',head,body}));
});
