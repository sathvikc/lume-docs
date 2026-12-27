// Synthetic but useful migration control: native heading slug/links when
// rendered math includes accessible TeX annotation.
import assert from 'node:assert/strict';import{mkdir,writeFile,readFile}from'node:fs/promises';import{spawnSync}from'node:child_process';import path from'node:path';
const [root,oldPkg,newPkg]=process.argv.slice(2).map(p=>path.resolve(p));const rows=[];
for(const [name,pkg] of [['baseline',oldPkg],['candidate',newPkg]]){
 const project=path.join(root,name);await mkdir(path.join(project,'docs'),{recursive:true});
 await writeFile(path.join(project,'docs/index.md'),'# Intro\n\n## Rate $f$\n\nAn expression.\n');
 const run=()=>spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),'build'],{cwd:project,encoding:'utf8'});
 const before=run();assert.equal(before.status,0,before.stderr);
 const html=await readFile(path.join(project,'dist-docs/index.html'),'utf8'),id=html.match(/<h2 id="([^"]+)"/)?.[1];assert.ok(id);
 await writeFile(path.join(project,'docs/index.md'),'# Intro\n\n[Existing bookmark](#rate-f)\n\n## Rate $f$\n\nAn expression.\n');
 const linked=run();rows.push({mode:name,id,existingBookmarkBuild:linked.status===0,retained:linked.status!==0?(await readFile(path.join(project,'dist-docs/index.html'),'utf8'))===html:null});
}
assert.equal(rows[0].id,'user-content-rate-f');assert.equal(rows[0].existingBookmarkBuild,true);
assert.notEqual(rows[1].id,rows[0].id);assert.equal(rows[1].existingBookmarkBuild,false);assert.equal(rows[1].retained,true);
console.log(JSON.stringify(rows,null,2));
