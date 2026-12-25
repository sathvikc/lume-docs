// Optional locale word fallback after literal prose lookup returns no results.
(() => {
    const controls=document.getElementById('search-controls');
    const input=document.getElementById('search-query');
    const status=document.getElementById('search-status');
    const list=document.getElementById('search-results');
    const rows=Array.from(list.children);
    const normalize=s=>s.normalize('NFKC').toLowerCase();
    const label=s=>normalize(s).trim().replace(/\(\)$/,'');
    const entries=rows.map(row=>{
        const heading=row.querySelector('span');
        return {row,text:normalize(row.textContent),direct:label(heading?heading.textContent.replace(/^› /,''):row.textContent),blocks:JSON.parse(row.getAttribute('data-body')||'[]').map(normalize)};
    });
    let segmenter,scriptsWithoutSpaces;
    const locale=list.getAttribute('data-locale');
    try {
        if(typeof Intl.Segmenter==='function'&&Intl.Segmenter.supportedLocalesOf([locale]).length){
            scriptsWithoutSpaces=new RegExp(String.raw`[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]`,'u');
            segmenter=new Intl.Segmenter(locale,{granularity:'word'});
        }
    } catch { /* Older runtimes keep literal lookup. */ }
    function segmentTerms(terms){
        if(!segmenter)return terms;
        return terms.flatMap(term=>{
            if(!scriptsWithoutSpaces.test(term))return [term];
            const parts=[...segmenter.segment(term)];
            return parts.every(p=>p.isWordLike)?parts.map(p=>p.segment):[term];
        });
    }
    let previous=rows;
    function filter(){
        const query=normalize(input.value.slice(0,128)).trim();
        const terms=query.split(/\s+/).filter(Boolean);
        function match(terms){
            const exact=[], titles=[], body=[], hidden=[], exactLabel=label(query);
            for(const {row,text,direct,blocks} of entries){
                if(terms.every(term=>text.includes(term))){
                    row.hidden=false;
                    (query&&direct===exactLabel?exact:titles).push(row);
                    continue;
                }
                let length=Infinity;
                for(const block of blocks)if(block.length<length&&terms.every(term=>block.includes(term)))length=block.length;
                row.hidden=length===Infinity;
                if(row.hidden)hidden.push(row);
                else body.push({row,length});
            }
            body.sort((a,b)=>a.length-b.length);
            return {ordered:[...exact,...titles,...body.map(b=>b.row),...hidden],count:exact.length+titles.length+body.length};
        }
        let {ordered,count}=match(terms);
        if(query&&count===0){
            const segments=segmentTerms(terms);
            if(segments.length>terms.length)({ordered,count}=match(segments));
        }
        if(ordered.some((row,i)=>row!==previous[i])){
            list.append(...ordered);
            previous=ordered;
        }
        status.textContent=count===0?'No matching titles, headings or prose':count+' entries';
    }
    input.addEventListener('input',filter);
    document.getElementById('search-clear').addEventListener('click',()=>{input.value='';filter();input.focus();});
    controls.hidden=false;
})();
