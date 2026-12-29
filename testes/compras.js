// Testa o link e a foto dos produtos da lista de compras, no app completo e no modo simples, em tamanho de celular. Dados inventados.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..'), fotos = process.env.FOTOS;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), erros = [];
  process.on('exit', c => c && erros.length && console.error('erros na página:', erros));
  const LINK = 'https://loja.exemplo.jp/produto/123?cor=azul&n=2', ITENS = [{ id: 'cx', item: 'Caneta de gel azul 0.38', loja: 'Loft', nota: '3 unidades', setor: 'papelaria', ok: false }, { id: 'cy', item: 'Caderno pautado', loja: '', nota: '', setor: 'papelaria', ok: false }];
  const abrir = async (modo, tela = { width: 390, height: 844 }) => {
    const c = await b.newContext({ viewport: tela, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' }); c.setDefaultTimeout(8000);
    if (modo === 'completo') await require('./completo.js')(c);
    await c.route(u => u.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(v => { try { localStorage.viagem ??= JSON.stringify(v); } catch { /* página sem endereço */ } }, { aqui: { cidade: 'toquio' }, dias: [], compras: ITENS, vistos: {}, extras: {}, fora: {} });
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.foto = async n => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(fotos, `compras-${n}.png`) }); } };
    p.jpeg = async (cor, l = 1800, a = 2400) => ({ name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await p.evaluate(([cor, l, a]) => { const c = document.createElement('canvas'); c.width = l; c.height = a; const x = c.getContext('2d'); x.fillStyle = '#e9e2d3'; x.fillRect(0, 0, l, a); x.fillStyle = cor; x.beginPath(); x.roundRect(l * .4, a * .12, l * .2, a * .6, l * .06); x.fill(); x.fillStyle = '#231815'; x.beginPath(); x.moveTo(l * .42, a * .72); x.lineTo(l * .58, a * .72); x.lineTo(l * .5, a * .88); x.fill(); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, [cor, l, a]), 'base64') });
    p.item = nome => p.locator('#compras li', { has: p.locator('label', { hasText: nome }) });
    p.papelaria = async () => { await p.evaluate(() => { irPara('compras'); abrirSetor('papelaria'); }); await p.item('Caneta de gel').waitFor(); };
    p.salvo = () => p.evaluate(() => JSON.parse(localStorage.viagem).compras); p.cofre = () => p.evaluate(async () => { await Cofre.pronto; return Cofre.lista('compra').map(i => i.id); });
    p.larga = () => p.evaluate(() => [document.scrollingElement, ...document.querySelectorAll('main > section:not([hidden]), dialog[open]')].some(e => e.scrollWidth > e.clientWidth + 1));
    p.guardar = async () => { await p.click('#form-link-foto [type=submit]'); await p.locator('#link-foto').waitFor({ state: 'hidden' }); };
    await p.goto(url); return p;
  };
  const p = await abrir('completo');

  // o que vale como link
  const ler = t => p.evaluate(t => lerLink(t), t);
  for (const [t, certo] of [[LINK, LINK], ['  www.exemplo.com/p/1 ', 'https://www.exemplo.com/p/1'], ['exemplo.co.jp', 'https://exemplo.co.jp/'], ['Olha isto! https://a.exemplo.jp/x?y=1. Comprei', 'https://a.exemplo.jp/x?y=1'], ['商品「https://a.exemplo.jp/item」です', 'https://a.exemplo.jp/item'], ['HTTP://EXEMPLO.COM/A', 'http://exemplo.com/A'],
    ['', ''], [null, ''], ['caneta azul', ''], ['caneta', ''], ['3.50', ''], ['https://', ''], ['https://semponto', ''], ['javascript:alert(1)', ''], ['javascript:alert(1)//https.com', ''], ['data:text/html,<b>x', ''], ['eu@exemplo.com', ''], ['https://exemplo.com/' + 'a'.repeat(3000), '']]) assert.equal(await ler(t), certo, `lerLink(${t})`);

  // item que já estava na lista ganha link e foto
  await p.papelaria(); const caneta = p.item('Caneta de gel'), botao = i => i.locator('[data-link-foto]');
  assert.equal(await botao(caneta).textContent(), 'Pôr link e foto'); assert.equal(await caneta.locator('.foto-compra, a:text("Abrir link")').count(), 0); await p.foto('1-antes');
  await botao(caneta).click(); assert.equal(await p.textContent('#link-foto-item'), 'Caneta de gel azul 0.38'); await p.foto('2-tela');
  await p.fill('#l-link', 'loja sem endereço'); await p.click('#form-link-foto [type=submit]'); assert.match(await p.textContent('#msg-l-produto'), /não parece completo/); assert(await p.locator('#link-foto').isVisible()); assert.equal((await p.salvo())[0].link, undefined);
  await p.setInputFiles('#l-foto', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('não é foto') }); await p.waitForFunction(() => /Não consegui abrir/.test($('#msg-l-produto').textContent)); assert(!await p.locator('#l-escolhida').isVisible());
  await p.fill('#l-link', LINK); await p.setInputFiles('#l-foto', await p.jpeg('#3b6ea5')); await p.locator('#l-escolhida img').waitFor(); assert(!await p.locator('#msg-l-produto').isVisible()); assert(!await p.larga()); await p.foto('3-preenchida');
  await p.guardar(); await caneta.locator('.foto-compra img').waitFor(); await p.foto('4-lista');
  const a = caneta.locator('a:text("Abrir link")'); assert.deepEqual([await a.getAttribute('href'), await a.getAttribute('target'), await a.getAttribute('rel')], [LINK, '_blank', 'noopener noreferrer']); assert.equal(await botao(caneta).textContent(), 'Mudar link e foto');
  let [c] = await p.salvo(); assert.equal(c.link, LINK); assert.deepEqual(await p.cofre(), [c.foto]); assert(JSON.stringify(c).length < 400, 'a imagem não pode ir para a lista');
  assert.deepEqual(await p.evaluate(async id => { const f = await Cofre.arquivo(id), i = await abrirImagem(new Blob([f.bytes])); return Math.max(i.naturalWidth, i.naturalHeight); }, c.foto), 1600);
  // a foto amplia; marcar como comprado não tira nada
  await caneta.locator('.foto-compra').click(); await p.waitForFunction(() => $('#fotos').open && !$('#btn-foto-enviar').disabled); await p.foto('5-ampliada'); await p.click('#btn-fotos-fechar');
  await caneta.locator('input').check(); assert(await caneta.locator('.foto-compra').isVisible() && await a.isVisible()); await caneta.locator('input').uncheck();
  // cancelar não muda nada; trocar a foto apaga a antiga; remover apaga do aparelho
  await botao(caneta).click(); assert.equal(await p.inputValue('#l-link'), LINK); assert(await p.locator('#l-escolhida').isVisible()); await p.click('#l-escolhida button'); await p.fill('#l-link', ''); await p.click('#btn-link-foto-fechar'); assert.deepEqual((await p.salvo())[0], c);
  await botao(caneta).click(); await p.setInputFiles('#l-foto', await p.jpeg('#a53b3b')); await p.waitForFunction(id => produtoDaLista && !$('#msg-l-produto').textContent && $('#l-escolhida img').src !== Cofre.item(id).fotos[0].mini, c.foto); await p.guardar();
  const nova = (await p.salvo())[0].foto; assert.notEqual(nova, c.foto); await p.waitForFunction(id => !Cofre.item(id), c.foto); assert.deepEqual(await p.cofre(), [nova]); assert.equal(await p.evaluate(async id => (await Cofre.arquivo(id)) === undefined, c.foto), true);
  // reabrir o app mantém tudo
  await p.reload(); await p.papelaria(); await caneta.locator('.foto-compra img').waitFor(); assert.equal(await a.getAttribute('href'), LINK);
  await botao(caneta).click(); await p.click('#l-escolhida button'); await p.guardar(); assert.equal(await caneta.locator('.foto-compra').count(), 0); await p.waitForFunction(() => !Cofre.lista('compra').length); assert.equal((await p.salvo())[0].foto, undefined); assert.equal((await p.salvo())[0].link, LINK);

  // item novo já com link e foto; o formulário fica limpo depois
  await p.click('#novo-item summary'); await p.fill('#c-item', 'Borracha <b>x</b>'); await p.fill('#c-link', 'Achei! https://loja.exemplo.jp/b"onclick=1'); await p.setInputFiles('#c-foto', await p.jpeg('#4a7c59', 2400, 1800)); await p.locator('#c-escolhida img').waitFor(); await p.selectOption('#c-setor', 'papelaria');
  await p.locator('#c-item').scrollIntoViewIfNeeded(); await p.foto('6-novo'); assert(!await p.larga());
  await p.evaluate(() => { const f = $('#form-compra'); f.requestSubmit(); f.requestSubmit(); });   // dois toques seguidos
  const borracha = p.item('Borracha <b>x</b>'); await borracha.locator('.foto-compra img').waitFor(); assert.equal((await p.salvo()).length, 3, 'dois toques não podem criar dois itens'); assert.equal(await borracha.locator('a:text("Abrir link")').getAttribute('onclick'), null); assert.equal(await borracha.locator('h3 b').count(), 0);
  assert.deepEqual(await p.evaluate(() => [$('#c-item').value, $('#c-link').value, $('#c-escolhida').hidden, $('#msg-c-produto').hidden]), ['', '', true, true]);
  // sem link nem foto continua como antes
  if (!await p.locator('#c-item').isVisible()) await p.click('#novo-item summary'); await p.fill('#c-item', 'Régua'); await p.selectOption('#c-setor', 'papelaria'); await p.click('#form-compra [type=submit]'); await p.item('Régua').waitFor(); assert.deepEqual(Object.keys((await p.salvo())[3]).sort(), ['id', 'item', 'loja', 'nota', 'ok', 'setor']);

  // o produto que vem do código de barras começa sem o link e a foto do rascunho
  if (!await p.locator('#c-item').isVisible()) await p.click('#novo-item summary'); await p.fill('#c-link', LINK); await p.setInputFiles('#c-foto', await p.jpeg('#333')); await p.locator('#c-escolhida img').waitFor();
  assert.deepEqual(await p.evaluate(() => { produto = { nome: 'Cola em bastão', codigo: '4900000000000' }; $('#btn-na-lista').click(); return [$('#c-item').value, $('#c-link').value, $('#c-escolhida').hidden]; }), ['Cola em bastão', '', true]); await p.fill('#c-item', '');

  // a família recebe só o produto e a loja
  const vai = await p.evaluate(() => { const antes = S.familia; S.compras[0].foto = 'f1'; S.familia = { quer: true, eu: 'e1', nome: 'Ana', itens: {}, quis: [] }; acertarDesejos(); const t = Object.values(S.familia.itens).map(x => JSON.parse(x)); S.familia = antes; delete S.compras[0].foto; return t; });
  assert.deepEqual(vai.map(v => Object.keys(v).sort()), [['em', 'item', 'loja', 'por']]);

  // copiar e colar: o link vai no texto, um link ruim fica de fora e a foto reaparece no mesmo celular
  const colar = t => p.evaluate(t => { $('#colar').value = t; $('#btn-colar').click(); return S.compras; }, t), copia = await p.evaluate(() => JSON.stringify(S)); assert(!copia.includes('data:image'));
  let lista = await colar(copia); const bo = lista.find(x => x.item.startsWith('Borracha')); assert.equal(lista.find(x => x.item.startsWith('Caneta')).link, LINK); assert(bo.foto && bo.link); assert.equal(await p.evaluate(() => fotoDaCompra(S.compras.find(x => x.item.startsWith('Borracha'))) !== null), true);
  lista = await colar(JSON.stringify({ compras: [{ item: 'Fita', link: 'javascript:alert(1)', foto: 'naoexiste' }, { item: 'Cola', link: 'exemplo.com/cola' }] })); assert.deepEqual(lista.slice(-2).map(x => [x.link, x.foto]), [[undefined, undefined], ['https://exemplo.com/cola', undefined]]);
  // apagar o item apaga a foto do aparelho
  await p.papelaria(); await borracha.locator('[data-apagar]').click(); await p.waitForFunction(() => !Cofre.lista('compra').length); assert.equal(await p.evaluate(async id => (await Cofre.arquivo(id)) === undefined, bo.foto), true);
  // sem espaço: avisa, não guarda pela metade e deixa adicionar sem a foto
  await p.evaluate(() => { window.gravarDeVerdade = Cofre.gravar; Cofre.gravar = async () => { throw new DOMException('cheio', 'QuotaExceededError'); }; }); await botao(caneta).click(); await p.fill('#l-link', 'https://outra.exemplo.jp/'); await p.setInputFiles('#l-foto', await p.jpeg('#333')); await p.locator('#l-escolhida img').waitFor(); await p.click('#form-link-foto [type=submit]'); await p.waitForFunction(() => /sem espaço/.test($('#msg-l-produto').textContent));
  assert.equal((await p.salvo()).find(x => x.item.startsWith('Caneta')).link, LINK); await p.click('#l-escolhida button'); await p.guardar(); assert.equal((await p.salvo()).find(x => x.item.startsWith('Caneta')).link, 'https://outra.exemplo.jp/'); await p.evaluate(() => { Cofre.gravar = window.gravarDeVerdade; });

  // modo simples e telas pequenas: nada passa da largura, letras e toques grandes
  for (const [modo, w, h] of [['simples', 390, 844], ['simples', 320, 568], ['completo', 320, 568]]) {
    const q = await abrir(modo, { width: w, height: h }), n = `${modo}-${w}`; await q.papelaria(); const i = q.item('Caneta de gel'); assert.equal(await q.evaluate(() => document.body.classList.contains('facil')), modo === 'simples');
    await i.locator('[data-link-foto]').click(); await q.fill('#l-link', LINK); await q.setInputFiles('#l-foto', await q.jpeg('#3b6ea5')); await q.locator('#l-escolhida img').waitFor(); assert(!await q.larga(), `${n}: a tela do link passa da largura`); await q.foto(`7-${n}-tela`);
    const pequenos = await q.evaluate(simples => [...document.querySelectorAll('#link-foto :is(h2,label,p,button,input)')].filter(e => e.getClientRects().length && (parseFloat(getComputedStyle(e).fontSize) < 16 && (simples || e.matches('input')) || e.matches('button,.botao') && e.getBoundingClientRect().height < 44)).map(e => e.id || e.textContent), modo === 'simples'); assert.deepEqual(pequenos, [], `${n}: pequeno demais`);
    await q.guardar(); await i.locator('.foto-compra img').waitFor(); assert(!await q.larga(), `${n}: a lista passa da largura`); await i.scrollIntoViewIfNeeded(); await q.foto(`8-${n}-lista`);
    assert(await i.evaluate(li => { const f = li.querySelector('.foto-compra').getBoundingClientRect(), t = li.querySelector('.acoes').getBoundingClientRect(); return f.bottom <= t.top && f.right <= li.getBoundingClientRect().right; }), `${n}: a foto cobre os botões`);
    await q.click('#novo-item summary'); await q.setInputFiles('#c-foto', await q.jpeg('#4a7c59')); await q.locator('#c-escolhida img').waitFor(); assert(!await q.larga(), `${n}: o formulário passa da largura`); await q.locator('#c-link').scrollIntoViewIfNeeded(); await q.foto(`9-${n}-novo`); await q.context().close();
  }
  assert.deepEqual(erros, []); await b.close(); srv.close(); console.log('compras: ok');
})().catch(e => { console.error(e); process.exit(1); });
