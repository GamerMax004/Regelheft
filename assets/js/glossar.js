/* ============================================================
   GLOSSAR – persönlicher Speicher für Begriffe (pro Konto, über den Worker in der Datenbank)
   • Liste mit Suche, Filter (Fach, Thema, Favoriten), Sortierung und A–Z-Leiste
   • Editor: Überschriften, Fett/Kursiv/Unterstrichen/Durchgestrichen, Hoch-/Tiefgestellt, Farben, Markieren,
     Listen, Einrücken, Ausrichtung, Zitat, Code, Linie, Link, Tabelle, Bilder und Formeln (LaTeX, mit KaTeX + mhchem)
   • Gespeichert wird bereinigtes HTML (Whitelist). Formeln liegen als <span class="fx" data-tex="…"> vor.
   ============================================================ */
(function(){
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => RH.esc(s);
const FACH = {mathe: 'Mathematik', physik: 'Physik', chemie: 'Chemie', biologie: 'Biologie', sonstiges: 'Sonstiges'};
const app = $('#glApp'), newBtn = $('#glNew');
let items = [], limit = 200, loaded = false;
const S = {q: '', fach: 'alle', topic: '', sort: 'az', fav: false};

/* ---------- Hilfen ---------- */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const newId = () => 'g' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
let toastT;
function toast(msg){ const t = $('#glToast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const IC = {
  search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  star: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  edit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>'
};

/* ---------- Bereinigung (Whitelist) ---------- */
const OK = new Set(['P','BR','H1','H2','H3','H4','STRONG','EM','U','S','SUB','SUP','MARK','UL','OL','LI','BLOCKQUOTE','PRE','CODE','HR','A','IMG','TABLE','THEAD','TBODY','TR','TH','TD','SPAN','DIV']);
const DROP = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','LINK','META','TEMPLATE','NOSCRIPT','FORM','INPUT','BUTTON','TEXTAREA','SELECT','AUDIO','VIDEO','CANVAS','MATH']);
const MAP = {B: 'STRONG', I: 'EM', STRIKE: 'S', DEL: 'S', FONT: 'SPAN'};
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*(,\s*\d{1,3}\s*){2}(,\s*[\d.]+\s*)?\))$/i;
const IMGSRC = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
function walk(src, dst){
  src.childNodes.forEach(n => {
    if(n.nodeType === 3){ dst.appendChild(document.createTextNode(n.nodeValue.replace(/\u200B/g, ''))); return; }
    if(n.nodeType !== 1) return;
    let tag = MAP[n.tagName] || n.tagName;
    if(DROP.has(tag)) return;
    if(!OK.has(tag)){ walk(n, dst); return; }
    if(tag === 'SPAN' && n.classList.contains('fx')){
      const tex = String(n.getAttribute('data-tex') || '').slice(0, 2000);
      if(!tex.trim()) return;
      const f = document.createElement('span'); f.className = 'fx'; f.setAttribute('data-tex', tex);
      if(n.getAttribute('data-display') === '1') f.setAttribute('data-display', '1');
      dst.appendChild(f); return;
    }
    const el = document.createElement(tag.toLowerCase());
    const st = n.style || {}, css = [];
    if(n.tagName === 'FONT' && COLOR.test(n.getAttribute('color') || '')) css.push('color:' + n.getAttribute('color'));
    if(st.color && COLOR.test(st.color)) css.push('color:' + st.color);
    if(st.backgroundColor && COLOR.test(st.backgroundColor)){ css.push('background-color:' + st.backgroundColor); if(!st.color) css.push('color:#14181f'); }
    if(/^(left|center|right|justify)$/.test(st.textAlign || '')) css.push('text-align:' + st.textAlign);
    const ml = parseFloat(st.marginLeft); if(ml > 0 && ml <= 240 && /^(P|DIV|BLOCKQUOTE|UL|OL|H1|H2|H3|H4)$/.test(tag)) css.push('margin-left:' + Math.round(ml) + 'px');
    if(tag === 'A'){
      const h = (n.getAttribute('href') || '').trim();
      if(!/^(https?:\/\/|mailto:)/i.test(h)){ walk(n, dst); return; }
      el.setAttribute('href', h.slice(0, 500)); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer');
    }
    if(tag === 'IMG'){
      const s = n.getAttribute('src') || '';
      if(!IMGSRC.test(s)) return;
      el.setAttribute('src', s); el.setAttribute('alt', String(n.getAttribute('alt') || '').slice(0, 200));
      const w = (st.width || '').match(/^(\d{1,3}(?:\.\d+)?)%$/); if(w && +w[1] <= 100) css.push('width:' + w[1] + '%');
    }
    if(css.length && tag !== 'IMG' || (tag === 'IMG' && css.length)) el.setAttribute('style', css.join(';'));
    walk(n, el); dst.appendChild(el);
  });
}
function sanitize(html){
  const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html'), out = document.createElement('div');
  walk(doc.body, out); return out.innerHTML;
}
function plainOf(html){
  const d = document.createElement('div'); d.innerHTML = html;
  d.querySelectorAll('.fx').forEach(f => { f.textContent = ' ' + (f.getAttribute('data-tex') || '') + ' '; });
  d.querySelectorAll('p,div,li,tr,td,th,h1,h2,h3,h4,br,blockquote,pre').forEach(x => x.append(' '));
  return d.textContent.replace(/\s+/g, ' ').trim();
}
function renderMath(root){
  if(!window.katex) return;
  root.querySelectorAll('.fx').forEach(el => {
    const tex = el.getAttribute('data-tex') || '';
    try{ katex.render(tex, el, {displayMode: el.getAttribute('data-display') === '1', throwOnError: false, strict: 'ignore', output: 'htmlAndMathml', trust: false}); }
    catch(e){ el.textContent = tex; }
  });
}
const fillView = (el, html) => { el.innerHTML = sanitize(html); renderMath(el); el.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; }); };

