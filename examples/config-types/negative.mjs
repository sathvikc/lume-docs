// @ts-check
import {defineConfig,check,serve} from 'lume-docs';
// @ts-expect-error misspelled nested option
defineConfig({theme:{brand:'Example',brnad:'Typo'}});
// @ts-expect-error invalid callback result
defineConfig({theme:{pageLinks:()=>[1]}});
// @ts-expect-error site frontmatter cannot be null
defineConfig({frontmatter:null});
// @ts-expect-error supplied message must be a string
defineConfig({messages:{search:undefined}});
/** @type {import('lume-docs').Config} */
// @ts-expect-error invalid search value
const config={search:'invalid'};
export default config;

// @ts-expect-error inline semantics requires boolean
defineConfig({inlineSemantics:1});

// @ts-expect-error topics require collections
defineConfig({versionTopics:[['/new/','/old/']]});

// @ts-expect-error invalid check option value
check({},undefined,{allLinks:1});

// @ts-expect-error serve has no public host option
serve({},undefined,{host:'0.0.0.0'});

// @ts-expect-error prerender accepts a route list, not a string
serve({},undefined,{prerender:'/'});
// @ts-expect-error each route must be a string
serve({},undefined,{prerender:[1]});

// @ts-expect-error paired logos need both paths
defineConfig({theme:{logo:{light:"light.png"}}});
