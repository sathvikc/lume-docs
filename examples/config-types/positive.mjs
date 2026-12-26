// @ts-check
import {defineConfig} from 'lume-docs';
/** @satisfies {import('lume-docs').Config} */
const config = { title:'Plain JS',inlineSemantics:true,search:'body',theme:{pageLinks({file,route,title}){return [{text:file+' '+title,href:route}]}} };
const collectionConfig = defineConfig({frontmatter:true, siteUrl:undefined, collections:[{label:'English',source:'en',entry:'/en/',frontmatter:null,inlineSemantics:false,search:null,headingIds:null},{label:'Arabic',source:'ar',entry:'/ar/',frontmatter:false,theme:{brand:undefined}}],source:undefined});
void collectionConfig;
/** @param {string | undefined} siteUrl @param {string | undefined} base */
function configFromEnvironment(siteUrl,base){return defineConfig({siteUrl,base})}
void configFromEnvironment;
export default defineConfig(config);
