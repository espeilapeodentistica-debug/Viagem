// Testa carregar o roteiro inteiro de um arquivo, sozinha e na viagem em família (dois celulares e o servidor de verdade), e a contagem até o voo. Tudo inventado.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roteiro-'));
const ROTEIRO = {
  app: 'viagem', tipo: 'roteiro', versao: 1,
  dias: [
    { id: 'ex-1', data: '2031-05-10', cidade: 'toquio', nota: 'Chegada de exemplo. Dia leve.' }, { id: 'ex-2', data: '2031-05-11', cidade: 'arashiyama', nota: 'Bosque de <b>bambu</b>.' }, { id: 'ex-3', data: '2031-05-12', cidade: 'hakone', nota: '' },
    { id: 'ex-4', data: '2031-05-13', cidade: 'cidade-que-nao-existe', nota: 'x' },
  ],
  reservas: [
    { id: 'ex-voo', que: 'voo', titulo: 'Voo EX100', data: '2031-05-08', hora: '22:00', local: 'Aeroporto de Exemplo', nota: 'Chegar cedo.' },
    { id: 'ex-hotel', que: 'hotel', titulo: 'Hotel de Exemplo', data: '2031-05-10', ate: '2031-05-11', local: 'Rua Inventada 1' },
    { id: 'ex-museu', que: 'ingresso', titulo: 'Museu de Exemplo', data: '2031-05-11', hora: '14:00', codigo: 'SEGREDO42' },
  ],
};
const arquivo = path.join(tmp, 'roteiro.json'), ruim = path.join(tmp, 'ruim.json'); fs.writeFileSync(arquivo, JSON.stringify(ROTEIRO)); fs.writeFileSync(ruim, '{"compras":[]}');
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = []; process.on('exit', c => c && erros.length && console.error('erros na página:', erros));
  const celular = async (nome, { simples = false, viagem = { aqui: { cidade: 'toquio' } }, quando, tela = { width: 390, height: 844 } } = {}) => {
    const c = await b.newContext({ viewport: tela, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' }); if (!simples) await require('./completo.js')(c);
    c.setDefaultTimeout(8000); await c.route(/^https:/, r => { const u = r.request().url(); return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort(); });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { } }, JSON.stringify(viagem)); if (quando) await c.clock.install({ time: new Date(quando) });
    const p = await c.newPage(); p.on('pageerror', e => erros.push(`${nome}: ${e.message}`)); await p.goto(srv.url);
    p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.roteiro = () => p.evaluate(() => { irPara('roteiro'); abrirParte('dias'); $('#carregar').open = true; });
    p.dias = () => p.evaluate(() => S.dias.map(d => [d.id, d.data, d.cidade, d.nota]).sort()); p.reservas = () => p.evaluate(() => reservas().map(r => [r.id, r.codigo, !!r.familia, r.por || '']));
    p.msg = () => p.textContent('#msg-carregar'); p.carregar = async (q = 'so', f = arquivo) => { await p.roteiro(); await p.setInputFiles('#carregar-arquivo', f); await p.locator(`[data-carregar=${q}]`).click(); await p.locator('#msg-carregar').waitFor(); };
    p.livre = sel => p.evaluate(s => [...document.querySelectorAll(s)].every(e => { const r = e.getBoundingClientRect(); return [r.top + 4, r.bottom - 4].every(y => e.contains(document.elementFromPoint(r.left + r.width / 2, y))); }), sel);   // nada por cima: nem a barra de baixo, nem a placa
    p.foraDaTela = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); };
  const entrar = async (p, nome, codigo) => { await p.evaluate(c => abrirEntrada(!c, c || ''), codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(p); };

  // sozinha: mostra o que há no arquivo, e nada muda antes do toque
  const p = await celular('Ana', { viagem: { aqui: { cidade: 'toquio' }, dias: [{ id: 'meu', data: '2031-05-12', cidade: 'hakone', nota: '' }, { id: 'outro', data: '2031-05-10', cidade: 'toquio', nota: 'Nota minha' }], compras: [{ id: 'c1', item: 'Caneta', loja: '', nota: '', ok: false }], fora: { 'cidade|arashiyama': { nome: 'Arashiyama', cid: '' } } } });
  await p.roteiro(); await p.setInputFiles('#carregar-arquivo', ruim); await p.locator('#msg-carregar').waitFor(); assert.match(await p.msg(), /não parece ser um roteiro/);
  await p.setInputFiles('#carregar-arquivo', arquivo); await p.locator('[data-carregar]').waitFor(); assert.match(await p.textContent('#carregar-escolha'), /3 dias e 3 reservas\. 1 item ficou de fora.*crie ou entre na viagem em família/); assert.equal((await p.dias()).length, 2); assert.equal((await p.reservas()).length, 0); assert(await p.livre('#carregar-escolha button'), 'o botão não fica atrás da barra'); await p.foto('r1-escolha');
  await p.click('[data-carregar=so]'); await p.locator('#msg-carregar').waitFor(); assert.match(await p.msg(), /Pronto: 2 dias e 3 reservas no app/); assert(await p.livre('#msg-carregar'));
  assert.deepEqual(await p.dias(), [['ex-1', '2031-05-10', 'toquio', 'Chegada de exemplo. Dia leve.'], ['ex-2', '2031-05-11', 'arashiyama', 'Bosque de <b>bambu</b>.'], ['meu', '2031-05-12', 'hakone', ''], ['outro', '2031-05-10', 'toquio', 'Nota minha']]);
  assert.deepEqual(await p.evaluate(() => [S.compras.length, Object.keys(S.fora)]), [1, []], 'a lista fica; a cidade excluída volta; o dia igual, sem nota, não se repete'); assert.equal(await p.locator('#dias b').count(), 0); assert.equal(await p.foraDaTela(), 0); await p.foto('r2-carregado');
  assert.deepEqual(await p.reservas(), [['ex-voo', '', false, ''], ['ex-hotel', '', false, ''], ['ex-museu', 'SEGREDO42', false, '']]);
  // de novo: nada se repete, e o que ela mudou no app continua
  await p.evaluate(() => { S.dias.find(d => d.id === 'ex-1').nota = 'Mudei'; salvar(); }); await p.reload(); await p.carregar(); assert.match(await p.msg(), /já estava no app/); assert.equal((await p.dias()).length, 4); assert.equal((await p.dias())[0][3], 'Mudei'); assert.equal((await p.reservas()).length, 3);
  // o texto colado em "Usar este texto" também só acrescenta
  await p.evaluate(r => { S.dias = S.dias.filter(d => d.id !== 'ex-2'); salvar(); $('#colar').closest('details').open = true; $('#colar').value = JSON.stringify(r); $('#btn-colar').click(); }, ROTEIRO); await p.locator('[data-carregar=so]').click(); await p.locator('#msg-carregar').waitFor(); assert.match(await p.msg(), /Pronto: 1 dia no app/); assert.equal(await p.evaluate(() => S.compras.length), 1);
  await p.evaluate(() => { $('#colar').value = '{"tipo":"roteiro","dias":[]}'; $('#btn-colar').click(); }); assert.match(await p.textContent('#msg-dados'), /Nada foi alterado/); assert.equal((await p.dias()).length, 4);

  // depois de criar a viagem: os dias vão sozinhos; carregar de novo mostra as reservas, sem o código
  await entrar(p, 'Ana'); const codigo = await p.evaluate(() => S.familia.codigo), q = await celular('Bia', { simples: true }); await entrar(q, 'Bia', codigo); assert.equal((await q.dias()).length, 4); assert.equal((await q.reservas()).length, 0);
  await p.carregar('familia'); assert.match(await p.msg(), /3 reservas agora aparecem para a família/); await sinc(p, q);
  assert.deepEqual(await q.reservas(), [['ex-voo', '', false, 'Ana'], ['ex-hotel', '', false, 'Ana'], ['ex-museu', '', false, 'Ana']]); assert(!(await q.evaluate(() => JSON.stringify(localStorage))).includes('SEGREDO42'));
  // o segundo celular carrega o mesmo arquivo: não duplica
  await q.carregar('so'); assert.match(await q.msg(), /3 reservas no app/); await sinc(q, p); assert.equal((await p.dias()).length, 4); assert.equal((await p.reservas()).length, 3); assert.equal((await q.reservas()).length, 3);

  // modo simples: letras de 16 px ou mais, sem passar da tela
  for (const [width, height] of [[320, 568], [390, 700]]) { await q.setViewportSize({ width, height }); await q.roteiro(); await q.setInputFiles('#carregar-arquivo', arquivo); await q.locator('[data-carregar]').first().waitFor(); assert.equal(await q.foraDaTela(), 0); assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('#carregar *')].filter(e => e.offsetParent && e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent)), []); assert(await q.evaluate(() => [...document.querySelectorAll('#carregar button,#carregar .botao')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight >= 44))); await q.foto(`r3-simples-${width}`); assert(await q.livre('#carregar-escolha button'), `botões livres em ${width}x${height}`); }

  await q.setViewportSize({ width: 390, height: 844 }); await q.evaluate(() => { irPara('roteiro'); abrirParte('reservas'); }); assert(await q.evaluate(() => [...document.querySelectorAll('#lista-reservas .acoes button')].every(b => parseFloat(getComputedStyle(b).paddingLeft) >= 10)), 'o texto não encosta na borda do botão'); assert.equal(await q.evaluate(() => new Set([...document.querySelector('#lista-reservas .acoes').children].map(b => b.offsetTop)).size), 1, 'os botões cabem em uma linha'); assert.equal(await q.foraDaTela(), 0); await q.foto('r5-reservas');

  // a contagem vai até o voo, depois até a chegada, e então vira o dia 1
  for (const [quando, certo] of [['2031-05-06T09:00:00+09:00', 'Faltam 2 dias para a viagem.'], ['2031-05-07T09:00:00+09:00', 'A viagem começa amanhã!'], ['2031-05-08T09:00:00+09:00', 'A viagem começa hoje! Faltam 2 dias para chegar a Tóquio.'], ['2031-05-09T09:00:00+09:00', 'A chegada a Tóquio é amanhã.'], ['2031-05-10T09:00:00+09:00', 'Chegada de exemplo. Dia leve.']]) {
    const r = await celular('Cris', { quando }); await r.carregar(); await r.evaluate(() => irPara('hoje')); assert.equal(await r.textContent('#hoje-resumo'), certo, quando); if (/chegar/.test(certo)) await r.foto('r4-hoje'); await r.context().close();
  }
  const s = await celular('Duda', { quando: '2031-05-08T09:00:00+09:00', viagem: { aqui: { cidade: 'toquio' }, dias: [{ id: 'a', data: '2031-05-10', cidade: 'toquio', nota: '' }] } }); await s.evaluate(() => irPara('hoje')); assert.equal(await s.textContent('#hoje-resumo'), 'Faltam 2 dias para a viagem.', 'sem voo, conta até o primeiro dia');
  assert.deepEqual(erros, []); await b.close(); srv.fechar?.(); console.log('roteiro: tudo certo'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
