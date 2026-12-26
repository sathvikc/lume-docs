// Timing-only test preload: complete the real filesystem operation, then
// pause. Neither IO results nor generated files are changed.
const fs=require('node:fs/promises');
const path=require('node:path');
const {syncBuiltinESMExports}=require('node:module');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const mkdir=fs.mkdir,rename=fs.rename;
let swaps=0;
fs.mkdir=async function(file,...args){
    const value=await mkdir(file,...args);
    if(process.env.LUME_TEST_LOCK_SIGNAL&&path.basename(file)==='.lume-build-lock'){
        await fs.writeFile(process.env.LUME_TEST_LOCK_SIGNAL,'locked');await pause(600);
    }
    return value;
};
fs.rename=async function(from,to,...args){
    const value=await rename(from,to,...args);
    if(path.basename(from)==='dist-docs'&&path.basename(to)==='site'&&path.basename(path.dirname(to)).startsWith('.lume-old-')&&++swaps===Number(process.env.LUME_TEST_SWAP)){
        await fs.writeFile(process.env.LUME_TEST_GAP_SIGNAL,'gap');await pause(1800);
    }
    return value;
};
syncBuiltinESMExports();
