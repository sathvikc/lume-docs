// This optional local enhancement never reads the clipboard or changes code.
// No insecure-context fallback: readers can always select the original code.
(()=>{
    if(!window.isSecureContext||typeof window.navigator.clipboard?.writeText!=='function')return;
    const labels=JSON.parse(window.document.currentScript.dataset.copyMessages);
    const setLabel=(node,key)=>{
        const {text,lang,dir}=labels[key];
        node.textContent=text;
        node.lang=lang;
        node.dir=dir;
    };
    const visible=node=>node.isConnected&&node.getClientRects().length>0&&
        !node.closest('[hidden],details:not([open])')&&window.getComputedStyle(node).visibility==='visible'&&
        (typeof node.checkVisibility!=='function'||node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
    for(const code of window.document.querySelectorAll('article pre > code')){
        const pre=code.parentElement;
        if(pre.dataset.lumeCopyReady)continue;
        pre.dataset.lumeCopyReady='true';
        const controls=window.document.createElement('div'),button=window.document.createElement('button'),status=window.document.createElement('span');
        controls.className='lume-copy-controls';
        button.type='button';setLabel(button,'copyCode');
        status.setAttribute('role','status');status.setAttribute('aria-atomic','true');
        controls.append(button,status);pre.before(controls);
        let serial=0;
        button.addEventListener('click',async event=>{
            if(!event.isTrusted||!visible(button))return;
            const attempt=++serial;
            status.textContent='';
            if(!visible(code)){setLabel(status,'copyFailed');return;}
            let key='codeCopied';
            try{await window.navigator.clipboard.writeText(code.textContent);}
            catch{key='copyFailed';}
            if(attempt===serial&&button.isConnected&&status.isConnected&&code.isConnected)setLabel(status,key);
        });
    }
})();
