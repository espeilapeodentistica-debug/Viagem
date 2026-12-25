'use strict';
// Banheiros sempre visíveis no mapa, sem tocar em filtro: um mini ícone em cada um, e o prédio onde ele fica pintado de azul.
// Carrega depois do app.js, porque usa o mapa já criado. Quem lê os dados do OpenStreetMap é LEITORES.banheiro, em perto.js.
const WC = { zoom: 13, lado: .02, volta: 900, validade: 12096e5, blocos: 60, junto: 20, folga: 150 };   // lado: tamanho do bloco de busca, em graus (uns 2 km)
let blocosWc = ler('viagem-banheiros', {}), wcs = [], chaveWc = '', buscandoWc = false, falhasWc = 0, pausaWc = 0, balaoWc = null;

// ---------- busca: por blocos, guardados no celular por duas semanas ----------
const blocoWc = (lat, lon) => `${Math.floor(lat / WC.lado)},${Math.floor(lon / WC.lado)}`;
function blocosEmVolta({ lat, lon }) {
  const y = WC.volta / 111320, x = y / Math.cos(lat * Math.PI / 180);
  return [...new Set([[-y, -x], [-y, x], [y, -x], [y, x]].map(([a, b]) => blocoWc(lat + a, lon + b)))];
}
const centroWc = () => { const c = mapa.getCenter(); return { lat: c.lat, lon: c.lng }; };
async function buscarBanheiros() {
  if (!mapa || mapa.getZoom() < WC.zoom) return;
  mostrarBanheiros();
  const faltam = blocosEmVolta(centroWc()).filter(k => !(Date.now() - blocosWc[k]?.em < WC.validade));
  if (!faltam.length || buscandoWc || !navigator.onLine || Date.now() < pausaWc) return;
  buscandoWc = true;
  try {
    const caixas = faltam.map(k => { const [a, b] = k.split(',').map(Number); return [a, b, a + 1, b + 1].map(v => (v * WC.lado).toFixed(2)); });
    const r = await overpass(`(${caixas.map(c => `nwr[amenity=toilets][access!~"^(private|no)$"](${c});`).join('')});out center tags;`);
    for (const k of faltam) blocosWc[k] = { em: Date.now(), itens: [] };
    for (const e of r) {
      const l = LEITORES.banheiro(e.t), k = blocoWc(e.lat, e.lon); if (!l || !faltam.includes(k)) continue;
      blocosWc[k].itens.push({ lat: e.lat, lon: e.lon, nome: l.nome, ...(l.jp ? { jp: l.jp } : {}), dica: l.dicas.filter(Boolean).join(' '), ...(l.reserva ? { reserva: 1 } : {}) });
    }
    blocosWc = Object.fromEntries(Object.entries(blocosWc).sort((a, b) => b[1].em - a[1].em).slice(0, WC.blocos)); gravar('viagem-banheiros', blocosWc); falhasWc = 0;
  } catch { const e = Math.min(6e5, 2e4 * 2 ** falhasWc++); pausaWc = Date.now() + e; setTimeout(buscarBanheiros, e + 100); }   // tenta de novo sozinho, cada vez mais espaçado
  buscandoWc = false; buscarBanheiros();                    // ela pode ter movido o mapa durante a busca
}

