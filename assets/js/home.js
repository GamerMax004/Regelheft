/* ============================================================
   home.js – Startseite: Begrüßung, Schnellzugriffe, Abschnittstitel
   Läuft nach index.js. Ändert nichts an der Logik (Suche, Filter, KI-Knopf), ergänzt nur die neue Oberfläche.
   ============================================================ */
(function(){
  const $ = id => document.getElementById(id);
  const eyebrow = $('homeEyebrow'), title = $('homeTitle'), glossarSq = $('glossarSq'), aiSq = $('aiSq'), aiSub = $('aiSqSub');

  // Fach und Anzahl Regeln: „Physik · 87 Regeln“; mit Konto zusätzlich „Hallo, Name“
  let userName = '';
  function renderEyebrow(){
    if(!eyebrow) return;
    const n = (window.RULES || []).length, fach = (typeof FACH !== 'undefined' && FACH.name) || 'Regelheft';
    eyebrow.innerHTML = '<span>' + fach + '</span><span class="dot" aria-hidden="true"></span><span>' + n + ' Regeln</span>'
      + (userName ? '<span class="dot" aria-hidden="true"></span><span>Hallo, ' + RH.esc(userName) + '</span>' : '');
  }
  renderEyebrow();

  // Titel passt sich der Tageszeit an
  if(title){
    const h = new Date().getHours();
    title.textContent = h < 11 ? 'Guten Morgen. Was lernst du heute?' : h < 18 ? 'Was möchtest du nachschlagen?' : 'Guten Abend. Was steht noch an?';
  }

  // Zweite Zeile im KI-Knopf: gesperrt ohne Konto
  function syncAi(){
    if(!aiSq || !aiSub) return;
    aiSub.textContent = aiSq.classList.contains('locked') ? 'Bitte anmelden, dann geht es los' : 'Foto oder Text – ich finde die passenden Regeln';
  }
  // Glossar-Knopf folgt dem Funktionsschalter
  function syncFeatures(){ if(glossarSq) glossarSq.style.display = RH.feat('glossary') ? '' : 'none'; syncAi(); }

  if(window.RH){
    RH.onAuth(user => { userName = user && user.username ? user.username : ''; renderEyebrow(); syncAi(); });
    RH.onConfig(syncFeatures);
    syncFeatures();
  }
  new MutationObserver(syncAi).observe(aiSq, {attributes:true, attributeFilter:['class']});

  // Trefferzahl neben „Alle Regeln“ (die ursprüngliche Zahl bleibt für Screenreader bestehen)
  const cnt = $('resultCount'), out = $('homeCount');
  if(cnt && out){
    const sync = () => { out.textContent = cnt.textContent ? cnt.textContent : ''; };
    new MutationObserver(sync).observe(cnt, {childList:true, characterData:true, subtree:true}); sync();
  }

  // Suchleiste: Schatten/Kante erst, wenn sie oben klebt
  const bar = $('searchbar');
  if(bar && 'IntersectionObserver' in window){
    const probe = document.createElement('div'); probe.style.cssText = 'height:1px;margin-bottom:-1px;pointer-events:none;';
    bar.parentNode.insertBefore(probe, bar);
    new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top < 0), {threshold:0}).observe(probe);
  }
})();
