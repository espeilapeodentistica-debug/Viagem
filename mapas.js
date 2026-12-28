// Mapas para usar sem internet. Todo pedido do mapa passa por aqui: primeiro o que está guardado, depois a internet.
// Carrega antes do app.js, porque o mapa já nasce usando pedirMapa.
'use strict';
const GUARDADOS = 'mapas-guardados-v1', OFM = 'https://tiles.openfreemap.org/';
// Limites do OpenFreeMap para guardar um pedaço do mapa (openfreemap.org/tos, 19/12/2026): até 3.000 blocos e 50 MB
// por download, 4 pedidos por vez, e cada download começado pela pessoa. Aqui paramos um pouco antes.
const LIMITE_MAPA = { blocos: 2900, bytes: 45e6, juntos: 4 };
const FONTES_MAPA = ['Noto Sans Regular', 'Noto Sans Bold'].flatMap(f => ['0-255', '256-511', '8192-8447', '12288-12543', '65280-65535'].map(i => `${f}/${i}`));
// O endereço dos blocos muda quando o OpenFreeMap atualiza o mapa; o que está guardado vale para qualquer versão.
const chaveMapa = u => new URL(decodeURIComponent(u).replace(/^.*?\/(fonts\/.+|\d+\/\d+\/\d+)\.pbf$/, 'mapa-guardado/$1').replace(/^https:.*\/planet$/, 'mapa-guardado/planet'), location.href).href;
const cofreMapa = () => caches.open(GUARDADOS);
const guardarBloco = (c, u, dados, tipo = 'application/x-protobuf') => c.put(chaveMapa(u), new Response(dados, { headers: { 'content-type': tipo } }));

// ---------- pedidos do mapa ----------
const pedirMapa = url => url.startsWith(OFM) ? { url: url.replace('https:', 'mapa:') } : { url };
async function descricaoMapa(signal) {
  const c = await cofreMapa().catch(() => null), g = await c?.match(chaveMapa(`${OFM}planet`)).then(r => r?.json());
  const rede = fetch(`${OFM}planet`, { signal }).then(async r => { if (!r.ok) throw new Error(r.status); const j = await r.json(); if (c) guardarBloco(c, `${OFM}planet`, JSON.stringify(j), 'application/json').catch(() => { }); return j; });
  return g ? Promise.race([rede.catch(() => g), new Promise(ok => setTimeout(ok, 3000, g))]) : rede;
}
try {
  maplibregl.addProtocol('mapa', async (p, ctrl) => {
    const u = p.url.replace('mapa:', 'https:'), letra = /\/fonts\//.test(u);
    if (p.type === 'json') return { data: await descricaoMapa(ctrl.signal) };
    const c = await cofreMapa().catch(() => null), g = await c?.match(chaveMapa(u)); if (g) return { data: await g.arrayBuffer() };
    try {
      const r = await fetch(u, { signal: ctrl.signal }); if (!r.ok) throw Object.assign(new Error(`Mapa: ${r.status}`), { status: r.status });
      const data = await r.arrayBuffer(); if (letra && c) await guardarBloco(c, u, data.slice(0)).catch(() => { });
      return { data };
    } catch (e) { if (letra) return { data: new ArrayBuffer(0) }; throw e; }   // sem a letra, o bloco aparece sem o nome; um erro aqui apagaria o bloco inteiro
  });
} catch { /* sem mapa neste aparelho */ }

// ---------- quais blocos guardar ----------
const paraBloco = (z, { lat, lon }) => { const n = 2 ** z; return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n]; };
const meioDoBloco = (z, x, y) => { const n = 2 ** z; return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / n))) * 180 / Math.PI, lon: (x + .5) / n * 360 - 180 }; };
// De longe (zoom até 13), a cidade inteira; de perto (14, onde estão ruas e prédios), primeiro em volta dos lugares da lista.
function blocosDe(c) {
  const locais = [c, ...c.lugares.map(([, , lat, lon]) => ({ lat, lon })), ...(S.extras[c.id] || [])], r = new Map();
  const volta = (z, p, m) => {
    const [x, y] = paraBloco(z, p), k = m / (40075017 * Math.cos(p.lat * Math.PI / 180) / 2 ** z);
    for (let i = Math.floor(x - k); i <= x + k; i++) for (let j = Math.floor(y - k); j <= y + k; j++) r.set(`${z}/${i}/${j}`, [z, i, j]);
  };
  for (let z = 0; z < 8; z++) volta(z, c, 0);
  for (let z = 8; z < 14; z++) { volta(z, c, Math.max(c.raio, 40075017 * Math.cos(c.lat * Math.PI / 180) / 2 ** z / 2)); for (const l of locais) volta(z, l, 500); }
  const longe = [...r.keys()]; volta(14, c, c.raio); for (const l of locais) volta(14, l, 1500);
  const perto = [...r].filter(([k]) => k.startsWith('14/')).map(([k, b]) => { const m = meioDoBloco(...b); return [k, Math.min(...locais.map(l => metros(l, m)))]; }).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  return [...longe, ...perto];
}

