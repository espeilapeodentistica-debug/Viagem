// Gera um pedaço de mapa inventado (formato Mapbox Vector Tile) para testar os prédios sem internet.
const v = n => { const o = []; while (n > 127) { o.push(n % 128 + 128); n = Math.floor(n / 128); } o.push(n); return Buffer.from(o); };
const campo = (id, b) => Buffer.concat([v(id * 8 + 2), v(b.length), b]), num = (id, n) => Buffer.concat([v(id * 8), v(n)]), zz = n => n < 0 ? -2 * n - 1 : 2 * n;
function camada(nome, itens) {
  const chaves = [], valores = [], feats = itens.map(({ tipo, pts, props }) => {
    const tags = Object.entries(props).flatMap(([k, x]) => { const i = (l, y) => l.indexOf(y) < 0 ? l.push(y) - 1 : l.indexOf(y); return [i(chaves, k), i(valores, x)]; });
    let a = [0, 0]; const g = [], ir = p => { g.push(zz(p[0] - a[0]), zz(p[1] - a[1])); a = p; };
    g.push(9); ir(pts[0]); g.push((pts.length - 1) * 8 + 2); pts.slice(1).forEach(ir); if (tipo === 3) g.push(15);
    return campo(2, Buffer.concat([campo(2, Buffer.concat(tags.map(v))), num(3, tipo), campo(4, Buffer.concat(g.map(v)))]));
  });
  return campo(3, Buffer.concat([num(15, 2), campo(1, Buffer.from(nome)), ...feats, ...chaves.map(k => campo(3, Buffer.from(k))), ...valores.map(x => campo(4, typeof x === 'string' ? campo(1, Buffer.from(x)) : num(5, x))), num(5, 4096)]));
}
const caixa = (x, y, l, a) => [[x, y], [x + l, y], [x + l, y + a], [x, y + a]];
// extras: prédios a mais, como { pts, props }.
module.exports = (extras = []) => {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, predios = [], ruas = [], parques = [], Q = 256, passos = Array.from({ length: 17 }, (_, k) => k * Q);
  for (let i = 0; i < 16; i++) {
    const grande = i % 4 === 0, props = { class: grande ? 'primary' : 'minor' };
    ruas.push({ tipo: 2, pts: passos.map(k => [i * Q, k]), props }, { tipo: 2, pts: passos.map(k => [k, i * Q]), props });
    for (let j = 0; j < 16; j++) {
      const x = i * Q + 26, y = j * Q + 26;
      if ((i * 5 + j * 3) % 13 === 0) { parques.push({ tipo: 3, pts: caixa(x, y, 204, 204), props: { class: 'grass' } }); continue; }
      const cols = 2 + Math.floor(r() * 2), lins = 2 + Math.floor(r() * 3), l = 204 / cols, a = 204 / lins;
      for (let c = 0; c < cols; c++) for (let k = 0; k < lins; k++) predios.push({ tipo: 3, pts: caixa(Math.round(x + c * l), Math.round(y + k * a), Math.round(l - 8 - r() * 14), Math.round(a - 8 - r() * 14)), props: { render_height: r() < .5 ? 5 : Math.round(8 + r() * 26), render_min_height: 0 } });
    }
  }
  predios.push(...extras.map(e => ({ tipo: 3, ...e })));
  return Buffer.concat([camada('landcover', parques), camada('transportation', ruas), camada('building', predios)]);
};
