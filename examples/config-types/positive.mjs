// @ts-check
import {defineConfig,check,serve} from 'lume-docs';
/** @satisfies {import('lume-docs').Config} */
const config = { title:'Plain JS',inlineSemantics:true,search:'body',theme:{pageLinks({file,route,title}){return [{text:file+' '+title,href:route}]}} };
const collectionConfig = defineConfig({frontmatter:true, siteUrl:undefined, collections:[{label:'English',source:'en',entry:'/en/',frontmatter:null,inlineSemantics:false,search:null,headingIds:null},{label:'Arabic',source:'ar',entry:'/ar/',frontmatter:false,theme:{brand:undefined}}],source:undefined});
void collectionConfig;
/** @param {string | undefined} siteUrl @param {string | undefined} base */
function configFromEnvironment(siteUrl,base){return defineConfig({siteUrl,base})}
void configFromEnvironment;
export default defineConfig(config);

const topics=defineConfig({collections:[{label:'New',source:'new',entry:'/new/'},{label:'Old',source:'old',entry:'/old/'}],versionTopics:[['/new/guide/','/old/topic/']]});
void topics;

void check(config,undefined,{allLinks:true});

void serve(config,undefined,{port:0,prerender:Object.freeze(['/'])}).then(site=>site.close());

defineConfig({theme:{logo:{light:"light.png",dark:"dark.png"}}});
