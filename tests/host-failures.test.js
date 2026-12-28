import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdir, mkdtemp, lstat, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build, check, normalizeConfig, serve } from '../src/index.js';
import { marker, markerText, ownedOutput, replaceOutput } from '../src/output.js';
import { fingerprintPath, watchPreview } from '../src/watch-preview.js';
import { listenDocs } from '../src/serve.js';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

async function project(t) {
    const base = await mkdtemp(path.join(tmpdir(), 'lume-docs-host-'));
    t.after(() => rm(base, { recursive: true, force: true }));
    const root = path.join(base, 'project');
    await mkdir(path.join(root, 'docs'), { recursive: true });
    await writeFile(path.join(root, 'docs/index.md'), '# Original');
    return { base, root, out: path.join(root, 'dist-docs') };
}

test('a failed first output rename leaves the published directory and candidate staging intact', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const old = await ownedOutput(out);
    const page = await readFile(path.join(out, 'index.html'));
    const stage = await mkdtemp(path.join(root, 'candidate-'));
    const cause = Object.assign(new Error('Filesystem refused rename'), { code: 'EACCES' });
    await assert.rejects(replaceOutput(root, out, stage, old, async from => {
        assert.equal(from, out);
        throw cause;
    }), error => error === cause);
    assert.deepEqual(await readFile(path.join(out, 'index.html')), page);
    assert.equal((await ownedOutput(out)).ino, old.ino);
    await writeFile(path.join(stage, 'not-replaced'), 'still present');
});

test('an outdated output owner cannot replace a newer owned directory', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const old = await ownedOutput(out);
    await rename(out, path.join(root, 'old'));
    await mkdir(out);
    await writeFile(path.join(out, marker), markerText);
    await writeFile(path.join(out, 'index.html'), 'Newer site');
    const stage = await mkdtemp(path.join(root, 'candidate-'));
    await assert.rejects(replaceOutput(root, out, stage, old), /Output changed during build/);
    assert.equal(await readFile(path.join(out, 'index.html'), 'utf8'), 'Newer site');
});

test('watch snapshots ignore hidden files and never follow paths outside the project', async t => {
    const { base, root } = await project(t);
    const directory = path.join(root, 'docs');
    await writeFile(path.join(directory, '.cache'), 'private data in a hidden file');
    const snapshot = await fingerprintPath(root, directory, true);
    assert.doesNotMatch(JSON.stringify(snapshot), /\.cache|private data/);
    await assert.rejects(fingerprintPath(root, path.join(base, 'unrelated')), /outside project/);
    const external = path.join(base, 'unrelated');
    await writeFile(external, 'leave this file alone');
    assert.equal(await readFile(external, 'utf8'), 'leave this file alone');
});

test('serve reports an occupied port before returning a handle and the existing server keeps running', async t => {
    const { root } = await project(t);
    const first = await serve({}, root, { port: 0 });
    t.after(() => first.close());
    const existing = new URL(first.url);
    await assert.rejects(serve({}, root, { port: Number(existing.port) }), { code: 'EADDRINUSE' });
    const response = await fetch(first.url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Original/);
});

test('build removes a failed stage and its lock without touching the last good HTML', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const page = await readFile(path.join(out, 'index.html'));
    await writeFile(path.join(root, 'docs/index.md'), '# Candidate');
    const original = fs.chmod;
    const denied = Object.assign(new Error('Host could not set stage permissions'), { code: 'EACCES' });
    const changeMode = t.mock.method(fs, 'chmod', (file, mode) => {
        if (String(file).startsWith(path.join(root, '.lume-stage-'))) return Promise.reject(denied);
        return original(file, mode);
    });
    syncBuiltinESMExports();
    try {
        await assert.rejects(build({}, root), error => error === denied);
        assert.deepEqual(await readFile(path.join(out, 'index.html')), page);
        assert.deepEqual((await readdir(root)).sort(), ['dist-docs', 'docs']);
    } finally {
        changeMode.mock.restore();
        syncBuiltinESMExports();
    }
    await build({}, root);
    assert.match(await readFile(path.join(out, 'index.html'), 'utf8'), /Candidate/);
});

test('an unavailable project lock is not reported as a competing build', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const original = fs.mkdir;
    const expected = Object.assign(new Error('Host could not create project lock'), { code: 'EROFS' });
    const makeDir = t.mock.method(fs, 'mkdir', (file, options) => {
        if (file === path.join(root, '.lume-build-lock')) return Promise.reject(expected);
        return original(file, options);
    });
    syncBuiltinESMExports();
    try {
        await assert.rejects(build({}, root), error => error === expected);
        assert.match(await readFile(path.join(out, 'index.html'), 'utf8'), /Original/);
    } finally {
        makeDir.mock.restore();
        syncBuiltinESMExports();
    }
});

