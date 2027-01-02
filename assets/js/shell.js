(()=>{
const $=id=>document.getElementById(id), root=document.documentElement, top=document.querySelector('.top'), bar=$('searchbar');
const paint=()=>requestAnimationFrame(()=>root.style.setProperty('--sh',getComputedStyle(document.body).backgroundColor));
paint(); new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['data-theme','data-heft']});
if(!top) return;
if(bar){
  const t=document.createElement('div'); t.className='dock-tools';
  ['aiSq','kurseSq','glossarSq','layoutBtn','filterBtn'].forEach(i=>$(i)&&t.append($(i))); bar.append(t);
  ['filterBackdrop','filterPanel'].forEach(i=>$(i)&&document.body.append($(i)));
  const wide=matchMedia('(min-width:700px)'), place=()=>(wide.matches?top:document.body).append(bar);
  wide.addEventListener('change',place); place();
}
const PAGES=[['index','Regeln'],['ki','KI-Hilfe'],['kurse','Kurse'],['glossar','Glossar'],['konto','Konto']];
const links=()=>PAGES.map(([f,l])=>`<a href="${f}.html"${location.pathname.includes(f)?' aria-current="page"':''}>${l}</a>`).join('');
const el=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e};
const row=top.querySelector('.toprow')||top;
if(!bar){const n=el('nav','shell-links');n.innerHTML=links().replace(/<a href="index.html"[^>]*>Regeln<\/a>/,'');row.append(n);}
const svg=d=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const I={ki:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',kurse:'M5 4v16M10 4v16M15 5l4 15',book:'M4 5c3-1 6 0 8 2 2-2 5-3 8-2v13c-3-1-6 0-8 2-2-2-5-3-8-2z',user:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0',gift:'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C7 7 7 2 12 7c5-5 5 0 0 0',gear:'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',menu:'M4 7h16M4 12h16M4 17h16',up:'M12 19V5M5 12l7-7 7 7'};
const mk=(cls,label,html)=>{const b=el('button',cls);b.type='button';b.setAttribute('aria-label',label);b.innerHTML=html;return b};
const gear=mk('shell-btn shell-gear','Einstellungen',svg(I.gear)), more=mk('shell-btn shell-more','Menü',svg(I.menu)), note=el('div','shell-note'), up=mk('shell-up','Nach oben',svg(I.up)), menu=el('div','shell-menu');
const slot=el('div','shell-slot'), dim=el('div','shell-dim');
note.hidden=true; menu.hidden=true; const drop=el('div','shell-drop'); slot.append(note); row.append(slot,gear,more); top.append(drop); document.body.append(dim,menu,up);
const find=re=>[...document.querySelectorAll('.top button,.top a')].find(e=>re.test(e.getAttribute('aria-label')||e.title||'')&&!e.matches('.shell-btn'));
const item=(label,icon,href,fn)=>{const a=el(href?'a':'button','');if(href)a.href=href;else{a.type='button';a.onclick=e=>{e.stopPropagation();menu.hidden=true;setTimeout(fn)}}a.innerHTML=(icon?svg(icon):'')+'<span></span>';a.lastChild.textContent=label;menu.append(a)};
const open=kind=>{const same=!menu.hidden&&menu.dataset.k===kind;menu.hidden=same;if(same)return;menu.dataset.k=kind;menu.innerHTML='';
  if(kind==='set'){const h=find(/Heft-Look/),d=find(/^Darstellung/);if(h)item('Heft-Look',I.book,null,()=>h.click());if(d){const seg=el('div','shell-seg'), now=()=>localStorage.getItem('regelheft-theme')||'auto';
      [['light','Hell'],['dark','Dunkel'],['auto','Auto']].forEach(([m,l])=>{const x=mk(now()===m?'on':'',l,l);x.onclick=e=>{e.stopPropagation();root.classList.add('shell-vt');d.setTheme(m);root.style.setProperty('--sh',getComputedStyle(document.body).backgroundColor);
        requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.remove('shell-vt')));[...seg.children].forEach(c=>c.classList.toggle('on',c===x))};seg.append(x)});menu.append(seg)}
    const fs=el('div','shell-seg'), size=()=>localStorage.getItem('rh-fs')||'m';
    [['m','A','Normale Schrift'],['l','A+','Große Schrift'],['xl','A++','Sehr große Schrift']].forEach(([v,t,l])=>{const x=mk(size()===v?'on':'',l,t);x.onclick=e=>{e.stopPropagation();localStorage.setItem('rh-fs',v);root.dataset.fs=v;[...fs.children].forEach(c=>c.classList.toggle('on',c===x))};fs.append(x)});
    menu.append(fs); return}
  if(kind!=='fach')setTimeout(()=>{if(typeof RH!=='undefined'&&RH.help&&!menu.querySelector('.x-help')){item('Startseite bearbeiten','M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',null,()=>RH.edit?RH.edit():location.href='index.html?edit=1');item('Hilfe','M12 21a9 9 0 100-18 9 9 0 000 18zM9.6 9.5a2.5 2.5 0 114 2c-1 .7-1.6 1.2-1.6 2.3M12 17.2v.01',null,RH.help);menu.lastChild.classList.add('x-help');const o=menu.querySelector('.am-out');if(o)menu.append(o)}});
  if(kind==='fach'){const cur=localStorage.getItem('regelheft-fach')||'mathe';[['mathe','Mathe','M5 19V6M19 19V6M3 6h18'],['physik','Physik','M13 3L5 14h6l-1 7 9-12h-6z'],['chemie','Chemie','M9 3h6M10 3v6l-5 10a1.5 1.5 0 001.4 2h11.2a1.5 1.5 0 001.4-2L14 9V3'],['biologie','Biologie','M5 19C5 9 11 4 20 4c0 10-6 16-15 15zM5 19l8-8']].filter(x=>x[0]!==cur).forEach(([id,l])=>item(l,'','index.html?fach='+id));return}
  const acc=$('acctMenu');
  if(acc){[...acc.children].forEach(c=>{const n=c.cloneNode(true);n.removeAttribute('id');if(c.id==='acctLogout')n.onclick=()=>c.click();menu.append(n)})}
  item('KI-Aufgabenhilfe',I.ki,'ki.html');
  if(!acc){item('Kurse',I.kurse,'kurse.html');item('Glossar',I.book,'glossar.html');item('Konto',I.user,'konto.html')}
  if(find(/Advent/)||document.querySelector('a[href*="advent.html"]'))item('Adventskalender',I.gift,'advent.html');
  const out=menu.querySelector('.am-out');if(out)menu.append(out)};
