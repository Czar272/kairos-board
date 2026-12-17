// Entrada del service worker (→ /sw.js). Script clásico: solo importa estrategia.ts, que Rolldown integra.
import { crearManejadores } from "./estrategia";

declare const self: ServiceWorkerGlobalScope;
declare const __BUILD_ID__: string;

const manejadores = crearManejadores({
  caches,
  fetch: (entrada, init) => fetch(entrada, init),
  cacheName: "kairos-static-" + __BUILD_ID__,
  origen: self.location.origin,
});

self.addEventListener("install", (e) => {
  e.waitUntil(manejadores.instalar().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(manejadores.activar().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const respuesta = manejadores.responder(e.request);
  if (respuesta !== null) e.respondWith(respuesta);
});