test('serve chooses default loopback port and can deliver legacy entry output', async t => {
    const { root } = await project(t);
    const ports = [];
    const bind = http.Server.prototype.listen;
    // Assert the requested default without taking 4173 away from another local
    // preview. Keep the actual Node server and use an available loopback port.
    const redirectListen = t.mock.method(http.Server.prototype, 'listen', function(port, host, ...rest) {
        ports.push([port, host]);
        return bind.call(this, 0, host, ...rest);
    });
    try {
        const handle = await serve({ legacySpa: true }, root);
        try {
            assert.deepEqual(ports, [[4173, '127.0.0.1']]);
            assert.match(await (await fetch(handle.url)).text(), /function legacyDestination/);
        } finally {
            await handle.close();
        }
    } finally {
        redirectListen.mock.restore();
    }
});

test('source inventory order is stable even when a host returns directory entries backwards', async t => {
    const { root } = await project(t);
    const docs = path.join(root, 'docs');
    await writeFile(path.join(docs, 'A.md'), '# Earlier');
    await writeFile(path.join(docs, 'Z.md'), '# Later');
    const original = fs.readdir;
    const readDirectory = t.mock.method(fs, 'readdir', async (file, config) => {
        const entries = await original(file, config);
        return file === docs && config?.withFileTypes
            ? entries.sort((a, b) => a.name < b.name ? 1 : a.name > b.name ? -1 : 0) : entries;
    });
    syncBuiltinESMExports();
    try {
        const { inspectSource } = await import('../src/inspect.js');
        const result = await inspectSource('docs', root);
        assert.deepEqual(result.files.map(({ path: name }) => name), ['A.md', 'Z.md', 'index.md']);
    } finally {
        readDirectory.mock.restore();
        syncBuiltinESMExports();
    }
});

test('a real directory passes ownership checks, but a directory symlink remains excluded', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const directory = await lstat(out);
    assert.equal(directory.isDirectory(), true);
    assert.equal(directory.isSymbolicLink(), false);
    const alias = path.join(root, 'output-alias');
    await symlink(out, alias, 'dir');
    const link = await lstat(alias);
    assert.equal(link.isDirectory(), false);
    assert.equal(link.isSymbolicLink(), true);
    await assert.rejects(ownedOutput(alias), /Refusing to replace/);
    const signature = await fingerprintPath(root, alias, true);
    assert.equal(signature[0], alias);
    assert.equal(JSON.stringify(signature).includes('index.html'), false);
    assert.match(await readFile(path.join(out, 'index.html'), 'utf8'), /Original/);
});

test('replacement stops if a different output appears after backing up the prior site', async t => {
    const { root, out } = await project(t);
    await build({}, root);
    const page = await readFile(path.join(out, 'index.html'));
    const old = await ownedOutput(out);
    const stage = await mkdtemp(path.join(root, 'candidate-'));
    let backup;
    await assert.rejects(replaceOutput(root, out, stage, old, async (from, to) => {
        assert.equal(from, out);
        backup = to;
        await rename(from, to);
        await mkdir(out);
        await writeFile(path.join(out, 'keep.txt'), 'another program owns this folder');
    }), error => {
        assert.match(error.message, /previous site preserved/);
        assert.match(error.cause?.message ?? '', /Output appeared during build/);
        return true;
    });
    assert.deepEqual(await readFile(path.join(backup, 'index.html')), page);
    assert.equal(await readFile(path.join(out, 'keep.txt'), 'utf8'), 'another program owns this folder');
});

async function withBuiltin(t, namespace, key, replacement, run) {
    const mock = t.mock.method(namespace, key, replacement(namespace[key]));
    syncBuiltinESMExports();
    try { return await run(); }
    finally { mock.mock.restore(); syncBuiltinESMExports(); }
}

test('a denied output realpath fails checking configured downloads, rather than assuming an absent output', async t => {
    const { root, out } = await project(t);
    await writeFile(path.join(root,'public-example.txt'),'an intentional public download');
    const failure = Object.assign(new Error('Host denied output path lookup'), { code: 'EACCES' });
    const config = { downloads: ['public-example.txt'] };
    await withBuiltin(t,fs,'realpath',real=>(file,...args)=>file===out?Promise.reject(failure):real(file,...args),async()=>{
        await assert.rejects(check(config,root),error=>error===failure);
    });
    assert.equal((await check(config,root)).pages,1);
});

test('output ownership preserves unexpected filesystem errors rather than treating them as missing output',async t=>{
    const {out}=await project(t);
    const error=Object.assign(new Error('Output stat denied'),{code:'EACCES'});
    await withBuiltin(t,fs,'lstat',stat=>(file,...args)=>file===out?Promise.reject(error):stat(file,...args),async()=>{
        await assert.rejects(ownedOutput(out),reason=>reason===error);
    });
    assert.equal(await ownedOutput(out),null);
});