// ---------- guardar e apagar ----------
let mapasGuardados = null, guardandoMapa = null, filaMapas = [], erroMapa = {};   // guardandoMapa: { id, parte, parar }
const mapasLidos = () => mapasGuardados ||= ler('viagem-mapas', {});
const anotarMapa = (id, v) => { if (v) mapasLidos()[id] = v; else delete mapasLidos()[id]; gravar('viagem-mapas', mapasLidos()); };
async function baixarMapa(c, ctrl, andou) {
  const d = await descricaoMapa(ctrl.signal), cofre = await cofreMapa(), blocos = blocosDe(c), visto = await caches.open('mapa-v1');
  const fila = [...FONTES_MAPA.map(f => `${OFM}fonts/${encodeURI(f)}.pbf`), ...blocos.map(k => { const [z, x, y] = k.split('/'); return d.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y); })];
  let i = 0, feitos = 0, novos = 0, rede = 0, bytes = 0, cheio = false;
  const um = async () => {
    while (i < fila.length && !cheio) {
      ctrl.signal.throwIfAborted(); const u = fila[i++], tem = await cofre.match(chaveMapa(u)) || await visto.match(u); let b;
      if (tem) b = await tem.arrayBuffer();
      else {
        if (novos >= LIMITE_MAPA.blocos || rede >= LIMITE_MAPA.bytes) { cheio = true; return; }
        novos++; const r = await fetch(`${u}#guardar`, { cache: 'no-store', signal: ctrl.signal }); if (!r.ok && r.status !== 404) throw new Error(r.status);
        b = r.ok ? await r.arrayBuffer() : new ArrayBuffer(0); rede += +r.headers.get('content-length') || b.byteLength;
      }
      bytes += b.byteLength; await guardarBloco(cofre, u, b); andou(++feitos / fila.length);
    }
  };
  await Promise.all(Array.from({ length: LIMITE_MAPA.juntos }, um));
  return { em: Date.now(), bytes, ...(cheio ? { falta: 1 } : {}) };
}
async function guardarMapas() {
  if (guardandoMapa) return;
  let tela; try { tela = await navigator.wakeLock?.request('screen'); } catch { /* a tela pode apagar */ }
  while (filaMapas.length) {
    const c = cidade(filaMapas.shift()); if (!c) continue;
    const ctrl = new AbortController(); guardandoMapa = { id: c.id, parte: 0, parar: () => ctrl.abort() }; desenharMapas();
    try {
      anotarMapa(c.id, await baixarMapa(c, ctrl, n => { guardandoMapa.parte = n; andamentoMapa(); }));
      for (const loja of lojasPedidas()) if (!ctrl.signal.aborted && !lojaEmDia(cacheLojas[chaveLoja(loja, c)])) await buscarLoja(loja, c).catch(() => { });   // as lojas da lista dela nessa cidade
    } catch (e) {
      const parou = ctrl.signal.aborted; ctrl.abort();
      erroMapa[c.id] = parou ? '' : e.name === 'QuotaExceededError' ? 'Não há espaço livre no celular para este mapa.' : 'A internet falhou no meio. O que já veio está guardado: toque em Guardar o resto.';
      if (guardandoMapa.parte && !mapasLidos()[c.id]) anotarMapa(c.id, { em: Date.now(), bytes: 0, falta: 1 });
    }
    guardandoMapa = null; desenharMapas();
  }
  tela?.release().catch(() => { }); desenhar();
}
async function apagarMapa(c) {
  anotarMapa(c.id, null); desenharMapas(); const outros = Object.keys(mapasLidos()).map(cidade).filter(Boolean);
  if (!outros.length) return caches.delete(GUARDADOS);
  const usados = new Set(outros.flatMap(blocosDe)), cofre = await cofreMapa();
  for (const k of blocosDe(c)) if (!usados.has(k)) await cofre.delete(new URL(`mapa-guardado/${k}`, location.href).href);
}

