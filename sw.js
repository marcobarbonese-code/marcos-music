/* Service worker: l'app si apre anche senza rete.
   - Pagina e file dell'app: prima la rete (cosi' con connessione c'e' sempre l'ultima versione),
     la copia salvata serve solo se la rete non risponde.
   - Librerie e font esterni: copia salvata prima, rete solo se mancano.
   - Dropbox, LRCLIB e traduzioni non passano mai dalla cache. */
var CACHE = 'marcos-music-v1';
var SHELL = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon.svg'];
var LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/sql-wasm.js',
  'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/sql-wasm.wasm'
];

self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(c) {
      return c.addAll(SHELL).then(function() {
        return Promise.all(LIBS.map(function(u) { return c.add(u).catch(function() {}); }));
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
    }).then(function() { return self.clients.claim(); })
  );
});

function fetchTimeout(req, ms) {
  return new Promise(function(resolve, reject) {
    var t = setTimeout(function() { reject(new Error('timeout')); }, ms);
    fetch(req).then(function(r) { clearTimeout(t); resolve(r); }, function(err) { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var same = url.origin === self.location.origin;
  var lib = url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!same && !lib) return;

  if (same) {
    e.respondWith(
      fetchTimeout(req, 6000).then(function(res) {
        if (res.ok && !url.search) {
          var copy = res.clone();
          caches.open(CACHE).then(function(c) { c.put(req, copy); });
        }
        return res;
      }).catch(function() {
        return caches.match(req, { ignoreSearch: true }).then(function(r) {
          return r || caches.match('index.html');
        });
      })
    );
  } else {
    e.respondWith(
      caches.match(req).then(function(r) {
        return r || fetch(req).then(function(res) {
          if (res.ok || res.type === 'opaque') {
            var copy = res.clone();
            caches.open(CACHE).then(function(c) { c.put(req, copy); });
          }
          return res;
        });
      })
    );
  }
});
