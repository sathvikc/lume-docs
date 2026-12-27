import {defineConfig, defaultMessages, check, serve} from 'lume-docs';
import type {Config} from 'lume-docs';

// @ts-expect-error misspelled top-level key
defineConfig({title:'Example',seach:true});
// @ts-expect-error invalid search mode
defineConfig({search:'full'});
// @ts-expect-error invalid direction
defineConfig({dir:'auto'});
// @ts-expect-error invalid heading mode
defineConfig({headingIds:'legacy'});
// @ts-expect-error site frontmatter cannot be null
defineConfig({frontmatter:null});
// @ts-expect-error site search cannot be null
defineConfig({search:null});
// @ts-expect-error dictionary entries must be strings when supplied
defineConfig({messages:{search:undefined}});
// @ts-expect-error required collection label cannot be undefined
defineConfig({collections:[{label:undefined,source:'a',entry:'/a/'}]});
// @ts-expect-error unknown message key alongside valid key
defineConfig({messages:{search:'Find',serach:'Find'}});
// @ts-expect-error non-string message
defineConfig({messages:{searchCount:2}});
// @ts-expect-error unknown theme key alongside valid field
defineConfig({theme:{brand:'Example',brnad:'Other'}});
// @ts-expect-error invalid theme logo
defineConfig({theme:{logo:true}});
// @ts-expect-error favicon must be a local path or false
defineConfig({theme:{favicon:true}});
// @ts-expect-error invalid pageLinks callback result
defineConfig({theme:{pageLinks:()=>[{text:'Missing href'}]}});
// @ts-expect-error callback context has no path field
defineConfig({theme:{pageLinks:({path})=>[]}});
// @ts-expect-error explicit navigation leaf needs file
defineConfig({navigation:[{title:'Group',pages:[{title:'No file'}]}]});
// @ts-expect-error group cannot have pages and directory
defineConfig({navigation:[{title:'Group',directory:'.',pages:[{file:'index.md'}]}]});
// @ts-expect-error unsupported demo field
defineConfig({navigation:[{title:'Group',pages:[{file:'index.md',trustedDemo:{title:'Demo',markup:'<p>x</p>',script:'x()'}}]}]});
// @ts-expect-error invalid snippet shape
defineConfig({snippets:{demo:{region:'sample'}}});
// @ts-expect-error conflicting source and collections
defineConfig({source:'docs',collections:[{label:'One',source:'a',entry:'/a/'},{label:'Two',source:'b',entry:'/b/'}]});
// @ts-expect-error translations require collections
defineConfig({translations:[['/en/','/ar/']]});
// @ts-expect-error collection requires entry
defineConfig({collections:[{label:'One',source:'a'}]});
// @ts-expect-error collection cannot use site-level redirects
defineConfig({collections:[{label:'One',source:'a',entry:'/a/',redirects:{'/old/':'/a/'}}]});
// @ts-expect-error collection source options belong to collections
defineConfig({headingAliases:{'index.md':{old:'new'}},collections:[{label:'One',source:'a',entry:'/a/'}]});
// @ts-expect-error immutable dictionary
defaultMessages.search='change';
// @ts-expect-error unknown dictionary key
defaultMessages.serach;
// @ts-expect-error satisfies retains typo check
const wrong = {title:'Example',theme:{link:[]}} satisfies Config;
void wrong;

// @ts-expect-error inline semantics requires boolean
defineConfig({inlineSemantics:'yes'});
// @ts-expect-error collection override does not accept null
defineConfig({collections:[{label:'One',source:'a',entry:'/a/',inlineSemantics:null}]});

// @ts-expect-error topics require collections
defineConfig({versionTopics:[['/new/','/old/']]});
// @ts-expect-error version topics are site-level
defineConfig({collections:[{label:'New',source:'new',entry:'/new/',versionTopics:[['/new/','/old/']]}]});
// @ts-expect-error invalid topic route group shape
defineConfig({collections:[{label:'New',source:'new',entry:'/new/'}],versionTopics:['/new/','/old/']});

// @ts-expect-error grouped links are a check invocation option, not site config
defineConfig({allLinks:true});
// @ts-expect-error invalid check option value
check({},undefined,{allLinks:'yes'});

// @ts-expect-error serve intentionally has no public host option
serve({},undefined,{host:'0.0.0.0'});
// @ts-expect-error numeric port only
serve({},undefined,{port:'4173'});

// @ts-expect-error prerender accepts a route list, not a string
serve({},undefined,{prerender:'/'});
// @ts-expect-error each route must be a string
serve({},undefined,{prerender:[1]});

// @ts-expect-error paired logos need both paths
defineConfig({theme:{logo:{light:"light.png"}}});
// @ts-expect-error paired logos accept only raster paths, not booleans
defineConfig({theme:{logo:{light:"light.png",dark:false}}});
