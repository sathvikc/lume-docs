// Optional native pre-paint adapter experiment, not a separate UI engine.
// Same key and allowlist as the Lume.js control. No reader value is in HTML.
(() => {
 const script = document.currentScript;
 try {
  const mode = localStorage.getItem('lume-docs:color:' + script.dataset.preferenceScope);
  if (mode === 'light' || mode === 'dark') document.documentElement.dataset.researchColor = mode;
 } catch {}
})();
