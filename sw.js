/*
 * sw.js: service worker de Mis Libros.
 * Guarda una copia de todos los archivos de la app en el teléfono para que abra sin internet.
 *
 * VERSION es la versión de la app (se muestra en Ajustes). CAMBIARLA EN CADA ENTREGA:
 * así el teléfono nota que hay algo nuevo, descarga los archivos otra vez y borra la copia vieja.
 */

const VERSION = '0.3.0';
const CACHE = 'mis-libros-' + VERSION;

const ARCHIVOS = [
  './',
  'index.html',
  'estilos.css',
  'textos.js',
  'datos.js',
  'ia.js',
  'resumen.js',
  'app.js',
  'manifest.webmanifest',
  'iconos/icono-180.png',
  'iconos/icono-192.png',
  'iconos/icono-512.png'
];

// Al instalar: descarga todos los archivos (sin usar copias viejas del navegador) y los guarda.
self.addEventListener('install', evento => {
  evento.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ARCHIVOS.map(archivo => new Request(archivo, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// Al activarse: borra las copias de versiones anteriores y toma el control de la app abierta.
self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(nombres => Promise.all(
        nombres.filter(n => n.startsWith('mis-libros-') && n !== CACHE).map(n => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

// Cada vez que la app pide un archivo propio: lo da desde la copia guardada; si no está, lo pide a internet.
// Las llamadas a otros sitios (por ejemplo la IA, desde la ronda 2) pasan directo a internet.
self.addEventListener('fetch', evento => {
  const peticion = evento.request;
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== location.origin) return;
  const buscar = peticion.mode === 'navigate' ? 'index.html' : peticion;
  evento.respondWith(
    caches.match(buscar, { ignoreSearch: true }).then(guardada => guardada || fetch(peticion))
  );
});
