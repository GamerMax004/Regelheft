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
if(!bar){const n=el('nav','shell-links');n.innerHTML=links();row.querySelector('.brand')?.parentNode===row?row.append(n):top.append(n);}
const btn=el('button','shell-more'), menu=el('div','shell-menu'); btn.type='button'; btn.setAttribute('aria-label','Menü'); btn.textContent='☰'; menu.hidden=true;
row.append(btn); document.body.append(menu);
const originals=()=>[...document.querySelectorAll('.top button,.top a,.dock-tools>*')].filter(e=>!e.hidden&&!e.closest('.brand,.fach-wrap,.shell-links,.shell-more,.searchwrap,[role=menu]')&&!e.matches('#filterBtn,.acct-link,.brand')&&!/Anmelden/.test(e.textContent));
btn.onclick=ev=>{ev.stopPropagation(); menu.hidden=!menu.hidden; if(menu.hidden)return; menu.innerHTML=links();
  originals().forEach(o=>{const label=o.getAttribute('aria-label')||o.title||o.textContent.trim(); if(!label)return; const b=el('button','');b.type='button';b.textContent=label;b.onclick=e=>{e.stopPropagation();menu.hidden=true;setTimeout(()=>o.click())};menu.append(b)});};
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.hidden=true});
const tidy=()=>{
  originals().forEach(o=>o.classList.add('in-menu'));
  const n=$('siteNotice');
  if(n&&!n.dataset.sh){n.dataset.sh=1; const type=(n.innerHTML.match(/notice--(\w+)/)||[])[1];
    n.dataset.sym=type==='warn'?'!':type==='success'?'✓':'i';
    setTimeout(()=>n.classList.add('mini'),6000);
    n.addEventListener('click',e=>{if(n.classList.contains('mini')){e.preventDefault();n.classList.remove('mini');setTimeout(()=>n.classList.add('mini'),6000)}});}
};
tidy(); new MutationObserver(tidy).observe(document.body,{childList:true,subtree:true});
})();
