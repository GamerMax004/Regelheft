/* Übersetzt die Seite automatisch in die Sprache des Geräts (Server: /api/translate in worker.js) */
(function(){
  const raw = (navigator.languages && navigator.languages[0]) || navigator.language || 'de';
  const lang = /^zh/i.test(raw) ? (/TW|HK|Hant/i.test(raw) ? 'zh-TW' : 'zh') : raw.split('-')[0].toLowerCase();
  if(lang === 'de' || typeof AI_CONFIG === 'undefined') return;
  const store = (k, v) => { try{ if(v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }catch(e){} return null; };
  const original = store('rh-tr-off') === '1';
  function toggle(){
    const b = document.createElement('button'); b.type = 'button'; b.translate = false;
    b.textContent = original ? '🌐 ' + lang.toUpperCase() : '🌐 Deutsch';
    b.style.cssText = 'position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:50;border:1px solid #8886;border-radius:99px;padding:6px 12px;background:Canvas;color:CanvasText;font:13px system-ui';
    b.onclick = () => { store('rh-tr-off', original ? '0' : '1'); location.reload(); };
    document.body.append(b);
  }
  if(original) return toggle();

  const SKIP = 'script,style,code,pre,textarea,svg,math,.katex,.ai-thread,[contenteditable],[translate=no],.notranslate';
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const url = AI_CONFIG.proxyUrl.replace(/\/+$/, '') + '/api/translate';
  let cache = {}; try{ cache = JSON.parse(store('rh-tr-' + lang)) || {}; }catch(e){}
  const done = new WeakMap(), queue = new Map();
  let busy = false, fails = 0, timer = 0;
  const wanted = s => s.length > 1 && s.length <= 1200 && /\p{L}{2}/u.test(s) && !s.includes('@');

  function handle(node, key, value, write){
    const s = value.trim(); if(!wanted(s)) return;
    const seen = done.get(node) || {}; if(seen[key] === value) return;
    const apply = t => { const out = value.replace(s, () => t); seen[key] = out; done.set(node, seen); write(out); };
    if(Object.hasOwn(cache, s)) return apply(cache[s]);
    if(!queue.has(s)) queue.set(s, []);
    queue.get(s).push(() => { if(key === '#' ? node.nodeValue === value : node.getAttribute(key) === value) apply(cache[s]); });
  }
  function scan(){
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for(let n; (n = w.nextNode());){ const node = n; if(!node.parentElement.closest(SKIP)) handle(node, '#', node.nodeValue, v => node.nodeValue = v); }
    document.body.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
      if(el.closest('.katex,.ai-thread,[translate=no]')) return;
      ATTRS.forEach(a => { if(el.hasAttribute(a)) handle(el, a, el.getAttribute(a), v => el.setAttribute(a, v)); });
    });
    send();
  }
  async function send(){
    if(busy || !queue.size || fails > 2) return;
    busy = true;
    const texts = []; let size = 0;
    for(const s of queue.keys()){ if(texts.length && (size + s.length > 1200 || texts.length >= 30)) break; texts.push(s); size += s.length; }
    try{
      const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({lang, texts})});
      if(!r.ok) throw new Error(r.status);
      const t = (await r.json()).t;
      texts.forEach((s, i) => { cache[s] = t[i]; queue.get(s).forEach(f => f()); queue.delete(s); });
      store('rh-tr-' + lang, JSON.stringify(cache)); fails = 0;
    }catch(e){ fails++; await new Promise(r => setTimeout(r, 4000)); }
    busy = false; send();
  }
  // Suchbegriff ins Deutsche übersetzen, damit die Suche in jeder Sprache trifft
  window.rhToGerman = async q => {
    const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({lang: 'de', texts: [q]})});
    return r.ok ? (await r.json()).t[0] : '';
  };
  function start(){
    document.documentElement.lang = lang;
    if(/^(ar|he|fa|ur)$/.test(lang)) document.documentElement.dir = 'rtl';
    toggle(); scan();
    new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 250); })
      .observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS});
  }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
