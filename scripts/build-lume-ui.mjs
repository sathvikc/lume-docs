// Maintainer-only: reproduce the shared classic-script subset from the exact
// released tarball. Ordinary package installation and site builds do not run this.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import path from 'node:path';

const [tarball,bundler,output]=process.argv.slice(2).map(p=>path.resolve(p));
assert.ok(tarball&&bundler&&output,'Usage: node scripts/build-lume-ui.mjs <tarball> <esbuild/lib/main.js> <output>');
const meta=JSON.parse(await readFile(new URL('../vendor/lume-js/provenance.json',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(await readFile(tarball)),meta.tarballSha256);
const {build,version}=await import(pathToFileURL(bundler).href);
assert.equal(version,meta.build.esbuild);
const temp=await mkdtemp(path.join(os.tmpdir(),'lume-docs-ui-'));
try{
    execFileSync('tar',['-xzf',tarball,'-C',temp]);
    const source=path.join(temp,'package');
    assert.equal(hash(await readFile(path.join(source,'LICENSE'))),meta.sha256.LICENSE);
    assert.equal(hash(await readFile(path.join(source,'dist/lume.global.js'))),meta.upstreamGlobalSha256);
    const entry=[
        "export {state,batch,bindDom} from './src/index.js';",
        "export {repeat,watch} from './src/addons/index.js';",
        "export {on,stringAttr} from './src/handlers/index.js';"
    ].join('\n');
    const result=await build({stdin:{contents:entry,resolveDir:source},
        bundle:true,format:'iife',globalName:'Lume',target:'es2020',minify:true,
        legalComments:'none',banner:{js:'/*! Lume.js 2.8.0 (MIT), Lume Docs subset; see accompanying license. */'},
        write:false,metafile:true});
    const bytes=result.outputFiles[0].contents;
    await writeFile(output,bytes);
    console.log(JSON.stringify({esbuild:version,bytes:bytes.length,sha256:hash(bytes)},null,2));
}finally{await rm(temp,{recursive:true,force:true});}
