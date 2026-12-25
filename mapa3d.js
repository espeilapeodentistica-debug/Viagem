// Prédios em 3D com three.js, por cima do mapa. As plantas vêm do OpenStreetMap: tudo branco e simples, menos os prédios dos lugares e lojas do mapa, pintados de vinho (detalhes.js), e os que têm banheiro, pintados de azul (banheiros.js).
import * as T from './vendor/three.js';
import { Malha, PINTADO, TETO_PINTADO, acaso, alturaDetalhada, calcada, carro, detalhar, faixaPedestre, materialDetalhe, pessoa } from './detalhes.js';

const ZOOM_MINIMO = 14.2, LIMITE = 3000;
const BRANCO = new T.Color('#ffffff'), TETO = new T.Color('#fdfdfc'), AZUL = new T.Color('#a5bcd6'), TETO_AZUL = new T.Color('#c5cbdd');
const FOLHAS = ['#7d9a62', '#6c8b54', '#8fab72', '#e0a83c', '#7d9a62', '#6c8b54', '#a3b884'].map(c => new T.Color(c)), TRONCO = new T.Color('#967563'), LIMITE_ARVORES = 900;

function dentro([x, y], anel) {
  let d = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const a = anel[i], b = anel[j];
    if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}
function distancia([x, y], anel) {
  if (dentro([x, y], anel)) return 0;
  let m = Infinity;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const a = anel[j], dx = anel[i].x - a.x, dy = anel[i].y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(a.x + t * dx - x, a.y + t * dy - y));
  }
  return m;
}

// Até quantos metros do ponto procurar o prédio. As lojas vêm do mapa, com o ponto certo; os lugares prontos (data.js) são aproximados e podem ser um bairro, então valem mais longe, com preferência por prédio grande.
const alcanceDe = pt => pt.tipo === 'live' ? 15 : pt.tipo === 'loja' || pt.meu ? 30 : 70;
function acharPredio(predios, p, pt) {
  const m = alcanceDe(pt), bairro = m > 30; let melhor = null, nota = Infinity;
  for (const b of predios) {
    const d = distancia(p, b.anel); if (d > m) continue;
    const n = d === 0 ? -100 - b.h / 1000 : bairro ? d - Math.min(20, Math.sqrt(b.area) * .5) : d;
    if (n < nota) { nota = n; melhor = b; }
  }
  return melhor;
}

// O mapa corta um prédio grande em pedaços (na borda dos blocos) e desenha torres em partes; quem está por dentro do mesmo prédio é pintado junto.
function mesmoPredio(a, b) {
  const entra = (p, q) => p.anel.some((v, i) => {
    const w = p.anel[(i + 1) % p.anel.length], l = Math.hypot(w.x - v.x, w.y - v.y); if (l < 1) return false;
    return dentro([(v.x + w.x) / 2 - (w.y - v.y) / l * .4, (v.y + w.y) / 2 + (w.x - v.x) / l * .4], q.anel);
  });
  return entra(a, b) || entra(b, a);
}

