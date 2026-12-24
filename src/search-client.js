// No HTML injection or network requests; only filter the generated link list.
(() => {
    const controls=document.getElementById('search-controls');
    const input=document.getElementById('search-query');
    const status=document.getElementById('search-status');
    const rows=Array.from(document.getElementById('search-results').children);
    const normalize=s=>s.normalize('NFKC').toLowerCase();
    const entries=rows.map(row=>({row,text:normalize(row.textContent)}));
    function filter(){
        const terms=normalize(input.value.slice(0,128)).trim().split(/\s+/).filter(Boolean);
        let count=0;
        for(const {row,text} of entries){
            row.hidden=!terms.every(term=>text.includes(term));
            if(!row.hidden)count++;
        }
        status.textContent=count===0?'No matching titles or headings':count+' entries';
    }
    input.addEventListener('input',filter);
    document.getElementById('search-clear').addEventListener('click',()=>{input.value='';filter();input.focus();});
    controls.hidden=false;
})();
