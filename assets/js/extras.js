/* Startseite (anpassbar), Heute wiederholen, Klassenarbeit, Tour, Hilfe, Feedback, Fehler melden, Teilen */
(function(){
const $=s=>document.querySelector(s);
const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('rh-'+k))??d}catch(e){return d}}, set=(k,v)=>{try{localStorage.setItem('rh-'+k,JSON.stringify(v))}catch(e){}};
const user=()=>RH.user&&RH.user(), day=(d=new Date())=>d.toLocaleDateString('sv-SE'), toast=t=>RH.toast&&RH.toast(t);
const fach=(window.FACH&&FACH.id)||(()=>{try{return localStorage.getItem('regelheft-fach')||'mathe'}catch(e){return 'mathe'}})();
const btn=(label,fn,c)=>{const b=E('button',c==='x-rel'?c:'x-btn'+(c?' '+c:''),label);b.type='button';b.onclick=fn;return b};
function dialog(title){const d=E('dialog','x-dlg');d.append(E('h2','',title));const box=E('div','x-col');d.append(box,btn('Schließen',()=>d.close(),'ghost'));d.onclose=()=>d.remove();document.body.append(d);d.showModal();return{d,box}}

// runder Icon-Knopf mit Text daneben, wie oben in der Leiste
const ICONS={play:'M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 010 6M18 6a8 8 0 010 12',stop:'M7 7h10v10H7z',speed:'M4 18a9 9 0 1116 0M12 14l4-4',
  flag:'M5 21V4h11l-2 4 2 4H5',pdf:'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6',book:'M4 5h6a2 2 0 012 2v13a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v13a2 2 0 012-2h6z',
  image:'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',search:'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',home:'M4 11l8-7 8 7v9H4z',
  cal:'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',tour:'M12 21a9 9 0 100-18 9 9 0 000 18zM15.5 8.5l-2 5-5 2 2-5z',chat:'M4 5h16v11H9l-5 4z'};
const ball=n=>{const x=E('span','icon-btn x-ball');x.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+ICONS[n]+'"/></svg>';return x};
const face=(b,n,t)=>b.replaceChildren(ball(n),E('span','',t));
const mi=(n,t,fn)=>{const b=E('button','x-mi');b.type='button';face(b,n,t);b.onclick=fn;return b};

