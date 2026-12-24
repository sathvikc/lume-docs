// Development candidate ONLY, not a shipped file. Same title/heading
// substring matching; exact destination labels precede ordinary matches.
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
        return {row,text:normalize(row.textContent),direct:label(heading?heading.textContent.replace(/^› /,''):row.textContent)};
    });
    let previous=rows;
    function filter(){
        const query=normalize(input.value.slice(0,128)).trim();
        const terms=query.split(/\s+/).filter(Boolean), exact=[], rest=[], exactLabel=label(query);
        let count=0;
        for(const {row,text,direct} of entries){
            row.hidden=!terms.every(term=>text.includes(term));
            if(!row.hidden)count++;
            if(query&&!row.hidden&&direct===exactLabel)exact.push(row);else rest.push(row);
        }
        const ordered=exact.length?[...exact,...rest]:rows;
        if(ordered.some((row,i)=>row!==previous[i])){
            list.append(...ordered);
            previous=ordered;
        }
        status.textContent=count===0?'No matching titles or headings':count+' entries';
    }
    input.addEventListener('input',filter);
    document.getElementById('search-clear').addEventListener('click',()=>{input.value='';filter();input.focus();});
    controls.hidden=false;
})();