// ---------- tela ----------
const megas = n => `${Math.max(1, Math.round(n / 1e6))}\u00a0MB`;
// As cidades do roteiro; sem roteiro, as de destaque.
const cidadesDosMapas = () => [...new Set([...(diasEmOrdem().length ? diasEmOrdem().map(d => d.cidade) : DESTAQUES.filter(id => !cidadeFora({ id }))), atual.id, ...Object.keys(mapasLidos()), ...filaMapas, ...(guardandoMapa ? [guardandoMapa.id] : [])])].map(cidade).filter(Boolean);
function linhaMapa(c) {
  const m = mapasLidos()[c.id], indo = guardandoMapa?.id === c.id, espera = filaMapas.includes(c.id);
  const texto = indo ? 'Guardando…' : espera ? 'Na fila' : !m ? 'Ainda não guardado' : m.falta ? `Só uma parte${m.bytes ? `, ${megas(m.bytes)}` : ''}` : `Guardado, ${megas(m.bytes)}`;
  const acoes = indo || espera ? [['parar', 'Parar']] : !m ? [['guardar', 'Guardar mapa']] : [...(m.falta ? [['guardar', 'Guardar o resto']] : []), ['apagar', 'Apagar']];
  return `<li data-mapa="${esc(c.id)}">${iconeCidade(c.id)}<div><h3>${esc(c.nome)}</h3><p>${texto}</p></div><div class="acoes">${acoes.map(([o, n]) => `<button type="button" data-fazer="${o}" aria-label="${n}: ${esc(c.nome)}">${n}</button>`).join('')}</div>${indo ? '<progress max="1" value="0"></progress>' : ''}${erroMapa[c.id] ? `<p class="aviso" role="status">${erroMapa[c.id]}</p>` : ''}</li>`;
}
let telaMapas = '';
function desenharMapas() {
  const ls = cidadesDosMapas(), resto = cidadesNaEscolha().filter(c => !ls.includes(c));
  const tela = `<h2>${icone('sem-internet')}Usar sem internet</h2><p>O roteiro, as frases, as listas e as reservas já abrem sem sinal. O mapa precisa ser guardado antes, cidade por cidade, de preferência no Wi-Fi.</p>
    <ul>${ls.map(linhaMapa).join('')}</ul>
    ${resto.length ? `<label for="outro-mapa">Guardar o mapa de outra cidade</label><select id="outro-mapa"><option value="">Escolha a cidade</option>${resto.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select>` : ''}`;
  if (tela !== telaMapas) $('#mapas-caixa').innerHTML = telaMapas = tela;   // só redesenha o que mudou, para não tirar o foco
  andamentoMapa(); desenharSemRede();
}
function andamentoMapa() {
  const l = guardandoMapa && document.querySelector('#mapas-caixa progress'); if (!l) return;
  l.value = guardandoMapa.parte; l.parentElement.querySelector('p').textContent = guardandoMapa.parte < 1 ? `${Math.floor(guardandoMapa.parte * 100)}%. Deixe o app aberto.` : 'Procurando suas lojas…';
}
function desenharSemRede() {
  const m = mapasLidos()[atual.id];
  avisar('#sem-rede', navigator.onLine ? '' : m ? `Sem internet. O mapa de ${atual.nome} está guardado neste celular.` : `Sem internet, e o mapa de ${atual.nome} não foi guardado. A lista e as distâncias funcionam.`);
  $('#sem-rede').classList.toggle('fala', !m);   // com o quadro recolhido, só aparece se faltar o mapa
}
function pedirGuardar(id) {
  erroMapa[id] = navigator.onLine ? '' : 'Conecte o celular à internet para guardar o mapa.';
  if (navigator.onLine && !filaMapas.includes(id) && guardandoMapa?.id !== id) { filaMapas.push(id); navigator.storage?.persist?.(); guardarMapas(); }
  desenharMapas();
}
addEventListener('DOMContentLoaded', async () => {   // depois do app.js
  $('#mapas-caixa').onclick = e => {
    const b = e.target.closest('[data-fazer]'); if (!b) return; const id = b.closest('[data-mapa]').dataset.mapa, o = b.dataset.fazer;
    if (o === 'guardar') return pedirGuardar(id);
    if (o === 'apagar') return apagarMapa(cidade(id));
    if (guardandoMapa?.id === id) guardandoMapa.parar(); else { filaMapas = filaMapas.filter(x => x !== id); desenharMapas(); }
  };
  $('#mapas-caixa').onchange = e => { if (e.target.id === 'outro-mapa' && e.target.value) pedirGuardar(e.target.value); };
  addEventListener('offline', desenharSemRede); addEventListener('online', () => { desenharSemRede(); verificarLojas(); });
  // O sistema pode ter apagado os mapas para liberar espaço: confere pelo bloco do centro.
  const cofre = await cofreMapa().catch(() => null);
  for (const id of Object.keys(mapasLidos())) { const c = cidade(id); if (!c || !await cofre?.match(new URL(`mapa-guardado/13/${paraBloco(13, c).map(Math.floor).join('/')}`, location.href).href)) anotarMapa(id, null); }
  desenharMapas();
});
