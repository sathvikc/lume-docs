// The docs site imports this reviewed, local example from its config.
export default {
  title: 'Counter with increment and reset',
  markup: '<main><h1>Counter</h1><p><output id="value" aria-live="polite">0</output></p><div><button id="up" type="button">Add one</button> <button id="reset" type="button">Reset</button></div></main>',
  stylesheet: ':root{color-scheme:light dark;font:18px/1.6 system-ui}body{margin:1.5rem}main{max-width:26rem;margin:auto}output{font-size:3rem;font-variant-numeric:tabular-nums}button{font:inherit;padding:.6rem 1rem;min-height:44px}button:focus-visible{outline:3px solid currentColor;outline-offset:3px}',
  script: 'let count=0;const value=document.querySelector("#value");const show=()=>{value.textContent=String(count)};document.querySelector("#up").addEventListener("click",()=>{count++;show()});document.querySelector("#reset").addEventListener("click",()=>{count=0;show()});'
};
