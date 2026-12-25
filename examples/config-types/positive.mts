import {build, check, defineConfig, defaultMessages, normalizeConfig} from 'lume-docs';
import type {Config, CollectionConfig, ThemeLink, PageContext, CheckResult, BuildResult, NormalizedConfig, MessageKey} from 'lume-docs';

const demo = {title:'Example',markup:'<p>Example</p>',stylesheet:'p{color:green}',script:'document.title="Example"'};
const common = {
    title:'Example', base:'/project/', outDir:'dist-docs', entry:'/',
    siteUrl:'https://example.com/project/', sitemap:true, legacySpa:false,
    redirects:{'/old/':'/guide/#new-heading'}, lang:'en', dir:'ltr',
    frontmatter:true, callouts:true, search:'body-words', headingIds:'github',
    messages:{search:'Find',searchCount:'{count} results'},
    theme:{brand:'Example',logo:false,css:['theme.css'],links:[{text:'Home',href:'/',lang:'en',dir:'ltr'}],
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
    label:'English',source:'en',entry:'/en/',lang:'en',versioned:false,
    navigation:[{title:'Docs',directory:'.'}],noindex:false,
    theme:{css:'theme.css',pageLinks:({route})=>[{text:'Link',href:route}]}
} satisfies CollectionConfig;
const multi = defineConfig({
    title:'Translated',collections:[first,{label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{languages:'اللغات'},versioned:false,noindex:true,search:false}],
    translations:[['/en/','/ar/']],theme:{links:[{text:'العربية',href:'/ar/',lang:'ar',dir:'rtl'}]}
});
const checked: Promise<CheckResult> = check(single);
const built: Promise<BuildResult> = build(multi);
const normalized: Promise<NormalizedConfig> = normalizeConfig();
void [checked,built,normalized,defaultMessages.search];
const message: MessageKey = 'search';
void message;
