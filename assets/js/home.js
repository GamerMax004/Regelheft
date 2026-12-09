/* home.js – Startseite: Glossar-Knopf folgt dem Funktionsschalter, Trefferzahl neben „Alle Regeln“, Kante der Suchleiste beim Kleben */
(function(){
  const $ = id => document.getElementById(id);
  const gl = $('glossarSq');
  if(window.RH){ const sync = () => { if(gl) gl.style.display = RH.feat('glossary') ? '' : 'none'; }; RH.onConfig(sync); sync(); }
  const cnt = $('resultCount'), out = $('homeCount');
  if(cnt && out){ const sync = () => { out.textContent = cnt.textContent || ''; }; new MutationObserver(sync).observe(cnt, {childList:true, characterData:true, subtree:true}); sync(); }
  const bar = $('searchbar');
  if(bar && 'IntersectionObserver' in window){
    const probe = document.createElement('div'); probe.style.cssText = 'height:1px;margin-bottom:-1px;pointer-events:none;';
    bar.parentNode.insertBefore(probe, bar);
    new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top < 0), {threshold:0}).observe(probe);
  }
})();
