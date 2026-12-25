/* Startseite (anpassbar), Heute wiederholen, Klassenarbeit, Tour, Hilfe, Feedback, Fehler melden, Teilen */
(function(){
const $=s=>document.querySelector(s);
const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('rh-'+k))??d}catch(e){return d}}, set=(k,v)=>{try{localStorage.setItem('rh-'+k,JSON.stringify(v))}catch(e){}};
const user=()=>RH.user&&RH.user(), day=(d=new Date())=>d.toLocaleDateString('sv-SE'), toast=t=>RH.toast&&RH.toast(t);
const fach=(window.FACH&&FACH.id)||(()=>{try{return localStorage.getItem('regelheft-fach')||'mathe'}catch(e){return 'mathe'}})();
const btn=(label,fn,c)=>{const b=E('button','x-btn'+(c?' '+c:''),label);b.type='button';b.onclick=fn;return b};
function dialog(title){const d=E('dialog','x-dlg');d.append(E('h2','',title));const box=E('div','x-col');d.append(box,btn('Schließen',()=>d.close(),'ghost'));d.onclose=()=>d.remove();document.body.append(d);d.showModal();return{d,box}}

function report(kind,rule){
  if(!user())return toast('Bitte melde dich an, um etwas zu melden.');
  const {d,box}=dialog(kind==='error'?'Fehler melden':'Wie gefällt dir das Regelheft?');let rating=0;
  if(kind!=='error'){const r=E('div','x-row');['Nicht gut','Geht so','Super'].forEach((l,i)=>{const b=btn(l,()=>{rating=i+1;[...r.children].forEach(c=>c.classList.toggle('on',c===b))},'ghost');r.append(b)});box.append(r)}
  const t=E('textarea');t.maxLength=1000;t.rows=4;t.placeholder=kind==='error'?'Was stimmt nicht?':'Was sollen wir verbessern? (optional)';
  box.append(t,btn('Absenden',async()=>{if(kind==='error'?!t.value.trim():!rating&&!t.value.trim())return toast('Bitte fülle etwas aus.');
    try{await RH.api('/api/feedback',{body:{kind,rule:rule||'',rating,text:t.value}});d.close();toast('Danke, ist angekommen.')}catch(e){toast(e.message||'Das hat nicht geklappt.')}}));
}
function tour(){
  const steps=[['#searchbar','Hier suchst du nach Regeln, Formeln und Stichwörtern.'],['.x-grid','Deine Startseite ist leer und gehört dir. Halte lange auf eine freie Stelle, um Widgets hinzuzufügen und zu verschieben.'],['.shell-gear','Hier stellst du Hell/Dunkel und den Heft-Look ein.'],['.shell-more','Hier findest du KI-Hilfe, Kurse, Glossar, dein Konto und die Hilfe.']].filter(s=>$(s[0])&&$(s[0]).offsetParent!==null);
  let i=0,cur;const card=E('dialog','x-dlg x-tour');document.body.append(card);card.onclose=()=>{cur&&cur.classList.remove('x-mark');card.remove();const u=user();if(u){set('tour-'+u.username,1);RH.api('/api/tour',{body:{}}).catch(()=>{})}};
  const show=()=>{cur&&cur.classList.remove('x-mark');if(i>=steps.length)return card.close();cur=$(steps[i][0]);cur.classList.add('x-mark');cur.scrollIntoView({block:'nearest'});
    const row=E('div','x-row');row.append(btn('Überspringen',()=>card.close(),'ghost'),btn(i<steps.length-1?'Weiter':'Fertig',()=>{i++;show()}));card.replaceChildren(E('p','',(i+1)+'/'+steps.length+' · '+steps[i][1]),row)};
  if(steps.length){card.showModal();show()}
}
RH.help=()=>{const {d,box}=dialog('Hilfe');
  [['Wie finde ich eine Regel?','Nutze die Suche oder lege dir Widgets für Themen auf die Startseite.'],['Wie ändere ich die Startseite?','Halte lange auf eine freie Stelle oder wähle im Menü „Startseite bearbeiten“.'],['Wie bereite ich eine Arbeit vor?','Lege bei „Klassenarbeit“ Datum und Themen fest.']].forEach(([q,a])=>{const x=E('details');x.append(E('summary','',q),E('p','',a));box.append(x)});
  box.append(btn('Tour ansehen',()=>{d.close();$('.x-home')?tour():location.href='index.html?tour=1'}),btn('Problem oder Feedback senden',()=>{d.close();report('feedback')},'ghost'))};