function report(kind,rule){
  if(!user())return toast('Bitte melde dich an, um etwas zu melden.');
  const {d,box}=dialog(kind==='error'?'Fehler melden':'Wie gefällt dir das Regelheft?');let rating=0;
  if(kind!=='error'){const r=E('div','x-row');['Nicht gut','Geht so','Super'].forEach((l,i)=>{const b=btn(l,()=>{rating=i+1;[...r.children].forEach(c=>c.classList.toggle('on',c===b))},'ghost');r.append(b)});box.append(r)}
  const t=E('textarea');t.maxLength=1000;t.rows=4;t.placeholder=kind==='error'?'Was stimmt nicht?':'Was sollen wir verbessern? (optional)';
  box.append(t,btn('Absenden',async()=>{if(kind==='error'?!t.value.trim():!rating&&!t.value.trim())return toast('Bitte fülle etwas aus.');
    try{await RH.api('/api/feedback',{body:{kind,rule:rule||'',rating,text:t.value}});d.close();toast('Danke, ist angekommen.')}catch(e){toast(e.message||'Das hat nicht geklappt.')}}));
}
function tour(){
  if($('.x-spot'))return;
  const steps=[
    [null,'Willkommen im Regelheft! Diese kurze Führung zeigt dir alles. Du kannst sie jederzeit überspringen.'],
    ['.brand','Hier wechselst du das Fach: Mathe, Physik, Chemie oder Biologie.'],
    ['#searchbar .searchwrap','Hier suchst du nach Regeln, Formeln und Stichwörtern.'],
    ['#layoutBtn','Hier änderst du, wie die Regeln dargestellt werden.'],
    ['#filterBtn','Mit dem Filter zeigst du nur bestimmte Themen.'],
    ['.shell-gear','Hier stellst du Hell/Dunkel und den Heft-Look ein.'],
    ['.shell-more','Im Menü findest du KI-Hilfe, Kurse, Glossar, dein Konto und die Hilfe.'],
    ['.rule-card','Tippe auf eine Regel, um sie zu öffnen. Wir schauen uns gleich eine an.'],
    ['#overlayTitle','So sieht eine geöffnete Regel aus. Unterstrichene Begriffe führen zu weiteren Regeln.','rule'],
    ['#x-more','Hinter diesem Knopf findest du Vorlesen, PDF, Fehler melden und mehr.','rule'],
    ['#x-menu','Das ist das Menü der Regel.','menu'],
    [null,'Widgets: Wähle im Menü „Startseite bearbeiten“ und tippe auf „+ Widget“. Es gibt Weiterlernen, Heute wiederholen, Klassenarbeit, Themen, einzelne Regeln und mehr.'],
    [null,'Im Bearbeiten-Modus ziehst du Widgets an ihren Platz. Zieh an der Ecke unten rechts, um die Größe zu ändern, − entfernt sie.'],
    [null,'Dort kannst du auch alles andere verschieben: die Suchleiste an jede Stelle, die obere Leiste nach unten und die Knöpfe zwischen den beiden Leisten.'],
    [null,'Fertig! Die Führung findest du jederzeit unter Menü → Hilfe.']
  ].filter(x=>!x[0]||x[2]||x[0]==='#searchbar .searchwrap'||$(x[0])?.getClientRects().length);
  let i=0,opened=false,timer;
  const block=E('div','x-block'), spot=E('div','x-spot'), card=E('div','x-tourcard');card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
  document.body.append(block,spot,card);
  const closeRule=()=>{if(opened){opened=false;closeDetail()}};
  const end=()=>{clearTimeout(timer);removeEventListener('resize',place);[block,spot,card].forEach(n=>n.remove());closeRule();const u=user();if(u){set('tour-'+u.username,1);RH.api('/api/tour',{body:{}}).catch(()=>{})}};
  function place(){
    const t=steps[i][0]&&$(steps[i][0]), h=card.offsetHeight, vh=innerHeight;
    card.style.visibility='visible';
    if(!t||!t.getClientRects().length){spot.style.cssText='left:50%;top:50%;width:0;height:0;border:0';card.style.top=Math.max(12,(vh-h)/2)+'px';return}
    let r=t.getBoundingClientRect();
    const top=Math.max(6,r.top-6), below=r.top+r.height/2<vh/2;
    // zu große Ziele werden gekürzt, damit die Karte sie nie verdeckt
    const height=Math.max(36,Math.min(r.bottom+6,vh-6,below?vh-h-28:vh)-top);
    spot.style.cssText='left:'+Math.max(4,r.left-6)+'px;top:'+top+'px;width:'+Math.min(r.width+12,innerWidth-8)+'px;height:'+height+'px';
    const under=top+height+12, over=top-h-12;
    card.style.top=(under+h<=vh-8?under:Math.max(8,over))+'px';
  }
  function show(){
    if(i>=steps.length)return end();
    const [sel,txt,mode]=steps[i];card.style.visibility='hidden';
    let wait=60;
    if(mode){if(!opened){const r=$('.rule-card')&&rules[0];if(r){openDetail(r.id);opened=true;wait=600}}}
    else if(opened){closeRule();wait=600}
    card.style.background=getComputedStyle(document.body).backgroundColor;
    card.replaceChildren(E('p','',txt),E('p','x-sub',(i+1)+' / '+steps.length));
    const row=E('div','x-row');if(i)row.append(btn('Zurück',()=>{i--;show()},'ghost'));row.append(btn('Überspringen',end,'ghost'),btn(i===steps.length-1?'Fertig':'Weiter',()=>{i++;show()}));card.append(row);
    clearTimeout(timer);timer=setTimeout(()=>{const m=$('#x-menu');if(m&&m.hidden===(mode==='menu'))$('#x-more').click();
      setTimeout(()=>{if(!card.isConnected)return;const t=sel&&$(sel);if(t&&mode!=='menu')t.scrollIntoView({block:'center'});requestAnimationFrame(place)},30)},wait);
  }
  addEventListener('resize',place);show();
}
RH.help=()=>{const {d,box}=dialog('Hilfe');d.classList.add('x-help-dlg');
  [['Wie finde ich eine Regel?','Nutze die Suche oder lege dir Widgets für Themen auf die Startseite.'],['Wie ändere ich die Startseite?','Halte lange auf eine freie Stelle oder wähle im Menü „Startseite bearbeiten“.'],['Wie bereite ich eine Arbeit vor?','Lege bei „Klassenarbeit“ Datum und Themen fest.']].forEach(([q,a])=>{const x=E('details','x-faq'),h=E('summary','',q);x.append(h,E('p','',a));box.append(x)});
  box.append(E('h3','','Noch Fragen?'),btn('Tour ansehen',()=>{d.close();$('.x-home')?tour():location.href='index.html?tour=1'},'ghost'),btn('Problem oder Feedback senden',()=>{d.close();report('feedback')},'ghost'))};

