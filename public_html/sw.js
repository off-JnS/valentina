/* ==========================================================================
   Service Worker: nur das Nötigste.

   Aufgabe ist allein, dass die App auch ohne Netz aufgeht und die zuletzt
   gesehene Karte anzeigt. Kartenstände werden NICHT zwischengespeichert —
   ein falscher Stand wäre schlimmer als gar keiner. Alles unter /api geht
   deshalb immer ins Netz.
   ========================================================================== */

const LAGER = 'stempelkarte-v1';

const GERUEST = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/tokens.css',
  'assets/css/app.css',
  'assets/js/app.js',
  'assets/js/api.js',
  'assets/js/card.js',
  'assets/js/qr.js',
  'assets/js/stamp.js',
  'assets/js/store.js',
  'assets/js/strings.js',
  'assets/js/wallet.js',
  'assets/vendor/qrcode.js',
  'assets/fonts/archivo-400-700.woff2',
  'assets/fonts/plexsans-var.woff2',
  'assets/fonts/plexmono-400.woff2',
  'assets/fonts/plexmono-500.woff2',
  'assets/img/icon-192.png',
  'assets/img/icon-512.png',
];

self.addEventListener('install', (ereignis) => {
  ereignis.waitUntil(
    caches
      .open(LAGER)
      // Einzeln, damit eine fehlende Datei nicht die ganze Installation kippt.
      .then((lager) => Promise.all(GERUEST.map((pfad) => lager.add(pfad).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ereignis) => {
  ereignis.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== LAGER).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ereignis) => {
  const anfrage = ereignis.request;
  if (anfrage.method !== 'GET') return;

  const adresse = new URL(anfrage.url);
  if (adresse.origin !== self.location.origin) return;

  // Kartenstände, Anmeldung, Zahlen: immer frisch.
  if (adresse.pathname.includes('/api/') || adresse.pathname.endsWith('.php')) return;

  // Seiten: erst das Netz, damit Änderungen ankommen; sonst der Vorrat.
  if (anfrage.mode === 'navigate') {
    ereignis.respondWith(
      fetch(anfrage)
        .then((antwort) => {
          const kopie = antwort.clone();
          caches.open(LAGER).then((lager) => lager.put('index.html', kopie));
          return antwort;
        })
        .catch(() => caches.match('index.html').then((treffer) => treffer || caches.match('./')))
    );
    return;
  }

  // Bausteine ändern sich selten: erst der Vorrat, dann das Netz.
  ereignis.respondWith(
    caches.match(anfrage).then(
      (treffer) =>
        treffer ||
        fetch(anfrage).then((antwort) => {
          if (antwort.ok && antwort.type === 'basic') {
            const kopie = antwort.clone();
            caches.open(LAGER).then((lager) => lager.put(anfrage, kopie));
          }
          return antwort;
        })
    )
  );
});
