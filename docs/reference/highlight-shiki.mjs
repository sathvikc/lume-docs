// Optional author-owned adapter: install shiki@4.8.2 in your docs project.
import {createHighlighter} from 'shiki';
const theme='github-dark-high-contrast';
const highlighter=await createHighlighter({
    themes:[theme],
    langs:['javascript','typescript','jsx','tsx','json','jsonc','bash','html','css','python','rust','yaml','markdown']
});
const languages=new Set(highlighter.getLoadedLanguages());
const palette=new Set(['72f088','9198a1','91cbff','addcff','dbb7ff','f0f6fc','ff9492','ffb1af','ffb757']);
export default function highlightCode({code,language}){
    if(!languages.has(language)||code.length>100000)return;
    const {tokens}=highlighter.codeToTokens(code,{lang:language,theme});
    const result=[];
    for(const [i,line] of tokens.entries()){
        if(i)result.push({text:'\n'});
        for(const token of line){
            if(!token.content)continue;
            const color=token.color?.slice(1).toLowerCase();
            result.push({text:token.content,...(palette.has(color)?{className:'lume-syntax-'+color}:{})});
        }
    }
    if(result.map(t=>t.text).join('')!==code)return;
    return result;
}