/* ---------- Regel vorlesen ---------- */
function spell(t){
  [['z\\.\\s?B\\.','zum Beispiel'],['d\\.\\s?h\\.','das heißt'],['u\\.\\s?a\\.','unter anderem'],['z\\.\\s?T\\.','zum Teil'],['i\\.\\s?d\\.\\s?R\\.','in der Regel'],['bzw\\.','beziehungsweise'],['usw\\.','und so weiter'],['etc\\.','et cetera'],['ca\\.','circa'],['vgl\\.','vergleiche'],['ggf\\.','gegebenenfalls'],['evtl\\.','eventuell'],['sog\\.','sogenannte'],['inkl\\.','inklusive'],['Nr\\.','Nummer'],['bspw\\.','beispielsweise'],['ggT','größter gemeinsamer Teiler'],['kgV','kleinstes gemeinsames Vielfaches']]
    .forEach(([a,w])=>t=t.replace(new RegExp('(?<![\\p{L}])'+a+'(?![\\p{L}])','gu'),w));
  // Endungen an den Artikel anpassen („der größte …“, „den größten …“)
  t=t.replace(/\b([Dd]er|[Dd]as) (größter gemeinsamer Teiler|kleinstes gemeinsames Vielfaches)/g,(x,art,w)=>art+(w[0]==='g'?' größte gemeinsame Teiler':' kleinste gemeinsame Vielfache'))
    .replace(/\b([Dd]en|[Dd]em|[Dd]es|[Zz]um|[Bb]eim|[Vv]om) (größter gemeinsamer Teiler|kleinstes gemeinsames Vielfaches)/g,(x,art,w)=>{const des=art.toLowerCase()==='des';return art+(w[0]==='g'?' größten gemeinsamen Teiler'+(des?'s':''):' kleinsten gemeinsamen Vielfachen')});
  const unit={'km/h':'Kilometer pro Stunde','m/s':'Meter pro Sekunde',mm:'Millimeter',cm:'Zentimeter',dm:'Dezimeter',km:'Kilometer',m:'Meter',mg:'Milligramm',kg:'Kilogramm',g:'Gramm',t:'Tonnen',ml:'Milliliter',l:'Liter',min:'Minuten',h:'Stunden',s:'Sekunden'};
  return t.replace(/(\d)\s*(km\/h|m\/s|mm|cm|dm|km|mg|kg|ml|min|m|g|t|l|h|s)([²³])?(?![\p{L}])/gu,(x,d,u,p)=>d+' '+(p?(p==='²'?'Quadrat':'Kubik')+unit[u].toLowerCase():unit[u]));
}
function spokenFraction(a,b,de){
  a=String(a||'').trim();b=String(b||'').trim();
  if(!de)return a+'/'+b;
  const names={2:'Halbe',3:'Drittel',4:'Viertel',5:'Fünftel',6:'Sechstel',7:'Siebtel',8:'Achtel',9:'Neuntel',10:'Zehntel',11:'Elftel',12:'Zwölftel',100:'Hundertstel',1000:'Tausendstel'};
  if(!/^\d+$/.test(a)||!names[b])return a+' durch '+b;
  return a==='1'?(b==='2'?'ein Halb':'ein '+names[b]):a+' '+names[b];
}
function speak(b){
  const sp=window.speechSynthesis; if(!sp)return toast('Vorlesen wird hier nicht unterstützt.');
  const stop=()=>{sp.cancel();face(b,'play','Vorlesen');delete b.dataset.on};
  if(b.dataset.on)return stop();
  const c=$('#overlayText').cloneNode(true);c.querySelectorAll('annotation,.katex-html,svg').forEach(n=>n.remove());
  const de=(document.documentElement.lang||'de')==='de';
  [...c.querySelectorAll('.frac')].reverse().forEach(f=>f.replaceWith(' '+spokenFraction(f.querySelector('.num')?.textContent,f.querySelector('.den')?.textContent,de)+' '));
  c.querySelectorAll('p,li,h2,h3,h4,tr,br,div').forEach(n=>n.append('. '));
  const all=($('#overlayTitle').textContent+'. '+c.textContent).replace(/(\d+)\s*\/\s*(\d+)/g,(m,a,b)=>spokenFraction(a,b,de));
  const parts=(de?spell(all):all).match(/[^.!?]+[.!?]*/g).map(s=>s.trim()).filter(s=>/[\p{L}\d]/u.test(s));
  sp.cancel();b.dataset.on=1;face(b,'stop','Stopp');
  parts.forEach((t,i)=>{const u=new SpeechSynthesisUtterance(t);u.lang=document.documentElement.lang||'de';u.rate=get('rate',1);if(i===parts.length-1)u.onend=stop;sp.speak(u)});
  const w=setInterval(()=>{if(!b.isConnected||!b.closest('.overlay.open')){clearInterval(w);stop()}else if(!b.dataset.on)clearInterval(w)},500);
}

/* ---------- Antworten aus dem Postfach ---------- */
let rtries=0;const rwait=setInterval(async()=>{if(++rtries>240)return clearInterval(rwait);if(!user()||$('.x-spot, dialog[open], .overlay.open, .news-overlay.open'))return;clearInterval(rwait);
  try{const {items}=await RH.api('/api/feedback/replies');if(!items.length)return;const {box}=dialog('Antwort vom Team');
    items.forEach(f=>{if(f.text)box.append(E('p','x-sub','Deine Nachricht: '+f.text));box.append(E('p','',f.reply))});
    await RH.api('/api/feedback/seen',{body:{ids:items.map(f=>f.id)}})}catch(e){}},700);

