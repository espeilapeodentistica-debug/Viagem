// Testa os carimbos em tamanho de celular. Dados inventados.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..'), fotos = process.env.FOTOS;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
let fora = false;
const srv = http.createServer((q, r) => { if (fora) return r.destroy(); const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), erros = [];
  process.on('exit', c => c && erros.length && console.error('erros na página:', erros));
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); await require('./completo.js')(ctx);
  ctx.setDefaultTimeout(8000); await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message));
  const foto = n => fotos && p.screenshot({ path: path.join(fotos, `carimbos-${n}.png`) });
  await p.goto(url); await p.click('[data-cidade=toquio]'); await p.click('[data-ir=roteiro]'); await p.click('[data-parte=carimbos]');
  // cada lugar tem figura própria do conjunto, e o número de lugares é o do app
  assert.deepEqual(await p.evaluate(() => lugaresTodos().filter(l => !FIGURAS[figuraDe(l)]).map(l => l.nome)), []);
  // caderno em branco: a cidade escolhida aparece, com três vagas e o resto fechado
  assert.match(await p.locator('#carimbos-conta').textContent(), /em branco/); assert.equal(await p.locator('#caderno .vaga').count(), 3); assert.equal(await p.locator('#caderno .carimbo').count(), 0);
  // a ficha "Carimbos" fica à vista na barra
  const ficha = async () => p.evaluate(() => { const b = $('#partes-roteiro [aria-pressed=true]').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; });
  assert(await ficha()); await p.reload(); await p.click('[data-ir=roteiro]'); assert(await ficha(), 'a parte escolhida ficou fora da tela');
  // carimbar pelo caderno
  await p.locator('#caderno .vaga').first().click(); const nome = await p.locator('#k-titulo').textContent(); assert.match(await p.locator('#k-quando').textContent(), /ainda não/); await p.click('#btn-carimbar');
  assert.match(await p.locator('#k-quando').textContent(), /Carimbado em .*, às \d\d:\d\d/); await p.waitForTimeout(600); await foto('1-perto');
  // mudar o dia e a hora
  await p.fill('#k-data', '2026-01-03'); await p.fill('#k-hora', '09:30'); await p.dispatchEvent('#k-hora', 'change'); assert.match(await p.locator('#k-quando').textContent(), /3 de janeiro, às 09:30/);
  await p.click('#btn-carimbo-fechar'); assert.match(await p.locator('#carimbos-conta').textContent(), /1 carimbo em 1 cidade/);
  // "Já fui" no mapa também carimba, e desmarcar tira
  await p.click('[data-ir=mapa]'); await p.click('#btn-tamanho'); const outro = p.locator('#lugares>li').nth(3); await outro.locator('[data-visto]').click(); await p.locator('#chegou').waitFor(); assert.match(await p.locator('#chegou').textContent(), /Carimbo número 2/); await p.waitForTimeout(600); await foto('2-novo');
  await p.click('#chegou button'); await p.locator('#carimbo[open]').waitFor(); await p.click('#btn-carimbo-mapa'); assert(await p.locator('#aba-mapa').isVisible()); assert.equal(await p.locator('#lugares>li.aberto, #lugares>li[aria-current], #lugares>li.ativo').count() <= 1, true);
  // perto de um lugar o app sugere o carimbo, e "Agora não" vale o dia todo
  const longe = await p.evaluate(() => { const l = lugaresTodos().find(l => l.cid === 'toquio' && Object.keys(S.vistos).every(k => metros(lugarDaChave(k), l) > 1000)); return { latitude: l.lat + .0005, longitude: l.lon }; });
  await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation(longe); await p.click('#btn-local'); await p.locator('#chegou [data-carimbar]').waitFor(); assert.match(await p.locator('#chegou').textContent(), /perto de/); await foto('3-perto-de');
  await p.click('[data-agora-nao]'); assert(!await p.locator('#chegou').isVisible());
  await p.evaluate(() => document.dispatchEvent(new Event('posicao'))); assert(!(await p.locator('#chegou').textContent()).includes(await p.evaluate(() => lugarDaChave(recusados.chaves[0]).nome)) || !await p.locator('#chegou').isVisible());
  const antes = await p.evaluate(() => Object.keys(S.vistos).length);
  // tirar pede certeza
  await p.click('[data-ir=roteiro]'); await p.locator('#caderno li', { hasText: nome }).first().locator('button').click(); await p.click('#btn-tirar-carimbo'); assert.match(await p.locator('#btn-tirar-carimbo').textContent(), /mesmo/); await p.click('#btn-tirar-carimbo');
  assert.equal(await p.evaluate(() => Object.keys(S.vistos).length), antes - 1); assert.equal(await p.evaluate(() => Object.keys(carimbadas).length), antes - 1);
  // caderno cheio, com nome estranho escrito pela pessoa
  await p.evaluate(() => { S.extras.toquio = [{ nome: '<img src=x onerror=alert(1)>', tipo: 'comer', lat: 35.7, lon: 139.7 }]; salvar(); for (const l of lugaresTodos().filter(l => ['toquio', 'quioto'].includes(l.cid)).slice(-30)) marcarVisita(l.chave, true); });
  await p.evaluate(() => { esconderChegou(); }); assert.equal(await p.locator('#caderno img').count(), 0); await p.evaluate(() => { $('#aba-roteiro').scrollTop = 0; }); await foto('4-caderno');
  assert.equal(await p.evaluate(() => $('#aba-roteiro').scrollWidth <= innerWidth), true, 'a tela rola para o lado');
  // cópia dos dados leva os carimbos
  const c = await p.evaluate(() => { const t = JSON.parse(JSON.stringify(ler('viagem-carimbos', {}))); receberCarimbos({}, false); const zero = Object.keys(carimbadas).length; receberCarimbos({ ...t, 'x|y': { data: 'ruim' }, sem: { data: '2026-01-01' } }, false); return [zero, Object.keys(t).length, Object.keys(carimbadas).length]; });
  assert.equal(c[0], 0); assert.equal(c[1], c[2]);
  // família: o dia e a hora vão, e os que chegam de outro celular entram com o nome
  const f = await p.evaluate(() => {
    const itens = {}; Object.assign(familia, { ativa: () => true, nome: () => 'Bia', eu: () => 'Bia', lista: t => Object.entries(itens).filter(([k]) => k.startsWith(t + ':')).map(([k, v]) => ({ id: k.slice(t.length + 1), ...v })), guardar: (t, id, v) => { if (v) itens[`${t}:${id}`] = { ...v, por: 'Bia' }; else delete itens[`${t}:${id}`]; document.dispatchEvent(new Event('familia-mudou')); return true; } });
    document.dispatchEvent(new Event('familia-mudou')); const enviados = Object.keys(itens).length, k = lugaresTodos().find(l => !S.vistos[l.chave]).chave;
    S.vistos[k] = 1; itens[`carimbo:${k}`] = { data: '2026-01-05', hora: '10:00', por: 'Leo' }; document.dispatchEvent(new Event('familia-mudou')); abrirCarimbo(k); return [enviados, Object.keys(carimbadas).length - 1, $('#k-quando').textContent];
  });
  assert.equal(f[0], f[1]); assert.match(f[2], /5 de janeiro, às 10:00, por Leo/);
  assert.deepEqual(erros, []); await b.close(); srv.close(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
