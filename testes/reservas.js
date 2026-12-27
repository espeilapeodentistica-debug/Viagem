// Testa as reservas em tamanho de celular. Todos os nomes, códigos e prints são inventados.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..'), fotos = process.env.FOTOS, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reservas-'));
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let travado = false;   // simula sinal fraco: o servidor recebe o pedido e não responde
const srv = http.createServer((q, r) => { if (travado) return; const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
const dia = n => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
// Um print de ingresso inventado, com um quadriculado no lugar do QR.
const PRINT = `<body style="margin:0;font:600 26px sans-serif;background:#fff;text-align:center"><div style="padding:40px"><p>Museu de Exemplo</p><div style="width:300px;height:300px;margin:30px auto;background:conic-gradient(#111 25%,#fff 0 50%,#111 0 75%,#fff 0) 0 0/40px 40px"></div><p>1 adulto</p><p style="font-size:18px">Ingresso inventado para o teste</p></div>`;
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const arte = await b.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 }); await arte.setContent(PRINT);
  const png = path.join(tmp, 'ingresso.png'), pdf = path.join(tmp, 'passagem.pdf'), ruim = path.join(tmp, 'ruim.pdf'); await arte.screenshot({ path: png });
  await arte.setContent('<h1>Passagem de exemplo</h1><p>東京 → 京都</p><div style="break-before:page"></div><h1>Página dois</h1>'); await arte.pdf({ path: pdf, format: 'A4' }); await arte.close(); fs.writeFileSync(ruim, '%PDF-1.4 quebrado');
  const novo = async (sw = 'block') => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: sw, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }); await require('./completo.js')(ctx);
    ctx.setDefaultTimeout(8000); await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); return [ctx, p];
  };
  const erros = []; process.on('exit', c => c && erros.length && console.error('erros na página:', erros));
  const [ctx, p] = await novo(), foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
  const abrir = async g => { await g.goto(url); await g.click('[data-cidade=toquio]'); await g.click('[data-ir=roteiro]'); };
  const cartao = t => p.locator('#lista-reservas li', { hasText: t });
  const criar = async (campos, arquivos = []) => {
    await p.click('#btn-nova-reserva'); const { que, ...resto } = campos; if (que) await p.selectOption('#r-que', que);
    for (const [k, v] of Object.entries(resto)) await p.fill(`#r-${k}`, v);
    if (arquivos.length) { await p.setInputFiles('#r-arquivos', arquivos); await p.waitForFunction(() => document.querySelector('#msg-reserva').hidden, null, { timeout: 30000 }); }
  };
  const guardar = async () => { await p.click('#form-reserva [type=submit]'); await p.waitForFunction(() => !document.querySelector('#reserva').open); };
  await abrir(p);
  // as duas partes: Dias continua como era, e o app lembra a última aberta
  assert(await p.locator('#form-dia').isVisible()); assert(!await p.locator('#reservas').isVisible());
  await p.click('[data-parte=reservas]'); assert(!await p.locator('#form-dia').isVisible()); await p.getByText('Guarde aqui hotéis').waitFor(); await foto('1-vazio');
  await p.reload(); await p.click('[data-ir=roteiro]'); assert(await p.locator('#reservas').isVisible());
  // criar: hotel com saída, ingresso de hoje com print, trem com PDF de duas páginas, sem data, passada
  await criar({ que: 'hotel', titulo: 'Hotel de Exemplo', data: dia(-1), hora: '15:00', ate: dia(2), codigo: 'EXEMPLO123', local: 'Rua Inventada 1, Tóquio', nota: 'Café incluído' }); await foto('2-formulario'); await guardar();
  await criar({ titulo: 'Museu <b>Exemplo</b>', data: dia(0), hora: '10:30', codigo: 'ABC-000-XYZ', local: 'Museu de Exemplo', nota: 'Entrada pelo lado norte' }, [png]); assert.equal(await p.locator('#r-anexos li').count(), 1); await foto('3-com-print'); await guardar();
  await criar({ que: 'trem', titulo: 'Trem para Quioto', data: dia(1), hora: '09:12', codigo: 'TREM42' }, [pdf]); assert.equal(await p.locator('#r-anexos li').count(), 2, 'uma imagem por página do PDF'); await guardar();
  await criar({ que: 'restaurante', titulo: 'Jantar sem data' }); await guardar();
  await criar({ que: 'voo', titulo: 'Voo antigo', data: dia(-3) }); await guardar();
  assert.deepEqual(await p.locator('#lista-reservas h3').allTextContents(), ['Hoje', 'Próximas', 'Sem data']);
  assert.deepEqual(await p.locator('#lista-reservas>ul strong').allTextContents(), ['Hotel de Exemplo', 'Museu <b>Exemplo</b>', 'Trem para Quioto', 'Jantar sem data']);
  assert.equal(await cartao('Trem para Quioto').locator('.minis img').count(), 2); assert.equal(await p.locator('#passadas li').count(), 1);
  assert.equal(new URL(await cartao('Museu').locator('a').getAttribute('href')).searchParams.get('destination'), 'Museu de Exemplo');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390); await foto('4-lista');
  await p.locator('#passadas summary').click(); await p.locator('#copia-reservas summary').click(); await p.evaluate(() => { const a = document.querySelector('#aba-roteiro'); a.scrollTop = a.scrollHeight; }); await foto('5-fim'); await p.locator('#passadas summary').click();
  // nada disso entra nos dados comuns do app
  assert(!await p.evaluate(() => Object.values(localStorage).join('').match(/EXEMPLO123|TREM42|Hotel de Exemplo/)));
  // mostrar: código grande, copiar, print que amplia no ponto tocado
  await p.reload(); await p.click('[data-ir=roteiro]'); await cartao('Museu').locator('.bilhete').click(); await p.locator('.print img').waitFor(); assert(await p.locator('.print img').evaluate(async i => { await i.decode(); return i.naturalWidth === 780; }), 'o print fica do tamanho original');
  await foto('6-mostrar'); assert.equal(await p.locator('#i-codigo').textContent(), 'ABC-000-XYZ'); await p.click('#btn-copiar-codigo'); await p.getByText('Copiado').waitFor(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'ABC-000-XYZ');
  const caixa = await p.locator('.print').boundingBox(); await p.locator('.print button').click({ position: { x: caixa.width * .9, y: 200 } }); assert(await p.locator('.print').evaluate(e => e.scrollWidth > e.clientWidth * 2 && e.scrollLeft > 100), 'amplia do lado tocado'); await foto('7-ampliado');
  await p.locator('.print button').click(); assert.equal(await p.locator('.print').evaluate(e => e.scrollLeft), 0); await p.click('#btn-ingresso-fechar');
  await cartao('Trem para Quioto').locator('.bilhete').click(); await p.locator('.print img').nth(1).waitFor(); await foto('8-pdf'); await p.click('#btn-ingresso-fechar');
  // editar: datas trocadas não passam; tirar um anexo; PDF ruim avisa e não quebra
  await cartao('Hotel de Exemplo').locator('[data-editar]').click(); assert.equal(await p.inputValue('#r-codigo'), 'EXEMPLO123'); await p.fill('#r-ate', dia(-2)); await p.click('#form-reserva [type=submit]'); await p.getByText('Confira as datas').waitFor(); await p.fill('#r-ate', dia(3)); await guardar();
  await cartao('Trem para Quioto').locator('[data-editar]').click(); await p.click('[data-tirar-anexo="1"]'); await p.setInputFiles('#r-arquivos', ruim); await p.getByText('Não consegui abrir este PDF').waitFor(); await guardar(); assert.equal(await cartao('Trem para Quioto').locator('.minis img').count(), 1);
  const guardados = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('viagem-cofre'); r.onsuccess = () => { const q = r.result.transaction('arquivos').objectStore('arquivos').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.length); }; }; }));
  assert.equal(await guardados(), 3, 'print, página 1 e PDF original; a página tirada foi apagada');
  // enviar: escolhe se vai o código e o print
  await p.evaluate(() => { window.enviado = []; navigator.canShare = () => true; navigator.share = async d => { window.enviado.push({ text: d.text, files: (d.files || []).map(f => `${f.type} ${f.size > 0}`) }); }; });
  await cartao('Museu').locator('[data-enviar]').click(); await p.waitForFunction(() => !document.querySelector('#btn-enviar').disabled); await foto('9-enviar'); await p.click('#btn-enviar'); await p.waitForFunction(() => !document.querySelector('#enviar').open);
  await cartao('Trem para Quioto').locator('[data-enviar]').click(); await p.uncheck('#e-codigo'); await p.waitForFunction(() => !document.querySelector('#btn-enviar').disabled); await p.click('#btn-enviar'); await p.waitForFunction(() => !document.querySelector('#enviar').open);
  const [e1, e2] = await p.evaluate(() => window.enviado); assert.match(e1.text, /Museu <b>Exemplo<\/b>[^]*10:30[^]*Código: ABC-000-XYZ/); assert.deepEqual(e1.files, ['image/png true']); assert(!/TREM42/.test(e2.text)); assert.deepEqual(e2.files, ['application/pdf true'], 'manda o PDF original, não as imagens dele');
  // família (simulada): só aparece com a viagem compartilhada; o código só vai se marcar, e os prints nunca
  assert.equal(await p.evaluate(() => { document.querySelector('#btn-nova-reserva').click(); const v = document.querySelector('#r-familia-caixa').hidden; document.querySelector('#reserva').close(); return v; }), true);
  await p.evaluate(() => { const banco = {}; Object.assign(familia, { ativa: () => true, guardar: (t, id, o) => { banco[id] = o; return true; }, lista: () => Object.entries(banco).filter(([, o]) => o).map(([id, o]) => ({ id, ...o })) }); window.banco = banco; banco.outra1 = { que: 'x', titulo: '<img src=x onerror=alert(1)>', data: 'ontem', hora: '99', por: 'Pessoa B', codigo: '' }; document.dispatchEvent(new Event('familia-mudou')); });
  await cartao('de Pessoa B').waitFor(); assert.equal(await cartao('de Pessoa B').locator('[data-editar]').count(), 0); assert.equal(await p.locator('#lista-reservas img[src=x]').count(), 0);
  await cartao('Museu').locator('[data-editar]').click(); assert(!await p.locator('#r-com-codigo').isVisible()); await p.check('#r-familia'); await p.locator('#r-familia-caixa').scrollIntoViewIfNeeded(); await foto('10-familia'); await guardar();
  let pub = await p.evaluate(() => Object.values(window.banco).find(o => /Museu/.test(o?.titulo))); assert(pub && !('codigo' in pub) && !('anexos' in pub) && !JSON.stringify(pub).includes('data:image'));
  await cartao('Museu').locator('[data-editar]').click(); await p.check('#r-com-codigo'); await guardar(); pub = await p.evaluate(() => Object.values(window.banco).find(o => /Museu/.test(o?.titulo))); assert.equal(pub.codigo, 'ABC-000-XYZ');
  assert.equal(await cartao('Museu').count(), 1, 'a reserva publicada não aparece em dobro');
  await cartao('Museu').locator('[data-editar]').click(); await p.uncheck('#r-familia'); await guardar(); assert(!await p.evaluate(() => Object.values(window.banco).some(o => /Museu/.test(o?.titulo))));
  // cópia: outro celular recupera tudo, com o print; um arquivo qualquer não apaga nada
  await p.evaluate(() => { navigator.canShare = undefined; }); if (!await p.locator('#btn-guardar-copia').isVisible()) await p.locator('#copia-reservas summary').click();
  const [baixado] = await Promise.all([p.waitForEvent('download'), p.click('#btn-guardar-copia')]), zip = path.join(tmp, 'copia.zip'); await baixado.saveAs(zip); assert.match(baixado.suggestedFilename(), /^reservas-\d{4}-\d\d-\d\d\.zip$/);
  assert.match(require('child_process').execFileSync('unzip', ['-t', zip]).toString(), /No errors detected/);
  const [ctx2, q] = await novo(); await abrir(q); await q.click('[data-parte=reservas]'); await q.locator('#copia-reservas summary').click();
  await q.setInputFiles('#copia-arquivo', zip); await q.getByText('5 reservas recuperadas').waitFor(); await q.setInputFiles('#copia-arquivo', png); await q.getByText('não parece ser uma cópia').waitFor(); assert.equal(await q.locator('#lista-reservas [data-reserva]').count(), 5);
  await q.locator('#lista-reservas li', { hasText: 'Museu' }).locator('.bilhete').click(); assert(await q.locator('.print img').evaluate(async i => { await i.decode(); return i.naturalWidth === 780; })); await ctx2.close();
  // sem internet, e com sinal tão fraco que nada responde: o app abre e mostra o print
  const [ctx3, o] = await novo('allow'); await abrir(o); await o.evaluate(() => navigator.serviceWorker.ready); await o.waitForFunction(() => navigator.serviceWorker.controller); await o.click('[data-parte=reservas]');
  await o.locator('#copia-reservas summary').click(); await o.setInputFiles('#copia-arquivo', zip); await o.getByText('5 reservas recuperadas').waitFor();
  for (const modo of ['sem internet', 'sinal fraco']) {
    await ctx3.setOffline(modo === 'sem internet'); travado = modo === 'sinal fraco'; await o.reload({ waitUntil: 'commit', timeout: 20000 }); await o.locator('#partes-roteiro button').first().waitFor({ state: 'attached', timeout: 20000 }); await o.click('[data-ir=roteiro]');
    await o.locator('#lista-reservas li', { hasText: 'Museu' }).locator('.bilhete').click(); assert(await o.locator('.print img').evaluate(async i => { await i.decode(); return i.naturalWidth === 780; }), modo);
  }
  travado = false; await ctx3.close();
  // apagar pede confirmação e leva os arquivos junto
  await cartao('Museu').locator('[data-editar]').click(); await p.click('#btn-apagar-reserva'); await p.getByText('Apagar mesmo?').waitFor(); await p.click('#btn-apagar-reserva'); await p.waitForFunction(() => !document.querySelector('#reserva').open); assert.equal(await cartao('Museu').count(), 0); assert.equal(await guardados(), 2);
  // o roteiro continua funcionando
  await p.click('[data-parte=dias]'); await p.fill('#d-data', dia(0)); await p.selectOption('#d-cidade', 'toquio'); await p.click('#form-dia [type=submit]'); assert.equal(await p.locator('#dias li').count(), 1); await foto('11-dias');
  assert.deepEqual(erros, []); await b.close(); srv.closeAllConnections(); srv.close(); fs.rmSync(tmp, { recursive: true }); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
