// Research-only, deliberately limited embedded reading viewer. No HTML
// insertion or second reactive engine. Lume owns route state and keyed article
// replacement; the node factory only constructs the validated inert tree.
const tags=new Set('article h1 h2 h3 h4 h5 h6 div p pre code ul ol li a table thead tbody tr th td em strong blockquote span hr br'.split(' '));
const attrs={a:new Set(['href']),div:new Set(['class','id']),code:new Set(['class']),pre:new Set(['tabindex','dir']),table:new Set(['tabindex']),h2:new Set(['id']),h3:new Set(['id']),h4:new Set(['id']),h5:new Set(['id']),h6:new Set(['id'])};
function safeHref(value){
    if(value.startsWith('#'))return true;
    if(value.startsWith('/')&&!value.startsWith('//')&&!/[\\\u0000-\u0020]/.test(value)&&!/%2f|%5c/i.test(value))return new URL(value,location.origin).origin===location.origin;
    return /^https:\/\//.test(value)&&!/[\\\u0000-\u0020]/.test(value);
}
function node(spec,depth=0){
    if(depth>40)throw Error('tree depth');
    if(typeof spec==='string')return document.createTextNode(spec);
    if(!Array.isArray(spec)||spec.length!==3||!tags.has(spec[0])||!Array.isArray(spec[1])||!Array.isArray(spec[2]))throw Error('unsupported node');
    const [tag,attributes,children]=spec,el=document.createElement(tag),seen=new Set();
    for(const pair of attributes){
        if(!Array.isArray(pair)||pair.length!==2||typeof pair[1]!=='string'||!attrs[tag]?.has(pair[0])||seen.has(pair[0]))throw Error('unsupported attribute');
        const [name,value]=pair;seen.add(name);
        if(name==='href'&&!safeHref(value))throw Error('unsafe href');
        if(name==='tabindex'&&value!=='0')throw Error('unsupported tabindex');
        if(name==='dir'&&!['ltr','rtl','auto'].includes(value))throw Error('unsupported dir');
        if(name==='id'&&!/^[A-Za-z0-9_\p{L}\p{M}\p{N}.-]+$/u.test(value))throw Error('unsupported id');
        if(name==='class'&&!/^[A-Za-z0-9 _.-]+$/.test(value))throw Error('unsupported class');
        el.setAttribute(name,value);
    }
    for(const child of children)el.append(node(child,depth+1));
    return el;
}
const main=document.querySelector('main'),status=document.getElementById('status'),nav=document.querySelector('nav');
const known=new Map([...nav.querySelectorAll('a')].map(a=>[new URL(a.href).pathname,a.dataset.payload]));
const cache=new Map(),pending=new Map(),store=Lume.state({items:[],status:'Loading documentation…'});
Lume.bindDom(document.body,store,{immediate:true});
Lume.repeat(main,store,'items',{key:item=>item.route,element:'article',create:(item,el)=>{
    const prepared=node(cache.get(item.route).article);
    while(prepared.firstChild)el.append(prepared.firstChild);
},preserveScroll:null});
let generation=0;
async function load(url,moveFocus){
    const route=url.pathname,id=known.get(route),ticket=++generation;
    if(!id){store.status='Page not available in this viewer.';return;}
    try{
        if(!cache.has(route)){
            if(!pending.has(route))pending.set(route,fetch(id,{credentials:'same-origin'}).then(async response=>{
                if(!response.ok||Number(response.headers.get('content-length'))>512*1024)throw Error('invalid payload');
                const data=await response.json();
                if(data.route!==route||typeof data.title!=='string'||!['en','ja','ar'].includes(data.lang)||!['','ltr','rtl'].includes(data.dir)||data.article?.[0]!=='article')throw Error('invalid data');
                node(data.article); // validate completely before committing state
                return data;
            }).finally(()=>pending.delete(route)));
            cache.set(route,await pending.get(route));
        }
        if(ticket!==generation)return;
        const page=cache.get(route);
        Lume.batch(()=>{store.items=[{route}];store.status='';});
        document.title=page.title;document.documentElement.lang=page.lang;
        if(page.dir)document.documentElement.dir=page.dir;else document.documentElement.removeAttribute('dir');
        for(const link of nav.querySelectorAll('a')){if(new URL(link.href).pathname===route)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
        main.dataset.ready=route;
        let target;
        if(url.hash){try{target=document.getElementById(decodeURIComponent(url.hash.slice(1)));}catch{}}
        if(target)target.scrollIntoView();else if(moveFocus)window.scrollTo(0,0);
        if(moveFocus){const heading=target??main.querySelector('h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
    }catch{if(ticket===generation){store.items=[];store.status='Documentation unavailable.';delete main.dataset.ready;}}
}
document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[href]');if(!anchor||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||anchor.target)return;
    const url=new URL(anchor.href);if(url.origin!==location.origin||!known.has(url.pathname)||url.pathname===location.pathname)return;
    event.preventDefault();history.pushState(null,'',url);load(url,true);
});
window.addEventListener('popstate',()=>load(new URL(location.href),true));
load(new URL(location.href),false);
