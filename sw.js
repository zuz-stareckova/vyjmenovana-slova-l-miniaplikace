const CACHE_NAME = "mlyn-po-l-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./game.js",
  "./manifest.json",
  "./mlyn_mapa.jpg",
  "./mlyn_zrcadla.jpg",
  "./mlyn_pytle.jpg",
  "./mlyn_puda.jpg",
  "./mlyn_stul.jpg",
  "./mlyn_vaha.jpg",
  "./truhla_y.jpg",
  "./ikona_vodnik.png",
  "./ikona_zrcadla.png",
  "./ikona_truhlicky.png",
  "./ikona_pytle.png",
  "./ikona_lupa.png",
  "./ikona_vaha.png",
  "./poklad_zamek.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // Dotazy na Google Tabulku (ověřování kódu) vždy pouštíme přes internet
  if (event.request.url.includes("script.google.com")) return;

  event.respondWith(
    caches
      .match(event.request)
      .then((cached) => cached || fetch(event.request)),
  );
});
