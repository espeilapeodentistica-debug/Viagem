// Desenha japao.webp, o relevo do Japão da escolha da cidade. O contorno é real (Natural Earth, domínio público);
// as montanhas são uma ilustração: as serras ficam no lugar certo, mas a altura não vem de medições.
// Uso: npm pack world-atlas@2, extrair, e rodar: node testes/japao.js pasta/countries-10m.json
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { MAPA_JAPAO: M } = require('../data.js');
const topo = JSON.parse(fs.readFileSync(process.argv[2])), { scale, translate } = topo.transform;
const arcos = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const japao = topo.objects.countries.geometries.find(g => g.id === '392');
const aneis = japao.arcs.map(p => p[0].flatMap(i => i < 0 ? [...arcos[~i]].reverse() : arcos[i]));
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const url = await p.evaluate(([aneis, M]) => {
    const L = 1100, k = L / ((M.leste - M.oeste) * M.fator), A = Math.round((M.norte - M.sul) * k), px = ([lon, lat]) => [(lon - M.oeste) * M.fator * k, (M.norte - lat) * k];
    const tela = () => { const c = document.createElement('canvas'); c.width = L; c.height = A; return c; };
    const forma = new Path2D(); for (const a of aneis) { a.forEach((q, i) => forma[i ? 'lineTo' : 'moveTo'](...px(q))); forma.closePath(); }
    const mc = tela(), mx = mc.getContext('2d'); mx.fill(forma); const mask = mx.getImageData(0, 0, L, A).data, terra = i => mask[i * 4 + 3] > 127;
    // distância até o mar, em duas passadas
    const d = new Float32Array(L * A); for (let i = 0; i < L * A; i++) d[i] = terra(i) ? 1e4 : 0;
    const passo = (i, x, y, v) => { for (const [a, c, w] of v) { const X = x + a, Y = y + c; if (X >= 0 && X < L && Y >= 0 && Y < A) d[i] = Math.min(d[i], d[Y * L + X] + w); } };
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) passo(y * L + x, x, y, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]);
    for (let y = A - 1; y >= 0; y--) for (let x = L - 1; x >= 0; x--) passo(y * L + x, x, y, [[1, 0, 1], [0, 1, 1], [1, 1, 1.41], [-1, 1, 1.41]]);
    const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, su = t => t * t * (3 - 2 * t);
    const ruido = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = su(x - X), v = su(y - Y); return (h2(X, Y) * (1 - u) + h2(X + 1, Y) * u) * (1 - v) + (h2(X, Y + 1) * (1 - u) + h2(X + 1, Y + 1) * u) * v; };
    const crista = (x, y) => { let s = 0, a = .5, f = 1; for (let i = 0; i < 5; i++) { const g = .6 + i * 1.1, X = x * Math.cos(g) - y * Math.sin(g), Y = x * Math.sin(g) + y * Math.cos(g); s += a * (1 - Math.abs(2 * ruido(X * f + i * 17, Y * f) - 1)); a *= .5; f *= 2.1; } return s; };
    // serras: [lon, lat, lon, lat, largura em graus, altura]
    const SERRAS = [[142.9, 43.9, 142.8, 42.4, .5, .75], [144, 43.8, 145, 44.1, .3, .4], [140.9, 40.6, 140.5, 37.6, .42, .62], [140.1, 38.6, 139.4, 37.2, .4, .6], [137.6, 36.7, 137.6, 35.9, .33, 1], [138.2, 35.8, 138.1, 35.2, .3, .95], [139, 36.9, 138.4, 36.3, .4, .7], [136.8, 36.2, 136.4, 35.7, .35, .6], [135.9, 34.3, 135.8, 33.9, .4, .6], [134.6, 35.3, 131.8, 34.5, .35, .42], [134, 33.8, 133, 33.6, .35, .62], [131.1, 33.1, 131, 32.2, .4, .6]];
    const [fx, fy] = [138.728, 35.361];
    const alto = new Float32Array(L * A);
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) { const i = y * L + x; if (!terra(i)) continue;
      const lon = x / k / M.fator + M.oeste, lat = M.norte - y / k; let s = .19;
      for (const [a, c, e, f, w, h] of SERRAS) { const vx = (e - a) * M.fator, vy = f - c, qx = (lon - a) * M.fator, qy = lat - c, t = Math.max(0, Math.min(1, (qx * vx + qy * vy) / (vx * vx + vy * vy))), r = Math.hypot(qx - t * vx, qy - t * vy); s = Math.max(s, h * Math.exp(-(r * r) / (w * w)) + .1); }
      const r = Math.hypot((lon - fx) * M.fator, lat - fy), costa = 1 - Math.exp(-d[i] / 16);
      alto[i] = costa * s * (.15 + 1.05 * crista(x / 34, y / 34)) + 1.05 * Math.exp(-r / .085);
    }
    const CORES = [[0, [156, 183, 134]], [.16, [133, 166, 112]], [.34, [168, 172, 118]], [.55, [181, 150, 105]], [.8, [156, 118, 84]], [1.05, [246, 243, 238]]];
    const cor = v => { for (let i = 1; i < CORES.length; i++) if (v <= CORES[i][0]) { const [a, A1] = CORES[i - 1], [b, B1] = CORES[i], t = (v - a) / (b - a); return A1.map((q, j) => q + (B1[j] - q) * t); } return CORES.at(-1)[1]; };
    const rc = tela(), rx = rc.getContext('2d'), im = rx.createImageData(L, A);
    const H = (x, y) => alto[Math.max(0, Math.min(A - 1, y)) * L + Math.max(0, Math.min(L - 1, x))];
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) { const i = y * L + x; if (!terra(i)) continue;
      const E = 15, nx = (H(x - 1, y) - H(x + 1, y)) * E, ny = (H(x, y - 1) - H(x, y + 1)) * E, n = Math.hypot(nx, ny, 1), luz = Math.max(0, (nx * -.55 + ny * -.55 + .63) / n), c = cor(alto[i]), f = .5 + .8 * luz;
      im.data.set([c[0] * f, c[1] * f, c[2] * f * .99, 255], i * 4); }
    rx.putImageData(im, 0, 0);
    // recorte liso, borda grossa e sombra macia
    const topoC = tela(), tx = topoC.getContext('2d'); tx.save(); tx.clip(forma); tx.drawImage(rc, 0, 0); tx.restore();
    const lado = tela(), lx = lado.getContext('2d'); lx.fillStyle = '#7d7458'; for (let i = 9; i > 0; i--) { lx.save(); lx.translate(0, i); lx.fill(forma); lx.restore(); }
    const f = tela(), g = f.getContext('2d');
    for (const [blur, x, y, a] of [[34, 22, 34, .3], [9, 6, 14, .28]]) { g.save(); g.filter = `blur(${blur}px)`; g.globalAlpha = a; g.translate(x, y); g.fillStyle = '#24344a'; g.fill(forma); g.restore(); }
    g.drawImage(lado, 0, 0); g.drawImage(topoC, 0, 0);
    return f.toDataURL('image/webp', .82);
  }, [aneis, M]);
  fs.writeFileSync(path.join(__dirname, '..', 'japao.webp'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