export function criar3d(mapa, { fonte, antesDe, aoMontar }) {
  const { MercatorCoordinate } = maplibregl;
  const cena = new T.Scene(), camera = new T.Camera(), grupo = new T.Group(), modelo = new T.Matrix4();
  const sol = new T.DirectionalLight('#fffaf4', 1.9), chao = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ color: '#3a3a44', opacity: .2, depthWrite: false }));
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0006; sol.shadow.normalBias = .4; sol.shadow.radius = 3;
  chao.receiveShadow = true; chao.position.z = .05;
  cena.add(new T.HemisphereLight('#ffffff', '#e9e8e8', 2.5), sol, sol.target, chao, grupo);
  // A luz de cima do three.js usa o eixo Y; aqui a altura é o eixo Z.
  cena.children[0].position.set(0, 0, 1);
  const comum = new T.MeshLambertMaterial({ vertexColors: true }), detalhe = materialDetalhe(), folha = new T.MeshLambertMaterial({ color: '#ffffff' });
  const topos = new Map(), tetos = new Map();   // onde fica o topo do prédio de cada lugar e de cada banheiro
  let renderer = null, pontos = [], banheiros = [], sujo = true, feito = null, ligado = true;

  function limpar() { for (const o of [...grupo.children]) { grupo.remove(o); o.geometry.dispose(); o.dispose?.(); } }
  function montar() {
    const zoom = mapa.getZoom(); if (!ligado || zoom < ZOOM_MINIMO || !mapa.getSource(fonte)) return;
    const c = mapa.getCenter(), o = MercatorCoordinate.fromLngLat(c, 0), esc = o.meterInMercatorCoordinateUnits();
    const b = mapa.getBounds(), raio = Math.max(320, Math.min(1100, 40 + Math.max(...[b.getNorthEast(), b.getSouthWest(), b.getNorthWest(), b.getSouthEast()].map(p => c.distanceTo(p)))));
    const local = ([lon, lat]) => { const p = MercatorCoordinate.fromLngLat([lon, lat], 0); return new T.Vector2((p.x - o.x) / esc, (o.y - p.y) / esc); };
    const poligonos = f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    const preparar = coords => coords.map((anel, i) => {
      const ps = anel.slice(0, -1).map(local); return T.ShapeUtils.area(ps) < 0 === (i === 0) ? ps.reverse() : ps;   // fora: anti-horário; furos: horário
    }).filter(a => a.length > 2);
    let predios = []; const contornos = [];   // contorno de um prédio que o mapa desenha em partes
    for (const f of mapa.querySourceFeatures(fonte, { sourceLayer: 'building' })) {
      if (f.properties.hide_3d) { for (const coords of poligonos(f)) { const [c] = preparar(coords.slice(0, 1)); if (c) contornos.push(c); } continue; }
      for (const coords of poligonos(f)) {
        const p = local(coords[0][0]), longe = Math.hypot(p.x, p.y); if (longe > raio) continue;
        const aneis = preparar(coords); if (!aneis.length) continue;
        const n = aneis[0].length, x = aneis[0].reduce((s, q) => s + q.x, 0) / n, y = aneis[0].reduce((s, q) => s + q.y, 0) / n, area = T.ShapeUtils.area(aneis[0]);
        let h = +f.properties.render_height || 0;
        if (h <= 5) h = 5 + Math.min(11, Math.sqrt(area) * .3) + acaso(Math.round(coords[0][0][0] * 1e5), Math.round(coords[0][0][1] * 1e5)) * 4;   // sem altura no mapa: estimativa pelo tamanho
        predios.push({ aneis, anel: aneis[0], x, y, h, area, longe, base: +f.properties.render_min_height || 0 });
      }
    }
    predios = predios.sort((a, b) => a.longe - b.longe).slice(0, LIMITE);
    // prédio de um lugar: o que contém o ponto ou o mais próximo, até m metros
    const predioDe = (pt, m) => {
      const p = local([pt.lon, pt.lat]); let melhor = null; if (Math.hypot(p.x, p.y) > raio) return null;
      for (const b of predios) { if (Math.abs(b.x - p.x) > 250 || Math.abs(b.y - p.y) > 250) continue; const d = distancia([p.x, p.y], b.aneis[0]); if (d < m || (d === 0 && m === 0 && b.h > melhor.h)) { m = d; melhor = b; } }
      return melhor;
    };
    const acesos = new Set(), ricos = new Set(), achados = []; topos.clear();
    for (const pt of pontos) {
      const p = local([pt.lon, pt.lat]); if (Math.hypot(p.x, p.y) > raio) continue;
      const vizinhos = predios.filter(b => Math.abs(b.x - p.x) < 250 && Math.abs(b.y - p.y) < 250), b = acharPredio(vizinhos, [p.x, p.y], pt); if (!b) continue;
      const contorno = contornos.find(c => dentro([b.x, b.y], c)), partes = vizinhos.filter(v => v === b || (contorno && dentro([v.x, v.y], contorno)) || mesmoPredio(v, b));
      for (const v of partes) acesos.add(v);
      if (partes.length > 1) b.topo = Math.max(...partes.map(v => v.h));
      else if (['loja', 'comprar', 'comer'].includes(pt.tipo) || b.h >= 14) ricos.add(b);   // templo e casa baixa ficam com a altura real, sem virar prédio de lojas
      achados.push([pt, p, b]);
    }
    for (const b of ricos) b.alto = alturaDetalhada(b.h);
    for (const [pt, p, b] of achados) topos.set(`${pt.lat},${pt.lon}`, { alto: b.alto || b.topo || b.h, centro: dentro([p.x, p.y], b.anel) ? pt : new MercatorCoordinate(o.x + b.x * esc, o.y - b.y * esc).toLngLat() });   // dois lugares no mesmo prédio: cada pino no seu ponto
    const azuis = new Set(); tetos.clear();
    for (const pt of banheiros) {
      const b = predioDe(pt, 12); if (!b) continue; if (!acesos.has(b)) azuis.add(b);   // o lugar continua em vinho
      const p = local([pt.lon, pt.lat]);
      tetos.set(`${pt.lat},${pt.lon}`, { alto: b.alto || b.h, centro: dentro([p.x, p.y], b.aneis[0]) ? pt : new MercatorCoordinate(o.x + b.x * esc, o.y - b.y * esc).toLngLat() });
    }
    limpar();
    const simples = new Malha(), rico = new Malha();
    for (const b of predios) if (ricos.has(b)) detalhar(rico, b, dentro); else simples.predio(b.aneis, b.base, b.h, ...(acesos.has(b) ? [PINTADO, TETO_PINTADO] : azuis.has(b) ? [AZUL, TETO_AZUL] : [BRANCO, TETO]));
    const livre = q => Math.hypot(...q) < raio && !predios.some(b => Math.abs(b.x - q[0]) < 60 && Math.abs(b.y - q[1]) < 60 && dentro(q, b.aneis[0]));
    for (const b of ricos) calcada(rico, b, livre);
    // árvores decorativas nos parques e nas avenidas
    const arvores = [], perto = [], ruas = [], nos = new Map(), chave = p => `${Math.round(p.x)},${Math.round(p.y)}`;
    for (const f of mapa.querySourceFeatures(fonte, { sourceLayer: 'transportation' })) {
      if (!['primary', 'secondary', 'tertiary', 'minor'].includes(f.properties.class) || ['tunnel', 'bridge'].includes(f.properties.brunnel)) continue;
      const grande = ['primary', 'secondary'].includes(f.properties.class), lado = grande ? 11 : 7;
      for (const linha of f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []) for (let i = 1; i < linha.length; i++) {
        const a = local(linha[i - 1]), b = local(linha[i]), l = a.distanceTo(b), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l; if (l < 14) continue;
        ruas.push({ a, b, l, ux, uy, grande });
        if (f.properties.class !== 'minor' && l >= 20) for (let t = 10; t < l - 8; t += 17) for (const s of [-lado, lado]) { const q = [a.x + ux * t - uy * s, a.y + uy * t + ux * s]; if (Math.hypot(...q) < raio * .7 && acaso(...q.map(Math.round)) > .4) perto.push(q); }
      }
    }
    // carros, gente e faixas de pedestre: só perto do centro, onde dá para ver
    const alcance = Math.min(raio, 330), visto = new Set(); let carros = 0, gente = 0;
    for (const { a, b, l, ux, uy, grande } of ruas) {
      const ang = Math.atan2(uy, ux), larg = grande ? 11 : 6;
      for (const p of [a, b]) { const k = chave(p); if (!nos.has(k)) nos.set(k, []); if (Math.hypot(p.x, p.y) < alcance) nos.get(k).push({ x: p.x, y: p.y, ang: p === a ? ang : ang + Math.PI, l, larg }); }
      for (let t = 9; t < l - 6; t += 13) {
        const s = larg / 4, x = a.x + ux * t, y = a.y + uy * t, k = `${Math.round(x / 4)},${Math.round(y / 4)}`; if (Math.hypot(x, y) > alcance || visto.has(k)) continue; visto.add(k);
        const r = acaso(Math.round(x), Math.round(y));
        if (r > .74 && carros < 90) { const v = r > .87 ? 1 : -1; carro(rico, x + uy * s * v, y - ux * s * v, v > 0 ? ang : ang + Math.PI); carros++; }
        else if (r < .45 && gente < 140) { const v = r > .2 ? 1 : -1, d = larg / 2 + 1.2, q = [x + uy * d * v, y - ux * d * v]; if (livre(q)) { pessoa(rico, ...q); gente++; } }
      }
    }
    for (const ps of nos.values()) if (new Set(ps.map(p => Math.round(p.ang / .5) % 6)).size > 1 && ps.some(p => p.larg > 6)) for (const p of ps.slice(0, 4)) { const d = 9.5; if (p.l > 24) faixaPedestre(rico, p.x + Math.cos(p.ang) * d, p.y + Math.sin(p.ang) * d, p.ang, p.larg); }
    for (const q of perto.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, 500)) if (livre(q)) arvores.push(q);
    for (const camada of ['park', 'landcover']) for (const f of mapa.querySourceFeatures(fonte, { sourceLayer: camada })) {
      if (camada === 'landcover' && !['wood', 'grass'].includes(f.properties.class)) continue;
      for (const coords of poligonos(f)) {
        const [fora] = preparar(coords.slice(0, 1)); if (!fora) continue;
        const xs = fora.map(q => q.x), ys = fora.map(q => q.y), lim = v => Math.max(-raio, Math.min(raio, v));
        for (let x = lim(Math.min(...xs)); x < lim(Math.max(...xs)) && arvores.length < LIMITE_ARVORES; x += 17) for (let y = lim(Math.min(...ys)); y < lim(Math.max(...ys)) && arvores.length < LIMITE_ARVORES; y += 17) {
          const q = [x + acaso(x, y) * 13, y + acaso(y, x) * 13]; if (acaso(x + 3, y) > .35 && dentro(q, fora) && livre(q)) arvores.push(q);
        }
      }
    }
    for (const [malha, material] of [[simples, comum], [rico, detalhe]]) {
      if (!malha.pos.length) continue;
      const m = new T.Mesh(malha.geometria(), material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; grupo.add(m);
    }
    if (arvores.length) {
      const copa = new T.InstancedMesh(new T.IcosahedronGeometry(3.2, 1), folha, arvores.length), tronco = new T.InstancedMesh(new T.CylinderGeometry(.35, .45, 4, 5).rotateX(Math.PI / 2), folha, arvores.length), mt = new T.Matrix4();
      arvores.forEach(([x, y], i) => { const t = .7 + acaso(x, y) * .6; copa.setMatrixAt(i, mt.makeScale(t, t, t * 1.15).setPosition(x, y, 3.2 + 3 * t)); tronco.setMatrixAt(i, mt.makeTranslation(x, y, 2)); copa.setColorAt(i, FOLHAS[Math.floor(acaso(y, x) * FOLHAS.length)]); tronco.setColorAt(i, TRONCO); });
      for (const m of [copa, tronco]) { m.castShadow = true; m.frustumCulled = false; grupo.add(m); }
    }
    sol.position.set(-raio * .85, raio * .4, raio * .8);
    Object.assign(sol.shadow.camera, { left: -raio, right: raio, top: raio, bottom: -raio, near: 1, far: raio * 3 }); sol.shadow.camera.up.set(0, 0, 1); sol.shadow.camera.updateProjectionMatrix();
    chao.scale.set(raio * 2, raio * 2, 1); chao.frustumCulled = false;
    modelo.makeTranslation(o.x, o.y, 0).scale(new T.Vector3(esc, -esc, esc));
    if (renderer) renderer.shadowMap.needsUpdate = true;
    feito = { c, zoom, raio }; sujo = false;
    api.estado = { predios: predios.length, acesos: acesos.size, ricos: ricos.size, azuis: azuis.size, arvores: arvores.length, carros, gente };
    aoMontar(); mapa.triggerRepaint();
  }
  const camada = {
    id: 'predios-3d', type: 'custom', renderingMode: '3d',
    onAdd(_, gl) {
      renderer = new T.WebGLRenderer({ canvas: mapa.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    },
    render(_, args) {
      if (!feito || !ligado || mapa.getZoom() < ZOOM_MINIMO) return;
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(modelo);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState(); renderer.render(cena, camera); renderer.resetState();
    },
  };
  const incluir = () => { if (!mapa.getLayer(camada.id)) mapa.addLayer(camada, mapa.getLayer(antesDe) ? antesDe : undefined); };
  const conferir = () => {
    if (!sujo && feito) { const c = mapa.getCenter(); if (c.distanceTo(feito.c) < feito.raio * .25 && Math.abs(mapa.getZoom() - feito.zoom) < .4) return; }
    montar();
  };
  mapa.on('sourcedata', e => { if (e.sourceId === fonte && e.tile) sujo = true; });
  mapa.on('idle', conferir); mapa.on('moveend', conferir);
  // O iPhone pode descartar o desenho com o app em segundo plano; ao voltar, refaz a camada.
  mapa.on('webglcontextrestored', () => { if (mapa.getLayer(camada.id)) mapa.removeLayer(camada.id); incluir(); sujo = true; conferir(); });
  incluir();
  const api = {
    estado: null, topos, tetos, azul: '',
    destacar(ps) { const k = JSON.stringify(ps.map(p => `${p.tipo},${p.lat},${p.lon}`).sort()); if (k === api.chave) return; api.chave = k; pontos = ps; sujo = true; conferir(); },
    pintar(ps) { const k = ps.map(p => `${p.lat},${p.lon}`).join(); if (k === api.azul) return; api.azul = k; banheiros = ps; sujo = true; conferir(); },   // refazer tudo é caro: só quando a lista muda
    // as plantas dos mesmos prédios, para o mapa plano
    plantas(ps) {
      const k = Math.cos(mapa.getCenter().lat * Math.PI / 180) * 111320, m = ([lon, lat]) => ({ x: lon * k, y: lat * 111320 }), r = new Set();
      const todas = mapa.querySourceFeatures(fonte, { sourceLayer: 'building' }).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []).map(c => ({ c, anel: c[0].map(m) })).map(b => ({ ...b, h: 0, area: Math.abs(T.ShapeUtils.area(b.anel)) }));
      for (const pt of ps) {
        const p = m([pt.lon, pt.lat]);
        if (pt.tipo) { const b = acharPredio(todas.filter(b => Math.abs(b.anel[0].x - p.x) < 250 && Math.abs(b.anel[0].y - p.y) < 250), [p.x, p.y], pt); if (b) r.add(b.c); continue; }
        let perto = 12, melhor = null;
        for (const b of todas) { if (Math.abs(b.anel[0].x - p.x) > 250 || Math.abs(b.anel[0].y - p.y) > 250) continue; const d = distancia([p.x, p.y], b.anel); if (d < perto) { perto = d; melhor = b; } }
        if (melhor) r.add(melhor.c);
      }
      return [...r];
    },
    ligar(v) { ligado = v; if (v) { sujo = true; conferir(); } mapa.triggerRepaint(); },
  };
  return api;
}
