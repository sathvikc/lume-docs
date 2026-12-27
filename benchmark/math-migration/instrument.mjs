// Only mutate a disposable installed 0.41.1 package; never run on checkout.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [pkg,tool,expected]=process.argv.slice(2);
const pkgFile=path.join(pkg,'package.json'),meta=JSON.parse(await readFile(pkgFile,'utf8'));
assert.equal(meta.version,'0.41.1');assert.ok(pkg.includes('node_modules/lume-docs'));
const file=path.join(pkg,'src/index.js'),source=await readFile(file,'utf8');
assert.equal(createHash('sha256').update(source).digest('hex'),expected);
const before='const parserFor=schema=>unified().use(remarkParse).use(remarkGfm).use(details).use(remarkRehype).use(rehypeSlug).use(rehypeSanitize,schema);';
assert.ok(source.includes(before));
const replacement='import {remarkMath,mathSchema,handlers} from '+JSON.stringify(pathToFileURL(path.resolve(tool)).href)+';\nconst parserFor=schema=>unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(details).use(remarkRehype,{handlers}).use(rehypeSlug).use(rehypeSanitize,mathSchema(schema??defaultSchema));';
await writeFile(file,source.replace(before,replacement));
console.log('Disposable parser instrumented; package not shipped.');