// ---------- desenho ----------
// O ícone é o mesmo do filtro de banheiros, dentro de um círculo branco com a borda azul.
function desenhoWc() {
  const n = 3, c = Object.assign(document.createElement('canvas'), { width: 28 * n, height: 28 * n }), x = c.getContext('2d'), [a, b] = ICONES.banheiro;
  const cor = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  x.scale(n, n); x.beginPath(); x.arc(14, 14, 12.5, 0, 7); x.fillStyle = cor('--papel'); x.fill(); x.lineWidth = 2.5; x.strokeStyle = cor('--azul'); x.stroke();
  x.translate(5, 5); x.scale(18 / 32, 18 / 32); x.lineWidth = 2.8; x.lineCap = x.lineJoin = 'round';
  for (const [d, v] of [[a, '--tinta'], [b, '--destaque']]) { x.strokeStyle = cor(v); x.stroke(new Path2D(circulos(d))); }
  return x.getImageData(0, 0, c.width, c.height);
}
const geoWc = fs => ({ type: 'FeatureCollection', features: fs });
function camadasWc() {
  if (mapa.getSource('banheiros')) return;
  if (!mapa.hasImage('banheiro')) mapa.addImage('banheiro', desenhoWc(), { pixelRatio: 3 });
  mapa.addSource('banheiros', { type: 'geojson', data: geoWc([]) }); mapa.addSource('banheiros-predios', { type: 'geojson', data: geoWc([]) });
  if (mapa.getLayer('nome-rua')) mapa.addLayer({ id: 'banheiros-predios', type: 'fill', source: 'banheiros-predios', minzoom: 14, paint: { 'fill-color': '#a5bcd6' } }, 'nome-rua');
  mapa.addLayer({ id: 'banheiros', type: 'symbol', source: 'banheiros', minzoom: WC.zoom, filter: ['any', ['>=', ['zoom'], 14.5], ['get', 'solto']], layout: { 'icon-image': 'banheiro', 'icon-size': ['interpolate', ['linear'], ['zoom'], 13, .5, 14.5, .65, 16, .85, 18, 1.1], 'icon-allow-overlap': true, 'icon-ignore-placement': true }, paint: { 'icon-opacity': ['case', ['get', 'reserva'], .65, 1] } });
  chaveWc = '';
}
function mostrarBanheiros() {
  if (!mapa?.getSource('banheiros')) return;
  const ks = blocosEmVolta(centroWc()), chave = `${ks.map(k => `${k}@${blocosWc[k]?.em || 0}`)}|${!!predios}`; if (chave === chaveWc) return; chaveWc = chave;
  wcs = ks.flatMap(k => blocosWc[k]?.itens || []).sort((a, b) => !!a.reserva - !!b.reserva);
  wcs = wcs.filter((l, i) => !wcs.some((x, j) => j < i && metros(x, l) < WC.junto));   // masculino e feminino lado a lado são um só
  const soltos = []; for (const l of wcs) if (l.solto = !soltos.some(x => metros(x, l) < WC.folga)) soltos.push(l);   // com o mapa de longe, só estes, para não virar um tapete de ícones
  subirBanheiros(); predios?.pintar(wcs); mapa.once('idle', plantasWc);
}
// Em 3D, o ícone fica no telhado do prédio pintado; no chão, ele pareceria estar no prédio da frente.
function subirBanheiros() {
  if (!mapa?.getSource('banheiros')) return;
  const alto3d = em3d && mapa.getZoom() >= 14.2, inclina = Math.sin(mapa.getPitch() * Math.PI / 180);
  mapa.getSource('banheiros').setData(geoWc(wcs.map((l, i) => {
    const t = alto3d && predios?.tetos.get(`${l.lat},${l.lon}`); let c = [l.lon, l.lat];
    if (t) { const p = mapa.project(t.centro); p.y -= t.alto * 512 * 2 ** mapa.getZoom() / (40075017 * Math.cos(l.lat * Math.PI / 180)) * inclina; c = mapa.unproject(p).toArray(); }
    return { type: 'Feature', properties: { i, reserva: !!l.reserva, solto: l.solto }, geometry: { type: 'Point', coordinates: c } };
  })));
}
// No mapa plano, a planta do prédio fica azul. Em 3D, quem pinta é mapa3d.js.
function plantasWc() { mapa.getSource('banheiros-predios')?.setData(geoWc(em3d ? [] : (predios?.plantas(wcs) || []).map(coordinates => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } })))); }
function abrirWc(e) {
  if (mirando()) return;                                    // está escolhendo o ponto de encontro (juntos.js)
  if (!mapa.getLayer('banheiros')) return;
  const { x, y } = e.point, f = mapa.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['banheiros'] })[0], l = wcs[f?.properties.i]; balaoWc?.remove(); if (!l) return;
  balaoWc = new maplibregl.Popup({ offset: 14, maxWidth: '240px', className: 'balao-wc' }).setLngLat(f.geometry.coordinates)
    .setHTML(`<h3>${esc(l.nome)} ${emOriginal(l.jp)}</h3>${eu ? `<p>A ${textoDist(metros(eu, l))} de você.</p>` : ''}${l.dica ? `<p>${esc(l.dica)}</p>` : ''}<a href="${esc(comoChegar({ ...l, tipo: 'live' }))}" target="_blank" rel="noopener">Como chegar</a>`).addTo(mapa);
}
if (mapa) {
  let espera = 0; const jaja = () => { clearTimeout(espera); espera = setTimeout(buscarBanheiros, 500); };
  const pronto = () => { try { camadasWc(); jaja(); } catch { /* o estilo ainda carrega: style.load chama de novo */ } };
  pronto(); mapa.on('style.load', pronto);                  // também quando o mapa de reserva entra no lugar
  mapa.on('moveend', () => { mostrarBanheiros(); subirBanheiros(); jaja(); mapa.once('idle', plantasWc); }); mapa.on('click', abrirWc); addEventListener('online', jaja);
}
