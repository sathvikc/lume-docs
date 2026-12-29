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

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
    if(process.argv[2]==='ci') {
        checkMainCI(process.env.GITHUB_SHA,JSON.parse(readFileSync(0,'utf8')));
        console.log('Exact main push CI passed');
    } else {
        const mode=process.argv[2],version=JSON.parse(readFileSync('package.json','utf8')).version;
        const env=process.env;
        const git=ref=>execFileSync('git',['rev-parse','--verify',ref],{encoding:'utf8'}).trim();
        const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
        const head=git('HEAD'),main=git('refs/remotes/origin/main^{commit}');
        // Validate the version before incorporating it in a Git ref.
        if(!validVersion(version)) throw Error('Release version must be 0.x.y');
        const tagCommit=mode==='npm'?git('refs/tags/v'+version+'^{commit}'):undefined;
        const result=checkRelease({mode,eventName:env.GITHUB_EVENT_NAME,ref:env.GITHUB_REF,sha:env.GITHUB_SHA,head,main,tagCommit,event,version});
        if(env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT,Object.entries(result).map(([k,v])=>`${k}=${v}\n`).join(''));
        console.log(JSON.stringify(result));
    }
}
