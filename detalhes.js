// Detalhes da maquete 3D: o prédio das lojas da lista (andares, janelas, sacadas, telhado) e a vida na rua.
import * as T from './vendor/three.js';

export const acaso = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
const cor = c => new T.Color(c), LISO = [0, 1, 0];
const PAREDE = cor('#fbf6ec'), LAJE = cor('#ffffff'), TERRACO = cor('#b5654a'), VINHO = cor('#8a1a30'), TELHADO = cor('#ebe6dc'), METAL = cor('#c4c6c8'), VIDRO = cor('#7f95ab'), VERDE = [cor('#6f8f55'), cor('#87a566')], MADEIRA = cor('#967563');
const ROUPAS = ['#a5bcd6', '#e0a23a', '#3d4a5c', '#d9824a', '#ffffff', '#5f7f8f', '#4a2e27'].map(cor), PELE = cor('#d9ae8c'), CARROS = ['#ffffff', '#e0a23a', '#a5bcd6', '#56606c', '#ffffff', '#c5cbdd'].map(cor), SOMBRINHAS = [cor('#e8a22c'), cor('#e07b39'), cor('#a5bcd6')];
const ANDAR = 4.2, TERREO = 5.6;
const ESFERA = new T.IcosahedronGeometry(1, 1), CILINDRO = new T.CylinderGeometry(1, 1, 1, 7).rotateX(Math.PI / 2), CONE = new T.CylinderGeometry(.06, 1, 1, 8).rotateX(Math.PI / 2);

// Altura em andares inteiros, para as janelas caberem certas.
export const alturaDetalhada = h => TERREO + ANDAR * Math.max(6, Math.min(16, Math.round((h * 1.15 - TERREO) / ANDAR)));

// Junta muitas peças em uma só malha, para não pesar no celular.
export class Malha {
  pos = []; nor = []; cor = []; info = [];
  ponto(x, y, z, n, c, i) { this.pos.push(x, y, z); this.nor.push(...n); this.cor.push(c.r, c.g, c.b); this.info.push(...i); }
  predio(aneis, base, topo, parede, teto, tipo = 0) {
    const pe = tipo ? parede : parede.clone().multiplyScalar(.9);
    for (const anel of aneis) for (let i = 0; i < anel.length; i++) {
      const a = anel[i], b = anel[(i + 1) % anel.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < .05) continue;
      const n = [(b.y - a.y) / l, (a.x - b.x) / l, 0], t = tipo && l > 2 ? tipo + acaso(a.x, b.y) * .98 : 0;
      for (const [p, z, u] of [[a, base, 0], [b, base, l], [b, topo, l], [a, base, 0], [b, topo, l], [a, topo, 0]]) this.ponto(p.x, p.y, z, n, z === base ? pe : parede, [u, l, t]);
    }
    const todos = aneis.flat();
    for (const t of T.ShapeUtils.triangulateShape(aneis[0], aneis.slice(1))) for (const k of t) this.ponto(todos[k].x, todos[k].y, topo, [0, 0, 1], teto, LISO);
  }
  caixa(x, y, ang, l, w, base, topo, c, teto = c) {
    const cs = Math.cos(ang), sn = Math.sin(ang);
    this.predio([[[-l, -w], [l, -w], [l, w], [-l, w]].map(([u, v]) => new T.Vector2(x + (u * cs - v * sn) / 2, y + (u * sn + v * cs) / 2))], base, topo, c, teto);
  }
  solido(g, x, y, z, [sx, sy, sz], c) {
    const { position: p, normal: n } = g.attributes, f = i => {
      const v = [n.getX(i) / sx, n.getY(i) / sy, n.getZ(i) / sz], l = Math.hypot(...v) || 1;
      this.ponto(x + p.getX(i) * sx, y + p.getY(i) * sy, z + p.getZ(i) * sz, v.map(k => k / l), c, LISO);
    };
    if (g.index) for (let i = 0; i < g.index.count; i++) f(g.index.getX(i)); else for (let i = 0; i < p.count; i++) f(i);
  }
  geometria() {
    const g = new T.BufferGeometry();
    for (const [nome, v] of [['position', this.pos], ['normal', this.nor], ['color', this.cor], ['info', this.info]]) g.setAttribute(nome, new T.Float32BufferAttribute(v, 3));
    return g;
  }
}

