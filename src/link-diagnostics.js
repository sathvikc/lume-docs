// Collect only recoverable URL-validation failures, not arbitrary errors.
// The ordinary checker and builder retain their first-error behavior.
const known=new WeakSet();
export function linkDiagnostic(message){
    const error=Error(message);
    known.add(error);
    return error;
}
export const isLinkDiagnostic=error=>known.has(error);
const limit=100;

export function checkDiagnostics(options={}){
    if(!options||typeof options!=='object'||Array.isArray(options)||
        Object.keys(options).some(key=>key!=='allLinks')||
        (options.allLinks!==undefined&&typeof options.allLinks!=='boolean'))
        throw Error('check options must use allLinks: true or false');
    if(!options.allLinks)return undefined;
    const errors=[];let deferred;
    const fail=limited=>{
        const header=limited
            ?'Showing first '+limit+' link/image validation errors; more exist. Remaining validation stopped.'
            :errors.length+' link/image validation error'+(errors.length===1?'':'s')+'. Remaining validation stopped.';
        throw new AggregateError(errors,header+'\n'+errors.map(error=>error.message).join('\n'));
    };
    return {
        add(error){
            if(errors.length>=limit)fail(true);
            errors.push(error);
        },
        // An unused declared exception is a separate config validation.
        // Do not let it hide independent URL diagnostics in this mode.
        defer(error){deferred??=error;},
        finish(){
            if(errors.length)fail(false);
            if(deferred)throw deferred;
        }
    };
}
