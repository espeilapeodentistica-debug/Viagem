// Testa a checklist da mala em tamanho de celular.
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
  const foto = n => fotos && p.screenshot({ path: path.join(fotos, `mala-${n}.png`) });
  const grupo = g => p.locator(`#grupos-mala [data-grupo=${g}]`), item = i => p.locator(`#grupos-mala [data-item="${i}"]`), conta = () => p.locator('#mala-conta').textContent();
  await p.goto(url); await p.click('[data-cidade=toquio]'); await p.click('[data-ir=roteiro]'); await p.click('[data-parte=mala]');
  assert(!await p.locator('#form-dia').isVisible()); assert(!await p.locator('#reservas').isVisible());
  // a lista já vem pronta, sem itens repetidos, com os grupos fechados e o número de cada um
  const ids = await p.evaluate(() => MALA.flatMap(g => g[3].map(i => i[0]))), total = ids.length; assert.equal(new Set(ids).size, total);
  assert.equal(await conta(), `${total} itens para conferir`); assert.equal(await p.locator('#grupos-mala details[open]').count(), 0); assert(!await p.locator('#btn-desmarcar').isVisible()); await foto('1-inicio');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  // marcar pelo texto; o número do grupo e o total acompanham
  await grupo('documentos').locator('summary').click(); await foto('1b-documentos'); await item('passaporte').locator('label span').click(); await item('ienes').locator('input').check(); assert.equal(await conta(), `Faltam ${total - 2} de ${total} itens`); assert.equal(await grupo('documentos').locator('summary b').textContent(), '2/9');
  // links oficiais e o aviso de remédios
  await grupo('higiene').locator('summary').click(); assert.equal(await item('remedios').locator('a').getAttribute('href'), 'https://www.ncd.mhlw.go.jp/en/application2.html'); await grupo('higiene').scrollIntoViewIfNeeded(); await foto('2-higiene');
  // acrescentar: texto de fora não vira código; nome vazio não entra
  await grupo('roupas').locator('summary').click(); await grupo('roupas').locator('form input').fill('Bota <img src=x onerror=alert(1)>'); await grupo('roupas').locator('form button').click(); await grupo('roupas').getByText('Bota <img src=x').waitFor(); assert.equal(await p.locator('#grupos-mala img').count(), 0);
  await grupo('roupas').locator('form input').fill('   '); await grupo('roupas').locator('form button').click(); assert.equal(await conta(), `Faltam ${total - 1} de ${total + 1} itens`);
  // tirar e desfazer, em item sugerido e em item da pessoa; um item marcado volta marcado
  await item('ienes').locator('[data-tirar-item]').click(); assert.equal(await conta(), `Faltam ${total - 1} de ${total} itens`); await p.click('[data-desfazer]'); assert(await item('ienes').locator('input').isChecked()); assert.equal(await conta(), `Faltam ${total - 1} de ${total + 1} itens`);
  const meu = grupo('roupas').locator('li').last(); await meu.locator('[data-tirar-item]').click(); await p.click('[data-desfazer]'); assert.equal(await grupo('roupas').locator('li').last().locator('label span').textContent(), 'Bota <img src=x onerror=alert(1)>');
  await meu.locator('[data-tirar-item]').click(); await item('absorventes').locator('[data-tirar-item]').click(); assert.equal(await p.locator('.tirado').count(), 1); await item('absorventes').scrollIntoViewIfNeeded(); await foto('3-desfazer');
  // só o que falta: some o que já estava marcado, e o marcado agora fica à vista
  await p.click('#btn-falta'); assert(!await item('passaporte').isVisible()); await item('hoteis').locator('input').check(); assert(await item('hoteis').isVisible()); await foto('4-falta'); await p.click('#btn-falta'); assert(await item('passaporte').isVisible());
  // guardado só neste aparelho, em separado dos dados do app, e continua ao reabrir sem internet
  assert(!await p.evaluate(() => localStorage.getItem('viagem')?.includes('passaporte')));
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => { for (const k of await caches.keys()) if (await (await caches.open(k)).match('mala.js')) return true; }); fora = true; await p.reload(); await p.click('[data-ir=roteiro]');
  assert(await item('hoteis').locator('input').isChecked()); assert.equal(await item('absorventes').count(), 0); assert.equal(await conta(), `Faltam ${total - 4} de ${total - 1} itens`); fora = false;
  // trazer de volta os sugeridos; tudo pronto; desmarcar só no segundo toque
  await p.click('#btn-repor'); assert.equal(await item('absorventes').count(), 1); assert(!await p.locator('#btn-repor').isVisible());
  await p.evaluate(() => document.querySelectorAll('#grupos-mala input[type=checkbox]:not(:checked)').forEach(c => c.click())); assert.equal(await conta(), 'Tudo pronto. Boa viagem!'); assert.equal(await p.locator('#grupos-mala .pronto').count(), 6); await p.evaluate(() => { document.querySelector('#aba-roteiro').scrollTop = 0; }); await foto('5-pronta');
  await p.click('#btn-desmarcar'); assert.equal(await conta(), 'Tudo pronto. Boa viagem!'); await p.click('#btn-desmarcar'); assert.equal(await conta(), `${total} itens para conferir`);
  // a mala vai em "Cópia dos meus dados": substitui a do outro celular e, na viagem em família, só soma
  await item('ienes').locator('input').check().catch(async () => { await grupo('documentos').locator('summary').click(); await item('ienes').locator('input').check(); });
  const colar = async t => { await p.click('[data-parte=dias]'); if (!await p.locator('#colar').isVisible()) await p.locator('#aba-roteiro summary', { hasText: 'Cópia dos meus dados' }).click(); await p.fill('#colar', t); await p.click('#btn-colar'); };
  await p.click('[data-parte=dias]'); await p.locator('#aba-roteiro summary', { hasText: 'Cópia dos meus dados' }).click(); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await p.click('#btn-copiar'); await p.getByText('Copiado.').waitFor(); const copia = await p.evaluate(() => navigator.clipboard.readText()); assert(copia.includes('"mala"')); await p.evaluate(() => { mala = lerMala({ ok: { caneta: 1 } }); guardarMala(); });
  await colar(copia); await p.getByText('dados carregados').waitFor(); assert.deepEqual(await p.evaluate(() => Object.keys(mala.ok)), ['ienes']);
  await p.evaluate(() => receberMala({ ok: { caneta: 1 }, fora: { ienes: 1 }, meus: [{ id: 'c', grupo: 'mao', texto: 'Jogo' }] }, true)); assert.deepEqual(await p.evaluate(() => [Object.keys(mala.ok), Object.keys(mala.fora), mala.meus.length]), [['ienes', 'caneta'], [], 1]);
  // dados estragados não derrubam o app
  await p.evaluate(() => localStorage.setItem('viagem-mala', '{"ok":5,"fora":"x","meus":[null,{"id":"a","grupo":"nada","texto":"x"},{"id":"b","grupo":"mao","texto":"Livro"}]}')); await p.reload(); await p.click('[data-ir=roteiro]'); assert.equal(await item('b').count(), 1); assert.equal(await item('a').count(), 0);
  assert.deepEqual(erros, []); await b.close(); srv.close(); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