test('an ownership change between the checks leaves both old and new directories untouched',async t=>{
    const {root,out}=await project(t);
    await build({},root);
    const prior=await ownedOutput(out), stage=await mkdtemp(path.join(root,'candidate-'));
    const moved=path.join(root,'previous-owner');
    await withBuiltin(t,fs,'mkdtemp',make=>async(prefix,...args)=>{
        const dir=await make(prefix,...args);
        if(prefix===path.join(root,'.lume-old-')){
            await rename(out,moved);
            await mkdir(out);
            await writeFile(path.join(out,marker),markerText);
            await writeFile(path.join(out,'index.html'),'new directory');
        }
        return dir;
    },async()=>{
        await assert.rejects(replaceOutput(root,out,stage,prior),/Output changed during build/);
    });
    assert.equal(await readFile(path.join(out,'index.html'),'utf8'),'new directory');
    assert.match(await readFile(path.join(moved,'index.html'),'utf8'),/Original/);
});

test('an output server does not render after a host destroys the response',async t=>{
    let renderAttempts=0;
    await withBuiltin(t,http,'createServer',create=>(...args)=>{
        const server=create(...args);
        server.prependListener('request',(_req,res)=>res.destroy());
        return server;
    },async()=>{
        const files=new Map([['index.html',()=>{renderAttempts++;return Buffer.from('Should not render');}]]);
        const handle=await listenDocs({base:'/',entry:'/',files,port:0});
        try {
            await assert.rejects(fetch(handle.url),/fetch failed/);
            assert.equal(renderAttempts,0);
        } finally {
            await handle.close();
        }
    });
});

test('an output server does not send bytes when the host closes its socket mid-layout',async t=>{
    let response,renderAttempts=0;
    await withBuiltin(t,http,'createServer',create=>(...args)=>{
        const server=create(...args);
        server.prependListener('request',(_req,res)=>{response=res;});
        return server;
    },async()=>{
        const files=new Map([['index.html',()=>{
            renderAttempts++;
            response.destroy();
            return Buffer.from('Do not send after abort');
        }]]);
        const handle=await listenDocs({base:'/',entry:'/',files,port:0});
        try {
            await assert.rejects(fetch(handle.url),/fetch failed/);
            assert.equal(renderAttempts,1);
        } finally {
            await handle.close();
        }
    });
});

test('closing an already stopped host clears the retained snapshot and reports the host error',async t=>{
    let host;
    await withBuiltin(t,http,'createServer',create=>(...args)=>{host=create(...args);return host;},async()=>{
        const files=new Map([['index.html',Buffer.from('Snapshot')]]);
        const handle=await listenDocs({base:'/',entry:'/',files,port:0});
        assert.equal((await fetch(handle.url)).status,200);
        await new Promise((resolve,reject)=>{host.close(error=>error?reject(error):resolve());host.closeAllConnections();});
        await assert.rejects(handle.close(),{code:'ERR_SERVER_NOT_RUNNING'});
        assert.equal(files.size,0);
    });
});

test('a watched path can lose a directory ancestor during a scan',async t=>{
    const {root}=await project(t);
    const docs=path.join(root,'docs'), page=path.join(docs,'index.md'), backup=path.join(root,'old-docs');
    await withBuiltin(t,fs,'lstat',stat=>async (file,...args)=>{
        if(file===page){
            await rename(docs,backup);
            await writeFile(docs,'no longer a directory');
        }
        return stat(file,...args);
    },async()=>{
        assert.deepEqual(await fingerprintPath(root,page),['missing',page]);
    });
    assert.match(await readFile(path.join(backup,'index.md'),'utf8'),/Original/);
});

test('a failed watch scan keeps the old build and recovers on the next valid edit', {timeout:10000}, async t=>{
    const {root,out}=await project(t);
    const docs=path.join(root,'docs'), page=path.join(docs,'index.md');
    const config={};
    const normalized=await normalizeConfig(config,root);
    const host=http.createServer((_request,response)=>response.end());
    const listening=once(host,'listening');
    host.listen(0,'127.0.0.1');
    await listening;
    let blocked=false;
    const errors=[];
    const report=t.mock.method(console,'error',(...args)=>errors.push(args.join(' ')));
    try {
        await withBuiltin(t,fs,'lstat',stat=>(file,...args)=>blocked&&file===docs
            ? Promise.reject(Object.assign(new Error('Host scan denied'),{code:'EACCES'}))
            : stat(file,...args),async()=>{
            await watchPreview(config,normalized,async()=>host);
            blocked=true;
            const deadline=Date.now()+5000;
            while(!errors.some(line=>line.includes('Preview could not scan sources: Host scan denied'))&&Date.now()<deadline)await sleep(50);
            assert.ok(errors.some(line=>line.includes('Preview could not scan sources: Host scan denied')));
            assert.match(await readFile(path.join(out,'index.html'),'utf8'),/Original/);
            blocked=false;
            await writeFile(page,'# Recovered');
            let html;
            do {
                html=await readFile(path.join(out,'index.html'),'utf8').catch(error=>error.code==='ENOENT'?'':Promise.reject(error));
                if(/Recovered/.test(html))break;
                await sleep(50);
            } while(Date.now()<deadline);
            assert.match(html,/Recovered/);
        });
    } finally {
        report.mock.restore();
        if(host.listening){
            const closed=once(host,'close');
            host.close();
            await closed;
        }
    }
});
