"""Pinned Camel author-side adoption probe, not an untrusted-input converter."""
import hashlib,json,re,subprocess,sys
from pathlib import Path
from copy import deepcopy
from lxml import etree,html

SOURCE,CLI,WORK,MODULE=map(lambda p:Path(p).resolve(),sys.argv[1:5])
RENDER=Path(__file__).with_name('render.mjs')
COMMIT='1dbdef6e47b9c8657ea03fbccb47c9f633467fe6'
REPO=f'https://github.com/apache/camel/blob/{COMMIT}/'
PAGES='docs/user-manual/modules/ROOT/pages/'
PINS={
 'architecture.adoc':'6d1bee157821d561f032976514694b628bd39c83',
 'bean-injection.adoc':'6695d1f4cb620bd1cb85bc4b35a5d915328c442b',
 'bean-integration.adoc':'2ed5e6ef49f4b2815742156dedbe0ba947cb05bc',
 'bean-binding.adoc':'2497c90180804de04260b02729105b6d412f9372',
 'file-component.adoc':'8b2a57ad5e648a687d6eeeef7318e1adb4495e5e',
 'camel-architecture.png':'5e941793d3f199055ce474524cc9a7d5973eaf2d',
 'LICENSE.txt':'d645695673349e3947e8e5ae42332d0ac3164cd7',
 'NOTICE.txt':'0e7f41b7b5dba78e708c7f8cfa06b4479a11b95a'
}
FILES={'architecture':'index.md','bean-injection':'bean-injection.md','bean-integration':'bean-integration.md'}
ROUTES={'index.md':'/','bean-injection.md':'/bean-injection/','bean-integration.md':'/bean-integration/'}
# Explicit, reviewed destinations from the three actual renderer outputs.
MANUAL={'routes','endpoint','dsl','camelcontext','processor','component','java-dsl','registry','pojo-producing','testing','producertemplate','pojo-consuming','using-propertyplaceholder','using-exchange-pattern-annotations','bean-binding'}
COMPONENTS={
 'components:eips:enterprise-integration-patterns.html':'eips/enterprise-integration-patterns.html',
 'components:eips:dynamicRouter-eip.html':'eips/dynamicRouter-eip.html',
 'components:eips:recipientList-eip.html':'eips/recipientList-eip.html',
 'components:eips:routingSlip-eip.html':'eips/routingSlip-eip.html',
 'components:others:java-xml-io-dsl.html':'others/java-xml-io-dsl.html',
 'components:others:yaml-dsl.html':'others/yaml-dsl.html',
 'components::mock-component.html':'mock-component.html'
}
def run(args,data=None,cwd=None,success=True):
    r=subprocess.run([str(s) for s in args],input=data,cwd=cwd,capture_output=True,timeout=30)
    if success:
        assert r.returncode==0,r.stderr.decode(errors='replace')
        assert len(r.stdout)<=2*1024*1024
    else: assert r.returncode!=0,r.stdout.decode(errors='replace')
    return r
def pinned(name):
    file=SOURCE/name
    assert file.is_file() and not file.is_symlink() and file.stat().st_size<=2*1024*1024,name
    b=file.read_bytes()
    assert len(b)<=2*1024*1024,name
    assert hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()==PINS[name],name
    return b
def render(name,data,success=True):
    r=run(['node',RENDER,MODULE,name],data,success=success)
    if success:assert not r.stderr,r.stderr.decode(errors='replace')
    return r
def pandoc(data):
    return run(['pandoc','--sandbox','--fail-if-warnings','-f','html-native_divs-native_spans','-t','gfm-raw_html','--wrap=none'],data).stdout.decode()
def normal(text): return ' '.join(text.split())
def joined(node): return re.sub(r'\s+','',node.text_content())
def document(data): return html.fragment_fromstring(data.decode('utf8'),create_parent='div',parser=html.HTMLParser(no_network=True))
def replace(node,new):
    new.tail=node.tail;node.getparent().replace(node,new)
def code(node):
    return [(x.get('data-lang'),x.text_content()) for x in node.xpath('.//pre/code')]
def headings(node):
    return [(x.tag,x.get('id'),normal(x.text_content())) for x in node.xpath('.//h2|.//h3')]
def cells(node):
    return [[[normal(cell.text_content()) for cell in row.xpath('./th|./td')] for row in t.xpath('.//tr')] for t in node.xpath('.//table')]
def links(node):
    return [(normal(a.text_content()),a.get('href')) for a in node.xpath('.//a')]
def cfg(root,value): (root/'lume.config.mjs').write_text('export default '+json.dumps(value,ensure_ascii=False)+';\n')
def command(root,*args,success=True): return run(['node',CLI,*args],cwd=root,success=success)

