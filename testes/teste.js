// Testa o app em tamanho de celular, com respostas de internet simuladas.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { CIDADES, DESTAQUES, LOJAS, SETORES, SETOR_DA_LOJA, sugerirSetor } = require('../data.js');
const raiz = path.join(__dirname, '..'), fotos = process.env.FOTOS;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(f)] || 'text/plain' }); r.end(b); }); });
const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111;
const JAN = '4987241169658';
// Desenha um código EAN-13 no meio de uma imagem de 1280x720; sem número, só o fundo.
async function desenharCodigo(p, n, tipo) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const R = s => [...s].map(b => 1 - b).join(''), G = s => [...R(s)].reverse().join('');
  const barras = n && `101${[...n.slice(1, 7)].map((d, i) => P[n[0]][i] === 'L' ? L[d] : G(L[d])).join('')}01010${[...n.slice(7)].map(d => R(L[d])).join('')}101`;
  const s = await p.evaluate(([barras, tipo]) => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#e9e4da'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#fff'; x.fillRect(400, 250, 480, 220); x.fillStyle = '#111'; [...barras].forEach((b, i) => +b && x.fillRect(450 + i * 4, 270, 4, 180)); return c.toDataURL(tipo, .95).split(',')[1]; }, [barras, tipo]);
  return Buffer.from(s, 'base64');
}
(async () => {
  for (const c of CIDADES) for (const l of c.lugares) assert(km(c, { lat: l[2], lon: l[3] }) < 40, `${l[0]} longe de ${c.nome}`);
  for (const c of CIDADES.filter(c => c.base)) for (const l of c.lugares) assert(l && km(c, { lat: l[2], lon: l[3] }) < 4, `${l?.[0]} longe de ${c.nome}`);
  for (const l of [...SETORES.flatMap(s => s.lojas), ...Object.keys(SETOR_DA_LOJA)]) assert(LOJAS[l], `loja de setor desconhecida: ${l}`);
  for (const [i, l, s] of [['Protetor solar', '', 'skincare'], ['Removedor de maquiagem', '', 'skincare'], ['Kit de maquiagem', '', 'maquiagem'], ['Máscara de cílios', '', 'maquiagem'], ['Máscara de cabelo', 'Daikoku Drug', 'cabelo'], ['Máscara quente para os olhos', '', 'farmacia'], ['Vitamina C', '', 'skincare'], ['Vitamina D', '', 'farmacia'], ['Caneta pincel', '', 'papelaria'], ['Fone de ouvido', '', 'eletronicos'], ['Calça', '', 'roupa'], ['Presente', 'uniqlo ', 'roupa'], ['クルトガ ペン', '', 'papelaria'], ['Kit Kat', 'Don Quijote', 'diferentes']]) assert.equal(sugerirSetor(i, l), s, i);
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', geolocation: { latitude: 35.7100, longitude: 139.7950 }, permissions: ['geolocation'] }); await require('./completo.js')(ctx);
  ctx.setDefaultTimeout(12000);   // sem placa de vídeo, um quadro em 3D leva segundos
  const p = await ctx.newPage(), erros = []; let falhar = false, consultas = [], doMapa = [];
  p.on('pageerror', e => erros.push(e.message));
  const bloco = require('./bloco.js')(), semMapa = r => r.abort();
  const mapaFalso = r => { const u = r.request().url(); return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', attribution: '© OpenStreetMap', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.fulfill({ status: 204 }); };
  await ctx.route(/openfreemap/, mapaFalso);
  let semCambio = false; const cotacao = r => semCambio ? r.abort() : r.fulfill({ json: { rates: { BRL: 0.04 }, time_last_update_unix: 1798243200 } });
  await ctx.route(/er-api|frankfurter/, cotacao);
  // serviços em volta de Asakusa: o que está a mais de 600 m só vem na segunda busca
  const servicos = q => [...[[.0010, { amenity: 'toilets', access: 'customers' }], [.0005, { shop: 'convenience', name: 'ローソン', opening_hours: '24/7' }], [.0020, { shop: 'convenience', name: 'セブン-イレブン' }], [.00205, { amenity: 'atm', operator: 'セブン銀行' }], [.0010, { amenity: 'atm', operator: 'みずほ銀行' }], [.0030, { amenity: 'pharmacy', name: 'さくら薬局', dispensing: 'yes' }]].filter(([, t]) => /shop=convenience\]\(/.test(q) || /toilets|pharmacy/.test(t.amenity)), ...(/family/.test(q) ? [[.0040, { shop: 'convenience', name: 'ファミリーマート', opening_hours: '24/7' }], [.0045, { amenity: 'vending_machine', brand: 'ChargeSPOT' }]] : []), ...(/around:600/.test(q) ? [] : [[.0100, { amenity: 'toilets', opening_hours: 'Mo-Su 09:00-17:00' }], [.0090, { shop: 'chemist', name: 'マツモトキヨシ' }], [.0120, { amenity: 'drinking_water', bottle: 'yes' }], [.0110, { amenity: 'cafe', name: '<b>Café</b>', 'drinking_water:refill': 'yes', 'drinking_water:refill:network': 'mymizu' }], [.0080, { amenity: 'drinking_water', access: 'customers' }], [.0070, { amenity: 'fountain' }]])].map(([d, tags]) => ({ lat: 35.71 + d, lon: 139.795, tags }));
  // caixas para comparar as taxas: um de cada tipo, mais o que não aceita cartão de fora e o caixa dentro da loja
  const saques = q => [[.0005, { shop: 'convenience', name: 'ローソン', opening_hours: '24/7' }], [.0020, { shop: 'convenience', name: 'セブン-イレブン' }], [.00205, { amenity: 'atm', operator: 'セブン銀行' }], [.0010, { amenity: 'atm', operator: 'みずほ銀行' }], [.0015, { amenity: 'post_office', name: '浅草郵便局', 'name:en': 'Asakusa Post Office' }], [.0025, { amenity: 'bank', name: '三菱UFJ銀行' }], [.0028, { amenity: 'bank', name: '三井住友銀行' }], [.0030, { amenity: 'atm', operator: 'イオン銀行' }]].map(([d, tags]) => ({ lat: 35.71 + d, lon: 139.795, tags }));
  // os banheiros que o mapa mostra sozinho: a busca é por bloco, não em volta dela
  const sozinho = q => /amenity=toilets/.test(q) && !/around/.test(q);
  await p.route(/overpass/, r => {
    const q = new URLSearchParams(r.request().postData()).get('data');
    if (sozinho(q)) { doMapa.push(q); return r.fulfill({ json: { elements: [[35.7112, 139.7950, {}], [35.71121, 139.79501, { access: 'customers' }], [35.7095, 139.7962, { name: '<b>Parque</b>', wheelchair: 'yes', opening_hours: '24/7' }]].map(([lat, lon, t]) => ({ lat, lon, tags: { amenity: 'toilets', ...t } })) } }); }
    consultas.push(q);
    if (falhar) return r.fulfill({ status: 504 });
    const e = /amenity=toilets/.test(q) ? servicos(q) : /郵便/.test(q) ? saques(q) : /ドン/.test(q) ? [{ lat: 35.7118, lon: 139.7930, tags: { name: 'ドン・キホーテ 浅草店', 'name:en': 'Don Quijote Asakusa' } }, { center: { lat: 35.6595, lon: 139.6980 }, tags: { name: 'MEGAドン・キホーテ 渋谷本店' } }] : /マツモト/.test(q) ? [{ lat: 35.6720, lon: 139.7650, tags: { name: 'マツモトキヨシ 銀座店' } }] : /railway=station/.test(q) ? [{ lat: 35.7103, lon: 139.7955, tags: { name: '浅草', 'name:en': 'Asakusa', opening_hours: 'Mo-Fr 05:00-24:00' } }] : [];
    r.fulfill({ json: { elements: e } });
  });
  await p.route(/nominatim/, r => r.fulfill({ json: /Kyoto|Atlantida/.test(r.request().url()) ? (/Kyoto/.test(r.request().url()) ? [{ osm_id: 5, name: 'Kyoto', lat: '35.0116', lon: '135.7681', display_name: 'Kyoto, Japan' }] : []) : /Matsumoto/.test(decodeURIComponent(r.request().url())) ? [{ osm_id: 7, name: 'Matsumoto', lat: '36.238', lon: '137.972', display_name: 'Matsumoto, Nagano' }] : [{ osm_id: 9, name: '<b>Kappabashi</b>', lat: '35.7142', lon: '139.7887', display_name: 'Kappabashi, Taito' }] }));
  const foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
  const cid = () => p.locator('.cid').textContent();
  await p.goto(url);
  // primeira vez: o app pergunta a cidade; a escolha fica guardada, sem roteiro
  await p.locator('#escolha[open]').waitFor(); assert.notEqual(await p.evaluate(() => document.activeElement.id), 'q-cidade'); await foto('escolha');
  assert.deepEqual((await p.locator('[data-cidade]').evaluateAll(bs => bs.map(b => b.dataset.cidade))).slice(0, DESTAQUES.length), DESTAQUES);
  assert.equal(await p.locator('[data-cidade]').count(), CIDADES.length);
  // bairro: lugares próprios, e a visita vale também na cidade
  await p.click('[data-cidade=arashiyama]'); await p.click('[data-ir=mapa]'); await p.waitForTimeout(500); await foto('bairro'); assert(await p.getByText('Ponte Togetsukyo').count());
  const bambu = p.locator('#lugares>li', { hasText: 'Bosque de bambu de Arashiyama' }); await p.click('#btn-tamanho'); await bambu.locator('[data-visto]').click();
  await p.click('[data-trocar]'); await p.click('[data-cidade=quioto]'); assert.match(await bambu.getAttribute('class'), /visto/); await p.click('#btn-tamanho'); await bambu.locator('[data-visto]').click();
  await p.click('[data-trocar]'); await p.click('[data-cidade=osaka]'); assert.equal(await cid(), 'Osaka'); await p.reload(); assert.equal(await cid(), 'Osaka'); assert.equal(await p.locator('#escolha[open]').count(), 0);
  // filtro sem acento, em inglês, cidade fora da lista, sem resultado, nome que já existe na lista
  await p.click('[data-trocar]'); await p.fill('#q-cidade', 'toq'); assert.equal(await p.locator('[data-cidade]').count(), 1);
  await p.fill('#q-cidade', 'kyoto'); await p.press('#q-cidade', 'Enter'); assert.equal(await cid(), 'Quioto');
  await p.click('[data-trocar]'); await p.fill('#q-cidade', 'Atlantida'); await p.press('#q-cidade', 'Enter'); await p.getByText('Não encontrei essa cidade').waitFor();
  await p.fill('#q-cidade', 'Matsumoto'); await p.click('#form-cidade button'); await p.click('[data-achada="0"]'); assert.equal(await cid(), 'Matsumoto');
  await p.reload(); assert.equal(await cid(), 'Matsumoto');
  await p.click('[data-trocar]'); await p.fill('#q-cidade', 'Kyoto Japan'); await p.click('#form-cidade button'); await p.click('[data-achada="0"]'); assert.equal(await cid(), 'Quioto');
  await p.click('[data-trocar]'); await p.click('#btn-fechar'); assert.equal(await cid(), 'Quioto');
  // Japão em relevo: cada etiqueta leva à sua cidade, sem uma cobrir a outra
  await p.click('[data-trocar]'); const caixas = await p.locator('[data-ponto]').evaluateAll(bs => bs.map(b => b.getBoundingClientRect().toJSON())); assert(await p.evaluate(() => document.querySelector('#japao img').naturalWidth > 0));
  caixas.forEach((a, i) => { assert(a.left >= 0 && a.right <= 390, 'etiqueta fora da tela'); caixas.slice(i + 1).forEach(b => assert(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, 'etiquetas sobrepostas')); });
  await p.click('[data-ponto=nara]'); assert.equal(await cid(), 'Nara');
  await p.click('[data-trocar]'); await p.click('[data-cidade=toquio]'); assert.equal(await cid(), 'Tóquio');
  // roteiro: ontem Osaka, hoje Tóquio, amanhã Quioto, depois cidade fora da lista
  const data = n => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  await p.click('[data-ir=roteiro]');
  for (const [n, c] of [[1, 'quioto'], [0, 'toquio'], [-1, 'osaka'], [2, 'outra']]) {
    await p.fill('#d-data', data(n)); await p.selectOption('#d-cidade', c);
    if (c === 'outra') await p.fill('#d-outra', 'Matsumoto');
    const antes = await p.locator('#dias [data-id]').count();
    await p.click('#form-dia [type=submit]'); await p.waitForFunction(a => document.querySelectorAll('#dias [data-id]').length > a, antes);
  }
  assert.equal(await cid(), 'Tóquio', 'anotar um dia não troca a cidade');
  await p.click('#dias .hoje [data-abrir]');
  // no alto, só a cidade, em uma etiqueta pequena
  assert.equal(await p.locator('#placa').textContent(), 'Trocar de cidade: Tóquio'); assert.equal(await p.locator('#placa button').count(), 1); { const t = await p.locator('#placa .nome').boundingBox(); assert(t.height <= 40 && t.width < 140, `etiqueta grande: ${t.width} x ${t.height}`); }
  const abrirDia = async nome => { await p.click('[data-ir=roteiro]'); await p.locator('#dias li', { hasText: nome }).locator('[data-abrir]').click(); };
  await foto('roteiro');
  // compras
  const setor = async s => { await p.click('[data-ir=compras]'); if (await p.locator('#setor').isVisible()) await p.click('#btn-setores'); await p.click(`[data-setor=${s}]`); };
  await p.click('[data-ir=compras]'); assert.deepEqual(await p.locator('#lista-setores b').allTextContents(), SETORES.map(s => s.nome)); await foto('setores-vazio');
  await p.click('[data-setor=diferentes]'); await p.locator('#compras').getByText('Nenhum item').waitFor();
  for (const [i, l, o] of [['Kit Kat de matcha', 'Don Quijote', '3 pacotes'], ['Caneta', 'Loja "X" (a.b)', ''], ['Leque', '', '']]) { await p.click('#novo-item summary'); await p.fill('#c-item', i); await p.fill('#c-loja', l); await p.fill('#c-nota', o); await p.click('#form-compra [type=submit]'); }
  await p.getByText('Não achei esta loja').waitFor();
  assert.match(await p.locator('#compras .tem').textContent(), /Tem em Tóquio/); assert.equal(await p.locator('#selo').textContent(), '1');
  assert(consultas.some(q => q.includes('Loja \\"X\\" \\\\(a\\\\.b\\\\)')), 'nome de loja sem escape');
  await foto('compras');
  // lojas do setor: a da lista primeiro, com distância; as que não existem aqui ficam em uma linha
  await p.locator('#lojas-setor', { hasText: 'Não achei no mapa de Tóquio' }).waitFor(); assert.match(await p.locator('#lojas-setor [data-loja]').textContent(), /Don Quijote.*2 lojas.*Kit Kat de matcha/);
  await p.locator('#lojas-titulo').scrollIntoViewIfNeeded(); await foto('lojas-setor');
  // mudar de setor, e o setor do formulário
  const caneta = p.locator('#compras li', { hasText: 'Caneta' }); await caneta.locator('[data-opcoes]').click(); await caneta.locator('[data-mudar]').click(); await foto('mudar-setor'); await p.click('[data-para=papelaria]'); assert.equal(await p.locator('#compras li').count(), 2);
  await p.click('#btn-setores'); assert.match(await p.locator('[data-setor=diferentes]').textContent(), /2 itens1 em Tóquio/); assert.match(await p.locator('[data-setor=papelaria]').textContent(), /1 item$/); await foto('setores');
  // loja do setor que não está na lista: abre no mapa e some ao trocar o filtro
  await p.click('[data-setor=skincare]'); await p.locator('#compras').getByText('Nenhum item').waitFor(); await p.locator('[data-loja="Matsumoto Kiyoshi"] [data-mapa-loja]').click(); assert.match(await p.locator('#lugares li.ativo').textContent(), /銀座店.*Loja ·/);
  await p.click('#btn-fechar-lugar'); await p.click('[data-filtro=loja]'); assert.equal(await p.locator('#lugares', { hasText: '銀座店' }).count(), 0);
  await p.click('[data-ir=compras]'); await p.click('#novo-item summary'); await p.selectOption('#c-setor', 'papelaria'); await p.fill('#c-item', 'Item de outro setor'); await p.click('#form-compra [type=submit]'); assert.equal(await p.textContent('#setor-nome'), 'Papelaria'); assert.equal(await p.locator('#compras li').count(), 2);
  const outro = p.locator('#compras li', { hasText: 'outro setor' }); await outro.locator('[data-opcoes]').click(); await outro.locator('[data-apagar]').click();
  await p.click('[data-ir=compras]'); assert(await p.locator('#setores').isVisible(), 'tocar em Compras de novo volta aos setores'); await setor('diferentes');
  // mapa e localização
  await p.locator('#compras li', { has: p.locator('[data-ver-loja]') }).locator('[data-opcoes]').click(); await p.click('[data-ver-loja]'); assert.match(await p.locator('#lugares li.ativo').textContent(), /Asakusa/);
  await p.click('#btn-fechar-lugar'); await p.click('[data-filtro=todos]'); await p.click('#btn-local'); await p.locator('.eu').waitFor(); await p.waitForTimeout(800);
  const nomes = await p.locator('#lugares h3').allTextContents();
  assert(nomes.indexOf('Senso-ji') < nomes.indexOf('Tokyo Tower')); assert.match(nomes[0], /Quijote/); assert(await p.locator('#aviso-local').isHidden());
  assert.deepEqual(await p.locator('.pino').evaluateAll(bs => bs.map(b => [parseInt(b.textContent), b.ariaLabel])), (await p.locator('#lugares h3').allTextContents()).map((n, i) => [i + 1, n]), 'número do pino diferente da lista');
  { const e = await p.locator('.eu').boundingBox(), l = await p.locator('#lista-caixa').boundingBox(), t = await p.locator('#placa').boundingBox(); assert(e.y > t.y + t.height && e.y < l.y, 'a posição dela ficou atrás de um painel'); }
  assert(await p.evaluate(() => { const c = document.querySelector('.maplibregl-ctrl-attrib'), r = c.getBoundingClientRect(); return /OpenStreetMap/.test(c.textContent) && c.contains(document.elementFromPoint(r.right - 12, r.top + r.height / 2)); }), 'crédito do mapa coberto');
  await foto('mapa');
  await p.click('[data-filtro="vivo:estacao"]'); await p.locator('#lugares').getByText('Horário: seg-sex 05:00-24:00.').waitFor();
  // perto de mim: o mais próximo de cada serviço a partir dela, e tocar em um mostra só ele
  const servico = k => p.locator(`[data-servico=${k}]`), lugares = () => p.locator('#lugares h3').allTextContents(), todos = () => p.waitForFunction(() => document.querySelectorAll('#lugares [data-chave]').length === 5 && !perto.estado);
  consultas = []; await p.click('[data-filtro=perto]'); await todos(); await foto('perto');
  for (const [k, t] of [['banheiro', 'Banheiro1,1 km'], ['konbini', 'Konbini60 m'], ['caixa', 'Caixa60 m'], ['farmacia', 'Farmácia1 km'], ['bateria', 'Bateria440 m'], ['agua', 'Água1,2 km']]) assert.equal(await servico(k).textContent(), t);
  assert.deepEqual(await lugares(), ['Lawson', 'FamilyMart', 'Matsumoto Kiyoshi', 'Banheiro público', '<b>Café</b>']); assert.deepEqual(await p.locator('#lugares .original').allTextContents(), ['ローソン', 'ファミリーマート', 'マツモトキヨシ']); assert.match(await p.textContent('#lugares'), /Konbini e caixa eletrônico.*Aberto 24 horas\. Aceita cartão de fora do Japão\. Taxa por saque: não confirmada\./s);
  assert.equal(consultas.length, 2); assert(consultas.every(q => q.includes('35.71000,139.79500'))); assert(!consultas[1].includes('convenience'), 'procurou de novo o que já tinha achado');
  assert.deepEqual(await p.locator('.pino').evaluateAll(bs => bs.map(b => b.ariaLabel)), await lugares());
  await servico('banheiro').click(); assert.equal(await servico('banheiro').getAttribute('aria-pressed'), 'true'); assert.deepEqual(await lugares(), ['Banheiro para clientes', 'Banheiro público']); assert.match(await p.textContent('#cabeca-lista'), /só os que atendem a todos/); assert.match(await p.textContent('#lugares'), /Só para clientes.*seg-dom 09:00-17:00/s); await foto('perto-banheiro');
  // bateria para alugar: diz qual ponto é provável e abre o mapa do ChargeSPOT. Água: só onde é de graça e para todos, e o mapa do mymizu
  const oficial = () => p.getAttribute('#mapa-oficial', 'href'); assert.equal(await p.locator('#mapa-oficial').count(), 0);
  await servico('bateria').click(); assert.deepEqual(await lugares(), ['FamilyMart', 'ChargeSPOT']); assert.match(await p.textContent('#lugares'), /Bateria provável.*Confira no mapa do ChargeSPOT antes de ir\. Aberto 24 horas\..*Bateria para alugar/s); assert.equal(await oficial(), 'https://chargespot.jp/map/'); await foto('perto-bateria');
  await servico('agua').click(); assert.deepEqual(await lugares(), ['<b>Café</b>', 'Água para beber']); assert.match(await p.textContent('#lugares'), /Ponto do mymizu\./); assert.equal(await oficial(), 'https://map.mymizu.co/'); await foto('perto-agua');
  // o konbini, o caixa e a bateria na mesma loja viram um lugar só
  assert.deepEqual(await p.evaluate(() => { const antes = perto; perto = { ...antes, tipo: null, achados: { ...antes.achados, konbini: antes.achados.bateria.slice(0, 1).map(l => ({ ...l, rotulo: 'Konbini', dica: 'Aberto 24 horas.' })), caixa: antes.achados.bateria.slice(0, 1).map(l => ({ ...l, rede: 'enet', dica: 'Aberto 24 horas.' })) } }; const l = lugaresPerto(); perto = antes; return [l.length, l[1].rotulo, l[1].dica.match(/Aberto 24 horas/g).length]; }), [4, 'Konbini, caixa eletrônico e bateria provável', 1]);
  // sacar dinheiro: a taxa de cada caixa no pino, na lista e na tabela
  consultas = []; await servico('caixa').click(); await p.waitForFunction(() => filtro === 'saque' && perto.de && !perto.estado); await p.waitForTimeout(700); await foto('saque');
  assert.equal(await p.getAttribute('[data-filtro=saque]', 'aria-pressed'), 'true'); assert(consultas.every(q => !/toilets|pharmacy/.test(q))); assert(!/ローソン/.test(consultas[1] || ''), 'procurou de novo a rede que já tinha achado');
  assert.deepEqual(await lugares(), ['Lawson', 'Asakusa Post Office', '7-Eleven', 'MUFG', 'SMBC', 'Caixa Aeon Bank'], 'caixa que não aceita cartão de fora, ou o mesmo caixa duas vezes');
  assert.deepEqual(await p.locator('.pino em').allTextContents(), ['¥?', 'até ¥220', '¥?', '¥660', '¥110–220', '¥880']); assert.equal(await p.locator('.pino').nth(3).getAttribute('aria-label'), 'MUFG. Taxa: ¥660');
  const linhaTaxa = async k => (await servico(k).innerText()).replace(/\s+/g, ' ').trim();
  assert.match(await linhaTaxa('smbc'), /SMBC 310 m ¥110 ou ¥220 R\$ 4,40 ou 8,80/); assert.match(await linhaTaxa('correios'), /Até ¥220 até R\$ 8,80/); assert.match(await linhaTaxa('seven'), /7-Eleven, 220 m Não confirmada/); assert.match(await linhaTaxa('enet'), /FamilyMart, longe Não confirmada/); assert.match(await linhaTaxa('aeon'), /¥880 R\$ 35,20, a conferir/);
  await p.click('#btn-taxas'); assert.match(await p.textContent('#explica-taxas'), /IOF de 3,5%.*Taxas consultadas em 25\/12\/2026/s); await p.locator('#explica-taxas').scrollIntoViewIfNeeded(); await foto('saque-banco'); await p.click('#btn-taxas'); assert.equal(await p.locator('#explica-taxas').count(), 0);
  await servico('mufg').click(); assert.deepEqual(await lugares(), ['MUFG']); assert.equal(await p.textContent('#lugares .original'), '三菱UFJ銀行'); assert.match(await p.getAttribute('#cabeca-lista .nota a', 'href'), /^https:\/\/www\.bk\.mufg\.jp/); await servico('mufg').click(); assert.equal((await lugares()).length, 6);
  // em toda tela, os banheiros já estão no mapa, com o balão ao tocar
  const icones = () => p.evaluate(() => mapa.querySourceFeatures('banheiros').length && mapa.queryRenderedFeatures({ layers: ['banheiros'] }).length);
  await p.click('[data-filtro=todos]'); await p.evaluate(() => mapa.jumpTo({ center: [139.795, 35.71], zoom: 16, pitch: 0, bearing: 0 })); await p.waitForFunction(() => wcs.length === 2 && mapa.loaded()); await p.waitForTimeout(400); await foto('banheiros'); assert(await icones() >= 1, 'banheiro não apareceu no mapa'); assert.equal(await p.evaluate(() => wcs.filter(l => l.reserva).length), 0, 'dois banheiros no mesmo ponto');
  await p.evaluate(() => { const c = mapa.project([139.7962, 35.7095]); abrirWc({ point: c }); }); await p.locator('.balao-wc').getByText('<b>Parque</b>').waitFor(); assert.match(await p.textContent('.balao-wc'), /Acessível\. Aberto 24 horas\./); assert.match(await p.getAttribute('.balao-wc a', 'href'), /^https:\/\/www\.google\.com\/maps/); await foto('banheiro-balao'); await p.click('.balao-wc button');
  { const n = doMapa.length; await p.evaluate(() => buscarBanheiros()); await p.waitForTimeout(200); assert.equal(doMapa.length, n, 'pediu de novo os banheiros já guardados'); }
  await p.click('[data-filtro=perto]'); await todos();
  // andou 330 m: busca de novo sozinho; falha de internet: tentar de novo
  consultas = []; await ctx.setGeolocation({ latitude: 35.7130, longitude: 139.7950 }); await p.waitForFunction(() => perto.de?.lat === 35.713); await todos(); assert(consultas.length); await ctx.setGeolocation({ latitude: 35.7100, longitude: 139.7950 }); await p.waitForFunction(() => perto.de?.lat === 35.71 && !perto.estado);
  falhar = true; await p.click('[data-filtro=perto]'); await p.locator('[data-perto-de-novo]').waitFor(); assert.equal(await servico('caixa').textContent(), 'Caixa–'); falhar = false; await p.click('[data-perto-de-novo]'); await todos();
  await p.click('[data-filtro=todos]'); assert.equal(await p.textContent('#cabeca-lista'), '');
  // lugar próprio; texto externo não vira HTML
  await p.fill('#novo-lugar', 'Kappabashi'); await p.click('#form-lugar button'); await p.click('[data-i="0"]');
  assert.equal(await p.locator('#lugares h3 b').count(), 0); assert.equal(await p.evaluate(() => lugaresVisiveis().filter(l => l.meu).length), 1);
  // trocar de dia, falha de internet, cidade sem lugares prontos
  falhar = true; await abrirDia('Quioto'); assert.equal(await p.locator('.cid').textContent(), 'Quioto');
  await p.click('[data-ir=compras]'); await p.locator('#compras').getByText('Não consegui verificar').waitFor();
  await p.locator('[data-repetir-lojas]').waitFor(); falhar = false; await p.click('#compras .aberto [data-repetir]'); await p.locator('#compras .tem').waitFor();
  await abrirDia('Matsumoto'); assert.equal(await p.locator('.cid').textContent(), 'Matsumoto');
  // guarda depois de fechar; cópia e recuperação
  await p.reload(); assert.equal(await cid(), 'Matsumoto'); assert.equal(await p.evaluate(() => S.compras.length), 3);
  const copia = await p.evaluate(() => localStorage.viagem); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('#btn-fechar');
  await p.click('[data-ir=roteiro]'); await p.click('#aba-roteiro details:has(#colar) summary'); await p.fill('#colar', 'oi'); await p.click('#btn-colar'); await p.getByText('Nada foi alterado').waitFor();
  await p.fill('#colar', copia); await p.click('#btn-colar'); assert.equal(await p.locator('#dias [data-id]').count(), 4); assert.equal(await cid(), 'Matsumoto');
  // texto só com compras: soma, sem repetir nem mexer no resto
  const antes = await p.evaluate(() => JSON.parse(localStorage.viagem)), soCompras = JSON.stringify({ compras: [{ item: ' kit kat de MATCHA', loja: 'don quijote' }, { item: 'Kit Kat de matcha', loja: 'Daiso' }, { item: 'Item de teste', loja: 'Daikoku Drug', nota: 'n' }, { item: 'Item de teste', loja: 'Daikoku Drug' }] });
  await p.fill('#colar', soCompras); await p.click('#btn-colar'); await p.getByText('2 itens novos').waitFor();
  const depois = await p.evaluate(() => JSON.parse(localStorage.viagem));
  assert.deepEqual({ ...depois, compras: depois.compras.slice(0, 3) }, antes); assert.deepEqual(depois.compras.slice(3).map(c => c.loja), ['Daiso', 'Daikoku Drug']);
  await p.fill('#colar', soCompras); await p.click('#btn-colar'); await p.getByText('já estavam').waitFor(); assert.equal(await p.evaluate(() => S.compras.length), 5);
  await p.fill('#colar', '{"compras":[]}'); await p.click('#btn-colar'); await p.getByText('Nada foi alterado').waitFor(); assert.equal(await p.evaluate(() => S.compras.length), 5);
  // setor no texto colado; item antigo, sem setor, continua na lista e recebe um sugerido
  await p.fill('#colar', JSON.stringify({ compras: [{ item: 'A', setor: 'Eletrônicos' }, { item: 'B', setor: 'inventado' }] })); await p.click('#btn-colar'); await p.getByText('2 itens novos').waitFor();
  assert.deepEqual(await p.evaluate(() => S.compras.slice(-2).map(c => [c.setor, setorDe(c)])), [['eletronicos', 'eletronicos'], [undefined, 'diferentes']]);
  await p.evaluate(() => { const v = JSON.parse(localStorage.viagem); v.compras = [{ id: 'v1', item: 'Protetor solar', loja: 'Daiso', nota: '', ok: false }, { id: 'v2', item: 'Batom', loja: '', nota: '', ok: true }]; localStorage.viagem = JSON.stringify(v); }); await p.reload();
  await setor('skincare'); assert.match(await p.textContent('#compras li'), /Protetor solar/); await p.click('#btn-setores'); assert.match(await p.textContent('[data-setor=maquiagem]'), /Tudo comprado/);
  // na loja: conversor nos dois sentidos, cotação própria e sem internet
  await p.click('[data-ir=compras]'); await p.click('#aba-compras [data-lado=loja]'); await p.getByText('1.000 ienes = R$ 40,00').waitFor();
  await p.locator('#v-iene').pressSequentially('12500'); assert.equal(await p.inputValue('#v-iene'), '12.500'); assert.equal(await p.inputValue('#v-real'), '500,00'); assert.match(await p.textContent('#v-cartao'), /517,50/); await foto('loja');
  for (const [t, i] of [['1.234,50', '30.863'], ['12.50', '313'], ['1.000', '25.000'], ['', '']]) { await p.fill('#v-real', t); assert.equal(await p.inputValue('#v-iene'), i, t); }
  await p.click('#v-cotacao'); await p.fill('#v-taxa', '4'); await p.click('#form-cotacao button'); await p.getByText('Confira o valor').waitFor();
  await p.fill('#v-taxa', '50'); await p.click('#form-cotacao button'); await p.reload(); await p.click('[data-ir=compras]'); await p.click('#aba-compras [data-lado=loja]'); await p.getByText('Cotação que você digitou').waitFor();
  await p.click('#v-cotacao'); semCambio = true; await p.click('#btn-cotacao-auto'); await p.getByText('Não consegui buscar a cotação').waitFor(); assert.match(await p.textContent('#v-cotacao'), /50,00/);
  semCambio = false; await p.click('#btn-cotacao-auto'); await p.getByText('1.000 ienes = R$ 40,00').waitFor(); await p.click('#v-cotacao');
  // guia: partes, busca e tela para mostrar ao vendedor
  await p.click('[data-pt="Posso provar?"]'); assert.equal(await p.textContent('#mostrar-jp'), '試着してもいいですか？'); await foto('mostrar'); await p.click('#mostrar button');
  for (const k of ['rotulos', 'produtos', 'regras']) { await p.click(`[data-parte=${k}]`); await foto(k); const y = await p.locator('#guia').evaluate(e => e.getBoundingClientRect().top - document.querySelector('#partes').getBoundingClientRect().bottom); assert(Math.abs(y) < 12, `${k} não abre no começo: ${y}`); }
  await p.fill('#q-guia', '詰め替え'); assert.equal(await p.locator('#guia .cartao').count(), 2); await p.fill('#q-guia', 'xyz'); await p.getByText('Não achei no guia').waitFor();
  await p.fill('#q-guia', 'melano'); await p.click('#guia .cartao'); assert.equal(await p.textContent('#mostrar-jp'), 'メラノCCはありますか？'); await p.click('#mostrar button');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // código de barras: foto, digitado, sem câmera, lista de compras
  let ficha = { status: 0 }; await p.route(/openfoodfacts/, r => r.fulfill({ json: ficha }));
  await p.click('#btn-codigo'); await p.getByText('Não consegui abrir a câmera').waitFor(); await foto('sem-camera');
  await p.fill('#c-codigo', '4987241169657'); await p.click('#form-codigo button'); await p.getByText('Confira os números').waitFor();
  await p.setInputFiles('#foto-codigo', { name: 'x.png', mimeType: 'image/png', buffer: await desenharCodigo(p, '', 'image/png') }); await p.getByText('Não achei o código na foto').waitFor();
  ficha = { status: 1, product: { product_name: '<b>Melano CC</b>', brands: 'Rohto', quantity: '20 ml' } };
  await p.setInputFiles('#foto-codigo', { name: 'x.png', mimeType: 'image/png', buffer: await desenharCodigo(p, JAN, 'image/png') }); await p.getByText('<b>Melano CC</b>').waitFor(); await foto('produto');
  assert.equal(await p.locator('#p-sites a').first().getAttribute('href'), `https://www.cosme.com/products/list.php?name=${JAN}`);
  await p.click('#btn-na-lista'); assert.equal(await p.textContent('#setor-nome'), 'Skincare'); assert(await p.locator('#c-item').isVisible()); assert.equal(await p.inputValue('#c-item'), '<b>Melano CC</b>'); assert.equal(await p.inputValue('#c-nota'), `Código ${JAN}`);
  ficha = { status: 0 }; await p.click('[data-ir=compras]'); await p.click('#aba-compras [data-lado=loja]'); await p.click('#btn-codigo'); await p.fill('#c-codigo', '4987241 168583'); await p.click('#form-codigo button'); await p.getByText('Veja o produto nos sites abaixo').waitFor();
  await p.click('#btn-outro'); await p.fill('#c-codigo', '2000000000008'); await p.click('#form-codigo button'); await p.getByText('Código próprio da loja').waitFor(); assert.equal(await p.locator('#p-sites a').count(), 0); await p.click('#btn-codigo-fechar');
  // câmera de mentira, com o código filmado
  const filme = path.join(require('os').tmpdir(), `codigo-${process.pid}.mjpeg`); fs.writeFileSync(filme, await desenharCodigo(p, JAN, 'image/jpeg'));
  const bc = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${filme}`] });
  const cc = await bc.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'], serviceWorkers: 'block' }), k = await cc.newPage(); k.on('pageerror', e => erros.push(e.message)); await require('./completo.js')(cc);
  await cc.route(/^https:/, r => r.abort()); await k.goto(url); await k.click('[data-cidade=toquio]'); await k.click('[data-ir=compras]'); await k.click('#aba-compras [data-lado=loja]'); await k.click('#btn-codigo');
  await k.waitForFunction(() => document.querySelector('#video').videoWidth > 0); if (fotos) await k.screenshot({ path: path.join(fotos, 'camera.png') });
  await k.getByText(`Código ${JAN}`).waitFor({ timeout: 15000 }); assert.equal(await k.evaluate(() => camera), null, 'câmera ficou ligada');
  await k.click('#btn-outro'); await k.click('#btn-codigo-fechar'); await k.waitForTimeout(800); assert.equal(await k.evaluate(() => camera), null); assert.equal(await k.locator('#codigo[open]').count(), 0);
  await bc.close(); fs.unlinkSync(filme);
  // longe do Japão
  await ctx.setGeolocation({ latitude: -23.55, longitude: -46.63 }); await p.click('[data-ir=mapa]'); await p.click('#btn-local'); await p.getByText('Você está a').waitFor();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await p.setViewportSize({ width: 340, height: 600 }); await foto('pequeno');
  assert.deepEqual(erros, []);
  // sem internet, com o app já aberto uma vez
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }), q = await c2.newPage(); await require('./completo.js')(c2); await c2.route(/openfreemap/, mapaFalso); await c2.route(/er-api|frankfurter/, cotacao);
  await q.goto(url); await q.evaluate(() => navigator.serviceWorker.ready); await q.waitForTimeout(500); await c2.setOffline(true); await q.reload();
  assert.equal(await q.locator('.cid').textContent(), 'Tóquio');
  await q.click('[data-cidade=toquio]'); await q.click('[data-ir=compras]'); await q.click('#aba-compras [data-lado=loja]'); await q.fill('#v-iene', '1000'); assert.equal(await q.inputValue('#v-real'), '40,00'); assert(await q.locator('#guia .cartao').count() > 30);
  // lugares cobertos, com o celular no horário do Brasil e 9h30 de 30/12 no Japão
  const cw = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' }), w = await cw.newPage(); w.on('pageerror', e => erros.push(e.message)); await require('./completo.js')(cw); cw.setDefaultTimeout(6000);
  await cw.route(/^https:/, r => r.abort()); await cw.route(/openfreemap/, mapaFalso);
  await cw.route(/overpass/, r => { const c = new URLSearchParams(r.request().postData()).get('data'); r.fulfill({ json: { elements: /aquarium/.test(c) ? [{ lat: 34.6860, lon: 135.8360, tags: { name: '奈良国立博物館', 'name:en': 'Nara National Museum', tourism: 'museum' } }] : /amenity=toilets/.test(c) ? [{ lat: 34.6851, lon: 135.8430, tags: { amenity: 'toilets' } }, { lat: 35.6815, lon: 139.7671, tags: { shop: 'convenience', name: 'ローソン' } }] : /郵便/.test(c) ? [{ lat: 35.6815, lon: 139.7671, tags: { shop: 'convenience', name: 'ファミリーマート' } }, { lat: 35.6820, lon: 139.7671, tags: { amenity: 'post_office', name: '郵便局' } }] : [] } }); });
  await w.clock.setFixedTime('2026-12-30T00:30:00Z'); await w.addInitScript(d => { localStorage.viagem ||= d; }, JSON.stringify({ aqui: { cidade: 'toquio' }, dias: [{ id: 'n', data: '2027-01-02', cidade: 'nara', nota: '' }], compras: [], cidades: [], extras: {}, vistos: {} }));
  const nomesW = () => w.locator('#lugares h3').allTextContents(), irPara = async c => { await w.click('[data-trocar]'); await w.click(`[data-cidade=${c}]`); };
  const fotoW = n => fotos && w.screenshot({ path: path.join(fotos, `${n}.png`) });
  await w.goto(url); await w.click('[data-ir=mapa]'); await w.locator('.pino').first().waitFor();
  await w.click('[data-filtro=coberto]'); assert.equal(await w.locator('[data-filtro=coberto]').getAttribute('aria-pressed'), 'true'); assert((await nomesW()).includes('Tokyo Skytree')); await w.getByText('Entre 29/12 e 4/1').waitFor(); await fotoW('cobertos');
  const conhecidos = new Set(CIDADES.flatMap(c => c.lugares.map(l => l[0]))); assert.deepEqual((await w.evaluate(() => Object.keys(COBERTOS))).filter(n => !conhecidos.has(n)), [], 'lugar coberto que não está em data.js');
  // sem localização: serviços em volta do centro, e avisa
  await w.click('[data-filtro=perto]'); await w.getByText('Sem a sua localização').waitFor(); await w.locator('#lugares').getByText('ローソン').waitFor(); assert.equal(await w.locator('[data-servico=farmacia]').textContent(), 'FarmáciaLonge');
  await w.click('[data-filtro=saque]'); await w.locator('#lugares').getByText('De 1/1 às 21h a 2/1 às 7h, os caixas E-net param.').waitFor(); assert.match(await w.textContent('#lugares'), /De 31\/12 a 3\/1, fecha às 21h ou antes/); await w.click('#btn-taxas');
  await w.setViewportSize({ width: 340, height: 600 }); await w.waitForTimeout(300); await fotoW('pequeno-saque'); assert.equal(await w.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#placa,#lista-caixa,#taxas,#taxas button')].some(x => x.scrollWidth > x.clientWidth)), false, 'a tabela de taxas não cabe'); await w.setViewportSize({ width: 390, height: 844 }); await w.click('[data-filtro=perto]'); await w.locator('#lugares').getByText('ローソン').waitFor();
  await w.setViewportSize({ width: 340, height: 600 }); await w.waitForTimeout(300); await fotoW('pequeno'); assert.equal(await w.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#placa,#lista-caixa')].some(x => x.scrollWidth > x.clientWidth)), false);
  { const t = await w.locator('#placa').boundingBox(), l = await w.locator('#lista-caixa').boundingBox(); assert(l.y - t.y - t.height > 50, `sobra pouco mapa em tela pequena: ${l.y - t.y - t.height}`); } await w.setViewportSize({ width: 390, height: 844 });
  // com poucos lugares prontos, completa com museus do mapa
  await w.click('[data-ir=roteiro]'); await w.click('#dias [data-abrir]'); await w.click('[data-filtro=coberto]'); await w.locator('#lugares').getByText('Nara National Museum').waitFor(); assert((await nomesW()).includes('Todai-ji'));
  // em outra cidade do Japão, "Perto de mim" conta a partir dela, e os outros filtros a partir do centro
  await cw.grantPermissions(['geolocation']); await cw.setGeolocation({ latitude: 34.6851, longitude: 135.8420 }); await irPara('toquio'); await w.click('[data-filtro=perto]'); await w.waitForFunction(() => /90 m/.test(document.querySelector('[data-servico=banheiro]').textContent)); assert(await w.locator('#aviso-local').isHidden());
  await w.click('[data-filtro=todos]'); await w.getByText('Você está a').waitFor(); await cw.close();
  // mapa 3D: o prédio de cada lugar com pino e de cada loja da lista fica pintado de vinho
  const dados = { aqui: { cidade: 'shibuya' }, dias: [], compras: [{ id: 'a', item: 'Kit Kat', loja: 'Don Quijote', nota: '', ok: false }], cidades: [], extras: {}, vistos: {} };
  const abrir = async rota => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), g = await c.newPage(); g.on('pageerror', e => erros.push(e.message)); await require('./completo.js')(c);
    await c.route(/openfreemap/, mapaFalso); await c.route(/er-api|frankfurter/, cotacao); await c.route(/tile\.openstreetmap/, semMapa); await c.route(/overpass/, r => r.fulfill({ json: { elements: sozinho(new URLSearchParams(r.request().postData()).get('data')) ? banheiros3d : [{ lat: 35.6595, lon: 139.6980, tags: { name: 'Don Quijote' } }] } })); if (rota) await c.route(rota, semMapa);
    await g.addInitScript(d => { localStorage.viagem ||= d; }, JSON.stringify(dados)); await g.goto(url); await g.click('[data-ir=mapa]'); return g;
  };
  const banheiros3d = [[.0008, .0006], [-.0011, -.0009], [.0016, -.0013], [-.0006, .0017], [.0004, -.0021]].map(([a, o]) => ({ lat: 35.6595 + a, lon: 139.6980 + o, tags: { amenity: 'toilets' } }));
  const loja = '35.6595,139.698', pintado = (g, k, v = true) => g.waitForFunction(([k, v]) => predios?.estado?.predios > 100 && predios.topos.has(k) === v, [k, v]);
  const g = await abrir(); await pintado(g, loja); assert(await g.evaluate(() => ['Shibuya 109', 'Cruzamento de Shibuya', 'Shibuya Sky', 'Shibuya Parco'].every(n => { const l = lugaresFixos().find(l => l.nome === n); return predios.topos.has(`${l.lat},${l.lon}`); })), 'um lugar do mapa ficou sem prédio pintado'); await g.waitForTimeout(1500); if (fotos) await g.screenshot({ path: path.join(fotos, '3d.png') });
  const semIcones = v => g.evaluate(async v => { mapa.setLayoutProperty('banheiros', 'visibility', v ? 'none' : 'visible'); await new Promise(ok => setTimeout(ok, 300)); }, v);   // o mini ícone do banheiro também tem vinho
  const vinho = async () => { await semIcones(true); const s = (await g.locator('#mapa canvas').screenshot({ style: 'body *{visibility:hidden!important}#mapa canvas{visibility:visible!important}' })).toString('base64'); await semIcones(false); return g.evaluate(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 70 && d[k + 1] < d[k] * .5 && d[k + 2] < d[k] * .6) n++; return n; }, s); };
  assert(await vinho() > 250, 'o prédio da loja não apareceu');
  // os banheiros já aparecem, sem tocar em nada, com o prédio pintado e o ícone no telhado
  await g.waitForFunction(() => predios.estado.azuis === 4 && mapa.queryRenderedFeatures({ layers: ['banheiros'] }).length >= 4); assert.equal(await g.evaluate(() => predios.tetos.size), 4, 'o banheiro do parque não pinta prédio');
  // o celular descarta e devolve o desenho
  await g.evaluate(async () => { const x = mapa.getCanvas().getContext('webgl2').getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 300)); x.restoreContext(); }); await g.waitForTimeout(2500); assert(await vinho() > 250, 'o 3D não voltou');
  // comprado: apaga o destaque; 2D e 3D
  await g.click('[data-ir=compras]'); await g.click('[data-setor=diferentes]'); await g.click('#compras input'); await g.click('[data-ir=mapa]'); await pintado(g, loja, false); assert(await g.evaluate(() => predios.estado.acesos > 3), 'os lugares continuam pintados'); assert(await g.evaluate(() => predios.estado.carros > 0 && predios.estado.gente > 0));
  await g.click('#btn-3d'); assert.equal(await g.evaluate(() => mapa.getPitch()), 0); await g.evaluate(() => mapa.jumpTo({ center: [139.698, 35.6595], zoom: 16 })); await g.waitForFunction(() => mapa.queryRenderedFeatures({ layers: ['banheiros-predios'] }).length >= 3 && mapa.queryRenderedFeatures({ layers: ['destaques'] }).length >= 3); await g.waitForTimeout(400); if (fotos) await g.screenshot({ path: path.join(fotos, '2d-banheiros.png') }); await g.reload(); await g.click('[data-ir=mapa]'); assert.match(await g.locator('#btn-3d').textContent(), /3D/); await g.click('#btn-3d'); await g.waitForFunction(() => mapa.getPitch() > 40 && predios?.estado);
  // prédio que o mapa corta em pedaços ou desenha em partes: pinta tudo, e só ele; templo baixo fica com a altura real
  {
    const N = 2 ** 14, tx = Math.floor((139.698 + 180) / 360 * N), my = Math.asinh(Math.tan(35.6595 * Math.PI / 180)), ty = Math.floor((1 - my / Math.PI) / 2 * N);
    const ll = (x, y) => ({ lon: (tx + x / 4096) / N * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + y / 4096) / N))) * 180 / Math.PI });
    let q = null; for (let i = 5; i < 11 && !q; i++) for (let j = 5; j < 11; j++) if ((i * 5 + j * 3) % 13 === 0) { q = [i * 256 + 26, j * 256 + 26]; break; }   // um parque vazio
    const cx = (x, y, l, a) => [[q[0] + x, q[1] + y], [q[0] + x + l, q[1] + y], [q[0] + x + l, q[1] + y + a], [q[0] + x, q[1] + y + a]], pr = h => ({ render_height: h, render_min_height: 0 });
    const outro = require('./bloco.js')([{ pts: cx(10, 10, 40, 30), props: pr(9) }, { pts: cx(45, 10, 40, 30), props: pr(9) }, { pts: cx(86, 10, 30, 30), props: pr(9) }, { pts: cx(120, 120, 60, 60), props: { ...pr(60), hide_3d: 1 } }, { pts: cx(120, 120, 28, 60), props: pr(20) }, { pts: cx(150, 120, 28, 60), props: pr(60) }]);
    const t = ll(q[0] + 30, q[1] + 25), u = ll(q[0] + 130, q[1] + 150), c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), h = await c.newPage(); h.on('pageerror', e => erros.push(e.message)); await require('./completo.js')(c);
    await c.route(/^https/, semMapa); await c.route(/openfreemap/, r => /teste\/14/.test(r.request().url()) ? r.fulfill({ body: outro, contentType: 'application/x-protobuf' }) : mapaFalso(r));
    await h.addInitScript(d => { localStorage.viagem ||= d; }, JSON.stringify({ ...dados, compras: [], extras: { shibuya: [{ nome: 'Templo', tipo: 'ver', ...t }, { nome: 'Torre', tipo: 'ver', ...u }] } })); await h.goto(url); await h.click('[data-ir=mapa]');
    await h.waitForFunction(() => predios?.estado); const antes = await h.evaluate(([t, u]) => { mapa.jumpTo({ center: [t.lon, t.lat], zoom: 17 }); destacar([]); return [t, u]; }, [t, u]); await h.waitForFunction(() => predios.estado.acesos === 0);
    const pinta = async l => { await h.evaluate(l => destacar([{ tipo: 'ver', meu: true, ...l }]), l); await h.waitForFunction(l => predios.topos.has(`${l.lat},${l.lon}`), l); return h.evaluate(l => [predios.estado.acesos, predios.estado.ricos, predios.topos.get(`${l.lat},${l.lon}`).alto], l); };
    assert.deepEqual(await pinta(antes[0]), [2, 0, 9]); assert.deepEqual(await pinta(antes[1]), [2, 0, 60]); await c.close();
  }
  // sem o three.js ou sem o mapa principal, volta ao mapa plano
  for (const r of [/vendor\/three/, /planet$/]) { const h = await abrir(r); await h.locator('#btn-3d').waitFor({ state: 'hidden' }); assert.equal(await h.evaluate(() => mapa.getPitch()), 0); await h.waitForFunction(() => wcs.length === 5 && !!mapa.getLayer('banheiros'), null, { timeout: 15000 }); }
  // ícones: nenhum desenho repetido, e cada cidade, setor, filtro e grupo do guia tem o seu
  const { ICONES } = require('../icones.js'), G = require('../guia.js').GUIA;
  assert.equal(await p.evaluate(() => Object.keys(ICONES).length - new Set(Object.values(ICONES).map(i => i.slice(0, 2).join('|'))).size), 0, 'ícone repetido');
  const comIcone = [...CIDADES.map(c => c.id), ...SETORES.map(s => s.id), ...Object.values(G.regras).flat().map(r => r[0]), ...['frases', 'rotulos', 'produtos', 'regras'].flatMap(p => [p, ...Object.keys(G[p]).map(n => `${p}: ${n}`)])];
  assert.deepEqual(comIcone.filter(n => !ICONES[n]), []);
  await p.setViewportSize({ width: 360, height: 740 }); await p.click('[data-ir=mapa]');
  assert.deepEqual(await p.evaluate(() => { $('#btn-local span').textContent = 'Localizando…'; const b = [...document.querySelectorAll('.flutua:not([hidden])')].map(e => [e.querySelectorAll('.ic').length, e.getBoundingClientRect().right <= innerWidth - 10]); $('#btn-local span').textContent = 'Onde estou'; return b; }), [[1, true], [1, true], [1, true]], 'botões do mapa cabem em 360 px, cada um com um ícone');
  assert.equal(await p.locator('nav .ic').count(), 4); assert.equal(await p.locator('#filtros button').count(), await p.locator('#filtros .ic').count());
  assert.deepEqual(erros, []);
  await b.close(); srv.close(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