gear.onclick=e=>{e.stopPropagation();open('set')}; more.onclick=e=>{e.stopPropagation();open('menu')};
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.hidden=true});
let timer;const show=o=>{clearTimeout(timer);note.classList.toggle('open',o);drop.classList.toggle('open',o);document.body.classList.toggle('note-open',o);if(o)timer=setTimeout(()=>show(false),6000)};
dim.onclick=()=>show(false);
drop.onclick=e=>{if(!e.target.closest('a'))show(false)};
note.onclick=e=>{if(!e.target.closest('a'))show(!note.classList.contains('open'))};
if(bar){const br=top.querySelector('.brand');br&&br.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();open('fach')},true)}
up.onclick=()=>scrollTo({top:0,behavior:'smooth'});
const scr=()=>up.classList.toggle('show',scrollY>400); addEventListener('scroll',scr,{passive:true}); scr();
const set=(e,k,v)=>{if(e&&e.dataset[k]!==v)e.dataset[k]=v};
const tidy=()=>{
  document.querySelectorAll('.top button,.top a').forEach(o=>{const l=o.getAttribute('aria-label')||o.title||'';if(/Heft-Look|^Darstellung|Advent|Glossar/.test(l)&&!o.closest('.shell-links,[role=menu],.dock-tools')||o.matches('#acctBtn,a.acct-chip'))o.classList.add('in-menu')});
  const pill=document.querySelector('.fach-pill'), f={physik:'Physik',chemie:'Chemie',biologie:'Biologie'}[localStorage.getItem('regelheft-fach')]||'Mathe'; set(pill,'n',f);
  if($('filterBtn')){const c=document.querySelectorAll('#chips .chip:not(.chip-more,.chip-reset,.chip-clear)').length;set($('filterBtn'),'count',c?String(c):'')}
  let last;document.querySelectorAll('#list:not(.is-tiles)>.rule-card').forEach(c=>{const k=c.querySelector('.cat-pill')?.textContent;c.classList.toggle('newcat',last!==undefined&&k!==last);last=k});
  document.body.classList.toggle('has-note',note.classList.contains('has'));
  const n=$('siteNotice'); if(!n){if(note.classList.contains('has')){note.className='shell-note';drop.className='shell-drop';document.body.classList.remove('note-open','has-note');}}
  else if(!n.dataset.sh){n.dataset.sh=1;const t=(n.innerHTML.match(/notice--(\w+)/)||[])[1], x=n.querySelector('.notice-text')||n.querySelector('.notice');
    note.innerHTML='<b>'+(t==='warn'?'!':t==='success'?'✓':'i')+'</b><span>'+(x?x.innerHTML:'')+'</span>';note.dataset.t=t||'info';note.classList.add('has');document.body.classList.add('has-note');
    drop.dataset.t=note.dataset.t;drop.innerHTML=x?x.innerHTML:'';const key=drop.textContent;let seen;try{seen=sessionStorage.getItem('rh-note');sessionStorage.setItem('rh-note',key)}catch(e){}
    if(seen!==key)setTimeout(()=>show(true),400)}
  const h=bar&&top.querySelector('.brand h1'); if(h&&h.textContent!==f)h.textContent=f;
};
tidy(); new MutationObserver(tidy).observe(document.body,{childList:true,subtree:true});
})();
