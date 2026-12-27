// Search data and ranking are independent of the DOM and Lume.js.
export function normalizeSearch(value){return value.normalize('NFKC').toLowerCase();}
export function searchLabel(value){return normalizeSearch(value).trim().replace(/\(\)$/,'');}
export function searchEntries(rows,body){
    return rows.map(({text,label,blocks},id)=>({
        id,text:normalizeSearch(text),direct:searchLabel(label),
        blocks:body?blocks.map(normalizeSearch):[],
        visible:{id,hidden:false},hidden:{id,hidden:true}
    }));
}
export function searchSegments(locale,intl=Intl){
    let segmenter,scriptsWithoutSpaces;
    try{
        if(typeof intl.Segmenter==='function'&&intl.Segmenter.supportedLocalesOf([locale]).length){
            scriptsWithoutSpaces=new RegExp(String.raw`[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]`,'u');
            segmenter=new intl.Segmenter(locale,{granularity:'word'});
        }
    }catch{ /* Older runtimes keep literal lookup. */ }
    return terms=>!segmenter?terms:terms.flatMap(term=>{
        if(!scriptsWithoutSpaces.test(term))return [term];
        const parts=[...segmenter.segment(term)];
        return parts.every(p=>p.isWordLike)?parts.map(p=>p.segment):[term];
    });
}
export function rankSearch(entries,value,body,segmentTerms){
    const query=normalizeSearch(value.slice(0,128)).trim(),terms=query.split(/\s+/).filter(Boolean),exactLabel=searchLabel(query);
    function match(terms){
        const exact=[],titles=[],prose=[],rest=[];
        let count=0;
        for(const e of entries){
            if(terms.every(term=>e.text.includes(term))){
                count++;
                (query&&e.direct===exactLabel?exact:body?titles:rest).push(e.visible);
                continue;
            }
            let length=Infinity;
            if(body)for(const block of e.blocks)if(block.length<length&&terms.every(term=>block.includes(term)))length=block.length;
            if(length===Infinity)rest.push(e.hidden);
            else{count++;prose.push({row:e.visible,length});}
        }
        prose.sort((a,b)=>a.length-b.length);
        return {ordered:[...exact,...titles,...prose.map(p=>p.row),...rest],count};
    }
    let result=match(terms);
    if(query&&result.count===0&&segmentTerms){
        const segments=segmentTerms(terms);
        if(segments.length>terms.length)result=match(segments);
    }
    return result;
}
// Arabic technical prose often contains optional vowel marks/shadda.
// Retain successful literal/segmented queries exactly; retry only an empty
// opt-in Arabic result. Do not fold alef/hamza, punctuation or other scripts.
export function rankArabicSearch(literal,entries,value,body,segmentTerms){
    const result=literal(entries,value,body,segmentTerms);
    const query=normalizeSearch(value.slice(0,128)).trim();
    if(result.count||!/[\u0621-\u064A]/.test(query))return result;
    const fold=s=>s.replace(/[\u064B-\u0652\u0670]/g,'');
    const folded=fold(query);
    // NFKC can expand a bounded raw query. The literal ranker would slice
    // this intermediate again, potentially dropping significant punctuation.
    // Removing a mark can also expose a new Unicode composition.
    if(folded.length>128||normalizeSearch(folded)!==folded)return result;
    return literal(entries.map(e=>({...e,text:fold(e.text),direct:fold(e.direct),blocks:e.blocks.map(fold)})),folded,body);
}
export function searchStatus(count,body,messages){
    if(!messages)return {text:count===0?(body?'No matching titles, headings or prose':'No matching titles or headings'):count+' entries'};
    const {text,lang,dir}=messages[count===0?'empty':'count'];
    return {text:text.replace('{count}',()=>String(count)),lang,dir};
}

// Adopt the static, accessible result nodes. Lume.js owns reactive state,
// input/status bindings and keyed ordering; no second DOM renderer.
export function mountSearch(body,words,localized){
    if(typeof Lume==='undefined')return; // static list remains usable if enhancement cannot load
    const main=document.querySelector('main.search-page'),input=document.getElementById('search-query');
    const status=document.getElementById('search-status'),list=document.getElementById('search-results');
    if(main.dataset.lumeSearchReady)return;
    const rows=Array.from(list.children);
    const entries=searchEntries(rows.map(row=>{
        const heading=row.querySelector('span');
        return {text:row.textContent,label:heading?heading.textContent.replace(/^› /,''):row.textContent,
            blocks:body?JSON.parse(row.getAttribute('data-body')||'[]'):[]};
    }),body);
    const segmentTerms=words?searchSegments(list.getAttribute('data-locale')):undefined;
    const messages=localized?Object.fromEntries(['count','empty'].map(key=>[key,{text:status.getAttribute('data-'+key),lang:status.getAttribute('data-'+key+'-lang'),dir:status.getAttribute('data-'+key+'-dir')}])):undefined;
    let navigation;
    const store=Lume.state({query:input.value,status:status.textContent,statusLang:status.lang||'en',statusDir:status.dir||'ltr',
        hideControls:true,items:entries.map(e=>e.visible),clear(){
            navigation.clear();
            store.query='';
            input.focus();
        }});
    let next=0;
    Lume.repeat(list,store,'items',{
        key:item=>item.id,
        // The public element factory supplies the existing nodes in initial
        // static order. Every key remains in the list (hidden or visible).
        element:()=>rows[next++],
        create:()=>{},
        update:(item,row)=>{row.hidden=item.hidden;},
        preserveScroll:null
    });
    Lume.bindDom(main,store,{immediate:true,handlers:[Lume.on('click'),Lume.stringAttr('lang'),Lume.stringAttr('dir')]});
    // The query is the explicit source. A synchronous batch notifies repeat's
    // subscriber, which reads items; an auto-tracked effect would also track
    // that read and repeatedly write its own dependency.
    Lume.watch(store,'query',query=>{
        const {ordered,count}=rankSearch(entries,query,body,segmentTerms);
        Lume.batch(()=>{
            store.items=ordered;
            const message=searchStatus(count,body,messages);
            if(messages){store.statusLang=message.lang;store.statusDir=message.dir;}
            store.status=message.text;
        });
    });
    navigation=searchNavigation(input,list,store);
    main.dataset.lumeSearchReady='true';
    store.hideControls=false;
}