/* ---------- Startseite: leer, Widgets frei platzierbar ---------- */
const main=$('#main'), list=$('#list'), rules=window.RULES||[];
if(list&&main&&rules.length&&typeof openDetail==='function'){
  const byId=id=>rules.find(r=>r.id===id), cats=[...new Set(rules.map(r=>r.category))];
  const home=E('section','x-home'), grid=E('div','x-grid'), bar=E('div','x-bar');
  home.append(bar,grid);list.before(home);
  let edit=false;
  const cols=()=>innerWidth<700?2:6, ROW=90, key=()=>'w-'+cols()+'-'+fach;
  const load=()=>get(key(),[]), save=a=>set(key(),a);
  const hit=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  const pack=(all,first)=>{const done=[];[...all].sort((a,b)=>a.y-b.y||(b===first)-(a===first)||a.x-b.x).forEach(w=>{w.y=Math.max(0,...done.filter(d=>d.x<w.x+w.w&&w.x<d.x+d.w).map(d=>d.y+d.h));done.push(w)});return all};
  const orig=openDetail;
  window.openDetail=function(id,o){orig(id,o);if(!byId(id))return;set('recent-'+fach,[id,...get('recent-'+fach,[]).filter(x=>x!==id)].slice(0,6));draw();
    const body=$('.overlay.open .overlay-body');if(body){body.querySelectorAll('.x-tools').forEach(n=>n.remove());const row=E('div','x-row x-tools');
      const speed=()=>String(get('rate',1)).replace('.',',')+'×';
      const field=E('div','x-speed');field.hidden=true;
      const tempo=mi('speed','Vorlesetempo '+speed(),()=>{field.hidden=!field.hidden});tempo.dataset.keep=1;
      [.75,1,1.25,1.5].forEach(v=>{const c=E('button',get('rate',1)===v?'on':'',String(v).replace('.',',')+'×');c.type='button';c.dataset.keep=1;
        c.onclick=()=>{set('rate',v);[...field.children].forEach(o=>o.classList.toggle('on',o===c));face(tempo,'speed','Vorlesetempo '+speed());field.hidden=true;const r=row.querySelector('[data-on]');if(r){r.click();r.click()}};field.append(c)});
      const read=mi('play','Vorlesen',()=>speak(read));read.dataset.keep=1;
      row.append(read,tempo,field,mi('flag','Fehler melden',()=>report('error',id)),mi('pdf','Als PDF speichern',()=>savePdf(id)),mi('book','Ganzes Thema als PDF',()=>topicPdf(byId(id).category)),mi('image','Als Bild teilen',()=>$('#shareBtn').click()));
      ruleMenu(row);wiki(id);
      const same=rules.filter(r=>r.category===byId(id).category), at=same.findIndex(r=>r.id===id), near=[...same.slice(at+1),...same.slice(0,at)].slice(0,4);
      if(near.length){const box=E('div','x-tools x-related');box.append(E('h3','','Verwandte Regeln'));
        near.forEach(r=>box.append(btn(r.title,()=>{openDetail(r.id);$('#overlayTitle').scrollIntoView({block:'nearest'})},'x-rel')));body.querySelector('.x-related')?.remove();body.append(box)}}};
  function wiki(id){
    const root=$('#overlayText');if((document.documentElement.lang||'de')!=='de'||root.querySelector('.x-wiki'))return;
    const terms=[];rules.forEach(r=>{if(r.id===id)return;const t=r.title.replace(/\s*\(.*?\)/g,'').trim(), two=t.match(/^(\p{L}{6,}) und (\p{L}{6,})$/u);
      [t,...(two?two.slice(1):[])].forEach(w=>{if(w.length>4)terms.push([w,r.id])})});
    terms.sort((a,b)=>b[0].length-a[0].length);
    const used=new Set();
    terms.forEach(([w,target])=>{if(used.has(target)||used.size>=12)return;
      const re=new RegExp('(?<![\\p{L}])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:es|en|e|n|s)?(?![\\p{L}])','iu');
      const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      for(let n;(n=walk.nextNode());){if(n.parentElement.closest('a,button,h1,h2,h3,h4,svg,.katex,.frac'))continue;const m=re.exec(n.nodeValue);if(!m)continue;
        const hit=n.splitText(m.index);hit.splitText(m[0].length);const a=E('a','x-wiki',m[0]);a.href='#';
        a.onclick=e=>{e.preventDefault();openDetail(target);$('#overlayTitle').scrollIntoView({block:'nearest'})};hit.replaceWith(a);used.add(target);break}});
  }
  function ruleMenu(row){
    $('#x-menu')?.remove();$('#x-more')?.remove();
    const head=$('.overlay-head .head-actions'), more=E('button','icon-btn'), menu=E('div','x-menu');
    more.type='button';more.id='x-more';more.setAttribute('aria-label','Menü');more.setAttribute('aria-expanded','false');
    more.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    menu.id='x-menu';menu.hidden=true;menu.append(row);
    const show=on=>{menu.hidden=!on;more.setAttribute('aria-expanded',on);if(on)menu.style.background=getComputedStyle($('.overlay')).backgroundColor};
    more.onclick=()=>show(menu.hidden);
    menu.onclick=e=>{const b=e.target.closest('button');if(b&&!b.dataset.keep)show(false)};
    document.addEventListener('click',e=>{if(menu.isConnected&&!e.composedPath().includes(menu)&&!more.contains(e.target))show(false)});
    head.append(more,menu);
  }
  // eine Regel oder ein ganzes Thema drucken bzw. als PDF sichern, jeweils mit eigenen Notizen
  function printPdf(parts){
    $('#x-print')?.remove();const p=E('div');p.id='x-print';p.append(...parts);
    document.body.append(p);document.body.classList.add('x-printing');
    addEventListener('afterprint',()=>{document.body.classList.remove('x-printing');p.remove()},{once:true});print();
  }
  function noteBox(id){
    if(typeof flushNote==='function')flushNote();
    const t=typeof notes!=='undefined'&&notes[id];if(!t)return '';
    const box=E('div','x-note');box.append(E('h3','','Meine Notiz'),E('p','',t));return box;
  }
  function savePdf(id){
    const parts=[E('h1','',$('#overlayTitle').textContent),$('#overlayText').cloneNode(true)], d=$('#diagramSection');
    if(d&&d.offsetParent)parts.push(d.cloneNode(true));
    printPdf([...parts,noteBox(id)]);
  }
  function topicPdf(cat){
    printPdf([E('h1','',cat),...rules.filter(r=>r.category===cat).map(r=>{const x=E('section'),body=E('div');body.innerHTML=formatBody(r.body);x.append(E('h2','',r.title),body,noteBox(r.id));return x})]);
  }
  function review(){
    const lv=get('box',{}), seed=+day().replace(/-/g,''), h=r=>(seed*(+r.id.slice(1)+7))%997;
    const q=[...rules].sort((a,b)=>(lv[a.id]||0)-(lv[b.id]||0)||h(a)-h(b)).slice(0,5);let i=0;
    const {box}=dialog('Heute wiederholen');
    const next=ok=>{const id=q[i].id;const wr=get('wrong-'+fach,{});if(!ok)wr[id]=(wr[id]||0)+1;else if(wr[id]>1)wr[id]--;else delete wr[id];set('wrong-'+fach,wr);lv[id]=ok?Math.min(3,(lv[id]||0)+1):0;set('box',lv);i++;show()};
    const show=()=>{if(i>=q.length){const k=get('streak',{n:0}), y=day(new Date(Date.now()-864e5));if(k.last!==day())set('streak',{last:day(),n:k.last===y?k.n+1:1});set('done',day());draw();box.replaceChildren(E('p','','Fertig für heute!'));return}
      const r=q[i];box.replaceChildren(E('p','x-sub',(i+1)+' von '+q.length),E('h3','',r.title),btn('Aufdecken',e=>{const row=E('div','x-row');row.append(btn('Noch nicht',()=>next(false),'ghost'),btn('Saß',()=>next(true)));e.target.replaceWith(E('p','',String(r.plain||r.excerpt||'').slice(0,500)),row)}))};
    show();
  }
  function exams(){
    let l=get('exams-'+fach,null);
    if(!l){const old=get('exam-'+fach,null);l=old?[old]:[]}
    return l.filter(x=>x.date>=day()).sort((a,b)=>a.date.localeCompare(b.date));
  }
  const daysTo=x=>Math.round((new Date(x.date)-new Date(day()))/864e5);
  const inDays=x=>{const n=daysTo(x);return n?n+(n>1?' Tage':' Tag'):'Heute'};
  function examSetup(){
    const {d,box}=dialog('Klassenarbeit planen');const name=E('input'),date=E('input');name.placeholder='Name (z. B. 2. Mathearbeit)';name.maxLength=40;date.type='date';date.min=day();box.append(name,date);
    const checks=cats.map(c=>{const l=E('label','x-check'),i=E('input');i.type='checkbox';i.value=c;l.append(i,' '+c);box.append(l);return i});
    box.append(btn('Plan erstellen',()=>{const sel=checks.filter(c=>c.checked).map(c=>c.value);if(!date.value||date.value<day()||!sel.length)return toast('Wähle ein Datum und mindestens ein Thema.');
      set('exams-'+fach,[...exams(),{id:Date.now(),name:name.value.trim(),date:date.value,ids:rules.filter(r=>sel.includes(r.category)).map(r=>r.id),done:[]}]);d.close();draw()}));
  }
  const open=c=>{$('.rule-card[data-id="'+rules.find(r=>r.category===c).id+'"]')?.scrollIntoView({block:'center'})};
  const link=r=>btn(r.title,()=>openDetail(r.id),'x-item');
  const text=(el,big,sub)=>el.append(E('b','x-big',big),E('p','x-sub',sub));
  const page=(n,u,sub)=>({name:n,size:[1,1],go:()=>location.href=u,draw:el=>text(el,n,sub)});
  function randomRule(fresh){
    let r=byId(get('rnd-'+fach,''));
    if(!r||fresh){const others=rules.filter(x=>x!==r);r=others[Math.floor(Math.random()*others.length)]||rules[0];set('rnd-'+fach,r.id)}
    return r;
  }
  // jeden Tag eine feste Regel, für alle Geräte gleich
  const dayRule=()=>rules[[...day()+fach].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%rules.length];
  // Regeln, die beim Wiederholen nicht saßen
  const weak=()=>Object.entries(get('wrong-'+fach,{})).sort((a,b)=>b[1]-a[1]).map(([id])=>byId(id)).filter(Boolean);
  const W={
    recent:{name:'Weiterlernen',size:[2,3],draw:el=>{const r=get('recent-'+fach,[]).map(byId).filter(Boolean);r.length?r.forEach(x=>el.append(link(x))):text(el,'Los geht’s','Geöffnete Regeln erscheinen hier.')}},
    today:{name:'Heute wiederholen',size:[1,2],go:review,draw:el=>{get('done','')===day()?text(el,'✓','Für heute erledigt'):text(el,'5','Karten warten');
      const k=get('streak',{n:0}), alive=k.last===day()||k.last===day(new Date(Date.now()-864e5));
      el.append(E('p','x-sub',alive?'🔥 '+k.n+(k.n>1?' Tage':' Tag')+' in Folge':'Starte heute deine Lernserie'))}},
    exam:{name:'Klassenarbeit',size:[2,3],go:()=>exams().length||examSetup(),draw:el=>{const list=exams();if(!list.length)return text(el,'Planen','Datum und Themen wählen');
      list.forEach(x=>{const rest=x.ids.filter(i=>!x.done.includes(i)), n=daysTo(x), pr=E('progress');
        const keep=fn=>{const all=exams(), k=all.findIndex(y=>y.date===x.date&&y.id===x.id);fn(all,k);set('exams-'+fach,all);draw()};
        el.append(E('h3','',x.name||'Arbeit am '+new Date(x.date).toLocaleDateString('de-DE')));text(el,inDays(x),(x.ids.length-rest.length)+' von '+x.ids.length+' Regeln geschafft');pr.max=x.ids.length||1;pr.value=x.ids.length-rest.length;el.append(pr);
        rest.slice(0,Math.ceil(rest.length/Math.max(1,n))).map(byId).filter(Boolean).forEach(r=>{const row=E('div','x-line');row.append(link(r),btn('✓',()=>keep((all,k)=>all[k].done.push(r.id)),'x-done'));el.append(row)});
        el.append(btn('Arbeit löschen',()=>keep((all,k)=>all.splice(k,1)),'x-item x-again'))});
      el.append(btn('+ Weitere Arbeit',examSetup,'x-item x-again'))}},
    count:{name:'Countdown',size:[1,2],go:()=>exams().length||examSetup(),draw:el=>{const x=exams()[0];x?text(el,inDays(x),x.name||'bis zur Klassenarbeit'):text(el,'–','Keine Arbeit geplant')}},
    daily:{name:'Regel des Tages',size:[1,2],go:()=>openDetail(dayRule().id),draw:el=>{const r=dayRule();text(el,r.title,String(r.plain||r.excerpt||'').slice(0,200))}},
    weak:{name:'Fehlerkarten',size:[2,3],draw:el=>{const l=weak();if(!l.length)return text(el,'✓','Keine offenen Fehlerkarten');
      l.slice(0,8).forEach(r=>{const row=E('div','x-line');row.append(link(r),btn('✓',()=>{const w=get('wrong-'+fach,{});delete w[r.id];set('wrong-'+fach,w);draw()},'x-done'));el.append(row)})}},
    random:{name:'Zufallsregel',size:[1,2],go:()=>openDetail(randomRule().id),draw:el=>{const r=randomRule();
      text(el,r.title,String(r.plain||r.excerpt||'').slice(0,200));el.append(btn('Neue Regel',()=>{randomRule(true);draw()},'x-item x-again'))}},
    theme:{name:'Thema',size:[1,2],pick:()=>cats.map(c=>[c,c]),go:c=>open(c),draw:(el,c)=>text(el,c,rules.filter(r=>r.category===c).length+' Regeln')},
    rule:{name:'Regel',size:[1,2],pick:()=>rules.map(r=>[r.id,r.title]),go:id=>openDetail(id),draw:(el,id)=>{const r=byId(id);r&&text(el,r.title,String(r.plain||r.excerpt||'').slice(0,300))}},
    ki:page('KI-Hilfe','ki.html','Frag zu deiner Aufgabe'), kurse:page('Kurse','kurse.html','Üben und testen'), glossar:page('Glossar','glossar.html','Begriffe nachschlagen')
  };
  function add(type,arg){const a=load(),[w,h]=W[type].size,n={id:Date.now(),type,arg,x:0,y:0,w:Math.min(w,cols()),h};
    outer:for(let y=0;;y++)for(let x=0;x<=cols()-n.w;x++){n.x=x;n.y=y;if(!a.some(o=>hit(o,n)))break outer}
    a.push(n);save(a);draw()}
  function gallery(){const {d,box}=dialog('Widget hinzufügen');
    Object.entries(W).forEach(([t,w])=>box.append(btn(w.name,()=>{if(!w.pick){add(t);return d.close()}const s=E('select');s.append(new Option('Bitte wählen …',''));w.pick().forEach(([v,l])=>s.append(new Option(l,v)));s.onchange=()=>{add(t,s.value);d.close()};box.replaceChildren(s)},'ghost')))}
  let busy=false;
  const place=(card,w)=>Object.assign(card.style,{left:w.x*100/cols()+'%',top:w.y*ROW+'px',width:w.w*100/cols()+'%',height:w.h*ROW+'px'});
  const fit=a=>grid.style.height=(Math.max(0,...a.map(w=>w.y+w.h))+(edit?3:0))*ROW+'px';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function gesture(card,w){card.onpointerdown=e=>{if(!edit||busy||e.target.closest('.x-del'))return;e.preventDefault();card.setPointerCapture(e.pointerId);
    const size=!!e.target.closest('.x-grip'), col=grid.clientWidth/cols(), sx=e.clientX, sy=e.clientY+scrollY, W0=w.w*col, H0=w.h*ROW;
    const ghost=E('div','x-ghost');grid.prepend(ghost);busy=true;card.classList.add(size?'sizing':'drag');let next=load();
    const move=m=>{const dx=m.clientX-sx, dy=m.clientY+scrollY-sy;next=load();const me=next.find(o=>o.id===w.id);
      if(size){const pw=clamp(W0+dx,col*.7,(cols()-w.x)*col+24), ph=clamp(H0+dy,ROW*.7,ROW*6+24);card.style.width=pw+'px';card.style.height=ph+'px';
        me.w=clamp(Math.round(pw/col),1,cols()-me.x);me.h=clamp(Math.round(ph/ROW),1,6)}
      else{card.style.translate=dx+'px '+dy+'px';me.x=clamp(Math.round(me.x+dx/col),0,cols()-me.w);me.y=Math.max(0,Math.round(me.y+dy/ROW))}
      pack(next,me);place(ghost,me);next.forEach(o=>{const c=grid.querySelector('[data-wid="'+o.id+'"]');if(c&&o.id!==w.id)place(c,o)});fit(next);
      if(m.clientY>innerHeight-110)scrollBy(0,12);else if(m.clientY<110)scrollBy(0,-12)};
    const up=()=>{card.onpointermove=card.onpointerup=card.onpointercancel=null;busy=false;ghost.remove();card.classList.remove('drag','sizing');
      const me=next.find(o=>o.id===w.id);Object.assign(w,me);
      const r=card.getBoundingClientRect(), g=grid.getBoundingClientRect();card.style.transition='none';card.style.translate='';
      Object.assign(card.style,{left:r.left-g.left+'px',top:r.top-g.top+'px'});card.offsetWidth;card.style.transition='';place(card,me);save(next);next.forEach(o=>{const c=grid.querySelector('[data-wid="'+o.id+'"]');if(c)place(c,o)});fit(next)};
    card.onpointermove=move;card.onpointerup=card.onpointercancel=up}}
  function draw(){
    if(busy)return;const a=pack(load());save(a);grid.replaceChildren();home.classList.toggle('edit',edit);document.body.classList.toggle('x-editing',edit);
    bar.replaceChildren();if(edit)bar.append(btn('+ Widget',gallery),btn('Fertig',()=>{edit=false;draw()},'ghost'),btn('Leisten zurücksetzen',()=>RH.resetUI&&RH.resetUI(),'ghost'));
    a.filter(w=>W[w.type]).forEach(w=>{const def=W[w.type],card=E('div','x-card'),inner=E('div','x-inner x-'+w.type),body=E('div','x-col');
      card.dataset.wid=w.id;place(card,w);inner.append(E('h2','',def.name),body);def.draw(body,w.arg);card.append(inner);
      if(def.go){inner.classList.add('x-tap');inner.tabIndex=0;inner.setAttribute('role','button');
        const go=e=>{if(!edit&&!e.target.closest('button'))def.go(w.arg)};inner.onclick=go;inner.onkeydown=e=>{if(e.key==='Enter')go(e)}}
      if(edit){const del=btn('−',()=>{save(load().filter(o=>o.id!==w.id));draw()},'x-del'),grip=E('div','x-grip');del.setAttribute('aria-label','Entfernen');grip.title='Größe ziehen';card.append(del,grip)}
      gesture(card,w);grid.append(card)});
    fit(a);
  }
  const sync=()=>{const i=$('#searchbar input');home.hidden=!!(i&&i.value.trim())};
  RH.edit=()=>{edit=true;sync();draw();scrollTo(0,0)};
  let press,px,py;const stop=()=>clearTimeout(press);
  main.addEventListener('pointerdown',e=>{px=e.clientX;py=e.clientY;if(!edit&&!e.target.closest('button,a,input,.rule-card'))press=setTimeout(RH.edit,550)});
  main.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-px,e.clientY-py)>10)stop()});['pointerup','pointercancel'].forEach(t=>main.addEventListener(t,stop));
  grid.oncontextmenu=e=>e.preventDefault();
  new MutationObserver(sync).observe(list,{childList:true});document.addEventListener('input',()=>setTimeout(sync,200));addEventListener('resize',draw);
  draw();sync();if(/[?&]edit=1/.test(location.search))RH.edit();
}

