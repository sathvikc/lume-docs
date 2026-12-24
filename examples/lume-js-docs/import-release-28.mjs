// Independent released corpus; the historical benchmark's pins stay unchanged.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {importWithChangelog} from './import-changelog.mjs';
import {versions} from './import-all.mjs';

export const releaseCommit='d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd';
export const releaseVersions=[
    {commit:releaseCommit,ref:'v2.8.0',prefix:'/docs/',label:'2.8.0 (latest)',id:'latest',noindex:false},
    ...versions.filter(v=>v.id!=='next').map(v=>v.id==='latest'?{...v,id:'2.7',prefix:'/docs/2.7/',label:'2.7.0',noindex:true}:v)
];

export async function importRelease28(checkout,originalSite,destination,base='/'){
    const git=(...args)=>execFileSync('git',['-C',checkout,...args],{encoding:'utf8'}).trim();
    // No separate next collection: the release-time main and tag are the
    // same commit. Verify the pinned release, not a moving main.
    if(git('rev-parse','HEAD')!==releaseCommit||git('rev-parse','v2.8.0^{commit}')!==releaseCommit)
        throw Error('Check out the pinned Lume.js v2.8.0 commit and tag');
    for(const v of releaseVersions)if(git('rev-parse',v.ref+'^{commit}')!==v.commit)
        throw Error('Unexpected pinned release tag: '+v.ref);
    return importWithChangelog(checkout,originalSite,destination,base,{selectedVersions:releaseVersions,siteCommit:releaseCommit});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import-release-28.mjs <Lume.js checkout> <original build> <new directory> [base]');
    const config=await importRelease28(checkout,originalSite,dest,base);
    console.log('Imported',config.collections.filter(c=>c.versioned!==false).length,'released documentation versions, catalogue and changelog.');
}
