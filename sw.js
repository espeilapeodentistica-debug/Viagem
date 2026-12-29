// Abre o app sem internet e guarda as partes do mapa já vistas.
const APP = 'app-v37', MAPA = 'mapa-v1', GUARDADOS = 'mapas-guardados-v1', LIMITE = 900;   // GUARDADOS: mapas.js
const ARQUIVOS = ['./', 'style.css', 'vendor/quicksand.woff2', 'vendor/quicksand-ext.woff2', 'vendor/playfair.woff2', 'vendor/roboto-mono.woff2', 'icones.js', 'perto.js', 'cobertos.js', 'app.js', 'familia.js', 'guia.js', 'loja.js', 'codigo.js', 'cofre.js', 'reservas.js', 'vendor/zxing.js', 'vendor/zxing_reader.wasm', 'data.js', 'estilo.js', 'mapa3d.js', 'detalhes.js', 'vendor/three.js', 'japao.webp', 'manifest.webmanifest', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'icons/icon-180.png', 'icons/icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(ARQUIVOS))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![APP, MAPA, GUARDADOS].includes(k)).map(k => caches.delete(k)))).then(() => clients.claim())));
// Em linha própria, para dois pedidos abertos ao mesmo tempo não brigarem pela lista acima.
ARQUIVOS.push('mala.js');
ARQUIVOS.push('mapas.js');
ARQUIVOS.push('juntos.js');
ARQUIVOS.push('carimbos.js', 'diario.js');
ARQUIVOS.push('nomes.js');
ARQUIVOS.push('saque.js', 'banheiros.js');
ARQUIVOS.push('avisos.js', 'onde.js');
ARQUIVOS.push('hoje.js');
ARQUIVOS.push('facil.js', 'instalar.js');
ARQUIVOS.push('roteiro.js', 'dia.js');
ARQUIVOS.push('compras.js');
// Usa a internet; sem ela, ou se demorar mais de 3 segundos (sinal fraco), abre o que está guardado.
// Depois da primeira demora, os outros arquivos não esperam de novo: senão a barra de abas aparece e não responde ao toque.
let fraco = 0;
async function redePrimeiro(req, nome) {
  const c = await caches.open(nome), g = await c.match(req, { ignoreSearch: true }); let veio = false;
  const rede = fetch(req).then(r => { veio = true; if (r.ok) c.put(req, r.clone()); return r; });
  if (!g) return rede;
  const espera = Date.now() < fraco ? 0 : 3000;
  return Promise.race([rede.catch(() => g), new Promise(ok => setTimeout(() => { if (espera && !veio) fraco = Date.now() + 10000; ok(g); }, espera))]);
}
async function cachePrimeiro(req) {
  const c = await caches.open(MAPA), g = await c.match(req); if (g) return g;
  const r = await fetch(req);
  if (r.ok) { await c.put(req, r.clone()); const ks = await c.keys(); if (ks.length > LIMITE) await Promise.all(ks.slice(0, 100).map(k => c.delete(k))); }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.hash === '#guardar') return;   // #guardar: mapas.js guarda por conta própria
  if (u.origin === location.origin) e.respondWith(redePrimeiro(e.request, APP));
  else if (u.host === 'tiles.openfreemap.org') e.respondWith(/\.pbf$|\/sprites\//.test(u.pathname) ? cachePrimeiro(e.request) : redePrimeiro(e.request, MAPA));
});

// ---------- avisos da viagem em família: servidor/avisos.js ----------
// O celular exige que todo aviso recebido apareça. O do mesmo grupo toma o lugar do anterior; o iPhone não faz isso sozinho.
self.addEventListener('push', e => e.waitUntil((async () => {
  let d = {}; try { d = e.data.json(); } catch { }
  const grupo = d.grupo || 'ohana';
  for (const n of await registration.getNotifications({ tag: grupo })) n.close();
  await registration.showNotification(d.titulo || 'OHANA', { body: d.corpo || 'Abra o app para ver o que mudou.', tag: grupo, renotify: true, icon: 'icons/icon-192.png', lang: 'pt-BR', data: { abre: d.abre || '' } });
  for (const c of await clients.matchAll({ type: 'window' })) c.postMessage({ atualizar: true });
})()));
self.addEventListener('notificationclick', e => {
  const abre = e.notification.data?.abre || ''; e.notification.close();
  e.waitUntil((async () => {
    const c = (await clients.matchAll({ type: 'window' }))[0];
    if (!c) return clients.openWindow(`./${abre}`);
    c.postMessage({ abrir: abre }); await c.focus().catch(() => clients.openWindow(`./${abre}`));
  })());
});