/* ---------- Startseite: leer, Widgets frei platzierbar ---------- */
const main=$('#main'), list=$('#list'), rules=window.RULES||[];
if(list&&main&&rules.length&&typeof openDetail==='function'){
  const byId=id=>rules.find(r=>r.id===id), cats=[...new Set(rules.map(r=>r.category))];
  const home=E('section','x-home'), grid=E('div','x-grid'), bar=E('div','x-bar'), back=btn('← Startseite',()=>{view=null;sync()},'ghost x-back');
  home.append(bar,grid);list.before(back,home);
  let edit=false, view=null;
  const cols=()=>innerWidth<700?2:6, ROW=90, key=()=>'w-'+cols()+'-'+fach;
  const load=()=>get(key(),[]), save=a=>set(key(),a);
  const hit=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  const settle=(all,first)=>{const done=[first];all.filter(w=>w!==first).sort((a,b)=>a.y-b.y).forEach(w=>{let o;while((o=done.find(d=>hit(d,w))))w.y=o.y+o.h;done.push(w)})};
  const orig=openDetail;
  window.openDetail=function(id,o){orig(id,o);if(!byId(id))return;set('recent-'+fach,[id,...get('recent-'+fach,[]).filter(x=>x!==id)].slice(0,6));draw();
    const body=$('.overlay.open .overlay-body');if(body){body.querySelector('.x-tools')?.remove();const row=E('div','x-row x-tools');
      row.append(btn('Link teilen',async()=>{const url=location.origin+location.pathname+'?fach='+fach+'#'+id;try{navigator.share?await navigator.share({title:byId(id).title,url}):(await navigator.clipboard.writeText(url),toast('Link kopiert.'))}catch(e){}},'ghost'),btn('Fehler melden',()=>report('error',id),'ghost'));body.append(row)}};
  function review(){
    const lv=get('box',{}), seed=+day().replace(/-/g,''), h=r=>(seed*(+r.id.slice(1)+7))%997;
    const q=[...rules].sort((a,b)=>(lv[a.id]||0)-(lv[b.id]||0)||h(a)-h(b)).slice(0,5);let i=0;
    const {box}=dialog('Heute wiederholen');
    const next=ok=>{const id=q[i].id;lv[id]=ok?Math.min(3,(lv[id]||0)+1):0;set('box',lv);i++;show()};
    const show=()=>{if(i>=q.length){set('done',day());draw();box.replaceChildren(E('p','','Fertig für heute!'));return}
      const r=q[i];box.replaceChildren(E('p','x-sub',(i+1)+' von '+q.length),E('h3','',r.title),btn('Aufdecken',e=>{const row=E('div','x-row');row.append(btn('Noch nicht',()=>next(false),'ghost'),btn('Saß',()=>next(true)));e.target.replaceWith(E('p','',String(r.plain||r.excerpt||'').slice(0,500)),row)}))};
    show();
  }
  function examSetup(){
    const {d,box}=dialog('Klassenarbeit planen');const date=E('input');date.type='date';date.min=day();box.append(date);
    const checks=cats.map(c=>{const l=E('label','x-check'),i=E('input');i.type='checkbox';i.value=c;l.append(i,' '+c);box.append(l);return i});
    box.append(btn('Plan erstellen',()=>{const sel=checks.filter(c=>c.checked).map(c=>c.value);if(!date.value||date.value<day()||!sel.length)return toast('Wähle ein Datum und mindestens ein Thema.');
      set('exam-'+fach,{date:date.value,ids:rules.filter(r=>sel.includes(r.category)).map(r=>r.id),done:[]});d.close();draw()}));
  }
  const open=c=>{view=c;sync();if(c!=='*')$('.rule-card[data-id="'+rules.find(r=>r.category===c).id+'"]')?.scrollIntoView({block:'center'})};
  const link=r=>btn(r.title,()=>openDetail(r.id),'ghost');
  const page=(l,u)=>({name:l,size:[1,1],draw:el=>el.append(btn('Öffnen',()=>location.href=u))});
  const W={
    recent:{name:'Weiterlernen',size:[2,3],draw:el=>{const r=get('recent-'+fach,[]).map(byId).filter(Boolean);r.length?r.forEach(x=>el.append(link(x))):el.append(E('p','x-sub','Noch keine Regel geöffnet.'))}},
    today:{name:'Heute wiederholen',size:[1,2],draw:el=>el.append(E('p','x-sub',get('done','')===day()?'Erledigt':'5 Karten'),btn('Starten',review))},
    exam:{name:'Klassenarbeit',size:[2,3],draw:el=>{const x=get('exam-'+fach,null);if(!x||x.date<day())return el.append(btn('Arbeit planen',examSetup));
      const n=Math.round((new Date(x.date)-new Date(day()))/864e5), rest=x.ids.filter(i=>!x.done.includes(i));
      el.append(E('p','x-sub',(n?'Noch '+n+(n>1?' Tage':' Tag'):'Heute')+' · '+(x.ids.length-rest.length)+'/'+x.ids.length));
      rest.slice(0,Math.ceil(rest.length/Math.max(1,n))).map(byId).filter(Boolean).forEach(r=>{const row=E('div','x-row');row.append(link(r),btn('✓',()=>{x.done.push(r.id);set('exam-'+fach,x);draw()}));el.append(row)});
      el.append(btn('Neu planen',examSetup,'ghost'))}},
    theme:{name:'Thema',size:[1,2],pick:()=>cats.map(c=>[c,c]),draw:(el,c)=>el.append(btn(c,()=>open(c)))},
    rule:{name:'Einzelne Regel',size:[1,2],pick:()=>rules.map(r=>[r.id,r.title]),draw:(el,id)=>byId(id)&&el.append(link(byId(id)))},
    all:{name:'Alle Regeln',size:[1,1],draw:el=>el.append(btn('Anzeigen',()=>open('*')))},
    ki:page('KI-Hilfe','ki.html'), kurse:page('Kurse','kurse.html'), glossar:page('Glossar','glossar.html')
  };
  function add(type,arg){const a=load(),[w,h]=W[type].size,n={id:Date.now(),type,arg,x:0,y:0,w:Math.min(w,cols()),h};
    outer:for(let y=0;;y++)for(let x=0;x<=cols()-n.w;x++){n.x=x;n.y=y;if(!a.some(o=>hit(o,n)))break outer}
    a.push(n);save(a);draw()}
  function gallery(){const {d,box}=dialog('Widget hinzufügen');
    Object.entries(W).forEach(([t,w])=>box.append(btn(w.name,()=>{if(!w.pick){add(t);return d.close()}const s=E('select');s.append(new Option('Bitte wählen …',''));w.pick().forEach(([v,l])=>s.append(new Option(l,v)));s.onchange=()=>{add(t,s.value);d.close()};box.replaceChildren(s)},'ghost')))}
  function drag(card,w){card.onpointerdown=e=>{if(!edit||e.target.closest('.x-ctl'))return;e.preventDefault();card.setPointerCapture(e.pointerId);card.classList.add('drag');
    const sx=e.clientX,sy=e.clientY+scrollY;let dx=0,dy=0;
    card.onpointermove=m=>{dx=m.clientX-sx;dy=m.clientY+scrollY-sy;card.style.transform='translate('+dx+'px,'+dy+'px)';if(m.clientY>innerHeight-110)scrollBy(0,12);else if(m.clientY<110)scrollBy(0,-12)};
    card.onpointerup=card.onpointercancel=()=>{card.onpointermove=card.onpointerup=card.onpointercancel=null;const a=load(),me=a.find(o=>o.id===w.id);
      me.x=Math.max(0,Math.min(cols()-me.w,Math.round(me.x+dx/(grid.clientWidth/cols()))));me.y=Math.max(0,Math.round(me.y+dy/ROW));settle(a,me);save(a);draw()}}}
  function draw(){
    const a=load();grid.replaceChildren();home.classList.toggle('edit',edit);
    bar.replaceChildren();if(edit)bar.append(btn('+ Widget',gallery),btn('Fertig',()=>{edit=false;draw()},'ghost'));
    a.filter(w=>W[w.type]).forEach(w=>{const def=W[w.type],card=E('div','x-card'),body=E('div','x-col');
      card.style.cssText='left:'+w.x*100/cols()+'%;top:'+w.y*ROW+'px;width:'+w.w*100/cols()+'%;height:'+w.h*ROW+'px';
      const inner=E('div','x-inner');inner.append(E('h2','',w.type==='theme'||w.type==='rule'?def.name:def.name),body);def.draw(body,w.arg);card.append(inner);
      if(edit){const c=E('div','x-ctl');c.append(btn('−',()=>{save(load().filter(o=>o.id!==w.id));draw()},'ghost'),btn('⤡',()=>{const s=load(),me=s.find(o=>o.id===w.id);const sizes=[[1,1],[1,2],[2,2],[2,4]],i=sizes.findIndex(z=>z[0]===me.w&&z[1]===me.h),[nw,nh]=sizes[(i+1)%4];me.w=Math.min(nw,cols());me.h=nh;me.x=Math.min(me.x,cols()-me.w);settle(s,me);save(s);draw()},'ghost'));card.append(c)}
      drag(card,w);grid.append(card)});
    grid.style.height=Math.max(innerHeight-170,(Math.max(0,...a.map(w=>w.y+w.h))+(edit?3:0))*ROW)+'px';
  }
  // Suche, Filter oder ein geöffnetes Thema zeigen die Liste, sonst bleibt die Seite leer
  const sync=()=>{const i=$('#searchbar input'),busy=!!(i&&i.value.trim())||list.querySelectorAll('.rule-card').length<rules.length, showList=busy||!!view;
    if(showList)edit=false;home.hidden=showList;back.hidden=!view||busy;list.classList.toggle('x-hide',!showList);main.classList.toggle('x-empty',!showList)};
  RH.edit=()=>{view=null;edit=true;sync();draw();scrollTo(0,0)};
  let press,px,py;const stop=()=>clearTimeout(press);
  grid.addEventListener('pointerdown',e=>{px=e.clientX;py=e.clientY;if(!edit&&!e.target.closest('button'))press=setTimeout(RH.edit,550)});
  grid.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-px,e.clientY-py)>10)stop()});['pointerup','pointercancel'].forEach(t=>grid.addEventListener(t,stop));
  grid.oncontextmenu=e=>e.preventDefault();
  new MutationObserver(sync).observe(list,{childList:true});document.addEventListener('input',()=>setTimeout(sync,200));addEventListener('resize',draw);
  draw();sync();if(/[?&]edit=1/.test(location.search))RH.edit();
}

