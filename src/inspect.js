import {lstat, realpath, readFile} from 'node:fs/promises';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import details from './details.js';
import {readFrontmatter} from './frontmatter.js';
import {safePath,inventory,assetTypes,imageTypes,climbsAboveSource} from './source-files.js';

const parser=unified().use(remarkParse).use(remarkGfm).use(details);
const documentType=/\.(?:mdx|markdown|mdown|mkd|mkdn|rst|rest|adoc|asciidoc|asc|ipynb|markdoc|mdoc|html?|docx?|odt|rtf|tex|wiki|textile)$/i;
const markdownType=/\.md$/i;
// Conventional package legal files are file-like even without an extension.
const legalFile=/(?:^|\/)(?:LICENSE|LICENCE|COPYING|NOTICE)(?:[-_.][A-Za-z0-9][A-Za-z0-9_.-]*)?$/;
const maxFileBytes=2*1024*1024, maxTotalBytes=64*1024*1024, maxEntries=20000;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const origin='https://docs.invalid';
const candidate=/^(?:\uFEFF)?---[ \t]*\r?\n/;
const comment=/^(?:\s*<!--[\s\S]*?-->\s*)+$/;
const directive=/^ {0,3}(?:::{1,}\s*[a-z][\w-]*\b|!!!\s+[a-z][\w-]*\b|<<<\s+\S)/i;
const possibleImport=/^ {0,3}(?:import\s+(?:[^\r\n]+\s+from\s+)?['"]\S|export\s+default\s+\S)/;
const formats={markdown:'Markdown/GFM candidate',asset:'Recognized asset suffix (not decoded)',
    'unsupported-document':'Unsupported document suffix; convert explicitly to .md',
    'unsupported-file':'Unsupported file suffix; exclude or adapt before building',
    'unscanned-markdown':'Markdown suffix, content not scanned'};
const finding=(code,line,message)=>({code,line,message});
function inspectMarkdown(input,file,files,pageStems){
    let body=input,lineOffset=0;
    const warnings=[];
    const add=(code,line,message)=>warnings.push(finding(code,line,message));
    if(candidate.test(input)){
        add('frontmatter-candidate',1,'Leading --- can be metadata or a thematic break; enable frontmatter only if intended.');
        try{
            const metadata=readFrontmatter(input,file,keys=>{
                for(const key of keys)add('ignored-metadata',1,'Top-level metadata ignored if frontmatter is enabled: '+(typeof key==='string'&&/^[\w.-]{1,80}$/.test(key)?key:'(other key)')+'. Adapt explicitly if needed.');
            });
            body=metadata.body;lineOffset=input.slice(0,input.length-body.length).split('\n').length-1;
        }catch(e){add('invalid-frontmatter',1,e.message+'; body not scanned. If this is a thematic break, leave frontmatter disabled.');return warnings;}
    }
    const tree=parser.runSync(parser.parse(body));
    const line=node=>(node.position?.start.line??1)+lineOffset;
    const definitions=new Map();
    visit(tree,'definition',node=>{if(!definitions.has(node.identifier))definitions.set(node.identifier,node.url);});
    visit(tree,node=>{
        if(node.type==='html'&&!comment.test(node.value.trim()))add('raw-html',line(node),'Raw HTML or component markup needs review. Only documented restricted patterns can render; arbitrary HTML is not supported.');
        if(node.type==='code'&&/^\{[\w-]+\}$/.test(node.lang??''))add('possible-directive',line(node),'Possible directive fence; Lume treats this as code, not a directive.');
        if(node.type==='text'&&node.position){
            const {start,end}=node.position;
            const raw=body.slice(start.offset,end.offset);
            // Only source-level line markers, not escaped Markdown text, inline
            // code, code-block contents or tokens mid-sentence.
            const before=body.slice(start.offset-start.column+1,start.offset);
            for(const [i,part] of raw.split('\n').entries()){
                if(i===0&&!/^ *$/.test(before))continue;
                const source=(i===0?before:'')+part;
                if(directive.test(source))add('possible-directive',line(node)+i,'Possible generator directive or snippet; it is not interpreted.');
                if(possibleImport.test(source))add('possible-import',line(node)+i,'Possible executable import/export; Lume does not execute it.');
            }
        }
        if(!['link','image','linkReference','imageReference'].includes(node.type))return;
        const image=node.type==='image'||node.type==='imageReference';
        const value=node.url??definitions.get(node.identifier);
        if(typeof value!=='string')return;
        const unsafe=()=>add('unsafe-reference',line(node),'Reference uses an unsafe or unsupported URL form. Adapt before building.');
        if(!value||/[\\\u0000-\u0020]/.test(value)||value.startsWith('//')){unsafe();return;}
        if(/^[a-z][a-z\d+.-]*:/i.test(value)){
            if(image){add('remote-image',line(node),'Remote or nonlocal image is not supported; use a local raster asset.');return;}
            try{const u=new URL(value);if(!((/^https?:\/\/[^/?#]/i.test(value)&&['https:','http:'].includes(u.protocol)&&u.hostname)||u.protocol==='mailto:'))unsafe();}catch{unsafe();}
            return;
        }
        // Source-path evidence only. Configured output routes/aliases and
        // heading IDs are a separate job for check; never guess their loss.
        if(climbsAboveSource(file,value)){unsafe();return;}
        let target;
        try{const u=new URL(value,origin+'/'+file);if(u.origin!==origin||u.search||/%2f|%5c/i.test(u.pathname)){unsafe();return;}target=decodeURIComponent(u.pathname).slice(1);decodeURIComponent(u.hash.slice(1));if(image&&u.hash){unsafe();return;}}catch{unsafe();return;}
        if(image&&!imageTypes.test(target)){add('unsupported-image',line(node),'Image does not use a supported raster suffix. Convert to a local raster asset.');return;}
        // A conventional relative legal filename is only a hint when no
        // obvious Markdown page stem/directory could represent that target.
        // Never infer configured aliases or flag explicit route/fragment forms.
        const legalHint=!value.startsWith('/')&&!value.includes('#')&&legalFile.test(target)&&!pageStems.has(target);
        if(!image&&!files.has(target)&&!markdownType.test(target)&&!assetTypes(target)&&!documentType.test(target)&&!legalHint)return;
        const label=/^[A-Za-z0-9_.\/-]{1,512}$/.test(target)?' '+JSON.stringify(target):'';
        if(!files.has(target))add('missing-source-reference',line(node),'File-like target'+label+' is not in this source inventory. Add it or map it explicitly. Routes and fragments are not checked here.');
        else if(!markdownType.test(target)&&!assetTypes(target))add('unsupported-reference',line(node),'Target'+label+' uses an unsupported file suffix. Convert or map it explicitly.');
    });
    return warnings.sort((a,b)=>a.line-b.line||compare(a.code,b.code)||compare(a.message,b.message)).filter((item,i,all)=>!i||JSON.stringify(item)!==JSON.stringify(all[i-1]));
}
export async function inspectSource(source='docs',cwd=process.cwd()){
    const root=await realpath(cwd), dir=await safePath(root,source);
    if(!(await lstat(dir)).isDirectory())throw Error('Source must be a directory: '+source);
    let entries=0;
    const ignored={hidden:0,special:0};
    const names=await inventory(dir,dir,kind=>{
        if(kind==='entry'){if(++entries>maxEntries)throw Error('Source inventory exceeds 20,000 nonhidden entries');}
        else ignored[kind]++;
    });
    const namesSet=new Set(names), files=[];
    const pageStems=new Set(names.filter(f=>markdownType.test(f)).map(f=>f.slice(0,-3).replace(/(^|\/)(?:index|README)$/i,'')));
    let bytesRead=0;
    for(const file of names){
        const kind=markdownType.test(file)?'markdown':assetTypes(file)?'asset':documentType.test(file)?'unsupported-document':'unsupported-file';
        const row={path:file,kind,findings:[]};files.push(row);
        if(kind!=='markdown')continue;
        const absolute=path.join(dir,file), stat=await lstat(absolute);
        if(stat.isSymbolicLink()||!stat.isFile())throw Error('Source file changed during inventory: '+file);
        if(stat.size>maxFileBytes||bytesRead+stat.size>maxTotalBytes){row.kind='unscanned-markdown';row.findings.push(finding('size-limit',1,'Content not scanned: 2 MiB per Markdown file, 64 MiB total.'));continue;}
        const bytes=await readFile(absolute);bytesRead+=bytes.length;
        if(bytes.length>maxFileBytes||bytesRead>maxTotalBytes){row.kind='unscanned-markdown';row.findings.push(finding('size-limit',1,'Content not scanned: 2 MiB per Markdown file, 64 MiB total.'));continue;}
        let input;try{input=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{row.kind='unscanned-markdown';row.findings.push(finding('invalid-encoding',1,'Content not scanned: invalid UTF-8. Convert to UTF-8.'));continue;}
        try{row.findings=inspectMarkdown(input,file,namesSet,pageStems);}
        catch{row.kind='unscanned-markdown';row.findings.push(finding('parse-failure',1,'Content not scanned: Markdown inspection failed. Review the file manually.'));}
        if(row.findings.some(item=>item.code==='invalid-frontmatter'))row.kind='unscanned-markdown';
    }
    const counts={};for(const kind of Object.keys(formats))counts[kind]=files.filter(file=>file.kind===kind).length;
    return {source,counts,ignored,files};
}
export function printInspection(report){
    const lines=['Source inventory: '+report.source,'Not a build check. No config executed, no routes or heading fragments validated.'];
    for(const [kind,count] of Object.entries(report.counts))lines.push(`${kind}: ${count} (${formats[kind]})`);
    lines.push(`Ignored: ${report.ignored.hidden} hidden entries, ${report.ignored.special} special entries.`);
    for(const file of report.files){
        if(file.kind.startsWith('unsupported')||file.kind.startsWith('unscanned'))lines.push(`${file.path}: ${file.kind} (${formats[file.kind]})`);
        for(const f of file.findings)lines.push(`${file.path}:${f.line} [${f.code}] ${f.message}`);
    }
    lines.push('Review the findings, adapt the source, configure Lume Docs, then run check. No files were written.');
    return lines.join('\n');
}
