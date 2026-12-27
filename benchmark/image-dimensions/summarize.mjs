import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

async function json(path) {
  const bytes = await readFile(path);
  return JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}
const inputs = await Promise.all(process.argv.slice(2).map(json));
const {browser,node} = inputs[0];
const trials = [], builds = [], costs = [], sizes = {};
for (const receipt of inputs) {
  assert.equal(receipt.browser,browser);
  assert.equal(receipt.node,node);
  const completed = new Set(receipt.trials.map(trial => trial.subject));
  trials.push(...receipt.trials);
  builds.push(...receipt.builds.filter(build => completed.has(build.subject)));
  costs.push(...receipt.costs.filter(cost => completed.has(cost.subject)));
  for (const subject of completed) sizes[subject] = receipt.sizes[subject];
}
const patterns = ['default','print-recipe','author-css','native','png-only'];
assert.equal(trials.length,246);
const data = {};
const maxDelta = (a,b) => Math.max(...a.map((value,index) => Math.abs(value - b[index])));
function compare(base,other) {
  assert.deepEqual(base.images.map(({src,alt,natural}) => ({src,alt,natural})),
    other.images.map(({src,alt,natural}) => ({src,alt,natural})));
  assert.deepEqual(base.content.map(([key])=>key),other.content.map(([key])=>key));
  return {
    image: Math.max(...base.images.map(({rect},i) => maxDelta(rect,other.images[i].rect))),
    text: Math.max(...base.content.map(([,rect],i) => maxDelta(rect,other.content[i][1]))),
    overflow:other.overflow
  };
}
function largestVisibleTextMove({pre,post}) {
  const visible = (row,scroll) => row[1]-scroll < 900 && row[1]+row[3]>scroll;
  return Math.max(0,...pre.content.map(([,before],i) => {
    const [,after] = post.content[i];
    if (!visible(before,pre.scroll[1]) && !visible(after,post.scroll[1])) return 0;
    return Math.abs((before[1]-pre.scroll[1])-(after[1]-post.scroll[1]));
  }));
}
for (const trial of trials) {
  const {subject,base,width,at,rep,variant,rtl} = trial;
  const key = [subject,base,width,at,rtl ? 'rtl' : 'ltr'].join(' ');
  data[key] ??= {};
  const row = data[key][variant] ??= [];
  const baseline = trials.find(t => t.subject===subject && t.base===base && t.width===width &&
    t.at===at && t.rep===rep && t.rtl===rtl && t.variant==='default');
  assert(baseline);
  row.push({rep, cls:trial.js ? trial.cls : null, move:largestVisibleTextMove(trial), sources:trial.entries.length,
    imageHeightBefore:trial.pre.images.map(img => img.rect[3]),
    loaded:compare(baseline.post,trial.post), print:trial.print && compare(baseline.print,trial.print)});
}
const outputs = {};
for (const {subject,base,variant,path,gzip,raw,brotli} of costs) {
  const key = subject + ' ' + base;
  outputs[key] ??= {};
  outputs[key][variant] ??= {};
  outputs[key][variant][path] ??= {raw,gzip,brotli};
}
const transfer = {};
for (const {subject,base,variant,requests,rtl} of trials) {
  const key = subject + ' ' + base + ' ' + variant + (rtl ? ' RTL' : '');
  const buckets = { gzipBody:0, rasterBody:0, responses:requests.length };
  for (const request of requests) buckets[request.encoding === 'gzip' ? 'gzipBody' : 'rasterBody'] += request.body;
  if (transfer[key]) assert.deepEqual(transfer[key],buckets,key);
  transfer[key] = buckets;
}
console.log(JSON.stringify({browser,node,sizes,patterns,data,outputs,transfer,builds},null,2));
