import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const work = resolve(process.argv[2]);
const { chromium } = await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));
const frozen = JSON.parse(await readFile(resolve(work,'sources.json')));
const pngInventory = {};
function headerInventory(bytes) {
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const chunks = [];
  for (let i = 8; i + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(i);
    const type = bytes.subarray(i+4,i+8).toString('ascii');
    const data = bytes.subarray(i+8,i+8+length);
    const end = i+12+length;
    if (end > bytes.length) { chunks.push({type,length,truncated:true}); break; }
    chunks.push({type,length,crc:crc32(bytes.subarray(i+4,end-4)) === bytes.readUInt32BE(end-4),
      ...(['pHYs','acTL','IHDR'].includes(type) ? { data:data.toString('hex') } : {})});
    i = end;
    if (type === 'IEND') {
      if (i !== bytes.length) chunks.push({trailingBytes:bytes.length-i});
      break;
    }
  }
  return chunks;
}
for (const [subject,{files}] of Object.entries(frozen)) {
  pngInventory[subject] = {};
  for (const [path,file] of Object.entries(files)) {
    if (!path.endsWith('.png')) continue;
    const bytes = await readFile(resolve(work,subject,'docs',path));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);
    const chunks = headerInventory(bytes);
    const detail = chunks.filter(({type,crc}) => type !== 'IDAT' || !crc);
    const headers = chunks.filter(({type}) => type === 'IDAT');
    pngInventory[subject][path] = { detail, idat:headers.length, idatBytes:headers.reduce((sum,chunk) => sum+chunk.length,0) };
  }
}

const u32 = value => { const bytes = Buffer.alloc(4); bytes.writeUInt32BE(value); return bytes; };
const chunk = (tag,data = Buffer.alloc(0)) => {
  const body = Buffer.concat([Buffer.from(tag),data]);
  return Buffer.concat([u32(data.length),body,u32(crc32(body))]);
};
const width = 160, height = 80;
const sig = Buffer.from('89504e470d0a1a0a','hex');
const ihdr = (w,h) => chunk('IHDR',Buffer.concat([u32(w),u32(h),Buffer.from([8,2,0,0,0])]));
const idat = deflateSync(Buffer.alloc((1 + width * 3) * height,0));
const png = ({w = width, h = height, extra = [], data=idat} = {}) =>
  Buffer.concat([sig,ihdr(w,h),...extra,chunk('IDAT',data),chunk('IEND')]);
const frame = chunk('fcTL',Buffer.concat([u32(0),u32(width),u32(height),u32(0),u32(0),Buffer.from([0,1,0,10,0,0])]));
const specimen = {
  ordinary:png(),
  orientation6:png({extra:[chunk('eXIf',Buffer.from('49492a0008000000010012010300010000000600000000000000','hex'))]}),
  rectangularPixels:png({extra:[chunk('pHYs',Buffer.concat([u32(2000),u32(1000),Buffer.from([0])]))]}),
  squarePixels:png({extra:[chunk('pHYs',Buffer.concat([u32(2000),u32(2000),Buffer.from([1])]))]}),
  apng:png({extra:[chunk('acTL',Buffer.concat([u32(1),u32(0)])),frame]}),
  wrongCompressedData:png({data:Buffer.from('0001020304','hex')}),
  truncated:png().subarray(0,51),
  extremeWidth:png({w:2147483647}),
  wrongSignature:Buffer.from('Ordinary non-image text.'),
};
const browser = await chromium.launch({executablePath:process.env.LUME_CHROMIUM});
const runs = [];
const gates = new Map();
const server = createServer(async (req,res) => {
  const [name,variant,kind] = req.url.slice(1).split('/');
  if (!Object.hasOwn(specimen,name)) {res.writeHead(404).end(); return;}
  if (kind === 'image.png') {
    await gates.get(name + '/' + variant).hold;
    res.writeHead(200,{'Content-Type':'image/png','Content-Length':specimen[name].length});
    res.end(specimen[name]);
    return;
  }
  const img = variant === 'unsized' ? '' : ' width="160" height="80"';
  const custom = variant === 'authored' ? 'img {width:120px;height:90px;object-fit:cover}' : '';
  res.writeHead(200,{'Content-Type':'text/html'});
  res.end(`<!doctype html><meta charset="utf-8"><style>img{max-width:100%;height:auto}${custom}</style>
  <p><img src="/${name}/${variant}/image.png" alt="Sample raster"${img}></p><p>Following paragraph.</p>`);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const snap = page => page.evaluate(() => {
  const image = document.querySelector('img');
  const rect = image.getBoundingClientRect();
  return {box:[rect.width,rect.height],natural:[image.naturalWidth,image.naturalHeight],
    nextY:document.querySelector('p + p').getBoundingClientRect().y, alt:image.alt, fit:getComputedStyle(image).objectFit};
});
try {
  for (const [name,bytes] of Object.entries(specimen)) {
    for (const variant of ['unsized','attributes','authored']) {
      const context = await browser.newContext({viewport:{width:320,height:480},javaScriptEnabled:false});
      const page = await context.newPage();
      let release;
      const hold = new Promise(resolve => {release = resolve;});
      gates.set(name+'/'+variant,{hold});
      await page.goto(origin + '/' + name + '/' + variant + '/', {waitUntil:'domcontentloaded'});
      const pre = await snap(page);
      release();
      const decode = await page.locator('img').evaluate(async img => {
        try { await img.decode(); return 'decoded'; }
        catch(error) { return error.name; }
      });
      const post = await snap(page);
      runs.push({name,variant,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
        ...(name !== 'wrongSignature' ? {chunks:headerInventory(bytes)} : {}),decode,pre,post});
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
await writeFile(resolve(work,'controls.json'),JSON.stringify({browser:browser.version(),pngInventory,runs},null,2)+'\n');
