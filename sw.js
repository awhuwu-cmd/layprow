// PROJECT BLACKLINE — service worker do PWA (shell offline; tudo local, nada de terceiros).
// Estratégia: cache-first para os arquivos do jogo; navegação cai no index.html em cache.
const CACHE = 'blackline-m5-v0.5.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'vendor/babylon.js',
  'src/main.js',
  'src/core/audio.js', 'src/core/config.js', 'src/core/fullscreen.js', 'src/core/input.js', 'src/core/perf.js', 'src/core/state.js',
  'src/core/time.js', 'src/core/ui.js',
  'src/data/fs.js', 'src/data/m3.js', 'src/data/m5.js', 'src/data/messages.js', 'src/data/network.js', 'src/data/roadnet.js',
  'src/ui/apps.js', 'src/ui/computer.js', 'src/ui/hands.js', 'src/ui/hud.js', 'src/ui/menu.js',
  'src/ui/minimap.js', 'src/ui/settings.js', 'src/ui/terminal.js', 'src/ui/touch.js',
  'src/world/apartment.js', 'src/world/crowd.js', 'src/world/feds.js', 'src/world/interiors.js', 'src/world/materials.js',
  'src/world/player.js', 'src/world/police.js', 'src/world/rivals.js', 'src/world/street.js', 'src/world/vehicle.js',
  'src/world/worldmap.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
