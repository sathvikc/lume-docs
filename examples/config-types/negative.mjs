// @ts-check
import {defineConfig,check} from 'lume-docs';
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
