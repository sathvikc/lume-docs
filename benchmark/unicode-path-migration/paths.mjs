// Exact author-side mapping primitives for the pinned proof, not core routes.
import path from 'node:path';
const fail=message=>{throw Error(message);};
const ascii=s=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)&&!s.endsWith('.');
const reviewed=s=>/^[\p{L}\p{M}\p{N}_][\p{L}\p{M}\p{N}_.+ -]*$/u.test(s)&&!/[. ]$/.test(s);
export function validatePairs(pairs){
    const raw=new Set(),normalized=new Set(),dest=new Set();
    for(const [from,to] of pairs){
        if(typeof from!=='string'||!from.split('/').every(reviewed)||typeof to!=='string'||!to.split('/').every(ascii))fail('Invalid reviewed path');
        const key=from.normalize('NFC').toLowerCase(),out=to.toLowerCase();
        if(raw.has(from)||normalized.has(key))fail('Ambiguous original path');
        if([...dest].some(d=>d===out||d.startsWith(out+'/')||out.startsWith(d+'/')))fail('ASCII output collision');
        raw.add(from);normalized.add(key);dest.add(out);
    }
    return new Map(pairs);
}
function decodeSegment(s){
    if(/%2f|%5c|%2e/i.test(s))fail('Encoded separator or dot');
    let decoded;try{decoded=decodeURIComponent(s);}catch{fail('Malformed encoding');}
    if(/[\\/%\u0000-\u001f\u007f]/u.test(decoded))fail('Invalid decoded segment');
    return decoded;
}
// Local Markdown references permit literal . and .. within the reviewed root.
export function sourceReference(from,raw){
    const parts=raw.split('#');if(parts.length>2||parts[0].includes('?'))fail('Unsupported query or fragment');
    const [ref,fragment]=parts;
    if(!ref)return null;
    if(ref.startsWith('/')||ref.includes('\\'))fail('Expected a relative source reference');
    const segments=ref.split('/').map(decodeSegment);
    if(segments.some(s=>s!=='.'&&s!=='..'&&!reviewed(s)))fail('Unreviewed source segment');
    const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(from),segments.join('/')));
    if(resolved==='..'||resolved.startsWith('../')||resolved.startsWith('/'))fail('Climbs above source');
    let id;try{id=fragment===undefined?'':decodeURIComponent(fragment);}catch{fail('Malformed fragment');}
    if(/[\u0000-\u0020\u007f]/u.test(id))fail('Unsafe fragment');
    return {file:resolved,fragment:id?'#'+encodeURIComponent(id):''};
}
// At the separate loopback host, inspect raw pathname before URL normalization.
// A plus is a literal plus, never a space; decode once and use exact map keys.
export function oldRequest(raw,base){
    const pathname=raw.split('?')[0];
    if(!pathname.startsWith(base)||pathname.includes('\\'))fail('Outside deployment base');
    const relative=pathname.slice(base.length);
    if(!relative||relative.endsWith('/'))fail('Expected exact old file path');
    const segments=relative.split('/').map(decodeSegment);
    if(!segments.every(reviewed))fail('Unreviewed request segment');
    return segments.join('/');
}
export const encodedPath=file=>file.split('/').map(encodeURIComponent).join('/');