/* ---------- Leisten und Knöpfe verschieben (im Bearbeiten-Modus) ---------- */
addEventListener('load',function(){
  const nav=$('header.top'), row=$('header.top .toprow'), sb=$('#searchbar'), dock=$('#searchbar .dock-tools');
  if(!nav||!row||!sb||!dock)return;
  const IDS={tiles:'#layoutBtn',filter:'#filterBtn',gear:'.shell-gear',menu:'.shell-more'}, bars={nav:row,dock};
  const home=sb.parentNode, mark=document.createComment('suche');home.insertBefore(mark,sb);
  const els={};Object.entries(IDS).forEach(([k,s])=>{const e=$(s);if(e){e.dataset.ui=k;els[k]=e}});
  const start={nav:[...row.querySelectorAll(':scope>[data-ui]')].map(e=>e.dataset.ui),dock:[...dock.querySelectorAll(':scope>[data-ui]')].map(e=>e.dataset.ui)};
  const key=()=>'ui-'+(innerWidth<700?'n':'w'), load=()=>get(key(),{}), editing=()=>document.body.classList.contains('x-editing');
  const clamp=(v,max)=>Math.max(6,Math.min(v,max-6));
  function apply(){
    const s=load(), b=s.btns||start;
    Object.keys(bars).forEach(n=>b[n].forEach(k=>els[k]&&bars[n].append(els[k])));
    document.documentElement.classList.toggle('x-nav-bottom',!!s.bottom);
    if(s.pos){if(sb.parentNode!==document.body)document.body.append(sb);sb.classList.add('x-float');
      sb.style.setProperty('left',clamp(s.pos[0]*innerWidth,innerWidth-sb.offsetWidth)+'px','important');sb.style.setProperty('top',clamp(s.pos[1]*innerHeight,innerHeight-sb.offsetHeight)+'px','important');}
    else{sb.classList.remove('x-float');sb.style.left=sb.style.top='';mark.parentNode.insertBefore(sb,mark.nextSibling)}
  }
  RH.resetUI=()=>{set(key(),{});apply()};
  document.addEventListener('click',e=>{if(editing()&&e.target.closest('header.top,#searchbar')){e.preventDefault();e.stopPropagation()}},true);
  document.addEventListener('pointerdown',e=>{
    if(!editing())return;
    const b=e.target.closest('[data-ui]'), el=b||(e.target.closest('#searchbar')?sb:e.target.closest('header.top')?nav:null);if(!el)return;
    e.preventDefault();e.stopPropagation();
    const r=el.getBoundingClientRect(), sx=e.clientX, sy=e.clientY;
    const move=m=>{el.style.translate=(m.clientX-sx)+'px '+(m.clientY-sy)+'px'};
    const up=u=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);el.style.translate='';
      if(u.type==='pointercancel'||Math.hypot(u.clientX-sx,u.clientY-sy)<8)return;
      const s=load();
      if(b){el.style.pointerEvents='none';const t=document.elementFromPoint(u.clientX,u.clientY);el.style.pointerEvents='';
        const to=t&&(t.closest('#searchbar')?'dock':t.closest('header.top')?'nav':null);if(!to)return toast('Lege den Knopf auf eine der beiden Leisten.');
        const btns=JSON.parse(JSON.stringify(s.btns||start));Object.values(btns).forEach(a=>{const i=a.indexOf(el.dataset.ui);if(i>=0)a.splice(i,1)});
        const i=btns[to].findIndex(k=>{const q=els[k].getBoundingClientRect();return u.clientX<q.x+q.width/2});btns[to].splice(i<0?btns[to].length:i,0,el.dataset.ui);s.btns=btns}
      else if(el===sb)s.pos=[(r.x+u.clientX-sx)/innerWidth,(r.y+u.clientY-sy)/innerHeight];
      else s.bottom=u.clientY>innerHeight/2;
      set(key(),s);apply()};
    addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);
  },true);
  addEventListener('resize',apply);apply();
});

/* ---------- Tour einmal pro Konto, Feedback alle 4 Wochen ---------- */
let tries=0;const wait=setInterval(()=>{const u=user();if(++tries>240)return clearInterval(wait);if(!u||(u.email&&!u.emailVerified)||$('.x-spot, dialog[open], .overlay.open, .news-overlay.open'))return;clearInterval(wait);
  if(!u.tourDone&&!get('tour-'+u.username,0))return tour();
  const last=get('fb',0);if(!last)set('fb',Date.now());else if($('.x-home')&&Date.now()-last>28*864e5){set('fb',Date.now());report('feedback')}},500);

})();
