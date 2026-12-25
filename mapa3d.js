// Prédios em 3D com three.js, por cima do mapa. As plantas vêm do OpenStreetMap; os prédios das lojas da lista ficam em laranja.
import * as T from './vendor/three.js';

const ZOOM_MINIMO = 14.2, LIMITE = 3000;
const PAREDE = new T.Color('#f3f5f8'), TETO = new T.Color('#e4e8ee'), BRILHO = new T.Color('#ffb184'), CAIXA = new T.Color('#f7f9fb');
const FOLHAS = ['#a9c795', '#8fb57f', '#bfd3a2', '#9cc08c', '#a9c795', '#8fb57f', '#efbd78'].map(c => new T.Color(c)), TRONCO = new T.Color('#b8a999'), LIMITE_ARVORES = 900;
const acaso = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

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

// Junta muitos prédios em uma só malha, para não pesar no celular.
class Malha {
  pos = []; nor = []; cor = []; info = [];
  ponto(x, y, z, n, c, i) { this.pos.push(x, y, z); this.nor.push(...n); this.cor.push(c.r, c.g, c.b); this.info.push(...i); }
  predio(aneis, base, topo, parede, teto, info) {
    const pe = parede.clone().multiplyScalar(.82);
    for (const anel of aneis) for (let i = 0; i < anel.length; i++) {
      const a = anel[i], b = anel[(i + 1) % anel.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < .05) continue;
      const n = [(b.y - a.y) / l, (a.x - b.x) / l, 0];
      for (const [p, z] of [[a, base], [b, base], [b, topo], [a, base], [b, topo], [a, topo]]) this.ponto(p.x, p.y, z, n, z === base ? pe : parede, info);
    }
    const todos = aneis.flat();
    for (const t of T.ShapeUtils.triangulateShape(aneis[0], aneis.slice(1))) for (const k of t) this.ponto(todos[k].x, todos[k].y, topo, [0, 0, 1], teto, info);
  }
  geometria() {
    const g = new T.BufferGeometry();
    for (const [nome, v, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.cor, 3], ['info', this.info, 3]]) g.setAttribute(nome, new T.Float32BufferAttribute(v, n));
    return g;
  }
}

// Fachada branca com faixas onduladas que se abrem e mostram a luz laranja.
function materialDestaque() {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info; varying vec3 vInfo; varying vec3 vLugar; varying float vTeto;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info; vLugar = position; vTeto = normal.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInfo; varying vec3 vLugar; varying float vTeto;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float alt = vLugar.z / vInfo.z, ang = atan(vLugar.y - vInfo.y, vLugar.x - vInfo.x);
        float onda = cos(ang * 2. + .6), centro = .56 + .09 * onda;
        float abre = exp(-pow((alt - centro) / .24, 2.));
        float faixa = fract(alt * 11. - abre * onda * .9);
        float fenda = vTeto > .5 ? 0. : 1. - smoothstep(.14 + .6 * abre, .2 + .6 * abre, faixa);
        vec3 luz = mix(vec3(.95, .13, .005), vec3(1., .42, .03), faixa + abre * .35);
        diffuseColor.rgb = mix(diffuseColor.rgb, luz * .35, fenda);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += luz * fenda * .75;');
  };
  return m;
}
function texturaBrilho() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,110,20,.95)'); g.addColorStop(.45, 'rgba(255,140,60,.5)'); g.addColorStop(1, 'rgba(255,170,110,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c); t.colorSpace = 'srgb'; return t;
}

