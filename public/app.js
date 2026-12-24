// Small extras only. Every page works without this file.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function net() { var o = $('offline'); if (o) o.hidden = navigator.onLine !== false; }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();

  var p = $('print');
  if (p) { p.hidden = false; p.onclick = function () { window.print(); }; }

  // Stop double sending on slow connections.
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.method !== 'post' || (e.submitter && /\/cv\//.test(e.submitter.formAction)) || /\/cv\//.test(f.action)) return;
    if (f.dataset.sent) { e.preventDefault(); return; }
    f.dataset.sent = '1';
    setTimeout(function () { delete f.dataset.sent; }, 8000);
  });

  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(function () {});
  var b = $('save-all'), s = $('save-status');
  if (!b) return;
  b.hidden = false; s.textContent = '';
  b.onclick = function () {
    b.disabled = true; s.textContent = 'Starting…';
    var done = 0, bad = 0, cache;
    caches.open('pages').then(function (c) { cache = c; return fetch('/offline.json'); }).then(function (r) { return r.json(); }).then(function (urls) {
      function next() {
        var u = urls.shift();
        if (!u) return;
        return fetch(u).then(function (r) { if (!r.ok) throw 0; return cache.put(u, r); }).catch(function () { bad++; }).then(function () {
          done++; s.textContent = 'Saved ' + (done - bad) + ' of ' + (done + urls.length) + ' pages…';
          return next();
        });
      }
      return Promise.all([next(), next(), next()]);
    }).then(function () {
      b.disabled = false;
      s.textContent = bad ? bad + ' pages could not be saved. Press the button to try again.' : 'Done. ' + done + ' pages are saved on this phone.';
    }).catch(function () { b.disabled = false; s.textContent = 'Could not save. Check your internet and try again.'; });
  };
})();
