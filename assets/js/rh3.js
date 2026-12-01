/* rh3.js – Gesten und Bewegung für alle Seiten (nach bewegung.js laden). Rein ergänzend, nichts hängt davon ab. */
(function(){
  'use strict';
  var reduce = function(){ return matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var buzz = function(ms){ try{ (window.mvBuzz || navigator.vibrate && navigator.vibrate.bind(navigator))(ms); }catch(e){} };

  /* 1. Kopfleiste bekommt beim Scrollen eine Kante (nur ein Klassenwechsel, billig) */
  var top = document.querySelector('.top'), tick = false;
  if(top){ addEventListener('scroll', function(){ if(tick) return; tick = true; requestAnimationFrame(function(){ top.classList.toggle('rh-scrolled', scrollY > 4); tick = false; }); }, {passive:true}); }

  /* 2. Sheets (Dialoge, News) lassen sich nach unten wegwischen – mit Federung statt hartem Schnitt */
  function sheetDrag(card, close){
    var y0 = 0, dy = 0, t0 = 0, on = false;
    card.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' || innerWidth >= 600 || e.target.closest('input,textarea,select,button,a')) return;
      if(card.scrollTop > 0) return;
      y0 = e.clientY; t0 = e.timeStamp; dy = 0; on = true;
    });
    card.addEventListener('pointermove', function(e){
      if(!on) return; dy = e.clientY - y0;
      if(dy < 0){ dy = dy / 4; }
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
  function bindSheets(root){
    (root || document).querySelectorAll('.dlg:not([data-rh]), .news-card:not([data-rh])').forEach(function(c){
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

  /* 3. Karten erscheinen gestaffelt, sobald sie sichtbar werden (nur die ersten ~24, ohne Dauerlast) */
  if('IntersectionObserver' in window && !reduce()){
    var io = new IntersectionObserver(function(es){ es.forEach(function(en){ if(en.isIntersecting){ en.target.classList.add('rh-in'); io.unobserve(en.target); } }); }, {rootMargin:'0px 0px -6% 0px'});
    var seen = new WeakSet();
    var scan = function(){
      var els = document.querySelectorAll('.rule-card, .k-card, .u-card, .set-card, .e-item, .tile'), n = 0;
      els.forEach(function(el){ if(seen.has(el)) return; seen.add(el); if(el.classList.contains('anim') || getComputedStyle(el).animationName !== 'none') return;
        el.style.setProperty('--i', Math.min(n++, 12)); el.classList.add('rh-reveal'); io.observe(el); });
    };
    var pend = 0; new MutationObserver(function(){ clearTimeout(pend); pend = setTimeout(scan, 60); }).observe(document.querySelector('main') || document.body, {childList:true, subtree:true});
    scan();
  }

  /* 4. Tippen federt (nur auf Karten und Knöpfen, ohne die vorhandene Rückmeldung zu doppeln) */
  document.addEventListener('pointerdown', function(e){
    var t = e.target.closest && e.target.closest('.rule-card, .k-card, .tile, .chip, .icon-btn, .layout-btn');
    if(!t || reduce()) return;
    t.classList.add('rh-press', 'rh-down');
    var up = function(){ t.classList.remove('rh-down'); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
    addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }, {passive:true});

  /* 5. Wischen zwischen Regeln: am Ende gibt es einen federnden Anschlag statt Stille */
  window.rhEdge = function(el, dir){ if(!el || reduce()) return; var c = dir < 0 ? 'rh-edge-l' : 'rh-edge-r'; el.classList.remove('rh-edge-l','rh-edge-r'); void el.offsetWidth; el.classList.add(c); buzz(8); setTimeout(function(){ el.classList.remove(c); }, 420); };

  /* 6. Tastatur-Anpassung: sichtbare Fläche folgt der Bildschirmtastatur (Handy) */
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
  var today = test ? 1 : day[2], KEY = 'rh-advent-popup-' + year, DKEY = 'rh-advent-bar-' + day.join('-');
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
    bar();
    var wait = function(){   // erst nach der News-Meldung, damit sich nichts überlagert
      if(document.querySelector('.news-overlay.open')) return setTimeout(wait, 600);
      setTimeout(popup, 500);
    };
    wait();
  });
})();

/* ---------- Hauptnavigation: unten auf dem Handy, links als Leiste auf großen Bildschirmen ---------- */
(function(){
  'use strict';
  var page = (location.pathname.split('/').pop() || 'index.html');
  if(page === 'anmeldung.html') return;
  var svg = function(d){ return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var items = [
    ['index.html', 'Regeln', svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>'), ['index.html']],
    ['kurse.html', 'Kurse', svg('<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11.5v4.5c0 1.2 2.2 2.5 5 2.5s5-1.3 5-2.5v-4.5"/>'), ['kurse.html']],
    ['glossar.html', 'Glossar', svg('<path d="M6 3h12v18l-6-4-6 4z"/>'), ['glossar.html']],
    ['ki.html', 'KI-Hilfe', svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'), ['ki.html']],
    ['konto.html', 'Konto', svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>'), ['konto.html', 'dashboard.html', 'pro.html', 'advent.html', 'einreichen.html']]
  ];
  var nav = document.createElement('nav'); nav.className = 'rh-nav'; nav.setAttribute('aria-label', 'Hauptnavigation');
  nav.innerHTML = items.map(function(it){
    var on = it[3].indexOf(page) > -1;
    return '<a href="' + it[0] + '"' + (on ? ' aria-current="page"' : '') + '>' + it[2] + '<span>' + it[1] + '</span></a>';
  }).join('');
  document.body.appendChild(nav);
  document.documentElement.classList.add('has-nav');
  nav.addEventListener('pointerdown', function(e){ var a = e.target.closest('a'); if(a){ try{ navigator.vibrate && navigator.vibrate(5); }catch(_){} } }, {passive:true});
  // Auf dem Handy: beim Runterscrollen ausblenden, beim Hochscrollen zurück
  var last = scrollY, tick = false;
  addEventListener('scroll', function(){
    if(tick) return; tick = true;
    requestAnimationFrame(function(){
      var y = scrollY, d = y - last;
      if(Math.abs(d) > 8){ nav.classList.toggle('rh-nav-hide', d > 0 && y > 120); last = y; }
      tick = false;
    });
  }, {passive:true});
})();
