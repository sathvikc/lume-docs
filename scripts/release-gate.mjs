import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const validVersion = version => typeof version === 'string' && /^0\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version);
const validSHA = sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha);

export function checkRelease({mode,eventName,ref,sha,head,main,tagCommit,event,version}) {
    if(!validVersion(version)) throw Error('Release version must be 0.x.y');
    if(!validSHA(sha)||head!==sha||main!==sha) throw Error('The selected commit must be the exact current main commit');
    if(mode==='pages') {
        if(eventName!=='workflow_dispatch'||ref!=='refs/heads/main') throw Error('Pages deployment must be requested manually from main');
        return {version};
    }
    if(mode!=='npm'||eventName!=='release'||event.action!=='published') throw Error('npm publishing requires an explicitly published GitHub release');
    const release=event.release;
    if(!release||release.draft!==false||typeof release.prerelease!=='boolean'||typeof release.published_at!=='string'||!release.published_at) throw Error('Release must be published and not a draft');
    const tag='v'+version;
    if(release.tag_name!==tag||ref!=='refs/tags/'+tag||tagCommit!==sha) throw Error('Release tag and package version must identify the exact main commit');
    return {version,dist_tag:release.prerelease?'next':'latest'};
}

export function checkMainCI(sha, response) {
    if(!validSHA(sha)||!Array.isArray(response?.workflow_runs)) throw Error('Invalid CI response');
    const matching = response.workflow_runs.filter(run => run?.head_sha === sha && run.head_branch === 'main' && run.event === 'push');
    // A previous successful run must not hide a newer failed or pending run.
    const latest = matching.sort((a,b) => b.run_number-a.run_number || b.run_attempt-a.run_attempt)[0];
    if(!latest||!Number.isSafeInteger(latest.run_number)||!Number.isSafeInteger(latest.run_attempt)||latest.status!=='completed'||latest.conclusion!=='success')
        throw Error('No successful latest main push CI for the exact selected commit');
}


// Resolve lightweight and annotated tags without trusting the old checkout.
export function currentTagCommit(get, tag) {
    let object = get('git/ref/tags/'+tag).object;
    for(let depth=0; depth<8; depth++) {
        if(!validSHA(object?.sha)) throw Error('Invalid live tag object');
        if(object.type==='commit') return object.sha;
        if(object.type!=='tag') throw Error('Tag does not identify a commit');
        const annotation = get('git/tags/'+object.sha);
        if(annotation.sha!==object.sha) throw Error('Unexpected live tag object');
        object = annotation.object;
    }
    throw Error('Tag annotation depth exceeded');
}

// Read current repository state again in the final action job. This narrows,
// but cannot eliminate, the window between the read and the public action.
export function checkLiveRelease(input, get) {
    const {mode,sha,version,event,distTag} = input;
    if(!validVersion(version)||!validSHA(sha)) throw Error('Invalid release identity');
    checkMainCI(sha,get('actions/workflows/ci.yml/runs',{head_sha:sha,branch:'main',event:'push',per_page:'100'}));
    let tagCommit,liveEvent=event;
    if(mode==='npm') {
        const tag='v'+version;
        tagCommit=currentTagCommit(get,tag);
        const release=get('releases/tags/'+tag);
        if(!Number.isSafeInteger(release.id)||release.id!==event.release?.id) throw Error('The published GitHub release changed');
        liveEvent={...event,release};
    }
    const main=get('git/ref/heads/main').object;
    if(main?.type!=='commit') throw Error('Invalid live main ref');
    const result=checkRelease({...input,main:main.sha,tagCommit,event:liveEvent});
    if(mode==='npm'&&(distTag!==result.dist_tag||event.release?.prerelease!==liveEvent.release?.prerelease)) throw Error('The published release dist-tag changed');
    return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
    if(process.argv[2]==='ci') {
        checkMainCI(process.env.GITHUB_SHA,JSON.parse(readFileSync(0,'utf8')));
        console.log('Exact main push CI passed');
    } else {
        const live=process.argv[2]==='live';
        const mode=process.argv[live?3:2],version=JSON.parse(readFileSync('package.json','utf8')).version;
        const env=process.env;
        const git=ref=>execFileSync('git',['rev-parse','--verify',ref],{encoding:'utf8'}).trim();
        const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
        const head=git('HEAD');
        // Validate the version before incorporating it in a Git ref.
        if(!validVersion(version)) throw Error('Release version must be 0.x.y');
        const input={mode,eventName:env.GITHUB_EVENT_NAME,ref:env.GITHUB_REF,sha:env.GITHUB_SHA,head,event,version};
        let result;
        if(live) {
            if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.GITHUB_REPOSITORY??'')) throw Error('Invalid repository identity');
            if(mode==='npm'&&env.RELEASE_VERSION!==version) throw Error('Prepared version changed');
            const get=(endpoint,queries={})=>JSON.parse(execFileSync('gh',['api','--method','GET','repos/'+env.GITHUB_REPOSITORY+'/'+endpoint,...Object.entries(queries).flatMap(([k,v])=>['-f',k+'='+v])],{encoding:'utf8'}));
            result=checkLiveRelease({...input,distTag:env.DIST_TAG},get);
        } else {
            const main=git('refs/remotes/origin/main^{commit}');
            const tagCommit=mode==='npm'?git('refs/tags/v'+version+'^{commit}'):undefined;
            result=checkRelease({...input,main,tagCommit});
        }
        if(env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT,Object.entries(result).map(([k,v])=>`${k}=${v}\n`).join(''));
        console.log(JSON.stringify(result));
    }
}