assert run(['pandoc','--version']).stdout.decode().splitlines()[0]=='pandoc 3.1.11.1'
assert json.loads((MODULE.parent.parent/'package.json').read_text())['version']=='4.4.0'
WORK.mkdir()
for name in PINS:pinned(name)
actual_refusals={}
for name,reason in [('bean-binding','[tabs]'),('file-component','include::')]:
    data=pinned(name+'.adoc')
    assert reason.encode() in data
    actual_refusals[name]=reason
    assert 'Refuse unreviewed source' in render(name,data,False).stderr.decode()
controls=[
 '= Probe\n\ninclude::/tmp/control[]',
 '= Probe\n\ninclude::http://example.invalid/x[]',
 '= Probe\n\n++++\n<script>document.title="marker"</script>\n++++',
 '= Probe\n\nimage::https://example.invalid/x.png[]',
 '= Probe\n\nifdef::local[]\nprivate\nendif::[]',
 '= Probe\n\n:docinfo: shared\n',
 '= Probe\n\n[plantuml]\n----\na -> b\n----',
]
for c in controls:
    assert 'Refuse unreviewed source bytes' in render('architecture',c.encode(),False).stderr.decode()
secure=json.loads(render('control',b'').stdout)
assert secure=={'requests':0,'localContent':False,'remoteContent':False,'localPathInOutput':True,'remoteReferenceInOutput':True,'rawScriptInOutput':True}

records={}
for name,file in FILES.items():
    src=pinned(name+'.adoc')
    raw=render(name,src).stdout
    native=document(raw)
    native_code=code(native)
    source_code=re.findall(r'^\[source,([^\]\n,]+)\]\n----\n([\s\S]*?)\n----$',src.decode(),re.M)
    assert native_code==source_code,(name,native_code,source_code)
    ids=headings(native)
    # Unadapted markdown is a measured baseline, not the recommended workflow.
    naive=pandoc(raw)
    # Adapt only these known outputs. This is not a sanitizer.
    article=deepcopy(native)
    assert not article.xpath('.//script|.//iframe|.//object|.//embed')
    for pre in article.xpath('.//pre'):
        lang=pre[0].get('data-lang')
        assert lang in ('java','xml','yaml','properties')
        pre.set('class',lang)
    notes=[]
    for block in article.xpath('.//div[contains(concat(" ",normalize-space(@class)," ")," admonitionblock ")]'):
        label=normal(block.xpath('.//td[@class="icon"]')[0].text_content())
        cell=block.xpath('.//td[@class="content"]')[0]
        assert label in ('Tip','Note') and not cell.xpath('./p|./div|./table')
        notes.append((label,normal(cell.text_content())))
        quote=etree.Element('blockquote');p=etree.SubElement(quote,'p');b=etree.SubElement(p,'strong');b.text=label+':';b.tail=' '+(cell.text or '').lstrip()
        for child in list(cell):p.append(deepcopy(child))
        replace(block,quote)
    tablabels=[]
    for dl in article.xpath('.//dl'):
        assert name=='architecture' and [x.tag for x in dl]==['dt','dd']*3
        group=etree.Element('div')
        for dt,dd in zip(dl[::2],dl[1::2]):
            label=normal(dt.text_content());tablabels.append(label)
            p=etree.SubElement(group,'p');strong=etree.SubElement(p,'strong');strong.text=label
            for child in dd:group.append(deepcopy(child))
        assert tablabels==['Java','XML','YAML']
        replace(dl,group)
    for img in article.xpath('.//img'):
        assert name=='architecture' and img.get('src')=='images/camel-architecture.png' and img.get('alt')=='image'
        img.set('alt','CamelContext contains routes wired by a DSL; processors transform messages between endpoints, and components connect file, JMS and HTTP systems.')
        full=etree.Element('p');a=etree.SubElement(full,'a',href='images/camel-architecture.png');a.text='Open full-size diagram';img.addnext(full)
    for a in article.xpath('.//a'):
        target=a.get('href')
        if target=='bean-injection.html':value='bean-injection.md'
        elif name=='architecture' and target=='images/camel-architecture.png':value=target
        elif target in COMPONENTS:value='https://camel.apache.org/components/next/'+COMPONENTS[target]
        elif target.endswith('.html') and target[:-5] in MANUAL:value=REPO+PAGES+target[:-5]+'.adoc'
        elif target=='https://github.com/apache/camel-spring-boot-examples/tree/main/pojo':value=target
        else:raise AssertionError(('unmapped link',target))
        a.set('href',value)
    title=src.decode().splitlines()[0].removeprefix('= ')
    h=etree.Element('h1');h.text=title;article.insert(0,h)
    attribution=etree.SubElement(article,'p')
    for i,(text,url) in enumerate([('Original source',REPO+PAGES+name+'.adoc'),('Apache 2.0 license','LICENSE.txt'),('NOTICE','NOTICE.txt')]):
        a=etree.SubElement(attribution,'a',href=url);a.text=text;a.tail=' · ' if i<2 else None
    md=pandoc(html.tostring(article,encoding='unicode').encode())
    records[name]={'file':file,'native':native,'adapted':article,'md':md,'naive':'# '+title+'\n\n'+naive,'headings':ids,'code':native_code,'notes':notes,'tabs':tablabels,'links':links(article),'tables':cells(article),'nativeTables':cells(native)}
    (WORK/(name+'.reference.html')).write_bytes(raw)
    (WORK/(name+'.converted.md')).write_text(md)
    (WORK/(name+'.naive.md')).write_text(naive)
    assert not re.search(r'^\s*<(?:div|table|script|iframe)\b',md,re.M)

