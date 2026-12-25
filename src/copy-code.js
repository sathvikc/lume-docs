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
    // Without the native check, ancestor opacity and skipped content aren't
    // reliably detected by geometry alone. Leave the original selectable code.
    const visible=node=>{
        try{
            return node.isConnected&&node.getClientRects().length>0&&
                !node.closest('[hidden],details:not([open])')&&window.getComputedStyle(node).visibility==='visible'&&
                typeof node.checkVisibility==='function'&&node.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true,checkOpacity:true,checkVisibilityCSS:true});
        }catch{return false;}
    };
    if(!visible(window.document.documentElement))return;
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
            if(!event.isTrusted)return;
            const attempt=++serial;
            if(!visible(button))return;
            status.textContent='';
            if(!visible(code)){setLabel(status,'copyFailed');return;}
            let key='codeCopied';
            try{await window.navigator.clipboard.writeText(code.textContent);}
            catch{key='copyFailed';}
            if(attempt===serial&&status.isConnected&&visible(button)&&visible(code))setLabel(status,key);
        });
    }
})();
