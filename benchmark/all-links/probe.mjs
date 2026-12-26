// Controlled independent failures on temporary copies of the actual pinned
// ten-version Lume.js documentation, not claimed upstream defects.
import assert from 'node:assert/strict';
import {cp,mkdtemp,readdir,readFile,writeFile,rm,symlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const [root,sub,cli,mode,output]=process.argv.slice(2);
assert.ok(root&&sub&&cli&&mode&&output);
const failures=[
    {id:'frontmatter-link',file:'latest/docs/README.md',prefix:'---\nlayout: home\nhero:\n  actions:\n    - text: Missing\n      link: diagnostic-frontmatter-missing.md\n---\n',destination:'diagnostic-frontmatter-missing.md',reason:'page or asset target not found',field:'hero.actions[0].link'},
    {id:'missing-page',file:'latest/docs/guides/installation.md',block:'[Missing](diagnostic-page-missing.md)',destination:'diagnostic-page-missing.md',reason:'page or asset target not found'},
    {id:'missing-fragment',file:'latest/docs/guides/faq.md',block:'[Missing heading](installation.md#diagnostic-missing-heading)',destination:'installation.md#diagnostic-missing-heading',reason:'heading fragment not found in target page'},
    {id:'missing-image',file:'latest/docs/guides/security.md',block:'![Missing](diagnostic-image-missing.png)',destination:'diagnostic-image-missing.png',reason:'image target not found'},
    {id:'external-image',file:'2.6/docs/guides/forms.md',block:'![Remote](https://diagnostic-user:diagnostic-secret@example.invalid/a.png)',destination:'(destination with @ omitted)',reason:'external images are not supported'},
    {id:'query',file:'2.3/docs/guides/installation.md',block:'[Query](installation.md?token=diagnostic-secret#installation)',destination:'installation.md?[query omitted]#installation',reason:'query strings are not supported in local links'},
    {id:'reference',file:'2.2/docs/guides/quick-start.md',block:'[Reference][diagnostic-ref]\n\n[diagnostic-ref]: diagnostic-reference-missing.md',destination:'diagnostic-reference-missing.md',reason:'page or asset target not found'},
    {id:'unsafe',file:'2.2/docs/guides/faq.md',block:'[Unsafe](javascript:alert%281%29)',destination:'(URL unavailable)',reason:'missing URL or removed by sanitizer'}
];
const hash=b=>createHash('sha256').update(b).digest('hex');
async function snapshot(dir,relative=''){
    const files={};for(const f of await readdir(path.join(dir,relative),{withFileTypes:true})){
        const name=path.join(relative,f.name);if(f.isDirectory())Object.assign(files,await snapshot(dir,name));else files[name]=hash(await readFile(path.join(dir,name)));
    }return files;
}
const run=(cwd,...args)=>{
    const r=spawnSync(process.execPath,[path.resolve(cli),...args],{cwd,encoding:'utf8',timeout:60000});
    assert.ifError(r.error);return {status:r.status,stdout:r.stdout,stderr:r.stderr};
};
const diagnosticLines=stderr=>stderr.split('\n').filter(x=>x.startsWith('Broken or unsafe URL in '));
const rows=[];
for(const [base,input] of [['/',root],['/lume-js/',sub]]){
    const project=await mkdtemp(path.join(os.tmpdir(),'lume-all-links-'));
    try{
        await cp(path.join(input,'content'),path.join(project,'content'),{recursive:true});
        const config=(await import(pathToFileURL(path.resolve(input,'lume.config.mjs')))).default;
        const latest=config.collections.find(c=>c.source==='content/latest');assert.ok(latest);latest.frontmatter=true;
        await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(config));
        const source=path.join(project,'content'),original=await snapshot(source),out=path.join(project,'dist-docs');
        assert.equal(run(project,'build').status,0);const before=await snapshot(out);
        const clean=run(project,'check');assert.equal(clean.status,0,clean.stderr);
        const declaredUnavailable=clean.stderr.split('\n').filter(x=>x.startsWith('Unavailable source link: '));
        const edits=[];
        for(const failure of failures){
            const file=path.join(source,failure.file),text=await readFile(file,'utf8');
            assert.ok(text.startsWith('# '),failure.file);
            const changed=failure.prefix?failure.prefix+text:text.replace(/^(#[^\n]*\n)/,'$1\n'+failure.block+'\n');
            assert.notEqual(changed,text);await writeFile(file,changed);
            const collection=config.collections.find(c=>failure.file.startsWith(c.source.slice('content/'.length)+'/'));
            const rel=failure.file.slice(collection.source.slice('content/'.length).length+1);
            const expected='Broken or unsafe URL in '+collection.label+' '+rel+(failure.field?' (frontmatter '+failure.field+')':':3:1')+': '+failure.destination+' ('+failure.reason+')';
            edits.push({...failure,file,text,expected});
        }
        const order=[];
        const first=run(project,'check');assert.equal(first.status,1);assert.equal(diagnosticLines(first.stderr).length,1);
        assert.deepEqual(await snapshot(out),before);
        if(mode==='baseline'){
            let current=first;const remaining=[...edits];
            while(remaining.length){
                const [line]=diagnosticLines(current.stderr);assert.equal(current.status,1);
                const edit=remaining.find(x=>x.expected===line);assert.ok(edit,'Unexpected first diagnostic: '+line);
                order.push({id:edit.id,message:line});await writeFile(edit.file,edit.text);
                remaining.splice(remaining.indexOf(edit),1);assert.deepEqual(await snapshot(out),before);
                current=run(project,'check');
            }
            assert.equal(current.status,0,current.stderr);
        }else{
            const all=run(project,'check','--all-links');assert.equal(all.status,1);assert.equal(diagnosticLines(all.stderr).length,edits.length,all.stderr);
            assert.doesNotMatch(all.stderr,/diagnostic-secret|diagnostic-user/);
            for(const line of diagnosticLines(all.stderr)){
                const edit=edits.find(x=>x.expected===line);assert.ok(edit,'Unexpected diagnostic: '+line);order.push({id:edit.id,message:line});
            }
            assert.equal(new Set(order.map(x=>x.id)).size,edits.length);
            assert.deepEqual(await snapshot(out),before);
            const invalidBuild=run(project,'build');assert.equal(invalidBuild.status,1);assert.deepEqual(diagnosticLines(invalidBuild.stderr),diagnosticLines(first.stderr));assert.deepEqual(await snapshot(out),before);
            for(const edit of edits)await writeFile(edit.file,edit.text);
            assert.equal(run(project,'check','--all-links').status,0);
            // A malformed prerequisite cannot produce a partial "all links" report.
            const firstEdit=edits[0],second=edits[1];
            await writeFile(firstEdit.file,'---\ntitle: Unclosed\n# Home\n');
            await writeFile(second.file,second.text.replace(/^(#[^\n]*\n)/,'$1\n'+second.block+'\n'));
            const malformed=run(project,'check','--all-links');assert.equal(malformed.status,1);assert.match(malformed.stderr,/Invalid frontmatter/);assert.equal(diagnosticLines(malformed.stderr).length,0);
            await writeFile(firstEdit.file,firstEdit.text);await writeFile(second.file,second.text);
            // Only a controlled local sentinel, never a private file.
            const sentinel=path.join(project,'sentinel.md');await writeFile(sentinel,'# Sentinel\n');
            const link=path.join(source,'latest','docs','diagnostic-symbolic.md');await symlink(sentinel,link);
            const unsafe=run(project,'check','--all-links');assert.equal(unsafe.status,1);assert.match(unsafe.stderr,/symlink|symbolic/i);assert.equal(diagnosticLines(unsafe.stderr).length,0);await rm(link);
        }
        assert.deepEqual(await snapshot(source),original);
        assert.deepEqual(await snapshot(out),before);
        const row={base,mode,controlledFailures:failures.length,failedChecks:mode==='baseline'?failures.length:1,checksIncludingFinalSuccess:mode==='baseline'?failures.length+1:2,order,declaredUnavailable,files:Object.keys(before).length,outputUnchanged:true,sourceRestored:true,...(mode==='baseline'?{}:{malformedPrerequisiteStopped:true,unsafeSymlinkStopped:true,buildFirstErrorOnly:true})};
        rows.push(row);console.log(JSON.stringify(row));
    }finally{await rm(project,{recursive:true,force:true});}
}
await writeFile(output,JSON.stringify(rows,null,2)+'\n');