result={'renderer':'4.4.0','pandoc':'3.1.11.1','sourceCommit':COMMIT,'pins':PINS,'actualRefusals':actual_refusals,'syntheticRefusals':len(controls),'secureMode':secure,'mounts':[]}
for base in ['/', '/manual/']:
    root=WORK/('root' if base=='/' else 'sub');root.mkdir();docs=root/'docs';docs.mkdir()
    config={'source':'docs','base':base,'title':'Camel migration proof','headingIds':'github'}
    cfg(root,config)
    (docs/'architecture.adoc').write_bytes(pinned('architecture.adoc'))
    assert 'Unsupported content file' in command(root,'check',success=False).stderr.decode()
    assert not (root/'dist-docs').exists()
    (docs/'architecture.adoc').unlink()
    (docs/'images').mkdir();(docs/'images/camel-architecture.png').write_bytes(pinned('camel-architecture.png'))
    for f in ['LICENSE.txt','NOTICE.txt']:(docs/f).write_bytes(pinned(f))
    for record in records.values():(docs/record['file']).write_text(record['naive'])
    bad=command(root,'check','--all-links',success=False).stderr.decode()
    assert 'Broken or unsafe URL' in bad and not (root/'dist-docs').exists()
    for record in records.values():(docs/record['file']).write_text(record['md'])
    command(root,'build')
    manifest=json.loads((root/'dist-docs/manifest.json').read_text())
    aliases={}
    for record in records.values():
        page=next(x for x in manifest if x['route']==ROUTES[record['file']])
        assert [normal(x['text']) for x in page['headings']]==[x[2] for x in record['headings']]
        aliases[record['file']]={old:x['id'] for (_,old,_),x in zip(record['headings'],page['headings']) if old!=x['id']}
    config['headingAliases']=aliases;cfg(root,config)
    command(root,'check');command(root,'build')
    details=[]
    for name,record in records.items():
        route=ROUTES[record['file']]
        final=html.fromstring((root/'dist-docs'/route.strip('/')/'index.html').read_bytes())
        article=final.xpath('//article')[0]
        assert joined(article)==joined(record['adapted']),('text mismatch',name,joined(article),joined(record['adapted']))
        assert [(x.tag,normal(x.text_content())) for x in article.xpath('.//h2|.//h3')]==[(tag,text) for tag,_,text in record['headings']]
        for _,old,_ in record['headings']:assert article.xpath('.//*[@id=$old]',old=old),old
        actual_code=[(x.get('class','').removeprefix('language-'),x.text_content().removesuffix('\n')) for x in article.xpath('.//pre/code')]
        assert actual_code==record['code'],(name,actual_code,record['code'])
        assert cells(article)==record['tables']
        assert [normal(x.text_content()) for x in article.xpath('.//blockquote')]==[label+': '+text for label,text in record['notes']]
        expected=[]
        for label,target in record['links']:
            if target in FILES.values():target=base.rstrip('/')+ROUTES[target]
            elif target in ('LICENSE.txt','NOTICE.txt','images/camel-architecture.png'):target=base+target
            expected.append((label,target))
        assert links(article)==expected,(name,links(article),expected)
        assert not article.xpath('.//script|.//iframe|.//object|.//embed|.//dl')
        if name=='architecture':
            img=article.xpath('.//img')[0];assert img.get('src')==base+'images/camel-architecture.png' and img.get('alt')==record['adapted'].xpath('.//img')[0].get('alt')
            for label in record['tabs']:assert label in [x.text_content() for x in article.xpath('.//strong')]
        details.append({'page':name,'route':route,'headings':record['headings'],'codeCount':len(actual_code),'notes':record['notes'],'tableRows':[len(t) for t in record['tables']],'links':len(expected),'localLinks':sum(target.startswith(base) for _,target in expected),'tabLabels':record['tabs']})
    for f in ['LICENSE.txt','NOTICE.txt','images/camel-architecture.png']:
        assert (root/'dist-docs'/f).read_bytes()==pinned(Path(f).name)
    hashes=lambda:{str(p.relative_to(root/'dist-docs')):hashlib.sha256(p.read_bytes()).hexdigest() for p in (root/'dist-docs').rglob('*') if p.is_file()}
    before=hashes();command(root,'build');assert hashes()==before
    result['mounts'].append({'base':base,'pages':details,'files':len(before),'naiveRejected':True,'naiveDiagnosticCount':bad.count('Broken or unsafe URL'),'aliases':aliases})
print(json.dumps(result,indent=2,ensure_ascii=False))