/* ---------- Tour einmal pro Konto, Feedback alle 4 Wochen ---------- */
let tries=0;const wait=setInterval(()=>{const u=user();if(++tries>240)return clearInterval(wait);if(!u||$('dialog[open], .overlay.open, .news-overlay.open'))return;clearInterval(wait);
  if(!u.tourDone&&!get('tour-'+u.username,0))return tour();
  const last=get('fb',0);if(!last)set('fb',Date.now());else if($('.x-home')&&Date.now()-last>28*864e5){set('fb',Date.now());report('feedback')}},500);

/* ---------- Dashboard: Meldungen ---------- */
if(/dashboard/.test(location.pathname))setTimeout(async()=>{if(!user()||!user().admin)return;
  try{const j=await RH.api('/api/admin/feedback'), sec=E('section','x-card x-admin');sec.append(E('h2','','Feedback und Fehlermeldungen ('+j.items.length+')'));
    j.items.forEach(f=>{const row=E('div','x-row');row.append(E('p','',new Date(f.created_at).toLocaleDateString('de-DE')+' · '+(f.username||'gelöscht')+' · '+(f.kind==='error'?'Fehler in '+f.rule:['ohne Wertung','Nicht gut','Geht so','Super'][f.rating])+': '+f.text),btn('Erledigt',async()=>{await RH.api('/api/admin/feedback/delete',{body:{id:f.id}});row.remove()},'ghost'));sec.append(row)});
    $('main').prepend(sec)}catch(e){}},1500);
})();
