// Author-side conversion study, not an SVG sanitizer or an upload service.
import assert from 'node:assert/strict';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile, readdir, stat, unlink} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const [book, guide, cli, workspace, resvg, playwrightModule, chrome] = process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwrightModule));
const hash=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const read=async(root,file,expected)=>{const b=await readFile(path.join(root,file));assert.equal(blob(b),expected,file);return b;};
const sources=[
  {root:book,repo:'rust-lang/book',commit:'0dc9b6b273e51160f839868c1b8287a4e4221cec',license:['25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f','38634daab005dcffd47d8a68bd958c809fe2b59a']},
  {root:guide,repo:'rust-lang/rustc-dev-guide',commit:'20b304cc79992f6533bfd0342d5555c6b4294afb',license:['31aa79387f27e730e33d871925e152e35e428031','16fe87b06e802f094b3fbb0894b137bca2b16ef1']}
];
const cases=[
  {id:'ownership',source:0,md:'src/ch04-01-what-is-ownership.md',mdBlob:'aa8fc61b00c415da53ce62396ee2ff49c4cb2bb6',svg:'src/img/trpl04-01.svg',svgBlob:'314f53ba12577f5438480df019dd873b3c080197',type:'raw'},
  {id:'recursive',source:0,md:'src/ch15-01-box.md',mdBlob:'723d2c9364b08b57a2f82ca0b1fdc06ca5121e4e',svg:'src/img/trpl15-01.svg',svgBlob:'bbeef968a282b0e194f93a2fe56a144f6353d217',type:'raw'},
  {id:'async',source:0,md:'src/ch17-00-async-await.md',mdBlob:'8564b1e41d1c701f6217c1321716625955f8c111',svg:'src/img/trpl17-01.svg',svgBlob:'483bf7216d1fc2d3ed574ee5f9520587872cea40',type:'raw'},
  {id:'control-flow',source:1,md:'src/mir/debugging.md',mdBlob:'244e06c6f935bd1550e00181a9a63b09419217c0',svg:'src/mir/mir_cfg.svg',svgBlob:'70705ec0430b3bda049d57d4598ea82397b2f7bc',type:'markdown'},
  {id:'detailed',source:1,md:'src/mir/construction.md',mdBlob:'d6bc45d5d1a373d8ded21390af2bf07b8fc0fc3c',svg:'src/mir/mir_detailed.svg',svgBlob:'771e9e5dc0a79f5833b0aef10d7011dbba6e5c97',type:'link',alt:'Detailed diagram of MIR representations and lowering relationships'}
];
await mkdir(workspace); // exclusively new disposable workspace
for(const s of sources){
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:s.root,encoding:'utf8'}).trim(),s.commit);
  for(const [i,file] of ['LICENSE-MIT','LICENSE-APACHE'].entries()){
    const b=await read(s.root,file,s.license[i]);await writeFile(path.join(workspace,s.repo.split('/')[1]+'-'+file),b);
  }
}
const fontDir=process.env.SVG_PROBE_FONT_DIR??'/usr/share/fonts/truetype/liberation';
const fontNames=['LiberationSerif-Regular.ttf','LiberationSans-Regular.ttf','LiberationMono-Regular.ttf'];
const fontFiles=fontNames.map(name=>path.join(fontDir,name));
const fontHashes=Object.fromEntries(await Promise.all(fontFiles.map(async (file,i)=>[fontNames[i],hash(await readFile(file))])));
const resources=path.join(workspace,'empty-resources');await mkdir(resources);
const records=[];
for(const c of cases){
  const s=sources[c.source],md=(await read(s.root,c.md,c.mdBlob)).toString();
  const svg=await read(s.root,c.svg,c.svgBlob);
  const name=path.basename(c.svg), ref=c.svg.split('/').slice(c.source===0?1:2).join('/');
  let raw,alt=c.alt;
  if(c.type==='raw'){
    raw=md.match(/<img\b[^>]+>/gs).find(x=>x.includes('src="'+ref+'"'));
    alt=raw.match(/alt="([^"]+)"/s)[1].replace(/\s+/g,' ');
  }else{
    raw=md.split('\n').find(x=>x.includes(']('+name+')'));
    if(c.type==='markdown')alt=raw.match(/!\[([^\]]+)\]/)[1];
  }
  assert.ok(raw&&alt);
  // Fixed reviewed inputs only. Do not run this on arbitrary SVG files.
  const args=['--width','1600','--background','white','--resources-dir',resources,'--skip-system-fonts',
    ...fontFiles.flatMap(file=>['--use-font-file',file]),
    '--font-family',c.id==='control-flow'?'Liberation Mono':'Liberation Serif',
    '--serif-family','Liberation Serif','--sans-serif-family','Liberation Sans','--monospace-family','Liberation Mono','-','-c'];
  const render=()=>execFileSync(resvg,args,{cwd:workspace,input:svg,timeout:30000,maxBuffer:4*1024*1024});
  const png=render();assert.deepEqual(png,render());
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  assert.ok(width===1600&&height>0&&height<5000&&png.length>1000);
  const sourceUrl='https://github.com/'+s.repo+'/blob/'+s.commit+'/'+c.md;
  records.push({...c,raw,alt,name,svgBuffer:svg,png,sourceUrl,dimensions:[width,height],svgBytes:svg.length,pngBytes:png.length,pngSha256:hash(png)});
}
function command(cwd,...args){return spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',timeout:30000});}
function good(cwd,...args){const r=command(cwd,...args);assert.equal(r.status,0,r.stdout+r.stderr);return r.stdout;}
function bad(cwd,...args){const r=command(cwd,...args);assert.equal(r.status,1,r.stdout+r.stderr);return r.stdout+r.stderr;}
const active='<svg xmlns="http://www.w3.org/2000/svg" onload="document.title=\'unexpected SVG execution\'" width="20" height="20"><script>document.title="unexpected SVG execution"</script><rect width="20" height="20" fill="red"/><image href="https://example.invalid/active.svg" width="20" height="20"/></svg>';
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const result={renderer:execFileSync(resvg,['--version'],{encoding:'utf8'}).trim(),fontHashes,sources:sources.map(({repo,commit,license})=>({repo,commit,license})),assets:records.map(({id,md,mdBlob,svgBlob,name,dimensions,svgBytes,pngBytes,pngSha256,type})=>({id,md,mdBlob,svgBlob,name,dimensions,svgBytes,pngBytes,pngSha256,type})),mounts:[]};
try{
  for(const base of ['/','/manual/']){
    const root=path.join(workspace,base==='/'?'root':'sub'),docs=path.join(root,'docs');
    await mkdir(docs,{recursive:true});await mkdir(path.join(docs,'images'));
    const config={source:'docs',base,title:'Vector migration proof'};
    const conf=async(c=config)=>writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(c)+';\n');
    await conf();
    for(const c of records){
      const p=path.join(docs,c.id+'.md'),original='# '+c.id+'\n\n'+c.raw+'\n';
      const rel=c.svg.split('/').slice(c.source===0?1:2).join('/');
      await mkdir(path.dirname(path.join(docs,rel)),{recursive:true});
      await writeFile(path.join(docs,rel),c.svgBuffer);
      // Keep precisely one source reference under test in index.
      await writeFile(path.join(docs,'index.md'),original);
      assert.match(bad(root,'check'),/Unsupported content file/);
      await unlink(path.join(docs,rel));
      if(c.type==='raw'){
        good(root,'build');
        assert.doesNotMatch(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),/<article[\s\S]*?<img[^>]+\.svg/i);
      }else assert.match(bad(root,'check'),/not found|unsupported|unresolved/i);
      await writeFile(path.join(docs,'images',c.id+'.png'),c.png);
      await writeFile(p,'# '+c.id+'\n\n'+(c.type==='link'?'':'!['+c.alt+'](images/'+c.id+'.png)\n\n')+'[Open full-size PNG](images/'+c.id+'.png)\n\n[Original source]('+c.sourceUrl+')\n');
    }
    const index='# Example diagrams\n\n'+records.map(c=>'['+c.id+']('+c.id+'.md)').join('\n\n')+'\n';
    await writeFile(path.join(docs,'index.md'),index);
    await writeFile(path.join(docs,'active.svg'),active);
    assert.match(bad(root,'check'),/Unsupported content file/);
    await unlink(path.join(docs,'active.svg'));
    const negatives=[
      '![active](active.svg)','[active](active.svg)','![active](https://example.invalid/active.svg)','![active](images/../active.svg)'
    ];
    for(const rejected of negatives){
      await writeFile(path.join(docs,'index.md'),index+'\n'+rejected+'\n');assert.match(bad(root,'check'),/not found|unsupported|external images/i);
    }
    await writeFile(path.join(docs,'index.md'),index+'\n'+active+'\n\n<img src="active.svg" onerror="document.title=\'unexpected SVG execution\'">\n');
    await writeFile(path.join(root,'active.svg'),active);
    await conf({...config,theme:{logo:'active.svg'}});assert.match(bad(root,'check'),/asset/i);
    await conf();good(root,'check');good(root,'build');
    const artifact=path.join(root,'dist-docs'),output=await readdir(artifact,{recursive:true});
    assert.ok(!output.some(p=>/\.svg$/i.test(p)));
    const html=await readFile(path.join(artifact,'index.html'),'utf8');
    assert.doesNotMatch(html,/<svg\b|<script\b|onload=|onerror=|active\.svg/);
    const before=await Promise.all(output.filter(p=>!p.endsWith('/')).map(async p=>{const f=path.join(artifact,p);return (await stat(f)).isFile()?[p,hash(await readFile(f))]:null;}));
    good(root,'build');
    for(const row of before.filter(Boolean))assert.equal(hash(await readFile(path.join(artifact,row[0]))),row[1]);
    const reservation=createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));
    const server=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    const origin='http://127.0.0.1:'+port,home=origin+base;
    try{
      for(let n=0;n<100;n++){try{if((await fetch(home)).ok)break;}catch{}await delay(50);}
      const row={base,baselineRawMissing:3,baselineMarkdownRejected:2,sourceInventoryRejections:6,negativeChecks:5,outputFiles:before.filter(Boolean).length,checks:[]};
      for(const javaScriptEnabled of [false,true]){
        for(const width of [320,1280]){
          const ctx=await browser.newContext({javaScriptEnabled,viewport:{width,height:900}});
          const outside=[];await ctx.route('**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.continue();outside.push(route.request().url());return route.abort();});
          const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
          let images=0,links=0;
          for(const c of records){
            const response=await p.goto(home+c.id+'/',{waitUntil:'load'});assert.equal(response.status(),200);
            assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            if(c.type!=='link'){
              const pic=p.locator('article img');assert.equal(await pic.count(),1);assert.equal(await pic.getAttribute('alt'),c.alt);
              assert.equal(await pic.evaluate(i=>i.complete&&i.naturalWidth===1600),true);images++;
              if(width===1280&&javaScriptEnabled===false)await p.screenshot({path:path.join(root,c.id+'.png'),fullPage:true});
            }
            const a=p.getByRole('link',{name:'Open full-size PNG'});await a.focus();await p.keyboard.press('Enter');await p.waitForURL(home+'images/'+c.id+'.png');
            const img=await fetch(p.url());assert.equal(img.headers.get('content-type'),'image/png');assert.equal(hash(Buffer.from(await img.arrayBuffer())),hash(c.png));links++;
          }
          await p.goto(home);
          assert.notEqual(await p.title(),'unexpected SVG execution');
          assert.equal(await p.locator('article svg,article img,article script').count(),0);
          for(const invalid of ['active.svg',...records.map(c=>c.svg.split('/').slice(c.source===0?1:2).join('/'))]){
            const r=await p.goto(home+invalid);assert.equal(r.status(),404);assert.notEqual(await p.title(),'unexpected SVG execution');
          }
          assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
          row.checks.push({javaScriptEnabled,width,images,links,svg404:6});await ctx.close();
        }
      }
      result.mounts.push(row);
    }finally{if(server.exitCode===null&&server.signalCode===null){server.kill();await new Promise(r=>server.once('exit',r));}}
  }
}finally{await browser.close();}
console.log(JSON.stringify(result,null,2));
