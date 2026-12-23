(()=>{
const $=id=>document.getElementById(id), root=document.documentElement, top=document.querySelector('.top'), bar=$('searchbar');
const paint=()=>requestAnimationFrame(()=>setTimeout(()=>root.style.setProperty('--sh',getComputedStyle(document.body).backgroundColor),450));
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
const I={ki:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',kurse:'M5 4v16M10 4v16M15 5l4 15',book:'M4 5c3-1 6 0 8 2 2-2 5-3 8-2v13c-3-1-6 0-8 2-2-2-5-3-8-2z',user:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0',gift:'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C7 7 7 2 12 7c5-5 5 0 0 0',gear:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',menu:'M4 7h16M4 12h16M4 17h16',up:'M12 19V5M5 12l7-7 7 7'};
const mk=(cls,label,html)=>{const b=el('button',cls);b.type='button';b.setAttribute('aria-label',label);b.innerHTML=html;return b};
const gear=mk('shell-btn shell-gear','Einstellungen',svg(I.gear)), more=mk('shell-btn shell-more','Menü',svg(I.menu)), note=mk('shell-btn shell-note','Hinweis',''), up=mk('shell-up','Nach oben',svg(I.up)), menu=el('div','shell-menu');
note.hidden=true; menu.hidden=true; row.append(note,gear,more); document.body.append(menu,up);
const find=re=>[...document.querySelectorAll('.top button,.top a')].find(e=>re.test(e.getAttribute('aria-label')||e.title||'')&&!e.matches('.shell-btn'));
const item=(label,icon,href,fn)=>{const a=el(href?'a':'button','');if(href)a.href=href;else{a.type='button';a.onclick=e=>{e.stopPropagation();menu.hidden=true;setTimeout(fn)}}a.innerHTML=svg(icon)+'<span></span>';a.lastChild.textContent=label;menu.append(a)};
const open=kind=>{const same=!menu.hidden&&menu.dataset.k===kind;menu.hidden=same;if(same)return;menu.dataset.k=kind;menu.innerHTML='';
  if(kind==='set'){const h=find(/Heft-Look/),d=find(/^Darstellung/);if(h)item('Heft-Look',I.book,null,()=>h.click());if(d)item('Darstellung wechseln',I.gear,null,()=>d.click());return}
  const acc=$('acctMenu');
  if(acc){[...acc.children].forEach(c=>{const n=c.cloneNode(true);n.removeAttribute('id');if(c.id==='acctLogout')n.onclick=()=>c.click();menu.append(n)})}
  item('KI-Aufgabenhilfe',I.ki,'ki.html');
  if(!acc){item('Kurse',I.kurse,'kurse.html');item('Glossar',I.book,'glossar.html');item('Konto',I.user,'konto.html')}
  const g=find(/Advent/);if(g)item('Adventskalender',I.gift,null,()=>g.click());
  const out=menu.querySelector('.am-out');if(out)menu.append(out)};
gear.onclick=e=>{e.stopPropagation();open('set')}; more.onclick=e=>{e.stopPropagation();open('menu')};
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.hidden=true});
note.onclick=e=>{e.stopPropagation();$('siteNotice')?.classList.toggle('open')};
up.onclick=()=>scrollTo({top:0,behavior:'smooth'});
const scr=()=>up.classList.toggle('show',scrollY>400); addEventListener('scroll',scr,{passive:true}); scr();
const set=(e,k,v)=>{if(e&&e.dataset[k]!==v)e.dataset[k]=v};
const tidy=()=>{
  document.querySelectorAll('.top button,.top a').forEach(o=>{const l=o.getAttribute('aria-label')||o.title||'';if(/Heft-Look|^Darstellung|Advent|Glossar/.test(l)&&!o.closest('.shell-links,[role=menu],.dock-tools')||o.matches('#acctBtn,a.acct-chip'))o.classList.add('in-menu')});
  const pill=document.querySelector('.fach-pill'), f={physik:'Physik',chemie:'Chemie',biologie:'Biologie'}[localStorage.getItem('regelheft-fach')]||'Mathe'; set(pill,'n',f);
  if($('filterBtn')){const c=document.querySelectorAll('#chips .chip:not(.chip-more,.chip-reset,.chip-clear)').length;set($('filterBtn'),'count',c?String(c):'')}
  const n=$('siteNotice'); if(!n){if(!note.hidden)note.hidden=true;return}
  if(!n.dataset.sh){n.dataset.sh=1;const t=(n.innerHTML.match(/notice--(\w+)/)||[])[1];note.textContent=t==='warn'?'!':t==='success'?'✓':'i';note.hidden=true;
    setTimeout(()=>{n.classList.add('mini');note.hidden=false},6000)}
};
tidy(); new MutationObserver(tidy).observe(document.body,{childList:true,subtree:true});
})();
