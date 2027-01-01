/* Wählt Hell/Dunkel, BEVOR die Seite gezeichnet wird (verhindert Aufblitzen).
   Gespeichert wird nur die vom Nutzer gewählte Einstellung (localStorage "regelheft-theme"). */
(function(){
  var t = null;
  try{ t = localStorage.getItem('regelheft-theme'); }catch(e){}
  if(t !== 'dark' && t !== 'light') t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  /* Heft-Look (Karopapier): standardmäßig AUS (iOS-Look), einschaltbar über den Knopf in der Kopfzeile (localStorage "regelheft-heft") */
  var h = 'off'; try{ if(localStorage.getItem('regelheft-heft') === 'on') h = 'on'; }catch(e){}
  document.documentElement.setAttribute('data-heft', h);
  var m = document.querySelector('meta[name="theme-color"]');
  if(m) m.setAttribute('content', t === 'dark' ? '#0F1218' : '#ffffff');
})();

try{document.documentElement.dataset.fs=localStorage.getItem('rh-fs')||'m'}catch(e){}
