// Funciona offline após o primeiro acesso. As fichas ficam no IndexedDB, nunca aqui.
// Ao publicar uma nova versão do app, aumente o número em VERSAO.
const VERSAO = 'vetconsulta-v1';
const ARQUIVOS = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'lib/nunito.woff2', 'lib/docx.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('vetconsulta-') && k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const guardado = () => caches.open(VERSAO).then(c => c.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? c.match('index.html') : undefined)));
  if (req.mode === 'navigate') {
    // Tenta a versão nova por 3 segundos; com sinal ruim ou sem internet, abre a guardada.
    const rede = fetch(req).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put('index.html', copia)); }
      return r;
    });
    rede.catch(() => {});
    e.respondWith(Promise.race([rede, new Promise((_, n) => setTimeout(n, 3000))])
      .then(r => r.ok ? r : guardado().then(g => g || r))
      .catch(() => guardado().then(r => r || rede)));
    return;
  }
  e.respondWith(guardado().then(r => r || fetch(req)));
});