/* ---------- Fenster ---------- */
let lockN = 0;
function lock(on){ lockN += on ? 1 : -1; document.documentElement.style.overflow = lockN > 0 ? 'hidden' : ''; }
function layer(html, opts){
  opts = opts || {};
  const back = document.createElement('div'); back.className = 'gl-back' + (opts.top ? ' top' : '');
  back.innerHTML = html; document.body.appendChild(back); lock(true);
  const prev = document.activeElement;
  let closed = false;
  const api = {el: back, close(){
    if(closed) return; closed = true; document.removeEventListener('keydown', key, true);
    back.classList.add('out'); setTimeout(() => { back.remove(); lock(false); if(prev && prev.focus) try{ prev.focus({preventScroll: true}); }catch(e){} }, 220);
  }};
  const key = e => { if(e.key === 'Escape' && back === [...document.querySelectorAll('.gl-back')].pop()){ e.stopPropagation(); (opts.onEsc || api.close)(); } };
  document.addEventListener('keydown', key, true);
  back.addEventListener('mousedown', e => { if(e.target === back && !opts.sticky) (opts.onEsc || api.close)(); });
  return api;
}
function ask(title, text, okLabel, danger){
  return new Promise(res => {
    const l = layer('<div class="gl-dlg" role="alertdialog" aria-modal="true"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="gl-acts"><button class="gl-btn ghost" data-r="0" type="button">Abbrechen</button><button class="gl-btn' + (danger ? ' danger' : '') + '" data-r="1" type="button">' + esc(okLabel) + '</button></div></div>', {top: true, onEsc: () => { l.close(); res(false); }});
    l.el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { l.close(); res(b.dataset.r === '1'); });
    l.el.querySelector('[data-r="0"]').focus();
  });
}

/* ---------- Server ---------- */
async function load(){
  try{
    const j = await RH.api('/api/glossar'); items = j.items || []; limit = j.limit || 200; loaded = true; render();
  }catch(e){
    app.innerHTML = '<div class="gl-empty"><b>Das hat nicht geklappt</b>' + esc(e.message) + '<br><button class="ai-btn" id="glRetry" type="button">Nochmal versuchen</button></div>';
    $('#glRetry').onclick = () => { app.innerHTML = '<div class="gl-skel"><i></i><i></i><i></i></div>'; load(); };
  }
}

