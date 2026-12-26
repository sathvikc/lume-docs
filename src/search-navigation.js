// Shared by all generated search clients. This function is embedded, not
// delivered as a separate browser resource.
export function searchNavigation(input,list,store){
    const key='lumeDocsSearch';
    const supported=typeof history!=='undefined'&&typeof history.replaceState==='function';
    function saved(){
        if(!supported)return;
        try{
            const value=history.state?.[key];
            if(value?.path===location.pathname&&typeof value.query==='string'&&value.query.length<=128&&value.query.trim())return value;
        }catch{ /* Restricted history must not prevent search. */ }
    }
    function remember(value){
        if(!supported)return;
        try{
            const state=history.state;
            if(state!==null&&(typeof state!=='object'||Object.getPrototypeOf(state)!==Object.prototype))return;
            if(!value&&!Object.prototype.hasOwnProperty.call(state??{},key))return;
            const next={...state};
            if(value)next[key]=value;
            else delete next[key];
            history.replaceState(Object.keys(next).length?next:null,'');
        }catch{ /* History may be disabled, throttled or unavailable. */ }
    }
    // Native history is deliberately separate from reactive input binding.
    input.addEventListener('input',()=>remember());
    const controller={clear:()=>remember()};
    if(!supported)return controller;
    // Remember only a search used to follow an ordinary same-tab result.
    // Do not put typing, query parameters or new entries into the URL/history.
    list.addEventListener('click',event=>{
        if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        const link=event.target.closest?.('a');
        if(!link||!list.contains(link)||link.closest('li')?.hidden||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
        const query=input.value.slice(0,128);
        remember(query.trim()?{path:location.pathname,query,...(event.detail===0?{link:link.getAttribute('href')}: {})}:undefined);
    });
    const restore=(initial=false)=>{
        const value=saved();
        if(value){
            store.query=value.query;
            // Some browsers restore/reset the native control independently
            // of a preserved document. A same-value store assignment is inert.
            if(input.value!==value.query)input.value=value.query;
        }else if(initial||input.value!==store.query)store.query=input.value;
        return value;
    };
    restore(true);
    // A browser may recreate the document or restore the existing DOM and
    // reset the autocomplete-off input. Reconcile the filter on arrival.
    addEventListener('pageshow',event=>{
        const value=restore();
        const traversed=event.persisted||performance.getEntriesByType?.('navigation')[0]?.type==='back_forward';
        if(traversed&&typeof value?.link==='string'&&document.activeElement===document.body){
            const row=Array.from(list.children).find(r=>!r.hidden&&r.querySelector('a')?.getAttribute('href')===value.link);
            row?.querySelector('a')?.focus();
        }
    });
    return controller;
}
