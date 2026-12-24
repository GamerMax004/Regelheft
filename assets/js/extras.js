/* Startseite (anpassbar), Heute wiederholen, Klassenarbeit, Tour, Hilfe, Feedback, Fehler melden, Teilen */
(function(){
const RH=window.RH||{}, $=s=>document.querySelector(s);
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
  const steps=[['#searchbar','Hier suchst du nach Regeln, Formeln und Stichwörtern.'],['.x-home','Deine Startseite: weiterlernen, wiederholen und für Arbeiten üben. Mit „Anpassen“ ordnest du sie um.'],['.shell-gear','Hier stellst du Hell/Dunkel und den Heft-Look ein.'],['.shell-more','Hier findest du KI-Hilfe, Kurse, Glossar, dein Konto und die Hilfe.']].filter(s=>$(s[0])&&$(s[0]).offsetParent!==null);
  let i=0,cur;const card=E('dialog','x-dlg x-tour');document.body.append(card);card.onclose=()=>{cur&&cur.classList.remove('x-mark');card.remove();set('tour',1)};
  const show=()=>{cur&&cur.classList.remove('x-mark');if(i>=steps.length)return card.close();cur=$(steps[i][0]);cur.classList.add('x-mark');cur.scrollIntoView({block:'nearest'});
    const row=E('div','x-row');row.append(btn('Überspringen',()=>card.close(),'ghost'),btn(i<steps.length-1?'Weiter':'Fertig',()=>{i++;show()}));card.replaceChildren(E('p','',(i+1)+'/'+steps.length+' · '+steps[i][1]),row)};
  if(steps.length){card.showModal();show()}
}
RH.help=()=>{const {d,box}=dialog('Hilfe');
  [['Wie finde ich eine Regel?','Nutze die Suche oder tippe ein Thema auf der Startseite an.'],['Wie ändere ich die Startseite?','Tippe unten auf „Anpassen“.'],['Wie bereite ich eine Arbeit vor?','Lege bei „Klassenarbeit“ Datum und Themen fest.']].forEach(([q,a])=>{const x=E('details');x.append(E('summary','',q),E('p','',a));box.append(x)});
  box.append(btn('Tour ansehen',()=>{d.close();$('.x-home')?tour():location.href='index.html?tour=1'}),btn('Problem oder Feedback senden',()=>{d.close();report('feedback')},'ghost'))};

/* ---------- Startseite ---------- */
const list=$('#list'), rules=window.RULES||[];
if(list&&rules.length&&typeof openDetail==='function'){
  const byId=id=>rules.find(r=>r.id===id), cats=[...new Set(rules.map(r=>r.category))];
  const home=E('section','x-home');list.before(home);
  let edit=false, all=get('all',false);
  const NAMES={recent:'Weiterlernen',today:'Heute wiederholen',exam:'Klassenarbeit',topics:'Themen'};
  const link=r=>btn(r.title,()=>openDetail(r.id),'ghost');
  const orig=openDetail;
  window.openDetail=function(id,o){orig(id,o);if(!byId(id))return;set('recent-'+fach,[id,...get('recent-'+fach,[]).filter(x=>x!==id)].slice(0,4));
    const body=$('.overlay.open .overlay-body');if(body){body.querySelector('.x-tools')?.remove();const row=E('div','x-row x-tools');
      row.append(btn('Link teilen',async()=>{const url=location.origin+location.pathname+'?fach='+fach+'#'+id;try{navigator.share?await navigator.share({title:byId(id).title,url}):(await navigator.clipboard.writeText(url),toast('Link kopiert.'))}catch(e){}},'ghost'),btn('Fehler melden',()=>report('error',id),'ghost'));body.append(row)}};
  function review(){
    const box0=get('box',{}), seed=+day().replace(/-/g,''), h=r=>(seed*(+r.id.slice(1)+7))%997;
    const q=[...rules].sort((a,b)=>(box0[a.id]||0)-(box0[b.id]||0)||h(a)-h(b)).slice(0,5);let i=0;
    const {d,box}=dialog('Heute wiederholen');
    const next=ok=>{const id=q[i].id;box0[id]=ok?Math.min(3,(box0[id]||0)+1):0;set('box',box0);i++;show()};
    const show=()=>{if(i>=q.length){set('done',day());draw();box.replaceChildren(E('p','','Fertig für heute!'));return}
      const r=q[i];box.replaceChildren(E('p','x-sub',(i+1)+' von '+q.length+' · Weißt du die Regel noch?'),E('h3','',r.title),btn('Aufdecken',e=>{const row=E('div','x-row');row.append(btn('Noch nicht',()=>next(false),'ghost'),btn('Saß',()=>next(true)));
        e.target.replaceWith(E('p','',String(r.plain||r.excerpt||'').slice(0,500)),row)}))};
    show();
  }
  function examSetup(){
    const {d,box}=dialog('Klassenarbeit planen');const date=E('input');date.type='date';date.min=day();box.append(date);
    const checks=cats.map(c=>{const l=E('label','x-check'),i=E('input');i.type='checkbox';i.value=c;l.append(i,' '+c);box.append(l);return i});
    box.append(btn('Plan erstellen',()=>{const sel=checks.filter(c=>c.checked).map(c=>c.value);if(!date.value||date.value<day()||!sel.length)return toast('Wähle ein Datum und mindestens ein Thema.');
      set('exam-'+fach,{date:date.value,ids:rules.filter(r=>sel.includes(r.category)).map(r=>r.id),done:[]});d.close();draw()}));
  }
  const B={
    recent:el=>{const r=get('recent-'+fach,[]).map(byId).filter(Boolean);r.length?r.forEach(x=>el.append(link(x))):el.append(E('p','x-sub','Hier erscheinen deine zuletzt geöffneten Regeln.'))},
    today:el=>{el.append(E('p','x-sub',get('done','')===day()?'Heute schon erledigt.':'5 kurze Karten.'),btn('Starten',review))},
    exam:el=>{const x=get('exam-'+fach,null);if(!x||x.date<day()){el.append(btn('Arbeit planen',examSetup));return}
      const days=Math.round((new Date(x.date)-new Date(day()))/864e5), open=x.ids.filter(i=>!x.done.includes(i));
      el.append(E('p','x-sub',(days?'Noch '+days+(days>1?' Tage':' Tag'):'Heute ist die Arbeit')+' · '+(x.ids.length-open.length)+'/'+x.ids.length+' geschafft'));
      open.slice(0,Math.ceil(open.length/Math.max(1,days))).map(byId).filter(Boolean).forEach(r=>{const row=E('div','x-row');row.append(link(r),btn('✓',()=>{x.done.push(r.id);set('exam-'+fach,x);draw()}));el.append(row)});
      el.append(btn('Neu planen',examSetup,'ghost'))},
    topics:el=>{el.classList.add('x-topics');cats.forEach(c=>el.append(btn(c,()=>{all=true;draw();const r=rules.find(r=>r.category===c);$('.rule-card[data-id="'+r.id+'"]')?.scrollIntoView({behavior:'smooth',block:'center'})},'ghost')))}
  };
  function draw(){
    let order=get('order',Object.keys(B)).filter(k=>B[k]);const off=get('off',[]);home.replaceChildren();
    const save=()=>{set('order',order);set('off',off);draw()};
    order.forEach((k,n)=>{if(off.includes(k)&&!edit)return;const card=E('div','x-card x-'+k+(off.includes(k)?' off':'')),head=E('div','x-head');head.append(E('h2','',NAMES[k]));
      if(edit)head.append(btn('↑',()=>{if(n){[order[n-1],order[n]]=[order[n],order[n-1]];save()}},'ghost'),btn('↓',()=>{if(n<order.length-1){[order[n+1],order[n]]=[order[n],order[n+1]];save()}},'ghost'),btn(off.includes(k)?'Zeigen':'Ausblenden',()=>{off.includes(k)?off.splice(off.indexOf(k),1):off.push(k);save()},'ghost'));
      const body=E('div','x-col');card.append(head,body);B[k](body);home.append(card)});
    const foot=E('div','x-row x-foot');foot.append(btn(edit?'Fertig':'Anpassen',()=>{edit=!edit;draw()},'ghost'),btn(all?'Alle Regeln ausblenden':'Alle Regeln anzeigen',()=>{all=!all;set('all',all);draw()},'ghost'));home.append(foot);sync();
  }
  // Bei Suche oder Filter immer die Liste zeigen
  const sync=()=>{const i=$('#searchbar input'), searching=!!(i&&i.value.trim()), filtered=list.querySelectorAll('.rule-card').length<rules.length;
    home.hidden=searching||filtered;list.classList.toggle('x-hide',!all&&!searching&&!filtered)};
  new MutationObserver(sync).observe(list,{childList:true});document.addEventListener('input',()=>setTimeout(sync,200));
  draw();
}

/* ---------- Tour beim ersten Anmelden, Feedback alle 4 Wochen ---------- */
setTimeout(()=>{if($('dialog[open], .overlay.open')||!user())return;
  if($('.x-home')&&(!get('tour',0)||/[?&]tour=1/.test(location.search)))return tour();
  const last=get('fb',0);if(!last)set('fb',Date.now());else if($('.x-home')&&Date.now()-last>28*864e5){set('fb',Date.now());report('feedback')}},2500);

/* ---------- Dashboard: Meldungen ---------- */
if(/dashboard/.test(location.pathname))setTimeout(async()=>{if(!user()||!user().admin)return;
  try{const j=await RH.api('/api/admin/feedback'), sec=E('section','x-card x-admin');sec.append(E('h2','','Feedback und Fehlermeldungen ('+j.items.length+')'));
    j.items.forEach(f=>{const row=E('div','x-row');row.append(E('p','',new Date(f.created_at).toLocaleDateString('de-DE')+' · '+(f.username||'gelöscht')+' · '+(f.kind==='error'?'Fehler in '+f.rule:['ohne Wertung','Nicht gut','Geht so','Super'][f.rating])+': '+f.text),btn('Erledigt',async()=>{await RH.api('/api/admin/feedback/delete',{body:{id:f.id}});row.remove()},'ghost'));sec.append(row)});
    $('main').prepend(sec)}catch(e){}},1500);
})();