// Janelas e vitrines desenhadas na própria parede: tipo 1 = andares, tipo 2 = térreo de vidro.
export function materialDetalhe() {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info; varying vec3 vInfo; varying float vAlt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info; vAlt = position.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vInfo; varying float vAlt;
      float sorte(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float faixa(float v, float a, float b, float w) { return smoothstep(a - w, a + w, v) * (1. - smoothstep(b - w, b + w, v)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float luz = 0.;
        if (vInfo.z >= 1.) {
          bool loja = vInfo.z >= 2.;
          float semente = fract(vInfo.z), vaos = max(1., floor(vInfo.y / (loja ? 3. : 3.6)));
          vec2 g = vec2(vInfo.x / vInfo.y * vaos, loja ? vAlt / ${TERREO.toFixed(2)} : (vAlt - ${TERREO.toFixed(2)}) / ${ANDAR.toFixed(2)});
          vec2 w = min(fwidth(g) * .7, .3), q = floor(g), f = fract(g);
          float r = sorte(q + floor(semente * 97.));
          if (loja) {
            float v = faixa(f.x, .06, .94, w.x) * faixa(f.y, .1, .86, w.y);
            vec3 c = r > .45 ? mix(vec3(.95, .55, .2), vec3(1., .82, .5), f.y) : vec3(.05, .075, .11);
            diffuseColor.rgb = mix(diffuseColor.rgb, c, v); luz = r > .45 ? v * .22 : 0.;
          } else {
            float cor = max(step(abs(q.x - floor(semente * vaos)), .1) * step(2.5, vaos), step(r, .06));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .012, .035), cor);
            float v = faixa(f.x, mix(.1, .24, cor), mix(.9, .76, cor), w.x) * faixa(f.y, .2, .84, w.y);
            vec3 c = mix(vec3(.045, .065, .095), vec3(.16, .22, .3), f.y * .55 + r * .4);
            c = mix(c, vec3(.62, .55, .45), step(.8, r) * step(.45, f.y));
            c = mix(c, vec3(.7), faixa(f.x, .485, .515, w.x) * .7);
            diffuseColor.rgb = mix(diffuseColor.rgb, c, v);
          }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * luz;');
  };
  return m;
}

// Aumenta (d > 0) ou diminui a planta, mantendo os cantos.
function recuar(anel, d) {
  const n = anel.length, nor = anel.map((a, i) => { const b = anel[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(b.y - a.y) / l, (a.x - b.x) / l]; });
  return anel.map((p, i) => { const a = nor[(i + n - 1) % n], b = nor[i], k = d / Math.max(.4, 1 + a[0] * b[0] + a[1] * b[1]); return new T.Vector2(p.x + (a[0] + b[0]) * k, p.y + (a[1] + b[1]) * k); });
}

// Prédio de interesse: terraço de tijolo, térreo de vidro, marquise, andares com janelas e sacadas, telhado com equipamentos e jardim.
export function detalhar(m, b, dentro) {
  const fora = b.aneis[0], h = b.alto, seguro = Math.sqrt(b.area) > 9;
  m.predio([recuar(fora, 2.8)], 0, .5, TERRACO, TERRACO);
  m.predio([seguro ? recuar(fora, -.7) : fora], .5, TERREO, LAJE, LAJE, 2);
  m.predio([recuar(fora, 1.5)], TERREO - .7, TERREO, VINHO, LAJE);
  m.predio([fora], TERREO, h, PAREDE, TELHADO, 1);
  for (let z = TERREO + ANDAR; z < h - 1; z += ANDAR) m.predio([recuar(fora, .35)], z - .25, z + .2, LAJE, LAJE);
  m.predio(seguro ? [recuar(fora, .5), recuar(fora, -.5).reverse()] : [recuar(fora, .5)], h - .4, h + (seguro ? 1.1 : .3), LAJE, LAJE);
  for (let i = 0; i < fora.length; i++) {
    const p = fora[i], q = fora[(i + 1) % fora.length], l = p.distanceTo(q); if (l < 7) continue;
    const ux = (q.x - p.x) / l, uy = (q.y - p.y) / l, ang = Math.atan2(uy, ux), vaos = Math.floor(l / 3.6);
    for (let v = 0; v < vaos; v++) for (let z = TERREO + ANDAR, a = 1; z < h - 2; z += ANDAR, a++) {
      const s = acaso(v + i * 7.3, a * 3.1 + b.area); if (s < .72) continue;
      const u = (v + .5) * l / vaos, x = p.x + ux * u + uy * .8, y = p.y + uy * u - ux * .8;
      m.caixa(x, y, ang, 3, 1.6, z - .3, z + .9, s > .93 ? VINHO : LAJE);
      if (s > .8) for (const k of [-.8, 0, .8]) m.solido(ESFERA, x + ux * k, y + uy * k, z + 1.1, [.65, .65, .6], VERDE[Math.floor(s * 50) % 2]);
    }
  }
  // telhado
  const a = fora[0], q = fora[1], ang = Math.atan2(q.y - a.y, q.x - a.x), t = Math.sqrt(b.area), cs = Math.cos(ang), sn = Math.sin(ang);
  const peca = (u, v, l, w, alto, c, teto) => {
    const x = b.x + t * (u * cs - v * sn), y = b.y + t * (u * sn + v * cs);
    if (!dentro([x, y], recuar(fora, -Math.max(l, w) * .55))) return;
    m.caixa(x, y, ang, l, w, h, h + alto, c, teto); return [x, y];
  };
  peca(0, .02, t * .26, t * .2, 3.4, LAJE, TELHADO);
  peca(-.27, .2, t * .2, t * .15, .7, LAJE, VIDRO); peca(-.27, -.02, t * .2, t * .15, .7, LAJE, VIDRO);
  for (const [u, v] of [[.24, .24], [.24, .1], [.05, .27]]) peca(u, v, t * .1, t * .08, 1.5, METAL);
  for (const [u, v] of [[-.25, -.27], [-.1, -.27], [.08, -.27], [.26, -.2]]) {
    const o = peca(u, v, t * .11, t * .07, .8, MADEIRA); if (o) for (const k of [-1, 1]) m.solido(ESFERA, o[0] + cs * k * t * .025, o[1] + sn * k * t * .025, h + 1.4, [t * .035, t * .035, 1.1], VERDE[k > 0 ? 1 : 0]);
  }
}

export function pessoa(m, x, y) {
  const c = ROUPAS[Math.floor(acaso(x, y) * ROUPAS.length)], z = .1;
  m.solido(CILINDRO, x, y, z + .7, [.38, .38, 1.4], ROUPAS[Math.floor(acaso(y, x) * 2) + 2]); m.solido(CILINDRO, x, y, z + 1.95, [.52, .45, 1.2], c); m.solido(CILINDRO, x, y, z + 2.9, [.36, .36, .6], PELE);
}
export function sombrinha(m, x, y) {
  const c = SOMBRINHAS[Math.floor(acaso(x, y) * 3)];
  m.solido(CILINDRO, x, y, 1.9, [.12, .12, 3.6], LAJE); m.solido(CONE, x, y, 4, [2.3, 2.3, 1.2], c); m.solido(CILINDRO, x, y, .9, [.9, .9, .15], MADEIRA);
}
export function carro(m, x, y, ang) {
  const s = acaso(x, y), c = CARROS[Math.floor(s * CARROS.length)], cs = Math.cos(ang), sn = Math.sin(ang), van = acaso(y, x) > .8;
  m.caixa(x, y, ang, van ? 6.4 : 4.8, 2.2, .45, van ? 1.3 : 1.35, c);
  if (van) { m.caixa(x - cs * .8, y - sn * .8, ang, 4.7, 2.2, 1.3, 3.4, c); m.caixa(x + cs * 2.3, y + sn * 2.3, ang, 1.4, 2, 1.3, 2.5, VIDRO, c); }
  else m.caixa(x - cs * .3, y - sn * .3, ang, 2.7, 1.9, 1.35, 2.15, VIDRO, c);
}
export function faixaPedestre(m, x, y, ang, largura) {
  for (let v = -largura / 2 + .6; v < largura / 2; v += 1.3) m.caixa(x - Math.sin(ang) * v, y + Math.cos(ang) * v, ang, 3.2, .65, .06, .1, LAJE);
}

// Gente e guarda-sóis na calçada em volta do prédio.
export function calcada(m, b, livre) {
  const anel = recuar(b.aneis[0], 4.6); let n = 0;
  for (let i = 0; i < anel.length; i++) {
    const p = anel[i], q = anel[(i + 1) % anel.length], l = p.distanceTo(q);
    for (let u = 2; u < l && n < 46; u += 2.6) {
      const s = acaso(u + i, b.x), fx = (q.y - p.y) / l, fy = (p.x - q.x) / l, d = s * 3, x = p.x + (q.x - p.x) * u / l + fx * d, y = p.y + (q.y - p.y) * u / l + fy * d;
      if (!livre([x, y])) continue;
      n++; const r = acaso(b.y + i, u); if (r > .82) sombrinha(m, x, y); else if (r > .25) pessoa(m, x, y);
    }
  }
}
