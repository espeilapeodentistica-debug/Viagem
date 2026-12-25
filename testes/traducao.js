// Testa os nomes em japonês com a tradução e o botão Traduzir, no iPhone, no Android e no computador, com e sem internet.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const { CIDADES, LOJAS } = require('../data.js'), { NOMES, REDES, nomesOsm, separarNome, emJapones } = require('../nomes.js');
const fotos = process.env.FOTOS;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
(async () => {
  // todo lugar pronto e toda loja conhecida têm o nome da placa, e nenhum nome sobra
  const lugares = new Set(CIDADES.flatMap(c => c.lugares.map(l => l[0])));
  assert.deepEqual([...lugares].filter(n => !emJapones(NOMES[n]?.[0])), []); assert.deepEqual(Object.keys(NOMES).filter(n => !lugares.has(n)), []);
  assert.deepEqual(Object.keys(LOJAS).filter(l => !REDES.some(r => r[0] === l && emJapones(r[1]))), []); assert.deepEqual(CIDADES.filter(c => !emJapones(c.jp)).map(c => c.id), []);
  for (const [t, padrao, certo] of [
    [{ name: 'ドン・キホーテ 浅草店', 'name:en': 'Don Quijote Asakusa' }, '', { nome: 'Don Quijote Asakusa', jp: 'ドン・キホーテ 浅草店' }], [{ name: 'MEGAドン・キホーテ 渋谷本店' }, '', { nome: 'Don Quijote', jp: 'MEGAドン・キホーテ 渋谷本店' }],
    [{ name: '銀座ライオン' }, '', { nome: '銀座ライオン' }], [{ name: '渋谷ロフト' }, 'Loft', { nome: 'Loft', jp: '渋谷ロフト' }], [{ name: '京都中央郵便局' }, 'Correios', { nome: 'Correio', jp: '京都中央郵便局' }], [{ name: 'Starbucks' }, '', { nome: 'Starbucks' }], [{}, 'Konbini', { nome: 'Konbini' }],
  ]) assert.deepEqual(nomesOsm(t, padrao), certo);
  assert.deepEqual(separarNome({ nome: 'Don Quijote Asakusa (ドン・キホーテ 浅草店)', lat: 1 }), { nome: 'Don Quijote Asakusa', lat: 1, jp: 'ドン・キホーテ 浅草店' });   // guardado por versões antigas

  const srv = await require('./servidor.js')(), b = await chromium.launch(), bloco = require('./bloco.js')(), erros = [];
  const abrir = async (userAgent, { sw = 'block', largura = 390, dados } = {}) => {
    const c = await b.newContext({ viewport: { width: largura, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', userAgent, serviceWorkers: sw }); c.setDefaultTimeout(8000);
    await c.route(/^https:/, r => /nominatim/.test(r.request().url()) ? r.fulfill({ json: [{ osm_id: 9, name: 'Kappabashi', namedetails: { name: '合羽橋道具街', 'name:en': 'Kappabashi' }, lat: '35.7140', lon: '139.7880', display_name: 'Kappabashi, Taito, Tóquio' }] })  : /planet$/.test(r.request().url()) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } })
      : /teste\//.test(r.request().url()) ? r.fulfill({ body: /\/14\//.test(r.request().url()) ? bloco : Buffer.alloc(0), contentType: 'application/x-protobuf' }) : r.abort());
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { /* página de erro do navegador */ } }, JSON.stringify({ aqui: { cidade: 'toquio' }, dias: [{ id: 'a', data: '2027-01-02', cidade: 'quioto', nota: '' }], compras: [{ id: 'k', item: 'Caneta', loja: 'Loft', nota: 'azul' }], ...dados }));
    // guarda para onde o botão mandaria, sem sair da página
    await c.addInitScript(() => { globalThis.idas = []; addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a) { idas.push(a.href); e.preventDefault(); } }); });
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); await p.goto(srv.url); return p;
  };
  const foto = (p, n) => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });

  // ---------- nomes ----------
  const p = await abrir(IPHONE), cartao = nome => p.locator('#lugares li', { has: p.locator('h3', { hasText: new RegExp(`^${nome}$`) }) });
  assert.equal(await cartao('Senso-ji').locator('.original').textContent(), '浅草寺 Templo de Asakusa'); assert.equal(await cartao('Parque Ueno').locator('.original').textContent(), '上野恩賜公園');
  assert.equal(await p.locator('.pino .jp').count(), await p.locator('#lugares .original').count());
  await cartao('Omoide Yokocho').scrollIntoViewIfNeeded(); await foto(p, 'nomes-lista');
  await cartao('Senso-ji').locator('[data-nome]').click();
  assert.deepEqual(await p.locator('#mostrar p').allTextContents(), ['浅草寺', 'Senso-ji', 'Templo de Asakusa', 'ここへ行きたいです。 Quero ir a este lugar.']); await foto(p, 'nome-grande'); await p.locator('#mostrar button').click();
  await p.click('#btn-tamanho'); await p.evaluate(() => { escolhido = 'toquio|Senso-ji'; desenharLugares(); }); await foto(p, 'nomes-mapa'); await p.click('#btn-tamanho');
  // lugar achado na busca guarda o nome da placa, e ele passa pela limpeza de quem recebe da família
  await p.fill('#novo-lugar', 'Kappabashi'); await p.click('#form-lugar button'); assert.equal(await p.locator('#achados-lugar .jp').textContent(), '合羽橋道具街'); await p.click('[data-i="0"]');
  assert.equal(await cartao('Kappabashi').locator('.original').textContent(), '合羽橋道具街'); assert.equal(await p.evaluate(() => limparLugar(S.extras.toquio[0]).jp), '合羽橋道具街');
  await p.click('#placa .nome'); assert.match(await p.locator('[data-cidade=higashiyama]').textContent(), /東山 Quioto/); await p.locator('#escolha-lista').scrollIntoViewIfNeeded(); await foto(p, 'nomes-cidades'); await p.click('#btn-fechar');
  await p.click('[data-ir=roteiro]'); assert.equal(await p.locator('#dias h3 .jp').textContent(), '京都');
  await p.click('[data-ir=compras]'); await p.click('[data-setor=papelaria]'); assert.equal(await p.locator('#compras p').first().textContent(), 'Loft ロフト. azul'); await foto(p, 'nomes-compras');
  // a frase da aba Na loja não leva o pedido para chegar a um lugar
  await p.click('[data-ir=loja]'); await p.locator('#guia [data-jp]').first().click(); assert.equal(await p.locator('#mostrar-ir').isHidden(), true); await p.locator('#mostrar button').click();
  // rótulos do mapa: duas linhas quando há os dois nomes, uma quando só há um
  const rotulo = props => p.evaluate(ps => { const l = mapa.style._layers['nome-estacao'] || null; if (!l) return null; const f = l.layout.get('text-field'); return f.evaluate({ properties: ps, type: 'Point' }, {}).toString(); }, props);
  await p.waitForFunction(() => mapa.style?._layers?.['nome-estacao']);
  assert.deepEqual([await rotulo({ 'name:latin': 'Asakusa', 'name:nonlatin': '浅草', name: '浅草' }), await rotulo({ name: '浅草' })], ['Asakusa\n浅草', '浅草']);

  // ---------- câmera ----------
  for (const aba of ['mapa', 'compras', 'loja', 'roteiro']) { await p.click(`[data-ir=${aba}]`); await p.click('#btn-traduzir'); assert(await p.locator('#tradutor').evaluate(d => d.open)); await p.click('#tradutor [data-fechar]'); assert.equal(await p.locator(`#aba-${aba}`).isVisible(), true); }
  await p.click('#btn-traduzir'); await foto(p, 'tradutor-iphone'); assert.deepEqual(await p.evaluate(() => idas), []);
  await p.click('#tradutor-abrir'); assert.deepEqual(await p.evaluate(() => idas), ['googletranslate://?sl=ja&tl=pt']);
  assert.match(await p.textContent('#tradutor'), /pode ser enviada ao Google/); assert.match(await p.textContent('#tradutor'), /abra em Fotos/);
  if (fotos) { await p.locator('#tradutor').evaluate(d => { d.scrollTop = d.scrollHeight; }); await foto(p, 'tradutor-iphone-fim'); }
  await p.click('#tradutor-direto'); await p.click('#tradutor [data-fechar]'); await p.reload(); await p.click('#btn-traduzir');   // passa a abrir no primeiro toque
  assert.deepEqual(await p.evaluate(() => idas), ['googletranslate://?sl=ja&tl=pt']); assert.equal(await p.locator('#tradutor-direto input').isChecked(), true);
  await p.click('#tradutor-direto'); await p.click('#tradutor [data-fechar]'); await p.click('#btn-traduzir'); assert.equal((await p.evaluate(() => idas)).length, 1);

  const a = await abrir(ANDROID, { largura: 320 }); await a.click('#btn-traduzir'); const ir = await a.getAttribute('#tradutor-abrir', 'href');
  assert.match(ir, /^intent:\/\/\/open\/camera\?sl=ja&tl=pt#Intent;scheme=googletranslate;package=com\.google\.android\.apps\.translate;S\.browser_fallback_url=https%3A%2F%2Fplay\.google\.com%2F.*;end$/); assert.equal(await a.locator('#tradutor', { hasText: 'abra em Fotos' }).count(), 0);
  await foto(a, 'tradutor-android'); await a.click('#tradutor [data-fechar]');
  // em 320 px os cinco botões cabem, sem cortar palavra nem ficar pequenos para o dedo
  assert.deepEqual(await a.evaluate(() => [...document.querySelectorAll('nav button')].filter(x => x.scrollWidth > x.clientWidth || x.getBoundingClientRect().height < 44 || x.getBoundingClientRect().width < 44).map(x => x.textContent)), []); await foto(a, 'nav-320');
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  const pc = await abrir(undefined); await pc.click('#btn-traduzir'); assert.match(await pc.getAttribute('#tradutor-abrir', 'href'), /^https:\/\/translate\.google\.com\/\?sl=ja&tl=pt&op=images$/); assert.equal(await pc.locator('#tradutor-direto').count(), 0);

  // sem internet: os nomes e o botão continuam lá
  const s = await abrir(IPHONE, { sw: 'allow' }); await s.evaluate(() => navigator.serviceWorker.ready); await s.waitForFunction(async () => { for (const k of await caches.keys()) if (await (await caches.open(k)).match('tradutor.js')) return true; });
  await s.context().setOffline(true); await s.reload(); await s.locator('#lugares .original').first().waitFor(); await s.click('#btn-traduzir'); await s.locator('#tradutor-abrir').waitFor();

  assert.deepEqual(erros, []); await b.close(); srv.fechar(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
