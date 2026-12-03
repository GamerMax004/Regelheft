/* rh3.js – Gesten und Bewegung (alle Seiten) + Adventskalender-Popup. Rein ergänzend, nichts hängt davon ab. */
(function(){
  'use strict';
  var reduce = function(){ return matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var buzz = function(ms){ try{ (window.mvBuzz || navigator.vibrate && navigator.vibrate.bind(navigator))(ms); }catch(e){} };
  var top = document.querySelector('.top'), tick = false;
  if(top){ addEventListener('scroll', function(){ if(tick) return; tick = true; requestAnimationFrame(function(){ top.classList.toggle('rh-scrolled', scrollY > 4); tick = false; }); }, {passive:true}); }

  /* Dialoge lassen sich auf dem Handy nach unten wegwischen (mit Federung) */
  function sheetDrag(card, close){
    var y0 = 0, dy = 0, t0 = 0, on = false;
    card.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' || innerWidth >= 600 || e.target.closest('input,textarea,select,button,a')) return;
      if(card.scrollTop > 0) return; y0 = e.clientY; t0 = e.timeStamp; dy = 0; on = true;
    });
    card.addEventListener('pointermove', function(e){
      if(!on) return; dy = e.clientY - y0; if(dy < 0) dy = dy / 4;
      if(dy > 8){ card.classList.add('rh-sheet-drag'); try{ card.setPointerCapture(e.pointerId); }catch(_){} card.style.transform = 'translateY(' + dy + 'px)'; }
    });
    var end = function(e){
      if(!on) return; on = false; card.classList.remove('rh-sheet-drag');
      var v = dy / Math.max(1, e.timeStamp - t0);
      if(dy > 110 || v > .6){ card.style.transition = 'transform .28s cubic-bezier(.4,0,1,1)'; card.style.transform = 'translateY(110%)'; buzz(6); setTimeout(function(){ card.style.cssText = ''; close(); }, 240); }
      else { card.style.transition = 'transform .5s cubic-bezier(.34,1.5,.5,1)'; card.style.transform = ''; setTimeout(function(){ card.style.transition = ''; }, 520); }
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
  }
  function bindSheets(){
    document.querySelectorAll('.dlg:not([data-rh]), .news-card:not([data-rh])').forEach(function(c){
      c.setAttribute('data-rh', '1');
      sheetDrag(c, function(){
        var back = c.closest('.dlg-back, .news-overlay');
        var x = c.querySelector('[data-close], .dlg-close, .news-close, .close, button[aria-label*="chließen" i]');
        if(x) x.click(); else if(back) back.click();
      });
    });
  }
  new MutationObserver(function(m){ for(var i = 0; i < m.length; i++) if(m[i].addedNodes.length){ bindSheets(); break; } }).observe(document.body, {childList:true, subtree:true});
  bindSheets();

  /* Tippen federt */
  document.addEventListener('pointerdown', function(e){
    var t = e.target.closest && e.target.closest('.rule-card, .k-card, .tile, .chip, .icon-btn, .layout-btn');
    if(!t || reduce()) return;
    t.classList.add('rh-press', 'rh-down');
    var up = function(){ t.classList.remove('rh-down'); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
    addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }, {passive:true});

  /* federnder Anschlag (kann beim Wischen zwischen Regeln aufgerufen werden) */
  window.rhEdge = function(el, dir){ if(!el || reduce()) return; var c = dir < 0 ? 'rh-edge-l' : 'rh-edge-r'; el.classList.remove('rh-edge-l','rh-edge-r'); void el.offsetWidth; el.classList.add(c); buzz(8); setTimeout(function(){ el.classList.remove(c); }, 420); };
  if(window.visualViewport){ var vv = visualViewport, set = function(){ document.documentElement.style.setProperty('--rh-vh', vv.height + 'px'); }; vv.addEventListener('resize', set); set(); }
})();

/* ---------- Adventskalender: einmaliges Popup + Hinweisleiste (1.–24. Dezember) ---------- */
(function(){
  'use strict';
  if(typeof RH === 'undefined' || !RH.onConfig) return;
  var page = (location.pathname.split('/').pop() || 'index.html');
  if(/^(advent|anmeldung|impressum|datenschutz|agb|widerruf)\.html$/.test(page)) return;
  var day = new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Berlin'}).split('-').map(Number);   // [Jahr, Monat, Tag]
  var test = /[?&]advent=1/.test(location.search);
  var year = 2026, open = test || (day[0] === year && day[1] === 12 && day[2] >= 1 && day[2] <= 24);
  if(!open) return;
  var today = test ? 1 : day[2], KEY = 'rh-advent-popup-' + day.join('-'), DKEY = 'rh-advent-bar-' + day.join('-');
  var seen = function(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } };
  var mark = function(k){ try{ localStorage.setItem(k, '1'); }catch(e){} };

  function popup(){
    if(seen(KEY) && !test) return; mark(KEY);
    var back = document.createElement('div'); back.className = 'adv-pop-back';
    back.innerHTML = '<div class="adv-pop" role="dialog" aria-modal="true" aria-labelledby="advT">'
      + '<div class="adv-pop-snow" aria-hidden="true"></div>'
      + '<div class="adv-pop-door" aria-hidden="true"><span>' + today + '</span></div>'
      + '<h2 id="advT">Der Adventskalender ist da!</h2>'
      + '<p>Jeden Tag ein neues Türchen mit einer Aufgabe. Wer sie löst, kann Token oder Tage mit Plus und Pro gewinnen. Heute ist Türchen ' + today + ' offen.</p>'
      + '<a class="adv-pop-go" href="advent.html">Türchen ' + today + ' öffnen</a>'
      + '<button type="button" class="adv-pop-later">Später</button></div>';
    document.body.appendChild(back);
    var close = function(){ back.classList.remove('in'); setTimeout(function(){ back.remove(); }, 350); };
    back.addEventListener('click', function(e){ if(e.target === back || e.target.closest('.adv-pop-later')) close(); });
    document.addEventListener('keydown', function esc(e){ if(e.key === 'Escape'){ close(); document.removeEventListener('keydown', esc); } });
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ back.classList.add('in'); }); });
    var go = back.querySelector('.adv-pop-go'); if(go) go.focus({preventScroll:true});
  }
  function topBtn(){
    if(document.querySelector('.adv-top')) return;
    var host = document.querySelector('.top-actions'); if(!host) return setTimeout(topBtn, 400);
    var a = document.createElement('a'); a.className = 'adv-top'; a.href = 'advent.html'; a.setAttribute('aria-label', 'Adventskalender, heute Türchen ' + today); a.title = 'Adventskalender';
    a.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2.5 0-4.5-1-4.5-2.7S9 3 10.5 3.6 12 6 12 8zm0 0c2.5 0 4.5-1 4.5-2.7S15 3 13.5 3.6 12 6 12 8z"/></svg><span class="adv-top-n">' + today + '</span>';
    host.insertBefore(a, host.firstChild);
  }
  function bar(){
    if(seen(DKEY) || document.querySelector('.adv-bar')) return;
    var host = document.querySelector('.top'); if(!host) return setTimeout(bar, 400);
    var b = document.createElement('div'); b.className = 'adv-bar';
    b.innerHTML = '<a href="advent.html"><span class="adv-bar-n">' + today + '</span><span><b>Adventskalender:</b> Türchen ' + today + ' wartet auf dich</span></a><button type="button" aria-label="Hinweis schließen">×</button>';
    b.querySelector('button').onclick = function(){ mark(DKEY); b.classList.add('out'); setTimeout(function(){ b.remove(); }, 300); };
    host.insertAdjacentElement('afterend', b);
  }
  RH.onConfig(function(cfg){
    if(!cfg || cfg.advent === false) return;
    topBtn();   // die frühere Hinweisleiste unter der Kopfzeile wurde entfernt
    var wait = function(){   // erst nach der News-Meldung, damit sich nichts überlagert
      if(document.querySelector('.news-overlay.open')) return setTimeout(wait, 600);
      if(seen(KEY) && !test) return;   // pro Tag einmal
      var show = function(){ setTimeout(popup, 400); };
      try{ RH.api('/api/advent/state').then(function(st){ var done = (st && st.claims || []).some(function(c){ return c.day === today; }); if(done) mark(KEY); else show(); }).catch(show); }
      catch(e){ show(); }
    };
    wait();
  });
})();