/* ---------- Liste ---------- */
function filtered(){
  const words = norm(S.q).split(/\s+/).filter(Boolean);
  let l = items.filter(i => (S.fach === 'alle' || i.fach === S.fach) && (!S.topic || i.topic === S.topic) && (!S.fav || i.fav) &&
    words.every(w => norm(i.term + ' ' + i.topic + ' ' + i.plain).includes(w)));
  if(words.length){
    const sc = i => { const t = norm(i.term); return words.every(w => t.startsWith(w)) ? 0 : words.every(w => t.includes(w)) ? 1 : 2; };
    l.sort((a, b) => sc(a) - sc(b) || a.term.localeCompare(b.term, 'de'));
  } else if(S.sort === 'neu') l.sort((a, b) => b.updated - a.updated);
  else l.sort((a, b) => a.term.localeCompare(b.term, 'de', {sensitivity: 'base'}));
  return l;
}
const letterOf = t => { const c = norm(t).charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
function render(keepFocus){
  if(!RH.user()) return;
  const counts = {alle: items.length}; items.forEach(i => counts[i.fach] = (counts[i.fach] || 0) + 1);
  const topics = [...new Set(items.filter(i => S.fach === 'alle' || i.fach === S.fach).map(i => i.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  if(S.topic && !topics.includes(S.topic)) S.topic = '';
  const list = filtered(), grouped = S.sort === 'az' && !S.q.trim();
  let h = '';
  if(!items.length){
    app.innerHTML = '<div class="gl-empty"><b>Noch keine Begriffe</b>Lege deinen ersten Eintrag an: mit Erklärung, Bild oder Formel.<br><button class="ai-btn" id="glFirst" type="button">Ersten Eintrag anlegen</button></div>';
    $('#glFirst').onclick = () => edit(null); return;
  }
  h += '<div class="gl-bar"><div class="gl-search">' + IC.search + '<input id="glQ" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Begriff oder Inhalt suchen …" aria-label="Glossar durchsuchen" value="' + esc(S.q) + '"><button class="gl-x" id="glQx" type="button" aria-label="Suche löschen"' + (S.q ? '' : ' hidden') + '>' + IC.x + '</button></div>'
    + '<div class="gl-filters" role="group" aria-label="Fach filtern">' + ['alle', 'mathe', 'physik', 'chemie', 'biologie', 'sonstiges'].filter(k => k === 'alle' || counts[k] || S.fach === k).map(k => '<button type="button" class="gl-chip" data-fach="' + k + '" aria-pressed="' + (S.fach === k) + '">' + (k === 'alle' ? 'Alle' : FACH[k]) + '<small>' + (counts[k] || 0) + '</small></button>').join('') + '</div>'
    + '<div class="gl-filters">' + (topics.length ? '<select class="gl-sel" id="glTopic" aria-label="Thema"><option value="">Alle Themen</option>' + topics.map(t => '<option' + (t === S.topic ? ' selected' : '') + ' value="' + esc(t) + '">' + esc(t) + '</option>').join('') + '</select>' : '')
    + '<select class="gl-sel" id="glSort" aria-label="Sortierung"><option value="az"' + (S.sort === 'az' ? ' selected' : '') + '>A–Z</option><option value="neu"' + (S.sort === 'neu' ? ' selected' : '') + '>Zuletzt geändert</option></select>'
    + '<button type="button" class="gl-chip" id="glFav" aria-pressed="' + S.fav + '">' + IC.star.replace('width="22" height="22"', 'width="16" height="16"') + 'Favoriten</button><span class="gl-spacer"></span><span class="gl-count">' + list.length + (list.length === 1 ? ' Begriff' : ' Begriffe') + '</span></div></div>';
  if(!list.length){
    h += '<div class="gl-empty"><b>Keine Treffer</b>Versuch es mit einem anderen Suchbegriff oder anderen Filtern.<br><button class="ai-btn" id="glReset" type="button">Filter zurücksetzen</button></div>';
  } else {
    const card = (i, n) => '<div class="gl-card" role="button" tabindex="0" data-id="' + i.id + '" style="animation-delay:' + Math.min(n * 25, 260) + 'ms"><h3>' + esc(i.term) + '</h3><button type="button" class="gl-star' + (i.fav ? ' on' : '') + '" data-fav="' + i.id + '" aria-pressed="' + i.fav + '" aria-label="' + (i.fav ? 'Favorit entfernen' : 'Als Favorit markieren') + '">' + IC.star + '</button>'
      + (i.plain ? '<p>' + esc(i.plain.slice(0, 220)) + '</p>' : '<p>Kein Text</p>') + '<div class="gl-tags"><span class="gl-tag">' + esc(FACH[i.fach] || 'Sonstiges') + '</span>' + (i.topic ? '<span class="gl-tag">' + esc(i.topic) + '</span>' : '') + '</div></div>';
    if(grouped){
      const g = new Map(); list.forEach(i => { const L = letterOf(i.term); if(!g.has(L)) g.set(L, []); g.get(L).push(i); });
      if(list.length > 12) h += '<div class="gl-az" aria-label="Sprung zum Buchstaben">' + [...g.keys()].map(L => '<button type="button" data-jump="' + L + '">' + L + '</button>').join('') + '</div>';
      let n = 0; g.forEach((arr, L) => { h += '<section class="gl-group" id="gl-' + (L === '#' ? 'num' : L) + '"><h2 class="gl-letter">' + L + '</h2><div class="gl-list">' + arr.map(i => card(i, n++)).join('') + '</div></section>'; });
    } else h += '<div class="gl-list">' + list.map(card).join('') + '</div>';
  }
  app.innerHTML = h;
  const q = $('#glQ');
  q.oninput = () => { S.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(true); }, 160); };
  q.onkeydown = e => { if(e.key === 'Escape'){ S.q = ''; render(); } };
  if(keepFocus){ q.focus(); try{ q.setSelectionRange(q.value.length, q.value.length); }catch(e){} }
  $('#glQx').onclick = () => { S.q = ''; render(); $('#glQ').focus(); };
  app.querySelectorAll('[data-fach]').forEach(b => b.onclick = () => { S.fach = b.dataset.fach; render(); });
  const tp = $('#glTopic'); if(tp) tp.onchange = () => { S.topic = tp.value; render(); };
  $('#glSort').onchange = e => { S.sort = e.target.value; render(); };
  $('#glFav').onclick = () => { S.fav = !S.fav; render(); };
  const rs = $('#glReset'); if(rs) rs.onclick = () => { Object.assign(S, {q: '', fach: 'alle', topic: '', fav: false}); render(); };
  app.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const t = $('#gl-' + (b.dataset.jump === '#' ? 'num' : b.dataset.jump)); if(t) t.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'}); });
  app.querySelectorAll('.gl-card').forEach(c => {
    const open = () => view(c.dataset.id);
    c.onclick = e => { const st = e.target.closest('[data-fav]'); if(st){ e.stopPropagation(); setFav(st.dataset.fav); return; } open(); };
    c.onkeydown = e => { if((e.key === 'Enter' || e.key === ' ') && e.target === c){ e.preventDefault(); open(); } };
  });
}
async function setFav(id, to){
  const it = items.find(i => i.id === id); if(!it) return;
  const v = to === undefined ? !it.fav : to; it.fav = v;
  try{ await RH.api('/api/glossar/fav', {body: {id, fav: v}}); }catch(e){ it.fav = !v; toast(e.message); }
  render(!!document.activeElement && document.activeElement.id === 'glQ');
}

/* ---------- Ansicht ---------- */
async function view(id){
  const it = items.find(i => i.id === id); if(!it) return;
  const l = layer('<div class="gl-sheet" role="dialog" aria-modal="true" aria-labelledby="glVT"><div class="gl-sh-head"><h2 id="glVT">' + esc(it.term) + '</h2>'
    + '<button type="button" class="gl-ib' + (it.fav ? ' on' : '') + '" id="glVF" aria-label="Favorit" aria-pressed="' + it.fav + '">' + IC.star + '</button><button type="button" class="gl-ib" id="glVE" aria-label="Bearbeiten">' + IC.edit + '</button><button type="button" class="gl-ib danger" id="glVD" aria-label="Löschen">' + IC.trash + '</button><button type="button" class="gl-ib" id="glVX" aria-label="Schließen">' + IC.x + '</button></div>'
    + '<div class="gl-sh-body"><div class="gl-meta"><span class="gl-tag">' + esc(FACH[it.fach] || 'Sonstiges') + '</span>' + (it.topic ? '<span class="gl-tag">' + esc(it.topic) + '</span>' : '') + '<span class="gl-date">Geändert ' + new Date(it.updated).toLocaleDateString('de-DE', {day: 'numeric', month: 'long', year: 'numeric'}) + '</span></div><div class="gl-rt" id="glVB"><p class="gl-date">Lade …</p></div></div></div>');
  const body = $('#glVB', l.el); let full = null;
  $('#glVX', l.el).onclick = l.close; $('#glVX', l.el).focus();
  $('#glVF', l.el).onclick = async e => { await setFav(id); const b = e.currentTarget; b.classList.toggle('on', !!it.fav); b.setAttribute('aria-pressed', String(!!it.fav)); };
  $('#glVE', l.el).onclick = () => { if(full){ l.close(); edit(full); } };
  $('#glVD', l.el).onclick = async () => {
    if(!(await ask('Eintrag löschen?', '„' + it.term + '“ wird endgültig gelöscht.', 'Löschen', true))) return;
    try{ await RH.api('/api/glossar/delete', {body: {id}}); items = items.filter(i => i.id !== id); l.close(); render(); toast('Gelöscht'); }catch(e){ toast(e.message); }
  };
  try{ full = await RH.api('/api/glossar/item?id=' + encodeURIComponent(id)); fillView(body, full.body); if(!body.textContent.trim() && !body.querySelector('img,.fx,table,hr')) body.innerHTML = '<p class="gl-date">Dieser Eintrag hat noch keinen Text.</p>'; }
  catch(e){ body.innerHTML = '<p class="gl-err">' + esc(e.message) + '</p>'; }
}

/* ---------- Editor ---------- */
const TI = {
  undo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  ul: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>',
  ol: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 6h11M10 12h11M10 18h11"/><path d="M3.5 4.5 5 4v4M3.5 14h3L3.5 17h3" stroke-width="1.6"/></svg>',
  indent: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 6h10M11 12h10M3 18h18M3 8l4 4-4 4"/></svg>',
  outdent: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 6h10M11 12h10M3 18h18M7 8l-4 4 4 4"/></svg>',
  al: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h14"/></svg>',
  ac: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M5 18h14"/></svg>',
  ar: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M10 12h10M6 18h14"/></svg>',
  aj: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  quote: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M4 17h4l2-4V7H4v6h3zm10 0h4l2-4V7h-6v6h3z"/></svg>',
  code: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg>',
  pre: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m9 10-2 2 2 2M15 10l2 2-2 2"/></svg>',
  hr: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 12h16"/></svg>',
  link: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
  table: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M9 4v16"/></svg>',
  image: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-8 8"/></svg>',
  clear: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5h14M12 5v4M9 19h6M4 4l16 16"/></svg>'
};
const TOOLS = [
  ['undo', TI.undo, 'Rückgängig'], ['redo', TI.redo, 'Wiederholen'], '|', 'BLOCK', '|',
  ['bold', '<b>B</b>', 'Fett'], ['italic', '<i style="font-family:serif">I</i>', 'Kursiv'], ['underline', '<u>U</u>', 'Unterstrichen'], ['strikeThrough', '<s>S</s>', 'Durchgestrichen'],
  ['subscript', 'x<sub style="font-size:.65em">2</sub>', 'Tiefgestellt'], ['superscript', 'x<sup style="font-size:.65em">2</sup>', 'Hochgestellt'], '|',
  ['color', '<span style="font-weight:800;border-bottom:3px solid #e5484d;line-height:1">A</span>', 'Textfarbe'], ['hilite', '<span style="font-weight:800;background:#fff3a3;color:#14181f;padding:0 4px;border-radius:4px">A</span>', 'Markieren'], '|',
  ['insertUnorderedList', TI.ul, 'Liste'], ['insertOrderedList', TI.ol, 'Nummerierte Liste'], ['outdent', TI.outdent, 'Ausrücken'], ['indent', TI.indent, 'Einrücken'], '|',
  ['justifyLeft', TI.al, 'Linksbündig'], ['justifyCenter', TI.ac, 'Zentriert'], ['justifyRight', TI.ar, 'Rechtsbündig'], ['justifyFull', TI.aj, 'Blocksatz'], '|',
  ['quote', TI.quote, 'Zitat'], ['inlineCode', TI.code, 'Code im Text'], ['pre', TI.pre, 'Codeblock'], ['hr', TI.hr, 'Trennlinie'], '|',
  ['link', TI.link, 'Link'], ['table', TI.table, 'Tabelle'], ['image', TI.image, 'Bild'], ['formula', '<span style="font-family:serif;font-style:italic;font-size:1.1rem;font-weight:700">f(x)</span>', 'Formel (LaTeX)'], '|',
  ['clear', TI.clear, 'Formatierung entfernen']
];
const SNIPS = [['Bruch', '\\frac{a}{b}'], ['Wurzel', '\\sqrt{x}'], ['n-te Wurzel', '\\sqrt[n]{x}'], ['x²', 'x^{2}'], ['xₙ', 'x_{n}'], ['Summe', '\\sum_{i=1}^{n} i'], ['Integral', '\\int_{a}^{b} f(x)\\,dx'], ['Limes', '\\lim_{x \\to \\infty}'],
  ['π', '\\pi'], ['α', '\\alpha'], ['β', '\\beta'], ['Δ', '\\Delta'], ['·', '\\cdot'], ['±', '\\pm'], ['≤', '\\leq'], ['≥', '\\geq'], ['≠', '\\neq'], ['≈', '\\approx'], ['∞', '\\infty'], ['→', '\\rightarrow'], ['Vektor', '\\vec{v}'], ['sin', '\\sin(x)'], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['Chemie', '\\ce{H2O}'], ['Reaktion', '\\ce{2H2 + O2 -> 2H2O}']];
const TCOL = ['#e5484d', '#f76b15', '#30a46c', '#3e63dd', '#8e4ec6', '#8b8d98'];
const HCOL = ['#fff3a3', '#c8f7c5', '#bfe3ff', '#ffd1e0', '#ffd9a8'];
const DRAFT = 'regelheft-glossar-draft-';

function edit(item){
  const isNew = !item, id = item ? item.id : newId();
  const cur = item ? {term: item.term, fach: item.fach, topic: item.topic, body: item.body, fav: item.fav} : {term: '', fach: S.fach !== 'alle' ? S.fach : ((() => { try{ return localStorage.getItem('regelheft-fach'); }catch(e){ return null; } })() || 'mathe'), topic: '', body: '', fav: false};
  if(!FACH[cur.fach]) cur.fach = 'mathe';
  let restored = false;
  if(isNew){ try{ const d = JSON.parse(localStorage.getItem(DRAFT + 'neu') || 'null'); if(d && (d.term || d.body)){ Object.assign(cur, {term: d.term || '', fach: FACH[d.fach] ? d.fach : cur.fach, topic: d.topic || '', body: d.body || ''}); restored = true; } }catch(e){} }
  const topics = [...new Set(items.map(i => i.topic).filter(Boolean))];
  const l = layer('<div class="gl-sheet" role="dialog" aria-modal="true" aria-label="' + (isNew ? 'Neuer Eintrag' : 'Eintrag bearbeiten') + '"><div class="gl-sh-head"><h2>' + (isNew ? 'Neuer Eintrag' : 'Eintrag bearbeiten') + '</h2><button type="button" class="gl-ib" id="glEX" aria-label="Schließen">' + IC.x + '</button></div>'
    + '<div class="gl-sh-body"><label class="gl-f"><span>Begriff</span><input type="text" id="glEt" maxlength="80" autocomplete="off" placeholder="z. B. Satz des Pythagoras" value="' + esc(cur.term) + '"></label>'
    + '<div class="gl-two"><div class="gl-f"><span>Fach</span><div class="gl-seg" id="glEf" role="group" aria-label="Fach">' + Object.keys(FACH).map(k => '<button type="button" data-f="' + k + '" aria-pressed="' + (k === cur.fach) + '">' + FACH[k] + '</button>').join('') + '</div></div>'
    + '<label class="gl-f"><span>Thema (optional)</span><input type="text" id="glEp" maxlength="60" list="glTopics" autocomplete="off" placeholder="z. B. Geometrie" value="' + esc(cur.topic) + '"><datalist id="glTopics">' + topics.map(t => '<option value="' + esc(t) + '">').join('') + '</datalist></label></div>'
    + '<div class="gl-f"><span>Erklärung</span><div class="gl-ed"><div class="gl-tb" role="toolbar" aria-label="Formatierung" id="glTb"></div><div class="gl-tbt" id="glTbt"><span>Tabelle</span><button type="button" data-t="rowAdd">Zeile +</button><button type="button" data-t="colAdd">Spalte +</button><button type="button" data-t="rowDel">Zeile −</button><button type="button" data-t="colDel">Spalte −</button><button type="button" data-t="tabDel" class="danger">Tabelle löschen</button></div>'
    + '<div class="gl-rt" id="glRt" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Erklärung" data-ph="Schreibe hier … Bilder und Formeln kannst du oben einfügen."></div></div></div></div>'
    + '<div class="gl-sh-foot"><p class="gl-err" id="glEe" role="alert"></p><button type="button" class="gl-btn ghost" id="glEc">Abbrechen</button><button type="button" class="gl-btn" id="glEs">Speichern</button></div></div>'
    + '<input type="file" id="glFile" accept="image/*" multiple hidden>', {sticky: true, onEsc: tryClose});
  const root = l.el, ed = $('#glRt', root), tb = $('#glTb', root);
  let fach = cur.fach, dirty = false, lastRange = null, saving = false, draftT;
  try{ document.execCommand('styleWithCSS', false, true); document.execCommand('defaultParagraphSeparator', false, 'p'); }catch(e){}
  fillEditor(cur.body);
  function fillEditor(html){
    ed.innerHTML = sanitize(html) || '<p><br></p>';
    ed.querySelectorAll('.fx').forEach(f => { f.setAttribute('contenteditable', 'false'); });
    renderMath(ed);
  }
  const markDirty = () => { dirty = true; if(isNew){ clearTimeout(draftT); draftT = setTimeout(saveDraft, 1500); } };
  function saveDraft(){ try{ localStorage.setItem(DRAFT + 'neu', JSON.stringify({term: $('#glEt', root).value, fach, topic: $('#glEp', root).value, body: getBody()})); }catch(e){} }
  function getBody(){
    const c = ed.cloneNode(true);
    c.querySelectorAll('.fx').forEach(f => { f.innerHTML = ''; f.removeAttribute('contenteditable'); });
    c.querySelectorAll('img.sel').forEach(i => i.classList.remove('sel'));
    const h = sanitize(c.innerHTML);
    return plainOf(h) || /<(img|table|hr)\b|class="fx"/.test(h) ? h : '';
  }

  /* Auswahl merken (die Knöpfe nehmen dem Feld sonst den Fokus) */
  const inEd = () => { const s = getSelection(); return s.rangeCount && ed.contains(s.getRangeAt(0).commonAncestorContainer); };
  document.addEventListener('selectionchange', onSel);
  function onSel(){ if(!document.body.contains(ed)) return document.removeEventListener('selectionchange', onSel); if(inEd()){ lastRange = getSelection().getRangeAt(0).cloneRange(); state(); } }
  function restore(){ ed.focus({preventScroll: true}); if(lastRange){ const s = getSelection(); s.removeAllRanges(); s.addRange(lastRange); } }
  const exec = (c, v) => { restore(); try{ document.execCommand(c, false, v == null ? null : v); }catch(e){} markDirty(); state(); };

  /* Werkzeugleiste */
  tb.innerHTML = TOOLS.map(t => t === '|' ? '<span class="gl-sep"></span>' : t === 'BLOCK'
    ? '<select id="glBlk" aria-label="Absatzformat"><option value="p">Text</option><option value="h1">Überschrift 1</option><option value="h2">Überschrift 2</option><option value="h3">Überschrift 3</option><option value="h4">Überschrift 4</option></select>'
    : '<button type="button" data-c="' + t[0] + '" aria-label="' + t[2] + '" title="' + t[2] + '">' + t[1] + '</button>').join('');
  tb.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });
  $('#glBlk', root).onchange = e => { exec('formatBlock', '<' + e.target.value + '>'); };
  const ACT = {
    quote: () => exec('formatBlock', '<blockquote>'), pre: () => exec('formatBlock', '<pre>'), hr: () => exec('insertHorizontalRule'),
    clear: () => { exec('removeFormat'); exec('formatBlock', '<p>'); },
    inlineCode: () => { restore(); const t = String(getSelection()); exec('insertHTML', '<code>' + esc(t || 'Code') + '</code>&#8203;'); },
    color: b => palette(b, TCOL, 'foreColor', 'Standardfarbe'), hilite: b => palette(b, HCOL, 'hiliteColor', 'Ohne'),
    link: () => linkDlg(), table: () => tableDlg(), image: () => $('#glFile', root).click(), formula: () => formulaDlg(null)
  };
  tb.querySelectorAll('button').forEach(b => b.onclick = () => { const c = b.dataset.c; ACT[c] ? ACT[c](b) : exec(c); });
  function state(){
    ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', 'insertUnorderedList', 'insertOrderedList', 'justifyCenter', 'justifyRight', 'justifyFull'].forEach(c => {
      const b = tb.querySelector('[data-c="' + c + '"]'); if(b){ let on = false; try{ on = document.queryCommandState(c); }catch(e){} b.classList.toggle('on', on); }
    });
    try{ let v = String(document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, ''); $('#glBlk', root).value = /^h[1-4]$/.test(v) ? v : 'p'; }catch(e){}
    const c = cell(); $('#glTbt', root).classList.toggle('on', !!c);
  }
  function palette(btn, cols, cmd, none){
    const old = $('.gl-pop'); if(old){ old.remove(); }
    const r = btn.getBoundingClientRect(), pop = document.createElement('div'); pop.className = 'gl-pop';
    pop.innerHTML = cols.map(c => '<button type="button" style="background:' + c + '" data-col="' + c + '" aria-label="' + c + '"></button>').join('') + '<button type="button" class="none" data-col="" aria-label="' + none + '" title="' + none + '">×</button>';
    document.body.appendChild(pop);
    pop.style.top = Math.min(innerHeight - pop.offsetHeight - 12, r.bottom + 8) + 'px'; pop.style.left = Math.max(10, Math.min(innerWidth - pop.offsetWidth - 10, r.left)) + 'px';
    pop.addEventListener('mousedown', e => e.preventDefault());
    pop.onclick = e => { const b = e.target.closest('button'); if(!b) return; pop.remove();
      if(cmd === 'foreColor') exec('foreColor', b.dataset.col || getComputedStyle(ed).color);
      else if(b.dataset.col) exec('hiliteColor', b.dataset.col); else { exec('hiliteColor', 'transparent'); } };
    setTimeout(() => document.addEventListener('mousedown', function f(e){ if(!pop.contains(e.target)){ pop.remove(); document.removeEventListener('mousedown', f, true); } }, true), 0);
  }

  /* Tabellen */
  const cell = () => { const s = getSelection(); if(!s.rangeCount) return null; let n = s.anchorNode; n = n && (n.nodeType === 3 ? n.parentElement : n); const c = n && n.closest && n.closest('td,th'); return c && ed.contains(c) ? c : null; };
  $('#glTbt', root).addEventListener('mousedown', e => e.preventDefault());
  $('#glTbt', root).onclick = e => {
    const b = e.target.closest('[data-t]'); if(!b) return; restore(); const c = cell(); if(!c) return;
    const row = c.parentElement, tab = c.closest('table'), idx = [...row.children].indexOf(c);
    const mk = (tag) => { const x = document.createElement(tag); x.innerHTML = '<br>'; return x; };
    if(b.dataset.t === 'rowAdd'){ const nr = row.cloneNode(false); [...row.children].forEach(() => nr.appendChild(mk('td'))); row.after(nr); }
    else if(b.dataset.t === 'colAdd'){ tab.querySelectorAll('tr').forEach(r => { const ref = r.children[idx]; const x = mk(ref && ref.tagName === 'TH' ? 'th' : 'td'); ref ? ref.after(x) : r.appendChild(x); }); }
    else if(b.dataset.t === 'rowDel'){ if(tab.querySelectorAll('tr').length > 1) row.remove(); else tab.remove(); }
    else if(b.dataset.t === 'colDel'){ if(row.children.length > 1) tab.querySelectorAll('tr').forEach(r => r.children[idx] && r.children[idx].remove()); else tab.remove(); }
    else if(b.dataset.t === 'tabDel') tab.remove();
    markDirty(); state();
  };
  function tableDlg(){
    const d = layer('<div class="gl-dlg" role="dialog" aria-modal="true"><h3>Tabelle einfügen</h3><div class="gl-grid"><label class="gl-f"><span>Zeilen</span><input type="number" id="tR" min="1" max="12" value="3"></label><label class="gl-f"><span>Spalten</span><input type="number" id="tC" min="1" max="8" value="3"></label></div><label class="gl-sw"><input type="checkbox" id="tH" checked>Erste Zeile als Kopf</label><div class="gl-acts"><button class="gl-btn ghost" type="button" id="tN">Abbrechen</button><button class="gl-btn" type="button" id="tO">Einfügen</button></div></div>', {top: true});
    $('#tN', d.el).onclick = d.close;
    $('#tO', d.el).onclick = () => {
      const r = Math.min(12, Math.max(1, +$('#tR', d.el).value || 3)), c = Math.min(8, Math.max(1, +$('#tC', d.el).value || 3)), hd = $('#tH', d.el).checked;
      let h = '<table><tbody>'; for(let i = 0; i < r; i++){ h += '<tr>' + Array.from({length: c}, () => (hd && i === 0 ? '<th><br></th>' : '<td><br></td>')).join('') + '</tr>'; } h += '</tbody></table><p><br></p>';
      d.close(); setTimeout(() => exec('insertHTML', h), 240);
    };
    $('#tR', d.el).focus();
  }

  /* Link */
  function linkDlg(){
    const sel = String(getSelection());
    const d = layer('<div class="gl-dlg" role="dialog" aria-modal="true"><h3>Link einfügen</h3><label class="gl-f"><span>Adresse</span><input type="url" id="lU" placeholder="https://…" autocomplete="off" autocapitalize="off"></label>' + (sel ? '' : '<label class="gl-f"><span>Text</span><input type="text" id="lT" placeholder="Angezeigter Text"></label>') + '<p class="gl-err" id="lE"></p><div class="gl-acts"><button class="gl-btn ghost" type="button" id="lN">Abbrechen</button><button class="gl-btn" type="button" id="lO">Einfügen</button></div></div>', {top: true});
    $('#lN', d.el).onclick = d.close; $('#lU', d.el).focus();
    $('#lO', d.el).onclick = () => {
      let u = $('#lU', d.el).value.trim(); if(!u) return; if(!/^(https?:\/\/|mailto:)/i.test(u)) u = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(u) ? 'mailto:' + u : 'https://' + u;
      if(!/^(https?:\/\/[^\s.]+\.\S+|mailto:\S+@\S+)$/i.test(u)){ $('#lE', d.el).textContent = 'Das sieht nicht wie eine gültige Adresse aus.'; return; }
      d.close(); setTimeout(() => { if(sel) exec('createLink', u); else { const t = $('#lT', d.el) && $('#lT', d.el).value.trim(); exec('insertHTML', '<a href="' + esc(u) + '">' + esc(t || u) + '</a>&#8203;'); } }, 240);
    };
  }

  /* Formel */
  function formulaDlg(node){
    const tex0 = node ? node.getAttribute('data-tex') : '', disp0 = node ? node.getAttribute('data-display') === '1' : false;
    const d = layer('<div class="gl-dlg" role="dialog" aria-modal="true"><h3>' + (node ? 'Formel bearbeiten' : 'Formel einfügen') + '</h3><label class="gl-f" style="margin:0"><span>LaTeX</span><textarea id="fT" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="\\frac{a}{b} oder x^2 oder \\ce{H2O}"></textarea></label>'
      + '<div class="gl-snips" role="group" aria-label="Bausteine">' + SNIPS.map((s, i) => '<button type="button" data-s="' + i + '">' + esc(s[0]) + '</button>').join('') + '</div>'
      + '<div class="gl-prev" id="fP"><span class="gl-hint">Vorschau erscheint hier</span></div><label class="gl-sw"><input type="checkbox" id="fD"' + (disp0 ? ' checked' : '') + '>Eigene Zeile, zentriert und groß</label>'
      + '<div class="gl-acts">' + (node ? '<button class="gl-btn danger" type="button" id="fX" style="margin-right:auto">Löschen</button>' : '') + '<button class="gl-btn ghost" type="button" id="fN">Abbrechen</button><button class="gl-btn" type="button" id="fO">' + (node ? 'Übernehmen' : 'Einfügen') + '</button></div></div>', {top: true});
    const ta = $('#fT', d.el), pv = $('#fP', d.el), dp = $('#fD', d.el); ta.value = tex0 || '';
    const prev = () => { const t = ta.value.trim(); if(!t){ pv.innerHTML = '<span class="gl-hint">Vorschau erscheint hier</span>'; return; }
      try{ katex.render(t, pv, {displayMode: dp.checked, throwOnError: true, strict: 'ignore', trust: false}); pv.style.color = ''; }catch(e){ pv.innerHTML = '<span class="gl-hint" style="color:var(--danger)">' + esc(String(e.message || e).replace(/^KaTeX parse error: /, '')) + '</span>'; } };
    ta.oninput = prev; dp.onchange = prev; prev();
    d.el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s = SNIPS[+b.dataset.s][1], a = ta.selectionStart, z = ta.selectionEnd; ta.setRangeText(s, a, z, 'end'); ta.focus(); prev(); });
    $('#fN', d.el).onclick = d.close;
    if(node) $('#fX', d.el).onclick = () => { d.close(); node.remove(); markDirty(); };
    $('#fO', d.el).onclick = () => {
      const t = ta.value.trim(); if(!t) return; const dd = dp.checked; d.close();
      if(node){ node.setAttribute('data-tex', t); dd ? node.setAttribute('data-display', '1') : node.removeAttribute('data-display'); renderMath(node.parentNode ? node.parentNode : ed); markDirty(); return; }
      setTimeout(() => {
        restore(); const s = getSelection(), f = document.createElement('span'); f.className = 'fx'; f.setAttribute('data-tex', t); f.setAttribute('contenteditable', 'false'); if(dd) f.setAttribute('data-display', '1');
        if(!s.rangeCount || !ed.contains(s.getRangeAt(0).commonAncestorContainer)){ ed.appendChild(f); } else { const r = s.getRangeAt(0); r.deleteContents(); r.insertNode(f); }
        const sp = document.createTextNode('\u200B'); f.after(sp); const r2 = document.createRange(); r2.setStartAfter(sp); r2.collapse(true); s.removeAllRanges(); s.addRange(r2); lastRange = r2.cloneRange();
        renderMath(f.parentNode); markDirty();
      }, 240);
    };
    setTimeout(() => ta.focus(), 60);
  }

  /* Bilder: verkleinern und als JPEG/PNG einbetten */
  function shrink(file){
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const max = 1100, k = Math.min(1, max / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .82));
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Dieses Bild konnte nicht gelesen werden (HEIC bitte vorher als JPG sichern).')); };
      im.src = url;
    });
  }
  async function addImages(files){
    const list = [...files].filter(f => /^image\//.test(f.type)).slice(0, 6); if(!list.length) return;
    $('#glEe', root).textContent = '';
    for(const f of list){
      try{
        const src = await shrink(f);
        if(getBody().length + src.length > 1300000){ $('#glEe', root).textContent = 'Der Eintrag wird zu groß. Entferne ein Bild oder nimm kleinere.'; break; }
        exec('insertHTML', '<img src="' + src + '" alt="" style="width:100%"><p><br></p>');
      }catch(e){ $('#glEe', root).textContent = e.message; }
    }
  }
  $('#glFile', root).onchange = e => { const f = e.target.files; lastRange = lastRange || null; addImages(f).then(() => { e.target.value = ''; }); };
  ed.addEventListener('paste', e => {
    const cd = e.clipboardData; if(!cd) return;
    const imgs = [...cd.files].filter(f => /^image\//.test(f.type));
    e.preventDefault();
    if(imgs.length) return addImages(imgs);
    const h = cd.getData('text/html'), t = cd.getData('text/plain');
    if(h){ document.execCommand('insertHTML', false, sanitize(h)); } else document.execCommand('insertText', false, t);
    markDirty();
  });
  ed.addEventListener('dragover', e => { if([...(e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
  ed.addEventListener('drop', e => { const f = [...(e.dataTransfer.files || [])].filter(x => /^image\//.test(x.type)); if(f.length){ e.preventDefault(); addImages(f); } });

  /* Klick auf Formel oder Bild */
  let bar = null;
  const hideBar = () => { if(bar){ bar.remove(); bar = null; } ed.querySelectorAll('img.sel').forEach(i => i.classList.remove('sel')); };
  ed.addEventListener('click', e => {
    const fx = e.target.closest('.fx');
    if(fx){ hideBar(); formulaDlg(fx); return; }
    const im = e.target.closest('img');
    if(!im){ hideBar(); return; }
    hideBar(); im.classList.add('sel');
    const r = im.getBoundingClientRect(); bar = document.createElement('div'); bar.className = 'gl-imgbar';
    bar.innerHTML = [['25', '25 %'], ['50', '50 %'], ['75', '75 %'], ['100', '100 %']].map(s => '<button type="button" data-w="' + s[0] + '">' + s[1] + '</button>').join('') + '<button type="button" data-w="del" aria-label="Bild löschen">Löschen</button>';
    document.body.appendChild(bar); bar.style.top = Math.max(70, Math.min(innerHeight - 60, r.top + 10)) + 'px'; bar.style.left = Math.max(10, Math.min(innerWidth - bar.offsetWidth - 10, r.left + 10)) + 'px';
    bar.onclick = ev => { const b = ev.target.closest('button'); if(!b) return; if(b.dataset.w === 'del') im.remove(); else im.style.width = b.dataset.w + '%'; hideBar(); markDirty(); };
  });
  root.querySelector('.gl-sh-body').addEventListener('scroll', hideBar);
  ed.addEventListener('input', () => { markDirty(); if(!ed.innerHTML.trim()) ed.innerHTML = '<p><br></p>'; });
  ed.addEventListener('keyup', state);
  ed.addEventListener('keydown', e => { if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's'){ e.preventDefault(); save(); } });

  /* Felder, Speichern, Schließen */
  $('#glEf', root).onclick = e => { const b = e.target.closest('[data-f]'); if(!b) return; fach = b.dataset.f; root.querySelectorAll('#glEf button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); markDirty(); };
  ['glEt', 'glEp'].forEach(i => $('#' + i, root).addEventListener('input', markDirty));
  async function tryClose(){
    if(saving) return; hideBar();
    if(dirty && !(await ask('Änderungen verwerfen?', 'Deine Änderungen an diesem Eintrag sind noch nicht gespeichert.', 'Verwerfen', true))) return;
    document.removeEventListener('selectionchange', onSel); if(isNew && !dirty){ try{ localStorage.removeItem(DRAFT + 'neu'); }catch(e){} } l.close();
  }
  async function save(){
    if(saving) return; hideBar();
    const term = $('#glEt', root).value.trim(), err = $('#glEe', root), btn = $('#glEs', root); err.textContent = '';
    if(!term){ err.textContent = 'Bitte gib einen Begriff ein.'; $('#glEt', root).focus(); return; }
    const body = getBody();
    if(!body){ err.textContent = 'Bitte schreibe eine Erklärung, füge ein Bild oder eine Formel ein.'; ed.focus(); return; }
    if(body.length > 1300000){ err.textContent = 'Der Eintrag ist zu groß. Entferne ein Bild oder nimm kleinere.'; return; }
    if(!item && items.length >= limit){ err.textContent = 'Du kannst höchstens ' + limit + ' Begriffe speichern.'; return; }
    saving = true; btn.disabled = true; btn.textContent = 'Speichert …';
    const topic = $('#glEp', root).value.trim(), plain = plainOf(body).slice(0, 2500);
    try{
      const j = await RH.api('/api/glossar/save', {body: {id, term, fach, topic, body, plain, fav: cur.fav}});
      const rec = {id, term, fach, topic, plain, fav: cur.fav, updated: j.updated || Date.now()}, i = items.findIndex(x => x.id === id);
      i >= 0 ? items[i] = rec : items.push(rec);
      if(isNew){ try{ localStorage.removeItem(DRAFT + 'neu'); }catch(e){} }
      dirty = false; document.removeEventListener('selectionchange', onSel); l.close(); render(); toast('Gespeichert');
    }catch(e){ err.textContent = e.message; saving = false; btn.disabled = false; btn.textContent = 'Speichern'; }
  }
  $('#glEs', root).onclick = save; $('#glEc', root).onclick = tryClose; $('#glEX', root).onclick = tryClose;
  if(restored) toast('Entwurf wiederhergestellt');
  setTimeout(() => (isNew && !cur.term ? $('#glEt', root) : ed).focus({preventScroll: true}), 80);
}

/* ---------- Start ---------- */
function gate(user, loading){
  if(loading) return;
  newBtn.hidden = true;
  if(!RH.feat('glossary')){ app.innerHTML = '<div class="gl-empty"><b>Gerade nicht verfügbar</b>Das Glossar ist zurzeit abgeschaltet.</div>'; return; }
  if(!user){ app.innerHTML = '<div class="gl-empty"><b>Bitte melde dich an</b>Dein Glossar wird in deinem Konto gespeichert, damit du es auf jedem Gerät hast.<br><a class="ai-btn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="anmeldung.html?next=glossar.html">Anmelden</a></div>'; return; }
  newBtn.hidden = false;
  if(!loaded) load(); else render();
}
newBtn.onclick = () => edit(null);
RH.onAuth(gate);
RH.onConfig(() => { if(RH.user() && !RH.isLoading()) gate(RH.user(), false); });
document.addEventListener('keydown', e => { if(e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('.gl-back')){ const q = $('#glQ'); if(q){ e.preventDefault(); q.focus(); } } });
})();
