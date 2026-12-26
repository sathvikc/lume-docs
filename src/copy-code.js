// Optional local enhancement. Clipboard permission/visibility are browser
// capabilities; Lume.js owns labels, status and event binding.
(()=>{
    if(typeof Lume==='undefined'||!window.isSecureContext||typeof window.navigator.clipboard?.writeText!=='function')return;
    const labels=JSON.parse(window.document.currentScript.dataset.copyMessages);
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
    const template=window.document.querySelector('template[data-lume-copy-template]');
    for(const code of window.document.querySelectorAll('article pre > code')){
        const pre=code.parentElement;
        if(pre.dataset.lumeCopyReady)continue;
        const controls=template.content.firstElementChild.cloneNode(true);
        const button=controls.querySelector('button'),status=controls.querySelector('[role="status"]');
        let serial=0;
        const setStatus=key=>{
            const label=labels[key];
            Lume.batch(()=>{store.status=label.text;store.statusLang=label.lang;store.statusDir=label.dir;});
        };
        const store=Lume.state({status:'',statusLang:labels.copyCode.lang,statusDir:labels.copyCode.dir,
            buttonText:labels.copyCode.text,buttonLang:labels.copyCode.lang,buttonDir:labels.copyCode.dir,
            async copy(event){
                if(!event.isTrusted)return;
                const attempt=++serial;
                if(!visible(button))return;
                store.status='';
                if(!visible(code)){setStatus('copyFailed');return;}
                let key='codeCopied';
                try{await window.navigator.clipboard.writeText(code.textContent);}
                catch{key='copyFailed';}
                if(attempt===serial&&status.isConnected&&visible(button)&&visible(code))setStatus(key);
            }
        });
        Lume.bindDom(controls,store,{immediate:true,handlers:[Lume.on('click'),Lume.stringAttr('lang'),Lume.stringAttr('dir')]});
        pre.dataset.lumeCopyReady='true';pre.before(controls);
    }
})();
