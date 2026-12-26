// Actual installed preview and browser history, not a DOM simulation.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createServer as httpServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [cli,root,sub,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const localeCases=[
  {route:'ja/_search/',mode:'localized-words',q:'Cargoプロジェクト作成'},
  {route:'ar/_search/',mode:'localized-body',q:'إنشاء مشروع'},
  {route:'ja-title/_search/',mode:'localized-title',q:'Cargoでプロジェクトを作成する'}
];
const cases=process.env.SEARCH_HISTORY_LOCALES?localeCases:[
  {route:'docs/_search/',mode:'title',q:'repeat()'},
  {route:'docs/next/_search/',mode:'body',q:'computed'},
  {route:'docs/2.6/_search/',mode:'body-words',q:'state()'},
  {route:'docs/_search/',mode:'title-special',q:'create + update',mouse:true},
  {route:'docs/_search/',mode:'title-markup',q:'<object data>'}
];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
async function open(project,base,cold){
  if(!cold){
    // Serve the exact installed build with ordinary cacheable static headers,
    // rather than the author preview's no-store headers. No provider inferred.
    const output=path.join(project,'dist-docs');
    const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
    const server=httpServer(async(req,res)=>{
      try{
        const u=new URL(req.url,'http://localhost'),p=u.pathname;
        assert.ok(p.startsWith(base)&&!p.includes('%'));
        const rel=p.slice(base.length)+(p.endsWith('/')?'index.html':'');
        assert.ok(rel.split('/').every(part=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part)));
        const bytes=await readFile(path.join(output,rel));
        res.writeHead(200,{'Content-Type':mime[path.extname(rel)]??'application/octet-stream','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'});res.end(bytes);
      }catch{res.writeHead(404).end();}
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    return {url:'http://127.0.0.1:'+server.address().port+base,close:()=>{server.closeAllConnections();server.close();}};
  }

  const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
  const processChild=spawn(process.execPath,[cli,'preview',String(port)],{cwd:project,stdio:['ignore','pipe','pipe']});
  await new Promise((r,j)=>{const timeout=setTimeout(()=>j(Error('Preview timeout')),10000);processChild.stdout.once('data',()=>{clearTimeout(timeout);r();});processChild.once('exit',()=>{clearTimeout(timeout);j(Error('Preview exited'));});});
  return {url:'http://127.0.0.1:'+port+base,close:()=>{if(processChild.exitCode===null&&processChild.signalCode===null)processChild.kill();}};
}
async function snapshot(page){
  await page.locator('#search-controls').waitFor({state:'visible'});
  await delay(100);
  const data=await page.evaluate(()=>{
    const input=document.getElementById('search-query'),list=document.getElementById('search-results');
    return {q:input.value,rows:[...list.children].map(r=>[r.querySelector('a').getAttribute('href'),r.hidden]),status:document.getElementById('search-status').textContent,focus:document.activeElement?.getAttribute('href')??document.activeElement?.id??'',persisted:window.__probePersisted,nav:performance.getEntriesByType('navigation')[0]?.type,entry:history.state,length:history.length,href:location.pathname+location.search+location.hash};
  });
  return {...data,count:data.rows.filter(r=>!r[1]).length,first:data.rows.find(r=>!r[1])?.[0],hash:digest(data.rows),rows:undefined};
}
const results=[];
for(const cold of [false,true]){
  const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true,
    ignoreDefaultArgs:['--disable-back-forward-cache'],args:cold?['--disable-back-forward-cache']:['--enable-features=BackForwardCache']});
  try{
    for(const [project,base] of [[root,'/'],[sub,'/lume-js/']]){
      const s=await open(project,base,cold);
      try{
        for(const c of cases){
          const ctx=await browser.newContext();await ctx.addInitScript(()=>{window.__probePersisted=false;addEventListener('pageshow',e=>{window.__probePersisted=e.persisted;});});
          const page=await ctx.newPage(),errors=[],outside=[],requests=[],consoleMessages=[];
          page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleMessages.push(m.text());});
          page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{const u=new URL(r.url());if(u.origin!==new URL(s.url).origin)outside.push(r.url());requests.push({path:u.pathname+u.search,referer:r.headers()['referer']??''});});
          const search=s.url+c.route;
          await page.goto(search);const initial=await snapshot(page);
          await page.locator('#search-query').fill(c.q);const typed=await snapshot(page);
          assert.ok(typed.count>0&&typed.count<initial.count,c.q);
          assert.equal(page.url(),search);assert.equal(typed.entry,initial.entry);assert.equal(typed.length,initial.length);
          const result=page.locator('#search-results li:not([hidden]) a').first();
          const target=new URL(await result.getAttribute('href'),search).href;
          if(c.mouse)await result.click();else{await result.focus();await page.keyboard.press('Enter');}await page.waitForURL(target);
          await page.goBack();const back=await snapshot(page);
          await page.goForward();assert.equal(page.url(),target);
          await page.goBack();const again=await snapshot(page);
          await page.reload();const reload=await snapshot(page);
          await page.locator('#search-clear').press('Enter');const clear=await snapshot(page);assert.equal(clear.hash,initial.hash);assert.equal(clear.focus,'search-query');assert.equal(clear.entry,null);
          await page.locator('#search-query').fill('<img src=x onerror=alert(1)> & + % #');
          const malicious=await snapshot(page);assert.equal(malicious.count,0);assert.equal(page.url(),search);assert.equal(await page.locator('#search-results img,#search-results script').count(),0);
          assert.equal(malicious.entry,null);
          await page.locator('#search-query').fill(c.q);
          await page.locator('#search-results li:not([hidden]) a').first().click();await page.waitForURL(target);
          await page.goBack();const pointerBack=await snapshot(page);
          await page.locator('#search-query').fill('edited search');const edited=await snapshot(page);assert.equal(edited.entry,null);
          await page.reload();const afterEdit=await snapshot(page);assert.equal(afterEdit.q,'');assert.equal(afterEdit.hash,initial.hash);
          const other=cases.find(x=>x.route!==c.route);await page.goto(s.url+other.route);const otherEntry=await snapshot(page);assert.equal(otherEntry.q,'');assert.equal(otherEntry.entry,null);
          const fresh=await ctx.newPage();await fresh.goto(search+'?q=repeat%28%29#query');const deep=await snapshot(fresh);assert.equal(deep.q,'');assert.equal(deep.hash,initial.hash);
          assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);assert.deepEqual(consoleMessages,[]);
          assert.ok(requests.every(r=>!r.path.includes('?')&&!r.referer.includes('?')),JSON.stringify(requests));
          results.push({cold,base,...c,initial,typed,back,again,reload,clear,pointerBack,edited,afterEdit,otherEntry,deep,consoleMessages,requests:requests.map(r=>({path:r.path,referer:r.referer.replace(new URL(s.url).origin,'')}))});
          await ctx.close();
        }
        const nojs=await browser.newContext({javaScriptEnabled:false});
        const p=await nojs.newPage();for(const c of cases){await p.goto(s.url+c.route);assert.ok(!(await p.locator('#search-controls').isVisible()));assert.equal(await p.locator('#search-results li').count(),await p.locator('#search-results li:visible').count());}
        await nojs.close();
      }finally{s.close();}
    }
  }finally{await browser.close();}
}
console.log(JSON.stringify(results,null,2));
