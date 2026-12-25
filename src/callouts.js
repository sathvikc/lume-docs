// GitHub-style alerts only. Work with parsed Markdown nodes, not HTML or
// arbitrary directives. Check the original marker to distinguish escaped
// text, code, reference links and same-line prose from real alert syntax.
import {message,messageProperties} from './messages.js';

const labels={NOTE:'calloutNote',TIP:'calloutTip',IMPORTANT:'calloutImportant',WARNING:'calloutWarning',CAUTION:'calloutCaution'};
export const calloutClasses=['lume-callout',...Object.keys(labels).map(key=>'lume-callout-'+key.toLowerCase())];

export function convertCallouts(root,source,c){
    for(const quote of root.children){
        if(quote.type!=='blockquote')continue;
        const first=quote.children[0], token=first?.children?.[0];
        if(first?.type!=='paragraph'||token?.type!=='text'||!quote.position)continue;
        const marker=/^>[ \t]+\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\r?\n/.exec(source.slice(quote.position.start.offset,quote.position.end.offset));
        if(!marker)continue;
        const kind=marker[1], prefix='[!'+kind+']';
        if(token.value===prefix){
            if(quote.children.length===1&&first.children.length===1)continue;
            first.children.shift();
            if(first.children[0]?.type==='break')first.children.shift();
        }else if(token.value.startsWith(prefix+'\n')||token.value.startsWith(prefix+'\r\n')){
            token.value=token.value.slice(prefix.length).replace(/^\r?\n/,'');
            if(!token.value)first.children.shift();
        }else continue;
        if(!first.children.length)quote.children.shift();
        // The body stays normal Markdown and the sanitizer/URL graph still
        // validate it. No generated IDs or active ARIA alert role.
        quote.data={hName:'aside',hProperties:{className:['lume-callout','lume-callout-'+kind.toLowerCase()],role:'note'}};
        quote.children.unshift({type:'paragraph',children:[{type:'strong',data:{hProperties:messageProperties(c,labels[kind])},children:[{type:'text',value:message(c,labels[kind])}]}]});
    }
}
