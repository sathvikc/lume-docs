import {defineConfig,defaultMessages} from 'lume-docs';
import type {Config, MessageKey} from 'lume-docs';
const config={theme:{copyCode:true},messages:{copyCode:'Copy',codeCopied:'Copied',copyFailed:'Failed'}} satisfies Config;
defineConfig(config);
defineConfig({theme:{copyCode:undefined}});
defineConfig({collections:[{label:'One',source:'one',entry:'/one/',theme:{copyCode:false}},{label:'Two',source:'two',entry:'/two/'}]});
const key:MessageKey='copyFailed';
void defaultMessages[key];
// @ts-expect-error no string coercion
defineConfig({theme:{copyCode:'true'}});
// @ts-expect-error copy label is plain text
defineConfig({messages:{copyCode:false}});