export function criar3d(mapa, { fonte, antesDe, aoMontar }) {
  const { MercatorCoordinate } = maplibregl;
  const cena = new T.Scene(), camera = new T.Camera(), grupo = new T.Group(), modelo = new T.Matrix4();
  const sol = new T.DirectionalLight('#fffaf4', 1.9), chao = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ color: '#33456b', opacity: .2, depthWrite: false }));
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0006; sol.shadow.normalBias = .4; sol.shadow.radius = 3;
  chao.receiveShadow = true; chao.position.z = .05;
  cena.add(new T.HemisphereLight('#ffffff', '#e6ebf3', 2.5), sol, sol.target, chao, grupo);
  // A luz de cima do three.js usa o eixo Y; aqui a altura é o eixo Z.
  cena.children[0].position.set(0, 0, 1);
  const comum = new T.MeshLambertMaterial({ vertexColors: true }), destaque = materialDestaque(), folha = new T.MeshLambertMaterial({ color: '#ffffff' });
  const brilho = new T.MeshBasicMaterial({ map: texturaBrilho(), transparent: true, depthWrite: false });
  const topos = new Map();   // onde fica o topo do prédio de cada loja
  let renderer = null, pontos = [], sujo = true, feito = null, ligado = true;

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
    let predios = [];
    for (const f of mapa.querySourceFeatures(fonte, { sourceLayer: 'building' })) {
      if (f.properties.hide_3d) continue;
      for (const coords of poligonos(f)) {
        const p = local(coords[0][0]), longe = Math.hypot(p.x, p.y); if (longe > raio) continue;
        const aneis = preparar(coords); if (!aneis.length) continue;
        const n = aneis[0].length, x = aneis[0].reduce((s, q) => s + q.x, 0) / n, y = aneis[0].reduce((s, q) => s + q.y, 0) / n, area = T.ShapeUtils.area(aneis[0]);
        let h = +f.properties.render_height || 0;
        if (h <= 5) h = 5 + Math.min(11, Math.sqrt(area) * .3) + acaso(Math.round(coords[0][0][0] * 1e5), Math.round(coords[0][0][1] * 1e5)) * 4;   // sem altura no mapa: estimativa pelo tamanho
        predios.push({ aneis, x, y, h, area, longe, base: +f.properties.render_min_height || 0 });
      }
    }
    predios = predios.sort((a, b) => a.longe - b.longe).slice(0, LIMITE);
    // prédio de cada loja: o que contém o ponto ou o mais próximo, até 30 m
    const acesos = new Set(); topos.clear();
    for (const pt of pontos) {
      const p = local([pt.lon, pt.lat]); if (Math.hypot(p.x, p.y) > raio) continue;
      let melhor = null, m = 30;
      for (const b of predios) { if (Math.abs(b.x - p.x) > 250 || Math.abs(b.y - p.y) > 250) continue; const d = distancia([p.x, p.y], b.aneis[0]); if (d < m || (d === 0 && m === 0 && b.h > melhor.h)) { m = d; melhor = b; } }
      if (!melhor) continue;
      acesos.add(melhor); melhor.alto = Math.max(melhor.h * 1.3, 44);
      topos.set(`${pt.lat},${pt.lon}`, { alto: melhor.alto, centro: new MercatorCoordinate(o.x + melhor.x * esc, o.y - melhor.y * esc).toLngLat() });
    }
    limpar();
    const cinza = new Malha(), laranja = new Malha(), branco = new T.Color('#ffffff'), tetoClaro = new T.Color('#eef1f5');
    for (const b of predios) {
      if (acesos.has(b)) {
        const h = b.alto;
        laranja.predio(b.aneis, 0, h, branco, tetoClaro, [b.x, b.y, h]);
        const lado = 2.6 * Math.max(...b.aneis[0].map(q => Math.hypot(q.x - b.x, q.y - b.y))) + 40;
        const g = new T.Mesh(new T.PlaneGeometry(lado, lado), brilho); g.position.set(b.x, b.y, .1); g.frustumCulled = false; grupo.add(g);
        continue;
      }
      let perto = 0; for (const a of acesos) perto = Math.max(perto, 1 - (Math.hypot(a.x - b.x, a.y - b.y) - Math.sqrt(a.area) / 2) / 65);
      const tom = Math.min(.45, Math.max(0, perto) * .6);
      cinza.predio(b.aneis, b.base, b.h, PAREDE.clone().lerp(BRILHO, tom), TETO.clone().lerp(BRILHO, tom * .35), [0, 0, 1]);
      // caixa de máquinas no telhado dos prédios maiores
      if (b.area > 160 && b.longe < 450 && dentro([b.x, b.y], b.aneis[0])) {
        const a = b.aneis[0], ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), l = Math.min(5, Math.sqrt(b.area) * .16), cs = Math.cos(ang), sn = Math.sin(ang);
        cinza.predio([[[-1, -.6], [1, -.6], [1, .6], [-1, .6]].map(([u, v]) => new T.Vector2(b.x + l * (u * cs - v * sn), b.y + l * (u * sn + v * cs)))], b.h, b.h + 1.8, CAIXA, CAIXA, [0, 0, 1]);
      }
    }
    for (const [malha, material] of [[cinza, comum], [laranja, destaque]]) {
      if (!malha.pos.length) continue;
      const m = new T.Mesh(malha.geometria(), material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; grupo.add(m);
    }
    // árvores decorativas nos parques e nas avenidas
    const arvores = [], livre = q => Math.hypot(...q) < raio && !predios.some(b => Math.abs(b.x - q[0]) < 60 && Math.abs(b.y - q[1]) < 60 && dentro(q, b.aneis[0]));
    const perto = [];
    for (const f of mapa.querySourceFeatures(fonte, { sourceLayer: 'transportation' })) {
      if (!['primary', 'secondary', 'tertiary'].includes(f.properties.class) || ['tunnel', 'bridge'].includes(f.properties.brunnel)) continue;
      const lado = f.properties.class === 'tertiary' ? 7 : 11;
      for (const linha of f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []) for (let i = 1; i < linha.length; i++) {
        const a = local(linha[i - 1]), b = local(linha[i]), l = a.distanceTo(b), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l; if (l < 20) continue;
        for (let t = 10; t < l - 8; t += 17) for (const s of [-lado, lado]) { const q = [a.x + ux * t - uy * s, a.y + uy * t + ux * s]; if (Math.hypot(...q) < raio * .7 && acaso(...q.map(Math.round)) > .4) perto.push(q); }
      }
    }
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
    api.estado = { predios: predios.length, acesos: acesos.size, arvores: arvores.length };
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
    estado: null, topos,
    destacar(ps) { const k = JSON.stringify(ps); if (k === api.chave) return; api.chave = k; pontos = ps; sujo = true; conferir(); },
    ligar(v) { ligado = v; if (v) { sujo = true; conferir(); } mapa.triggerRepaint(); },
  };
  return api;
}
