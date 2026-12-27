// Research only. Lume.js owns the select and reactive preference.
// The root attribute, picture media and storage are platform adapters.
(() => {
 const scope = document.querySelector('div[data-preference-scope]');
 if (!scope || typeof Lume === 'undefined') return;
 const key = 'lume-docs:color:' + scope.dataset.preferenceScope;
 const valid = v => ['system','light','dark'].includes(v) ? v : 'system';
 const saved = () => { try { return valid(localStorage.getItem(key)); } catch { return 'system'; } };
 const store = Lume.state({ mode: saved(), hidden: true });
 const update = mode => {
  mode = valid(mode);
  document.documentElement.dataset.researchColor = mode;
  for (const source of document.querySelectorAll('picture > source[data-preference-logo]')) {
   source.media = mode === 'dark' ? 'all' : mode === 'light' ? 'not all' : '(prefers-color-scheme: dark)';
  }
 };
 Lume.bindDom(scope, store, { immediate: true });
 update(store.mode);
 Lume.watch(store,'mode',v => {
  const mode=valid(v);
  update(mode);
  try { if(mode==='system')localStorage.removeItem(key);else localStorage.setItem(key,mode); } catch {}
 });
 // Reconcile a same-site tab and restored history entry. If storage is
 // unavailable, don't reset the current in-memory selection on pageshow.
 addEventListener('storage', e => { if(e.key===key||e.key===null)store.mode=saved(); });
 addEventListener('pageshow', e => { if(e.persisted)try{store.mode=valid(localStorage.getItem(key));}catch{} });
 store.hidden=false;
})();
