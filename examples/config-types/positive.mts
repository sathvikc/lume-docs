import {build, check, defineConfig, defaultMessages, normalizeConfig, serve} from 'lume-docs';
import type {Config, CollectionConfig, ThemeLink, PageContext, CheckResult, CheckOptions, BuildResult, NormalizedConfig, MessageKey, ServeResult} from 'lume-docs';

const demo = {title:'Example',markup:'<p>Example</p>',stylesheet:'p{color:green}',script:'document.title="Example"'};
const common = {
    title:'Example', base:'/project/', outDir:'dist-docs', entry:'/',
    siteUrl:'https://example.com/project/', sitemap:true, legacySpa:false,
    redirects:{'/old/':'/guide/#new-heading'}, lang:'en', dir:'ltr',
    frontmatter:true, callouts:true, inlineSemantics:true, search:'body-words', headingIds:'github',
    messages:{search:'Find',searchCount:'{count} results'},
    theme:{brand:'Example',logo:false,favicon:'branding/icon.png',css:['theme.css'],links:[{text:'Home',href:'/',lang:'en',dir:'ltr'}],
        announcement:'Hello',footer:'Footer',toc:true,pager:false,sourceLink:true,
        async pageLinks({file,route,title,collection}) {
            const page: PageContext = {file,route,title,collection};
            const links: ThemeLink[] = [{text:page.title,href:page.route}];
            return links;
        }}
} satisfies Config;
const single = {
    ...common,source:'docs',
    navigation:[{title:'Start',open:true,pages:[{file:'index.md'},{title:'Guides',pages:[{file:'guide.md',route:'/guide/',headingOverrides:{previous:'current'},trustedDemo:demo}]}]}],
    downloads:['public.mjs'],snippets:{full:'public.mjs',region:{file:'public.mjs',region:'sample'}},
    headingAliases:{'guide.md':{'old-heading':'new-heading'}},
    githubSource:{repository:'owner/repo',commit:'a'.repeat(40),refs:['main'],externalFiles:['src/index.js'],localRoutes:{'docs/old.md':'/guide/'}},
    unavailableLinks:[{file:'index.md',href:'old.md'}]
} satisfies Config;
const first = {
    label:'English',source:'en',entry:'/en/',lang:'en',versioned:false,frontmatter:null,inlineSemantics:false,search:null,headingIds:null,
    navigation:[{title:'Docs',directory:'.'}],noindex:false,
    theme:{css:'theme.css',favicon:false,pageLinks:({route})=>[{text:'Link',href:route}]}
} satisfies CollectionConfig;
const multi = defineConfig({
    title:'Translated',collections:[first,{label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{languages:'اللغات'},versioned:false,noindex:true,search:false}],
    translations:[['/en/','/ar/']],theme:{links:[{text:'العربية',href:'/ar/',lang:'ar',dir:'rtl'}]}
});
// Trusted config code commonly calculates optional fields that may be
// undefined. Every supported optional authored field accepts omission.
function configFromEnvironment(siteUrl: string | undefined, base: string | undefined) {
    return defineConfig({siteUrl,base});
}
void configFromEnvironment;
const environmentUrl: string | undefined = undefined;
const undefinedSingle = defineConfig({
    title:undefined,source:undefined,base:undefined,entry:undefined,outDir:undefined,siteUrl:environmentUrl,sitemap:undefined,
    legacySpa:undefined,redirects:undefined,frontmatter:undefined,callouts:undefined,inlineSemantics:undefined,lang:undefined,dir:undefined,messages:undefined,
    search:undefined,headingIds:undefined,headingAliases:undefined,githubSource:undefined,unavailableLinks:undefined,
    downloads:undefined,snippets:undefined,navigation:undefined,theme:undefined,collections:undefined,translations:undefined
});
const undefinedNested = defineConfig({
    theme:{brand:undefined,logo:undefined,favicon:undefined,css:undefined,links:[{text:'Home',href:'/',lang:undefined,dir:undefined}],pageLinks:undefined,
        announcement:undefined,footer:undefined,toc:undefined,pager:undefined,sourceLink:undefined},
    githubSource:{repository:'owner/repo',commit:'a'.repeat(40),refs:undefined,externalFiles:undefined,localRoutes:undefined},
    snippets:{whole:{file:'public.mjs',region:undefined}},navigation:[{title:'Docs',open:undefined,directory:undefined,pages:[
        {file:'index.md',title:undefined,route:undefined,headingOverrides:undefined,trustedDemo:undefined,pages:undefined,directory:undefined}
    ]}]
});
const undefinedMulti = defineConfig({
    collections:[{label:'One',source:'one',entry:'/one/',versioned:undefined,noindex:undefined,frontmatter:undefined,search:undefined,headingIds:undefined},
        {label:'Two',source:'two',entry:'/two/'}],
    source:undefined,navigation:undefined,headingAliases:undefined,downloads:undefined,snippets:undefined,githubSource:undefined,
    unavailableLinks:undefined,translations:undefined,versionTopics:undefined
});
void [undefinedSingle,undefinedNested,undefinedMulti];
const checked: Promise<CheckResult> = check(single);
const built: Promise<BuildResult> = build(multi);
const normalized: Promise<NormalizedConfig> = normalizeConfig();
void [checked,built,normalized,defaultMessages.search];
const message: MessageKey = 'search';
void message;

const topics = defineConfig({collections:[{label:'New',source:'new',entry:'/new/'},{label:'Old',source:'old',entry:'/old/'}],versionTopics:[['/new/guide/','/old/topic/']]});
void topics;

const checkOptions: CheckOptions = {allLinks:true};
const grouped: Promise<CheckResult> = check(single,undefined,checkOptions);
void grouped;

const serving: Promise<ServeResult> = serve(single, undefined, {port:0,prerender:Object.freeze(['/'])});
void serving.then(site=>site.close());

defineConfig({theme:{logo:{light:"light.png",dark:"dark.png"}}});
