/* rh6.js – Kopfzeile auf dem Handy: Heft-Look und Darstellung wandern in ein gemeinsames Menü.
   Die echten Knöpfe (#heftBtn, #themeBtn) bleiben bestehen und werden nur ferngesteuert. */
(function(){
  'use strict';
  var root = document.documentElement;
  function ready(fn){ document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn(); }
  function mode(){ var v = null; try{ v = localStorage.getItem('regelheft-theme'); }catch(e){} return v === 'dark' || v === 'light' ? v : 'auto'; }
  var ICON = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  function build(){
    var acts = document.querySelector('.top-actions'); if(!acts || acts.querySelector('.view-btn')) return;
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'view-btn'; btn.id = 'viewBtn';
    btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Darstellung'); btn.innerHTML = ICON;
    var menu = document.createElement('div'); menu.className = 'view-menu'; menu.id = 'viewMenu'; menu.setAttribute('role', 'menu');
    menu.innerHTML =
      '<div class="vm-label">Darstellung</div>' +
      '<div class="vm-seg" role="group" aria-label="Hell oder Dunkel">' +
        '<button type="button" data-m="auto">Auto</button><button type="button" data-m="light">Hell</button><button type="button" data-m="dark">Dunkel</button></div>' +
      '<button type="button" class="vm-row" data-heft role="menuitemswitch" aria-checked="false"><span>Heft-Look</span><i class="vm-sw" aria-hidden="true"></i></button>';
    var acct = acts.querySelector('.acct'); acts.insertBefore(btn, acct || null); acts.appendChild(menu);
    function paint(){
      var m = mode(); menu.querySelectorAll('.vm-seg button').forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.m === m ? 'true' : 'false'); });
      menu.querySelector('[data-heft]').setAttribute('aria-checked', root.getAttribute('data-heft') === 'on' ? 'true' : 'false');
    }
    function open(v){ menu.classList.toggle('open', v); btn.setAttribute('aria-expanded', v ? 'true' : 'false'); if(v) paint(); }
    btn.addEventListener('click', function(e){ e.stopPropagation(); open(!menu.classList.contains('open')); });
    document.addEventListener('click', function(e){ if(!menu.contains(e.target) && e.target !== btn) open(false); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && menu.classList.contains('open')){ open(false); btn.focus(); } });
    menu.querySelectorAll('.vm-seg button').forEach(function(b){
      b.addEventListener('click', function(){
        var tb = document.getElementById('themeBtn'); if(!tb) return;
        for(var i = 0; i < 3 && mode() !== b.dataset.m; i++) tb.click();   // der Knopf wechselt Auto → Hell → Dunkel
        paint();
      });
    });
    menu.querySelector('[data-heft]').addEventListener('click', function(){ var hb = document.getElementById('heftBtn'); if(hb) hb.click(); setTimeout(paint, 30); });
  }
  /* Weicher Wechsel bei Hell/Dunkel und Heft-Look: Klasse html.rh-fade für 0,45 s */
  var fadeT;
  function fade(){
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.classList.add('rh-fade'); clearTimeout(fadeT); fadeT = setTimeout(function(){ root.classList.remove('rh-fade'); }, 450);
  }
  document.addEventListener('click', function(e){
    var t = e.target.closest && e.target.closest('#themeBtn, #heftBtn, .vm-seg button, .vm-row[data-heft]');
    if(t) fade();
  }, true);
  ready(function(){ build(); setTimeout(build, 600); });

  /* ======================================================================
     Gesten
     1) Wischen links/rechts wechselt den Reiter (Kurse, Dashboard, Anmelden) – Leiste gleitet mit, Inhalt federt.
     2) Filterpanel: auf dem Handy nach unten wegwischen.
     3) Pfeiltasten in Reiter-Leisten.
     4) Dialoge werden mit kurzer Animation geschlossen.
     ====================================================================== */
  var reduce = function(){ return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var buzz = function(ms){ try{ if(window.mvBuzz) mvBuzz(ms); else if(navigator.vibrate) navigator.vibrate(ms); }catch(e){} };
  var BARS = '.k-tabs, .u-tabs, .auth-tabs';
  function visible(el){ return !!(el && el.offsetWidth && el.getBoundingClientRect().bottom > 0); }
  function tabsOf(bar){ return [].slice.call(bar.querySelectorAll(':scope > button')).filter(function(b){ return !b.disabled && b.offsetWidth; }); }
  function selIndex(tabs){ for(var i = 0; i < tabs.length; i++){ var b = tabs[i]; if(b.classList.contains('on') || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true') return i; } return 0; }
  function hScrollable(el, stop){
    for(var n = el; n && n !== stop && n !== document.body; n = n.parentElement){
      var cs = getComputedStyle(n);
      if((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
    }
    return false;
  }
  function bump(bar, dir){
    if(reduce()) return;
    var sibs = [].slice.call(bar.parentElement ? bar.parentElement.children : []).filter(function(n){ return n !== bar && n.nodeType === 1 && getComputedStyle(n).position !== 'fixed'; });
    var cls = dir > 0 ? 'mv-bump-r' : 'mv-bump-l';
    setTimeout(function(){
      var now = [].slice.call(bar.parentElement ? bar.parentElement.children : []).filter(function(n){ return n !== bar && n.nodeType === 1 && getComputedStyle(n).position !== 'fixed'; });
      (now.length ? now : sibs).forEach(function(n){ n.classList.remove('mv-bump-l', 'mv-bump-r'); void n.offsetWidth; n.classList.add(cls); setTimeout(function(){ n.classList.remove(cls); }, 420); });
    }, 40);
  }
  var sw = null;
  document.addEventListener('pointerdown', function(e){
    sw = null;
    if(e.pointerType === 'mouse') return;                    // Maus: Reiter-Leiste ziehen genügt
    if(document.querySelector('.dlg-back:not(.is-leaving), .news-overlay.open, .overlay.open, .lb, .gl-back, .adv-pop-back.in')) return;
    var bar = [].slice.call(document.querySelectorAll(BARS)).filter(visible)[0]; if(!bar) return;
    var t = e.target;
    if(t.closest('input, textarea, select, canvas, audio, video, [contenteditable], [role="slider"], .mv-bar, .u-tabs, .auth-tabs, .k-qnav, .p-card, .k-l-body, .pc-player, .fach-menu, .acct-menu, .view-menu, .filter-panel')) return;
    if(hScrollable(t, document.body)) return;
    sw = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, bar: bar };
  }, true);
  document.addEventListener('pointerup', function(e){
    if(!sw || e.pointerId !== sw.id) return;
    var g = sw; sw = null;
    var dx = e.clientX - g.x, dy = e.clientY - g.y, dt = e.timeStamp - g.t;
    if(Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6 || dt > 800) return;
    var tabs = tabsOf(g.bar); if(tabs.length < 2) return;
    var i = selIndex(tabs), n = i + (dx < 0 ? 1 : -1), dir = dx < 0 ? -1 : 1;
    if(n < 0 || n >= tabs.length){ bump(g.bar, dir); buzz(4); return; }   // am Rand: nur ein kleines Federn
    buzz(8); tabs[n].click(); bump(g.bar, dir);
  }, true);
  document.addEventListener('pointercancel', function(){ sw = null; }, true);
  /* Pfeiltasten in Reiter-Leisten */
  document.addEventListener('keydown', function(e){
    if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var b = e.target.closest && e.target.closest('.mv-bar > button, .u-tabs > button'); if(!b) return;
    var tabs = tabsOf(b.parentElement), i = tabs.indexOf(b), n = i + (e.key === 'ArrowRight' ? 1 : -1);
    if(n < 0 || n >= tabs.length) return;
    e.preventDefault(); tabs[n].click(); tabs[n].focus();
  });

  /* Filterpanel (Handy): am Kopf nach unten ziehen schließt */
  function bindFilter(){
    var p = document.getElementById('filterPanel'); if(!p || p.dataset.rhDrag) return; p.dataset.rhDrag = '1';
    var y0 = 0, dy = 0, t0 = 0, on = false, id = 0;
    p.addEventListener('pointerdown', function(e){
      if(innerWidth > 700 || e.pointerType === 'mouse') return;
      var head = p.querySelector('.fp-head'), r = p.getBoundingClientRect();
      var inHead = e.clientY - r.top < (head ? head.getBoundingClientRect().bottom - r.top + 6 : 56);
      if(!inHead && p.scrollTop > 0) return;
      if(!inHead && e.target.closest('button, input, a')) return;
      y0 = e.clientY; t0 = e.timeStamp; dy = 0; on = true; id = e.pointerId;
    });
    p.addEventListener('pointermove', function(e){
      if(!on || e.pointerId !== id) return;
      dy = e.clientY - y0;
      if(dy > 8){ p.classList.add('fp-dragging'); try{ p.setPointerCapture(id); }catch(_){} p.style.transform = 'translateY(' + dy + 'px)'; }
      else if(dy < 0 && p.classList.contains('fp-dragging')) p.style.transform = 'translateY(' + (dy / 5) + 'px)';
    });
    function end(e){
      if(!on || e.pointerId !== id) return; on = false;
      var wasDrag = p.classList.contains('fp-dragging'); p.classList.remove('fp-dragging');
      var v = dy / Math.max(1, e.timeStamp - t0);
      if(!wasDrag){ p.style.transform = ''; return; }
      var swallow = function(c){ c.preventDefault(); c.stopPropagation(); };
      if(dy > 100 || v > .6){
        buzz(6); p.style.transform = ''; var done = document.getElementById('fpDone'); if(done) done.click(); else document.getElementById('filterBackdrop') && document.getElementById('filterBackdrop').click();
        p.addEventListener('click', swallow, true); setTimeout(function(){ p.removeEventListener('click', swallow, true); }, 250);   // erst schließen, dann den Nachklick blockieren
      } else {
        p.addEventListener('click', swallow, true); setTimeout(function(){ p.removeEventListener('click', swallow, true); }, 250);   // zurückfedern
        p.style.transition = 'transform .5s cubic-bezier(.34,1.5,.5,1)'; p.style.transform = '';
        setTimeout(function(){ p.style.transition = ''; }, 520);
      }
    }
    p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
  }
  ready(function(){ bindFilter(); setTimeout(bindFilter, 800); });

  /* Dialoge: kurz ausblenden, bevor sie entfernt werden */
  var origRemove = Element.prototype.remove;
  Element.prototype.remove = function(){
    if(this.classList && this.classList.contains('dlg-back') && !this.classList.contains('is-leaving') && this.isConnected && !reduce()){
      var el = this; el.classList.add('is-leaving');
      setTimeout(function(){ origRemove.call(el); }, 240);
      return;
    }
    return origRemove.call(this);
  };

  /* Nach-oben-Knopf: nur auf der Startseite mit langer Liste, erst nach langem Scrollen */
  ready(function(){
    if(!document.getElementById('list')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'to-top'; b.setAttribute('aria-label', 'Nach oben');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
    document.body.appendChild(b);
    var tick = false;
    addEventListener('scroll', function(){ if(tick) return; tick = true; requestAnimationFrame(function(){ tick = false; b.classList.toggle('show', scrollY > 900); }); }, { passive: true });
    b.addEventListener('click', function(){ buzz(6); window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); });
  });
})();
