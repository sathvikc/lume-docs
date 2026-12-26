import { defineConfig, check, build, normalizeConfig, type CheckResult, type BuildResult } from 'lume-docs';
const config=defineConfig({base:'/manual/',search:'body',collections:[{label:'English',source:'en',entry:'/docs/',lang:'en',dir:'ltr',search:'body-words'},{label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',versioned:false}],theme:{highlightCode:({code})=>[{text:code,className:'lume-syntax-test'}],copyCode:true}});
const validate:Promise<CheckResult>=check(config,undefined,{allLinks:true});
const generate:Promise<BuildResult>=build(config);
const normalized=normalizeConfig(config);
// @ts-expect-error invalid direction
defineConfig({dir:'auto'});
// @ts-expect-error invalid search flag
defineConfig({search:'unknown'});
// @ts-expect-error a collection needs a source
defineConfig({collections:[{label:'Missing',entry:'/'}]});
void [validate,generate,normalized];
