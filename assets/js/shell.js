(()=>{
const $=id=>document.getElementById(id), top=document.querySelector('.top'), bar=$('searchbar');
if(bar){
  const tools=document.createElement('div'); tools.className='dock-tools';
  ['aiSq','kurseSq','glossarSq','layoutBtn','filterBtn'].forEach(i=>$(i)&&tools.append($(i)));
  bar.append(tools);
  ['filterBackdrop','filterPanel'].forEach(i=>$(i)&&document.body.append($(i)));
  const wide=matchMedia('(min-width:700px)'), place=()=>(wide.matches&&top?top:document.body).append(bar);
  wide.addEventListener('change',place); place();
}else if(top){
  const n=document.createElement('nav'); n.className='shell-links';
  n.innerHTML=[['index','Regeln'],['ki','KI-Hilfe'],['kurse','Kurse'],['glossar','Glossar'],['konto','Konto']]
    .map(([f,t])=>`<a href="${f}.html"${location.pathname.includes(f)?' aria-current="page"':''}>${t}</a>`).join('');
  top.append(n);
}
})();
