// Web app statica: ultima copia di pagine e prezzi disponibile offline.
const BASE = new URL(self.registration.scope);
const PREFISSO = `puntocarburante:${BASE.pathname}:`;
const CACHE = `${PREFISSO}68`;
const PREZZI = new URL("./data/prezzi.json", BASE).pathname;

const GUSCIO = [
  "./",
  "./informazioni.html",
  "./menu.js?v=68",
  "./styles.css?v=68",
  "./app.js?v=68",
  "./data/comuni.json",
  "./data/prezzi.json",
  "./manifest.webmanifest",
  "./icons/logo-puntocarburante.png",
  "./icons/emoji/abacus.svg",
  "./icons/emoji/books.svg",
  "./icons/emoji/automobile.svg",
  "./icons/emoji/envelope.svg",
  "./icons/emoji/fuel-pump.svg",
  "./icons/emoji/locked.svg",
  "./icons/emoji/oil-drum.svg",
  "./icons/emoji/pushpin.svg",
  "./icons/emoji/speech-balloon.svg",
  "./icons/emoji/trophy.svg",
  "./icons/emoji/world-map.svg",
  "./icons/puntocarburante-favicon.png",
  "./icons/puntocarburante-192.png",
  "./icons/puntocarburante-512.png",
].map((percorso) => new URL(percorso, BASE).href);

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(GUSCIO)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    const chiavi = await caches.keys();
    // Cancella anche le vecchie copie dell'epoca in cui il sito si chiamava PienoFVG.
    await Promise.all(chiavi.filter((chiave) =>
      chiave !== CACHE && (chiave.startsWith(PREFISSO) ||
        chiave.startsWith(`pienofvg:${BASE.pathname}:`) ||
        (BASE.pathname === "/" && chiave.startsWith("pienofvg-v")))
    ).map((chiave) => caches.delete(chiave)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (evento) => {
  const richiesta = evento.request;
  const url = new URL(richiesta.url);
  if (richiesta.method !== "GET" || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname)) return;
  const retePrima = richiesta.mode === "navigate" || url.pathname === PREZZI;
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const chiave = richiesta.mode === "navigate" ? new URL(url.pathname, BASE) : richiesta;
    if (!retePrima) {
      const copia = await cache.match(chiave);
      if (copia) return copia;
    }
    try {
      const risposta = await fetch(richiesta);
      if (risposta.ok) await cache.put(chiave, risposta.clone()).catch(() => {});
      return risposta;
    } catch {
      return (await cache.match(chiave)) ?? Response.error();
    }
  })());
});
