// Testa o valor, o link e a foto dos produtos da lista de compras, e o tamanho de cada item, no app completo e no modo simples, em tamanho de celular. Dados inventados.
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
    p.guardar = async () => { await p.click('#form-produto [type=submit]'); await p.locator('#editar-produto').waitFor({ state: 'hidden' }); };
    p.editar = async i => { if (!await i.locator('.acoes').isVisible()) await i.locator('[data-opcoes]').click(); await i.locator('.acoes [data-editar]').click(); };
    p.novo = async () => { if (!await p.locator('#c-item').isVisible()) await p.click('#novo-item summary'); };
    p.textos = async s => (await p.locator(s).allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim());
    await p.goto(url); return p;
  };
  const p = await abrir('completo');

  // o que vale como link
  const ler = t => p.evaluate(t => lerLink(t), t);
  for (const [t, certo] of [[LINK, LINK], ['  www.exemplo.com/p/1 ', 'https://www.exemplo.com/p/1'], ['exemplo.co.jp', 'https://exemplo.co.jp/'], ['Olha isto! https://a.exemplo.jp/x?y=1. Comprei', 'https://a.exemplo.jp/x?y=1'], ['商品「https://a.exemplo.jp/item」です', 'https://a.exemplo.jp/item'], ['HTTP://EXEMPLO.COM/A', 'http://exemplo.com/A'],
    ['', ''], [null, ''], ['caneta azul', ''], ['caneta', ''], ['3.50', ''], ['https://', ''], ['https://semponto', ''], ['javascript:alert(1)', ''], ['javascript:alert(1)//https.com', ''], ['data:text/html,<b>x', ''], ['eu@exemplo.com', ''], ['https://exemplo.com/' + 'a'.repeat(3000), '']]) assert.equal(await ler(t), certo, `lerLink(${t})`);

  // item que já estava na lista ganha link e foto
  await p.papelaria(); const caneta = p.item('Caneta de gel'), caderno = p.item('Caderno');
  assert.equal(await caneta.locator('.foto-compra, a:text("Abrir link")').count(), 0); await p.foto('1-antes');
  // as opções ficam atrás do "⋯", de um item de cada vez, e continuam abertas quando a lista é redesenhada
  const abertos = () => p.evaluate(() => [...document.querySelectorAll('#compras>li')].map(li => [li.querySelector('.acoes').getClientRects().length > 0, li.querySelector('.mais').getAttribute('aria-expanded')].join())), mais = i => i.locator('[data-opcoes]').click();
  assert.deepEqual(await abertos(), ['false,false', 'false,false']); await mais(caderno); await mais(caneta); assert.deepEqual((await abertos()).sort(), ['false,false', 'true,true']); assert(await caneta.locator('[data-apagar]').isVisible()); await p.evaluate(() => desenhar()); assert(await caneta.locator('[data-apagar]').isVisible()); await mais(caneta); assert.deepEqual(await abertos(), ['false,false', 'false,false']); assert.equal(await caneta.locator('[data-opcoes]').getAttribute('aria-label'), 'Opções de Caneta de gel azul 0.38');
  await p.editar(caneta); assert.equal(await p.inputValue('#l-item'), 'Caneta de gel azul 0.38'); assert.deepEqual([await p.inputValue('#l-loja'), await p.inputValue('#l-nota')], ['Loft', '3 unidades']); await p.foto('2-tela');
  await p.fill('#l-link', 'loja sem endereço'); await p.click('#form-produto [type=submit]'); assert.match(await p.textContent('#msg-l-produto'), /não parece completo/); assert(await p.locator('#editar-produto').isVisible()); assert.equal((await p.salvo())[0].link, undefined);
  await p.setInputFiles('#l-foto', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('não é foto') }); await p.waitForFunction(() => /Não consegui abrir/.test($('#msg-l-produto').textContent)); assert(!await p.locator('#l-escolhida').isVisible());
  await p.fill('#l-link', LINK); await p.setInputFiles('#l-foto', await p.jpeg('#3b6ea5')); await p.locator('#l-escolhida img').waitFor(); assert(!await p.locator('#msg-l-produto').isVisible()); assert(!await p.larga()); await p.foto('3-preenchida');
  await p.guardar(); await caneta.locator('.foto-compra img').waitFor(); await p.foto('4-lista');
  const a = caneta.locator('a:text("Abrir link")'); assert.deepEqual([await a.getAttribute('href'), await a.getAttribute('target'), await a.getAttribute('rel')], [LINK, '_blank', 'noopener noreferrer']); assert.equal(await p.getByText('Link do produto', { exact: true }).isVisible(), false);
  let [c] = await p.salvo(); assert.equal(c.link, LINK); assert.deepEqual(await p.cofre(), [c.foto]); assert(JSON.stringify(c).length < 400, 'a imagem não pode ir para a lista');
  assert.deepEqual(await p.evaluate(async id => { const f = await Cofre.arquivo(id), i = await abrirImagem(new Blob([f.bytes])); return Math.max(i.naturalWidth, i.naturalHeight); }, c.foto), 1600);
  // a foto amplia; marcar como comprado não tira nada
  await caneta.locator('.foto-compra').click(); await p.waitForFunction(() => $('#fotos').open && !$('#btn-foto-enviar').disabled); await p.foto('5-ampliada'); await p.click('#btn-fotos-fechar');
  await caneta.locator('input').check(); assert(await caneta.locator('.foto-compra').isVisible() && await a.isVisible()); await caneta.locator('input').uncheck();
  // cancelar não muda nada; trocar a foto apaga a antiga; remover apaga do aparelho
  await p.editar(caneta); assert.equal(await p.inputValue('#l-link'), LINK); assert(await p.locator('#l-escolhida').isVisible()); await p.click('#l-escolhida button'); await p.fill('#l-link', ''); await p.fill('#l-item', 'Outro nome'); await p.fill('#l-iene', '500'); await p.click('#btn-editar-fechar'); assert.deepEqual((await p.salvo())[0], c);
  await p.editar(caneta); await p.setInputFiles('#l-foto', await p.jpeg('#a53b3b')); await p.waitForFunction(id => produtoDaLista && !$('#msg-l-produto').textContent && $('#l-escolhida img').src !== Cofre.item(id).fotos[0].mini, c.foto); await p.guardar();
  const nova = (await p.salvo())[0].foto; assert.notEqual(nova, c.foto); await p.waitForFunction(id => !Cofre.item(id), c.foto); assert.deepEqual(await p.cofre(), [nova]); assert.equal(await p.evaluate(async id => (await Cofre.arquivo(id)) === undefined, c.foto), true);
  // reabrir o app mantém tudo
  await p.reload(); await p.papelaria(); await caneta.locator('.foto-compra img').waitFor(); assert.equal(await a.getAttribute('href'), LINK);
  await p.editar(caneta); await p.click('#l-escolhida button'); await p.guardar(); assert.equal(await caneta.locator('.foto-compra').count(), 0); await p.waitForFunction(() => !Cofre.lista('compra').length); assert.equal((await p.salvo())[0].foto, undefined); assert.equal((await p.salvo())[0].link, LINK);

  // item novo já com link e foto; o formulário fica limpo depois
  await p.click('#novo-item summary'); await p.fill('#c-item', 'Borracha <b>x</b>'); await p.fill('#c-link', 'Achei! https://loja.exemplo.jp/b"onclick=1'); await p.setInputFiles('#c-foto', await p.jpeg('#4a7c59', 2400, 1800)); await p.locator('#c-escolhida img').waitFor(); await p.selectOption('#c-setor', 'papelaria');
  await p.locator('#c-item').scrollIntoViewIfNeeded(); await p.foto('6-novo'); assert(!await p.larga());
  await p.evaluate(() => { const f = $('#form-compra'); f.requestSubmit(); f.requestSubmit(); });   // dois toques seguidos
  const borracha = p.item('Borracha <b>x</b>'); await borracha.locator('.foto-compra img').waitFor(); assert.equal((await p.salvo()).length, 3, 'dois toques não podem criar dois itens'); assert.equal(await borracha.locator('a:text("Abrir link")').getAttribute('onclick'), null); assert.equal(await borracha.locator('h3 b').count(), 0);
  assert.deepEqual(await p.evaluate(() => [$('#c-item').value, $('#c-link').value, $('#c-escolhida').hidden, $('#msg-c-produto').hidden]), ['', '', true, true]);
  // sem link nem foto continua como antes
  await p.novo(); await p.fill('#c-item', 'Régua'); await p.selectOption('#c-setor', 'papelaria'); await p.click('#form-compra [type=submit]'); await p.item('Régua').waitFor(); assert.deepEqual(Object.keys((await p.salvo())[3]).sort(), ['id', 'item', 'loja', 'nota', 'ok', 'setor']);

  // valor: em ienes ou em reais, sempre aproximado; os reais acompanham a cotação do conversor
  await p.evaluate(() => { cambio = { taxa: 0.035, dia: '2031-01-01', manual: true }; desenharCotacao(); });
  assert.equal(await caneta.locator('.valor').innerText(), 'Pôr valor'); assert(!await p.locator('#total-setor').isVisible());
  await caneta.locator('.valor').click(); await p.waitForFunction(() => document.activeElement.id === 'l-iene'); assert.match(await p.textContent('#l-cotacao'), /1\.000 ienes = R\$ 35,00/);
  await p.fill('#l-iene', '1200'); assert.deepEqual([await p.inputValue('#l-iene'), await p.inputValue('#l-real')], ['1.200', '42']); await p.guardar(); assert.equal((await p.salvo())[0].valor, 1200);
  assert.equal((await p.textos('#compras .valor:not(.falta)')).join(), 'Cerca de R$ 42 · ¥1.200'); assert.deepEqual(await p.textos('#total-setor'), ['Falta comprar: cerca de R$ 42 · ¥1.200 3 itens ainda sem valor']);
  await caderno.locator('.valor').click(); await p.fill('#l-real', '3,50'); assert.equal(await p.inputValue('#l-iene'), '100'); await p.guardar(); assert.equal(await caderno.locator('.valor').innerText().then(x => x.replace(/\s+/g, ' ')), 'Cerca de R$ 3,50 · ¥100');
  await p.evaluate(() => { cambio = { ...cambio, taxa: 0.04 }; desenharCotacao(); }); assert.deepEqual(await p.textos('#total-setor'), ['Falta comprar: cerca de R$ 52 · ¥1.300 2 itens ainda sem valor']);   // a cotação mudou
  for (const [campo, t, certo] of [['iene', 'abc', undefined], ['iene', '0', undefined], ['real', '1.234,50', 30863], ['real', '999999999999', 999999999], ['iene', '1980', 1980], ['iene', '', undefined]]) { await p.editar(caderno); await p.fill(`#l-${campo}`, t); await p.guardar(); assert.equal((await p.salvo())[1].valor, certo, `${campo} ${t}`); }
  // corrigir um valor já preenchido: um algarismo a menos nos reais; nos ienes, o cursor não pula para o fim quando os pontos mudam de lugar
  await p.editar(caderno); await p.fill('#l-iene', '35000'); assert.equal(await p.inputValue('#l-real'), '1400'); await p.focus('#l-real'); await p.keyboard.press('End'); await p.keyboard.press('Backspace'); assert.equal(await p.inputValue('#l-iene'), '3.500');
  for (const [de, cursor, teclas, certo] of [['1250', 3, ['Backspace', '8'], '1.850'], ['1250', 1, ['Backspace', '3'], '3.250'], ['125000', 4, ['Backspace', 'Backspace', '8'], '128.000'], ['1250', 5, ['0', '0'], '125.000']]) { await p.fill('#l-iene', de); await p.evaluate(n => $('#l-iene').setSelectionRange(n, n), cursor); for (const k of teclas) await p.keyboard.press(k); assert.equal(await p.inputValue('#l-iene'), certo); }
  await p.click('#btn-editar-fechar');
  // o que já foi comprado sai da conta, e um item comprado sem valor não pede valor
  await p.editar(caderno); await p.fill('#l-iene', '300'); await p.guardar(); await caderno.locator('input').check(); assert.deepEqual(await p.textos('#total-setor'), ['Falta comprar: cerca de R$ 48 · ¥1.200 2 itens ainda sem valor']); assert(await caderno.locator('.valor').isVisible());
  await p.item('Régua').locator('input').check(); assert.equal(await p.item('Régua').locator('.valor').count(), 0); await p.item('Régua').locator('input').uncheck(); await caderno.locator('input').uncheck();
  await p.click('#btn-setores'); assert.deepEqual(await p.textos('#total-compras'), ['Falta comprar: cerca de R$ 60 · ¥1.500 2 itens ainda sem valor']); await p.papelaria();
  // editar muda também o nome, a loja e a observação, e o item continua no setor em que estava
  await p.evaluate(() => { delete S.compras[1].setor; salvar(); }); assert.equal(await p.evaluate(() => setorDe(S.compras[1])), 'papelaria'); await p.editar(caderno); await p.fill('#l-item', '   '); await p.click('#form-produto [type=submit]'); assert(await p.locator('#editar-produto').isVisible()); await p.fill('#l-item', 'Shampoo <i>x</i>'); await p.fill('#l-loja', 'Loft'); await p.fill('#l-nota', 'azul'); await p.guardar();
  { const x = (await p.salvo())[1]; assert.deepEqual([x.item, x.loja, x.nota, x.setor, x.valor], ['Shampoo <i>x</i>', 'Loft', 'azul', 'papelaria', 300]); assert(await p.item('Shampoo <i>x</i>').isVisible()); assert.equal(await p.locator('#compras h3 i').count(), 0); }
  // item novo já com valor; o campo fica limpo depois
  await p.novo(); await p.fill('#c-item', 'Estojo'); await p.fill('#c-real', '40'); assert.equal(await p.inputValue('#c-iene'), '1.000'); await p.selectOption('#c-setor', 'papelaria'); await p.click('#form-compra [type=submit]'); await p.item('Estojo').waitFor(); assert.equal((await p.salvo())[4].valor, 1000); assert.deepEqual([await p.inputValue('#c-iene'), await p.inputValue('#c-real')], ['', '']); await p.editar(p.item('Estojo')); await p.click('#btn-editar-fechar'); await p.item('Estojo').locator('[data-apagar]').click();

  // o produto que vem do código de barras começa sem o valor, o link e a foto do rascunho
  await p.novo(); await p.fill('#c-iene', '800'); await p.fill('#c-link', LINK); await p.setInputFiles('#c-foto', await p.jpeg('#333')); await p.locator('#c-escolhida img').waitFor();
  assert.deepEqual(await p.evaluate(() => { produto = { nome: 'Cola em bastão', codigo: '4900000000000' }; $('#btn-na-lista').click(); return [$('#c-item').value, $('#c-iene').value, $('#c-real').value, $('#c-link').value, $('#c-escolhida').hidden]; }), ['Cola em bastão', '', '', '', true]); await p.fill('#c-item', '');

  // a família recebe só o produto e a loja
  const vai = await p.evaluate(() => { const antes = S.familia; S.compras[0].foto = 'f1'; S.familia = { quer: true, eu: 'e1', nome: 'Ana', itens: {}, quis: [] }; acertarDesejos(); const t = Object.values(S.familia.itens).map(x => JSON.parse(x)); S.familia = antes; delete S.compras[0].foto; return t; });
  assert.deepEqual(vai.map(v => Object.keys(v).sort()), Array(2).fill(['em', 'item', 'loja', 'por'])); assert(!JSON.stringify(vai).includes('1200'));

  // pôr a loja num item que não tinha passa a mostrar o item para a família: a mesma tela deixa esconder
  await p.papelaria(); await p.evaluate(() => { window.familiaDeAntes = S.familia; S.familia = { quer: true, eu: 'e1', nome: 'Ana', n: 0, base: {}, pessoas: { e1: 'Ana' }, itens: {}, quis: [] }; }); const pedidos = () => p.evaluate(() => Object.values(S.familia.itens).filter(Boolean).map(x => JSON.parse(x).item)), regua = p.item('Régua');
  await p.editar(regua); assert(!await p.locator('#l-oculto').isChecked()); await p.fill('#l-loja', 'Loft'); await p.check('#l-oculto'); await p.guardar(); assert(!(await pedidos()).includes('Régua')); assert.equal((await p.salvo())[3].oculto, true);
  await p.editar(regua); assert(await p.locator('#l-oculto').isChecked()); await p.uncheck('#l-oculto'); await p.guardar(); assert((await pedidos()).includes('Régua')); assert.equal((await p.salvo())[3].oculto, undefined);
  await p.evaluate(() => { S.familia = window.familiaDeAntes; }); await p.editar(regua); assert(!await p.locator('#l-oculto-caixa').isVisible()); await p.click('#btn-editar-fechar');

  // copiar e colar: o link vai no texto, um link ruim fica de fora e a foto reaparece no mesmo celular
  const colar = t => p.evaluate(t => { $('#colar').value = t; $('#btn-colar').click(); return S.compras; }, t), copia = await p.evaluate(() => JSON.stringify(S)); assert(!copia.includes('data:image'));
  let lista = await colar(copia); const bo = lista.find(x => x.item.startsWith('Borracha')); assert.deepEqual([lista.find(x => x.item.startsWith('Caneta')).link, lista.find(x => x.item.startsWith('Caneta')).valor], [LINK, 1200]); assert(bo.foto && bo.link); assert.equal(await p.evaluate(() => fotoDaCompra(S.compras.find(x => x.item.startsWith('Borracha'))) !== null), true);
  lista = await colar(JSON.stringify({ compras: [{ item: 'Fita', link: 'javascript:alert(1)', foto: 'naoexiste', valor: '<b>9</b>' }, { item: 'Cola', link: 'exemplo.com/cola', valor: 450.4 }, { item: 'Lápis', valor: -5 }] })); assert.deepEqual(lista.slice(-3).map(x => [x.link, x.foto, x.valor]), [[undefined, undefined, undefined], ['https://exemplo.com/cola', undefined, 450], [undefined, undefined, undefined]]);
  assert.deepEqual(await p.evaluate(() => ['1200', '1.200', '¥1.200', '1.234.567', ' 1 200 ', true, null, '1.200 ienes', 1e12].map(lerValor)), [1200, 1200, 1200, 1234567, 1200, 0, 0, 0, 0]);
  // uma observação colada com quebra de linha não perde o espaço quando o item é editado
  await colar(JSON.stringify({ compras: [{ item: 'Estojo novo', nota: 'azul\n3 unidades', setor: 'papelaria' }] })); await p.papelaria(); await p.editar(p.item('Estojo novo')); await p.fill('#l-iene', '100'); await p.guardar(); assert.equal((await p.salvo()).find(x => x.item === 'Estojo novo').nota, 'azul 3 unidades');
  // apagar o item apaga a foto do aparelho
  await p.papelaria(); await borracha.locator('[data-opcoes]').click(); await borracha.locator('[data-apagar]').click(); await p.waitForFunction(() => !Cofre.lista('compra').length); assert.equal(await p.evaluate(async id => (await Cofre.arquivo(id)) === undefined, bo.foto), true);
  // sem espaço: avisa, não guarda pela metade e deixa adicionar sem a foto
  await p.evaluate(() => { window.gravarDeVerdade = Cofre.gravar; Cofre.gravar = async () => { throw new DOMException('cheio', 'QuotaExceededError'); }; }); await p.editar(caneta); await p.fill('#l-link', 'https://outra.exemplo.jp/'); await p.setInputFiles('#l-foto', await p.jpeg('#333')); await p.locator('#l-escolhida img').waitFor(); await p.click('#form-produto [type=submit]'); await p.waitForFunction(() => /sem espaço/.test($('#msg-l-produto').textContent));
  assert.equal((await p.salvo()).find(x => x.item.startsWith('Caneta')).link, LINK); await p.click('#l-escolhida button'); await p.guardar(); assert.equal((await p.salvo()).find(x => x.item.startsWith('Caneta')).link, 'https://outra.exemplo.jp/'); await p.evaluate(() => { Cofre.gravar = window.gravarDeVerdade; });

  // nada passa da largura. No simples, letras e toques grandes; no completo, itens baixos, letra de 13 px para cima e toques de 44 px
  for (const [modo, w, h] of [['simples', 390, 844], ['simples', 320, 568], ['completo', 390, 844], ['completo', 320, 568]]) {
    const q = await abrir(modo, { width: w, height: h }), n = `${modo}-${w}`; await q.papelaria(); const i = q.item('Caneta de gel'); assert.equal(await q.evaluate(() => document.body.classList.contains('facil')), modo === 'simples');
    await q.editar(i); await q.fill('#l-iene', '330'); await q.fill('#l-link', LINK); await q.setInputFiles('#l-foto', await q.jpeg('#3b6ea5')); await q.locator('#l-escolhida img').waitFor(); assert(!await q.larga(), `${n}: a tela do link passa da largura`); await q.foto(`7-${n}-tela`);
    const pequenos = await q.evaluate(simples => [...document.querySelectorAll('#editar-produto :is(h2,label,p,button,input)')].filter(e => e.getClientRects().length && (parseFloat(getComputedStyle(e).fontSize) < 16 && (simples || e.matches('input')) || e.matches('button,.botao') && e.getBoundingClientRect().height < 44)).map(e => e.id || e.textContent), modo === 'simples'); assert.deepEqual(pequenos, [], `${n}: pequeno demais`);
    await q.guardar(); await i.locator('.foto-compra img').waitFor(); assert(!await q.larga(), `${n}: a lista passa da largura`); await i.evaluate(li => li.scrollIntoView({ block: 'center' })); await q.foto(`8-${n}-lista`);
    assert(await i.evaluate(li => { const f = li.querySelector('.foto-compra').getBoundingClientRect(), t = li.querySelector('.acoes').getBoundingClientRect(); return f.bottom <= t.top && f.right <= li.getBoundingClientRect().right; }), `${n}: a foto cobre os botões`);
    const simples = modo === 'simples', ruins = await q.evaluate(simples => [...document.querySelectorAll('#aba-compras *')].filter(e => e.getClientRects().length && !e.closest('svg,.so-voz') && ([...e.childNodes].some(x => x.nodeType === 3 && x.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < (simples ? 16 : 13) || e.matches('button:not(.valor),.acoes a,summary,#compras>li>input') && (e.getBoundingClientRect().height < (simples && e.matches('input') ? 26 : 44)))).map(e => `${e.tagName} ${e.className} ${e.textContent.slice(0, 20)}`), simples); assert.deepEqual(ruins, [], `${n}: pequeno demais na lista`);
    assert.equal(await i.locator('[data-opcoes]').isVisible(), !simples); assert.equal(await q.locator('.valor.falta').isVisible(), !simples);
    if (!simples) {   // fechado, um item com foto, valor, loja e observação ocupa pouco mais que a foto; o toque no valor pega mais que a letra
      await i.locator('[data-opcoes]').click(); const alto = (await i.boundingBox()).height; assert(alto <= (w > 350 ? 100 : 116), `${n}: item com ${alto} px de altura`); await q.foto(`8-${n}-fechado`);
      const v = await i.locator('.valor').boundingBox(); for (const y of [v.y - 4, v.y + v.height + 20]) { await q.mouse.click(v.x + 10, y); await q.locator('#editar-produto').waitFor(); await q.click('#btn-editar-fechar'); }
      // sem loja nem observação, os botões ficam logo abaixo do valor: cada um recebe o toque na altura toda, e o nome também
      await q.evaluate(l => { for (let k = 0; k < 9; k++) S.compras.push({ id: `x${k}`, item: `Item ${k}`, loja: '', nota: '', setor: 'papelaria', ok: false, link: l, ...(k % 2 ? { valor: 123456 } : {}) }); desenharCompras(); }, LINK);
      for (const k of [2, 3]) {
        const x = q.item(`Item ${k}`); await x.locator('[data-opcoes]').click(); await q.foto(`8-${n}-item-${k}`);
        assert.deepEqual(await x.evaluate(li => { const de = (e, y) => { const c = e.getBoundingClientRect(); return document.elementFromPoint(c.x + 8, y < 0 ? c.bottom + y : c.y + y) === e; }; return [...li.querySelectorAll('.acoes>*')].filter(e => ![2, 12, -2].every(y => de(e, y))).map(e => e.textContent).concat([2, -2].every(y => de(li.querySelector('label'), y)) ? [] : 'nome'); }), [], `${n}: outro botão recebe o toque`);
      }
      // abrir as opções deixa o item inteiro à vista, mesmo quando o de cima fecha ou quando ele está junto da barra
      assert.deepEqual(await q.evaluate(() => {
        const tela = $('#aba-compras'), ruins = [], limites = () => [tela.getBoundingClientRect().top, document.querySelector('nav').getBoundingClientRect().top];
        for (let y = 0; y < tela.scrollHeight; y += 70) for (const li of document.querySelectorAll('#compras>[data-id]')) {
          const antes = li.previousElementSibling; if (antes && !antes.classList.contains('aberto')) antes.querySelector('.mais').click();
          tela.scrollTop = y; const b = li.querySelector('.mais').getBoundingClientRect(), [de, ate] = limites(); if (li.classList.contains('aberto') || b.top < de || b.bottom > ate) continue;
          li.querySelector('.mais').click(); const c = li.getBoundingClientRect(); if (c.top < de || c.bottom > ate) ruins.push(`${li.dataset.id} em ${y}: ${Math.round(c.top)} a ${Math.round(c.bottom)}`);
        }
        return ruins;
      }), [], `${n}: item aberto fora da tela`);
    }
    await q.click('#novo-item summary'); await q.setInputFiles('#c-foto', await q.jpeg('#4a7c59')); await q.locator('#c-escolhida img').waitFor(); assert(!await q.larga(), `${n}: o formulário passa da largura`); await q.locator('#c-link').scrollIntoViewIfNeeded(); await q.foto(`9-${n}-novo`); await q.context().close();
  }
  assert.deepEqual(erros, []); await b.close(); srv.close(); console.log('compras: ok');
})().catch(e => { console.error(e); process.exit(1); });
