import {readFileSync} from 'node:fs';

// The pinned Lume.js subset is embedded in the reviewed, isolated frame.
// Keep a sibling vendor/lume-js/lume.global.js when using this source.
const runtime=readFileSync(new URL('../vendor/lume-js/lume.global.js',import.meta.url),'utf8');
export default {
  title: 'Counter with increment and reset',
  markup: '<main><h1>Counter</h1><p><output id="value" data-bind="count" aria-live="polite">0</output></p><div><button id="up" type="button" data-onclick="increment">Add one</button> <button id="reset" type="button" data-onclick="reset">Reset</button></div></main>',
  stylesheet: ':root{color-scheme:light dark;font:18px/1.6 system-ui}body{margin:1.5rem}main{max-width:26rem;margin:auto}output{font-size:3rem;font-variant-numeric:tabular-nums}button{font:inherit;padding:.6rem 1rem;min-height:44px}button:focus-visible{outline:3px solid currentColor;outline-offset:3px}',
  script: runtime+'\n'+`const counter=Lume.state({count:0,
    increment(){counter.count++;},
    reset(){counter.count=0;}
  });
  Lume.bindDom(document.querySelector('main'),counter,{handlers:[Lume.on('click')]});`
};
