// Reserve a file and its ancestor directories without scanning unrelated paths.
// Check all collisions before mutating either set, retaining the first error.
export function makeOutputReserve(){
    const files=new Set(),directories=new Set();
    return file=>{
        const key=file.toLowerCase(),parents=[];
        const collision=()=>{throw new Error('Output collision: '+file);};
        if(files.has(key)||directories.has(key))collision();
        for(let slash=key.indexOf('/');slash!==-1;slash=key.indexOf('/',slash+1)){
            const parent=key.slice(0,slash);
            if(files.has(parent))collision();
            parents.push(parent);
        }
        for(const parent of parents)directories.add(parent);
        files.add(key);
    };
}
