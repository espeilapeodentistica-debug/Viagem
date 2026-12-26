// Testa o quadro dos lugares no mapa: começa recolhido, abre a lista e mostra um lugar por vez. Lugares simulados.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const abrir = async (mais = {}) => {
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', ...mais }); c.setDefaultTimeout(8000);
    const inicio = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), ds = Array.from({ length: 16 }, (_, i) => new Date(Date.parse(inicio) + i * 864e5).toISOString().slice(0, 10));
    await c.route(/^https:/, r => { const u = r.request().url(); return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', attribution: '© OpenStreetMap', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' })
      : /open-meteo/.test(u) ? r.fulfill({ json: { daily: { time: ds, weather_code: ds.map(() => 61), temperature_2m_max: ds.map(() => 8), temperature_2m_min: ds.map(() => 2) }, hourly: { precipitation_probability: ds.flatMap(() => Array.from({ length: 24 }, (_, h) => h > 12 ? 84 : 5)), weather_code: ds.flatMap(() => Array(24).fill(61)) } } }) : r.abort(); });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { /* página de erro do navegador */ } }, JSON.stringify({ aqui: { cidade: 'toquio' } }));
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message));
    p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.caixa = s => p.locator(s).boundingBox(); p.estado = () => p.getAttribute('#aba-mapa', 'data-quadro'); p.nomes = () => p.locator('#lugares h3:visible').allTextContents();
    p.toque = await c.newCDPSession(p);
    p.arrastar = async (s, dy) => { const a = await p.caixa(s), x = a.x + a.width / 2, y = a.y + a.height / 2, ir = (type, d) => p.toque.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + d }] }); await ir('touchStart', 0); for (let i = 1; i <= 5; i++) await ir('touchMove', dy * i / 5); await ir('touchEnd'); await p.waitForTimeout(400); };
    // o mapa livre: do fim da placa até os botões
    p.livre = async () => { const t = await p.caixa('#placa'), f = await p.caixa('#btn-local'); return f.y - t.y - t.height; };
    await p.goto(srv.url); await p.locator('.pino').first().waitFor(); return p;
  };

  // começa recolhido: só os filtros, e o mapa aparece
  const p = await abrir(); await p.locator('#placa').getByText('Hoje').waitFor(); await p.waitForTimeout(1500); await p.foto('1-recolhido');
  assert.equal(await p.estado(), 'fechado'); assert((await p.caixa('#lista-caixa')).height <= 80, 'o quadro recolhido está alto'); assert(await p.livre() > 300, `sobra pouco mapa: ${await p.livre()}`);
  assert.deepEqual(await p.nomes(), []); assert(await p.locator('[data-filtro=todos]').isVisible()); assert.equal(await p.locator('#form-lugar').isVisible(), false);
  const encostam = async () => { const f = await p.caixa('#btn-tamanho'), l = await p.caixa('#lista-caixa'); assert(Math.abs(l.y - f.y - f.height - 10) < 2, 'os botões não acompanharam o quadro'); };
  await encostam();

  // "Ver lista" abre, "Fechar" recolhe, e os filtros também abrem
  await p.click('#btn-tamanho'); assert.equal(await p.estado(), 'lista'); assert.equal(await p.getAttribute('#btn-tamanho', 'aria-expanded'), 'true'); assert((await p.nomes()).length > 5); await encostam(); await p.foto('2-lista');
  { const t = await p.caixa('#placa'), f = await p.caixa('#btn-local'); assert(f.y > t.y + t.height, 'os botões ficaram atrás da placa'); }
  await p.click('#btn-tamanho'); assert.equal(await p.estado(), 'fechado');
  await p.click('[data-filtro=comer]'); assert.equal(await p.estado(), 'lista'); await p.click('[data-filtro=todos]');

  // tocar em um lugar mostra só o cartão dele, com o pino na parte livre do mapa
  await p.locator('#lugares>li', { hasText: /^\s*\d+Ginza/ }).locator('[data-lugar]').click(); await p.waitForTimeout(1500); assert.equal(await p.estado(), 'lugar'); assert.deepEqual(await p.nomes(), ['Ginza']); await encostam(); await p.foto('3-lugar');
  { const a = await p.caixa('.pino.ativo'), t = await p.caixa('#placa'), f = await p.caixa('#btn-local'); assert(a.y > t.y + t.height && a.y + a.height < f.y, 'o pino ficou atrás de um painel'); assert(await p.evaluate(() => { const l = lugaresVisiveis().find(l => l.nome === 'Ginza'); return metros(l, { lat: mapa.getCenter().lat, lon: mapa.getCenter().lng }) < 3; }), 'o mapa parou antes de chegar ao lugar'); }
  assert(await p.locator('#lugares .ativo a').isVisible()); await p.click('#btn-fechar-lugar'); assert.equal(await p.estado(), 'fechado');
  // "Ver lista" volta à lista, no mesmo lugar
  await p.evaluate(() => escolher(lugaresVisiveis().at(-1).chave, true)); const ultimo = (await p.nomes())[0]; await p.click('#btn-tamanho'); assert((await p.nomes()).length > 5);
  { const l = await p.caixa('#lista-caixa'), a = await p.locator('#lugares .ativo h3').boundingBox(); assert(a.y > l.y && a.y < l.y + l.height, `${ultimo} ficou fora da lista`); } await p.click('#btn-tamanho');
  // o pino abre o cartão, e tocar no mapa recolhe
  await p.evaluate(() => mapa.jumpTo({ center: [139.767, 35.6717], zoom: 14 })); await p.locator('.pino[aria-label=Ginza]').click(); await p.waitForTimeout(900); assert.deepEqual(await p.nomes(), ['Ginza']);
  { const t = await p.caixa('#placa'); await p.touchscreen.tap(60, t.y + t.height + 60); await p.waitForFunction(() => quadro === 'fechado'); }

  // arrastar: para cima abre, para baixo recolhe; na lista aberta, só pela alça
  await p.arrastar('#btn-puxar', -120); assert.equal(await p.estado(), 'lista', 'arrastar para cima não abriu'); await p.arrastar('#lugares', -80); assert.equal(await p.estado(), 'lista'); await p.arrastar('#btn-puxar', 120); assert.equal(await p.estado(), 'fechado', 'arrastar para baixo não recolheu');
  await p.arrastar('#filtros', -90); assert.equal(await p.estado(), 'lista'); await p.locator('#btn-puxar').tap(); assert.equal(await p.estado(), 'fechado');

  // trocar de cidade recolhe; o cartão some quando o lugar sai da lista
  await p.click('#btn-tamanho'); await p.click('[data-trocar]'); await p.click('[data-cidade=quioto]'); assert.equal(await p.estado(), 'fechado');
  await p.evaluate(() => { escolher(lugaresVisiveis()[0].chave); escolhido = null; desenharLugares(); }); assert.equal(await p.estado(), 'fechado');
  // o clima abre a lista de lugares cobertos
  await p.click('[data-coberto]'); assert.equal(await p.estado(), 'lista'); assert(await p.locator('[data-filtro=coberto]').isVisible()); await p.click('#btn-tamanho');

  // avisos que não podem ficar escondidos no quadro recolhido
  await p.click('#btn-local'); await p.locator('#aviso-local').getByText(/bloqueada|Não consegui achar/).waitFor(); await p.waitForTimeout(200); await encostam(); await p.foto('4-aviso');
  await p.click('#btn-tamanho'); await p.click('#btn-tamanho'); assert.equal(await p.locator('#aviso-local').isVisible(), false);
  await p.context().setOffline(true); await p.locator('#sem-rede').getByText('não foi guardado').waitFor(); await p.waitForTimeout(200); await encostam(); await p.context().setOffline(false); await p.locator('#sem-rede').waitFor({ state: 'hidden' });

  // marcar um ponto no mapa esconde o quadro, e depois ele volta
  await p.evaluate(() => mirar()); assert.equal(await p.locator('#lista-caixa').isVisible(), false); await p.evaluate(() => terminarMira()); assert.equal(await p.locator('#lista-caixa').isVisible(), true); await encostam();

  // com a viagem em família há uma segunda fila de botões, que também não pode subir na placa
  await p.evaluate(() => { for (const b of $('#botoes-familia').children) b.hidden = false; }); await p.waitForTimeout(300);
  for (const e of ['fechado', 'lista']) { await p.evaluate(x => abrirQuadro(x), e); await p.waitForTimeout(150); await p.foto(`7-familia-${e}`); const t = await p.caixa('#placa'), f = await p.caixa('#btn-gente'); assert(f.y > t.y + t.height, `os botões da família subiram na placa, ${e}`); }
  await p.evaluate(() => verNoMapa({ lat: 35.6717, lon: 139.7650 })); assert.equal(await p.estado(), 'fechado', 'ver alguém no mapa recolhe a lista');

  // telas pequenas: tudo cabe, também com a lista aberta
  for (const [width, height] of [[320, 568], [375, 667]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(300);
    for (const e of ['fechado', 'lista']) {
      await p.evaluate(x => abrirQuadro(x), e); await p.waitForTimeout(150); await p.foto(`5-${width}-${e}`);
      assert(await p.evaluate(() => [...document.querySelectorAll('#botoes-mapa .flutua')].filter(x => x.offsetWidth).every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && x.scrollWidth <= x.clientWidth; })), `botão fora da tela em ${width}, ${e}`);
      assert(await p.livre() > 0, `os botões subiram na placa em ${width}, ${e}`); if (await p.locator('#btn-gente').isVisible()) { const t = await p.caixa('#placa'), f = await p.caixa('#btn-gente'); assert(f.y > t.y + t.height, `os botões da família subiram na placa em ${width}, ${e}`); }
    }
  }
  // em tela larga, a lista fica sempre aberta ao lado do mapa
  const g = await abrir({ viewport: { width: 1100, height: 800 }, isMobile: false, hasTouch: false }); assert((await g.nomes()).length > 5); assert.equal(await g.locator('#btn-tamanho').isVisible(), false); await g.locator('#lugares [data-lugar]').nth(2).click(); assert((await g.nomes()).length > 5); await g.foto('6-computador');

  assert.deepEqual(erros, []); await b.close(); srv.fechar?.(); console.log('Tudo certo'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
