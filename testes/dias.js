// Testa trocar de dia na tela do dia e mudar o roteiro dele ali mesmo: nos dois modos, em tela pequena e com dois celulares da mesma viagem. Nomes e dados inventados.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const dia = n => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  const abrir = async ({ dias = [], modo = '"facil"', hash = '', tela = { width: 390, height: 844 }, cidade = 'osaka', guardado = {} } = {}) => {
    const c = await b.newContext({ viewport: tela, deviceScaleFactor: fotos ? 2 : 1, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' }); c.setDefaultTimeout(8000);
    await c.route(/^https:/, r => { const u = r.request().url(); return /nominatim/.test(u) ? (/Matsumoto/.test(u) ? r.fulfill({ json: [{ osm_id: 7, name: 'Matsumoto', lat: '36.238', lon: '137.972', display_name: 'Matsumoto, Nagano' }] }) : /cai/.test(u) ? r.abort() : r.fulfill({ json: [] })) : /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /\.pbf$/.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort(); });
    const viagem = hash ? null : { aqui: { cidade }, dias, compras: [], vistos: {}, extras: {}, fora: {} };
    await c.addInitScript(g => { try { for (const [k, v] of Object.entries(g)) if (v) localStorage[k] ??= typeof v === 'string' ? v : JSON.stringify(v); } catch { /* página de erro do navegador */ } }, { viagem, 'viagem-modo': modo, 'viagem-vista': '"2d"', ...guardado });
    const p = await c.newPage(); p.on('pageerror', e => { erros.push(e.message); if (process.env.VER) console.log(e.stack); }); p.foto = async (n, tudo) => { if (fotos) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(fotos, `dias-${n}.png`), fullPage: !!tudo }); } };
    p.ver = async () => ({ data: await p.textContent('#hoje-data'), titulo: await p.textContent('#hoje-titulo'), texto: await p.locator('#hoje-resumo').isVisible() ? await p.textContent('#hoje-resumo') : '', botoes: await p.locator('#hoje-mudar button').allTextContents() });
    p.anterior = () => p.click('[data-hoje-passo="-1"]'); p.seguinte = () => p.click('[data-hoje-passo="1"]'); p.mudar = (i = 0) => p.locator('#hoje-mudar button').nth(i).click();
    p.dias = () => p.evaluate(() => S.dias.map(({ id, ...d }) => d).sort((x, y) => x.data.localeCompare(y.data)));
    p.guardar = () => p.click('#form-editar-dia [type=submit]'); p.fechada = () => p.locator('#editar-dia').waitFor({ state: 'hidden' });
    p.sinc = () => p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; });
    p.entrar = async nome => { await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await p.sinc(); };
    await p.goto(srv.url + hash); return p;
  };
  // Nada fora da tela, nada com menos de 16 px no modo simples, e botões do dia com pelo menos 44 px de altura.
  const conferir = async (p, onde) => {
    const r = await p.evaluate(() => { const aberta = document.querySelector('dialog[open]'), raiz = aberta || document.querySelector('#aba-hoje'), ve = e => e.getClientRects().length; return {
      larga: document.documentElement.scrollWidth > innerWidth || raiz.scrollWidth > raiz.clientWidth,
      fora: [...raiz.querySelectorAll('button,input,select,textarea,h2,p')].filter(ve).filter(e => { const q = e.getBoundingClientRect(); return q.left < -1 || q.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1 && !e.closest('.so-voz') && getComputedStyle(e).display !== 'inline'; }).map(e => e.id || e.textContent.trim()),
      letras: !document.body.classList.contains('facil') ? [] : [...raiz.querySelectorAll('*')].filter(e => ve(e) && !e.closest('svg,.so-voz') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent.trim().slice(0, 30)),
      baixos: [...raiz.querySelectorAll('#hoje-dias button,#hoje-mudar button,#hoje-escolher,#form-editar-dia :is(button,input,select)')].filter(ve).filter(e => e.getBoundingClientRect().height < 44).map(e => e.id || e.textContent.trim()) }; });
    assert.deepEqual(r, { larga: false, fora: [], letras: [], baixos: [] }, onde);
  };
  const longo = 'Saída do hotel às 8 horas e café no caminho.\nMercado de manhã, castelo à tarde e jantar perto da estação às 19 horas.';

  // ---------- durante a viagem, no modo simples ----------
  const roteiro = [{ id: 'a', data: dia(-1), cidade: 'osaka', nota: '' }, { id: 'b', data: dia(0), cidade: 'toquio', nota: 'Templo de manhã' }, { id: 'c', data: dia(1), cidade: 'nara', nota: 'Trem às 9 horas' }, { id: 'd', data: dia(2), cidade: 'quioto', nota: 'Parque' }, { id: 'e', data: dia(2), cidade: 'osaka', nota: 'Jantar' }];
  for (const [nome, tela] of [['pequena', { width: 320, height: 568 }], ['media', { width: 390, height: 844 }]]) {
    const p = await abrir({ dias: roteiro, tela }); await p.click('[data-ir-para=hoje]');
    assert.deepEqual(await p.ver(), { data: `Hoje, ${await p.evaluate(() => dataBonita(hoje()))}`, titulo: 'Dia 2 – Tóquio', texto: 'Templo de manhã', botoes: ['Mudar este dia'] }); assert.equal(await p.locator('#btn-hoje').isVisible(), false); await conferir(p, nome); await p.foto(`${nome}-hoje`);
    // a troca de dia e o botão de mudar aparecem sem rolar
    assert(await p.evaluate(() => document.querySelector('#hoje-mudar button').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), `${nome}: botão de mudar à vista`);
    await p.seguinte(); assert.deepEqual(await p.ver(), { data: `Amanhã, ${await p.evaluate(d => dataBonita(d), dia(1))}`, titulo: 'Dia 3 – Nara', texto: 'Trem às 9 horas', botoes: ['Mudar este dia'] }); assert(await p.locator('#btn-hoje').isVisible());
    assert(await p.locator('#hoje-lugares').getByText('Passeios em Nara').isVisible()); assert.deepEqual(await p.evaluate(() => [atual.id, S.aqui.cidade]), ['toquio', 'toquio'], 'olhar outro dia não troca a cidade'); await conferir(p, nome); await p.foto(`${nome}-amanha`);
    await p.seguinte(); assert.deepEqual(await p.ver(), { data: await p.evaluate(d => maiuscula(dataBonita(d)), dia(2)), titulo: 'Dia 4 – Quioto e Osaka', texto: 'Quioto: Parque\nOsaka: Jantar', botoes: ['Mudar Quioto', 'Mudar Osaka'] }); await conferir(p, nome);
    await p.seguinte(); const vazio = await p.ver(); assert.deepEqual([vazio.titulo, vazio.botoes], ['Nada anotado ainda', ['Anotar este dia']]); assert.equal(await p.locator('#hoje-lugares').textContent(), ''); await conferir(p, nome); await p.foto(`${nome}-vazio`);
    await p.click('#btn-hoje'); assert.equal((await p.ver()).titulo, 'Dia 2 – Tóquio'); await p.anterior(); assert.equal((await p.ver()).data.split(',')[0], 'Ontem');

    // o calendário: o toque cai no campo de data, que cobre a linha toda; vazio volta a hoje
    assert.equal(await p.evaluate(() => { const r = document.querySelector('#hoje-data').getBoundingClientRect(); return document.elementFromPoint(r.left + 5, r.top + r.height / 2).id; }), 'hoje-escolher');
    await p.fill('#hoje-escolher', dia(1)); assert.equal((await p.ver()).titulo, 'Dia 3 – Nara'); await p.fill('#hoje-escolher', ''); assert.equal((await p.ver()).titulo, 'Dia 2 – Tóquio'); assert.equal(await p.inputValue('#hoje-escolher'), dia(0));

    // mudar o dia seguinte ali mesmo
    await p.seguinte(); await p.mudar(); assert.equal(await p.textContent('#editar-dia-titulo'), 'Mudar este dia'); assert.deepEqual([await p.inputValue('#ed-data'), await p.inputValue('#ed-cidade'), await p.inputValue('#ed-nota')], [dia(1), 'nara', 'Trem às 9 horas']); await conferir(p, nome); await p.foto(`${nome}-mudar`);
    await p.fill('#ed-nota', 'Não guardar isto'); await p.click('#btn-editar-dia-fechar'); await p.fechada(); assert.equal((await p.ver()).texto, 'Trem às 9 horas', 'cancelar não muda nada');
    await p.mudar(); assert.equal(await p.inputValue('#ed-nota'), 'Trem às 9 horas'); await p.fill('#ed-nota', longo); await p.guardar(); await p.fechada();
    assert.deepEqual([(await p.ver()).data.split(',')[0], (await p.ver()).texto], ['Amanhã', longo], 'continua no dia que mudou'); assert.deepEqual(await p.evaluate(() => S.dias.find(d => d.id === 'c').nota), longo, 'mesmo id'); await conferir(p, nome); await p.foto(`${nome}-mudado`);
    await p.reload(); assert.equal(await p.evaluate(() => S.dias.find(d => d.id === 'c').nota), longo, 'fica guardado');

    // anotar um dia vazio: a cidade sugerida é a do dia anterior; o dia pode mudar de data
    await p.click('[data-ir-para=hoje]'); for (let i = 0; i < 3; i++) await p.seguinte(); await p.mudar(); assert.deepEqual([await p.textContent('#editar-dia-titulo'), await p.inputValue('#ed-data'), await p.inputValue('#ed-cidade'), await p.locator('#btn-apagar-dia').isVisible()], ['Anotar este dia', dia(3), 'osaka', false]);
    await p.fill('#ed-nota', 'Descanso'); await p.fill('#ed-data', dia(4)); await p.guardar(); await p.fechada(); assert.deepEqual([(await p.ver()).data, (await p.ver()).titulo], [await p.evaluate(d => maiuscula(dataBonita(d)), dia(4)), 'Dia 6 – Osaka']);

    // apagar pede um segundo toque
    await p.mudar(); await p.click('#btn-apagar-dia'); assert.equal(await p.textContent('#btn-apagar-dia'), 'Apagar mesmo? Toque de novo'); await conferir(p, nome); await p.click('#btn-editar-dia-fechar'); await p.mudar(); assert.equal(await p.textContent('#btn-apagar-dia'), 'Apagar este dia'); await p.click('#btn-apagar-dia'); await p.click('#btn-apagar-dia'); await p.fechada(); assert.equal((await p.ver()).titulo, 'Nada anotado ainda'); assert.equal((await p.dias()).length, 5);

    // o mapa de outro dia abre na cidade dele, e o início volta à de hoje
    await p.click('#btn-hoje'); await p.seguinte(); await p.click('[data-hoje-mapa]'); assert.equal(await p.evaluate(() => atual.id), 'nara'); await p.click('#btn-inicio'); assert.equal(await p.evaluate(() => atual.id), 'toquio'); await p.click('[data-ir-para=hoje]'); assert.equal((await p.ver()).titulo, 'Dia 2 – Tóquio', 'a tela abre sempre em hoje');
    await p.seguinte(); await p.locator('[data-hoje-lugar]').first().click(); assert.deepEqual(await p.evaluate(() => [atual.id, abaAberta]), ['nara', 'mapa']); await p.click('#btn-inicio');

    // mudar a cidade de hoje leva o app junto
    await p.click('[data-ir-para=hoje]'); await p.mudar(); await p.selectOption('#ed-cidade', 'quioto'); await p.guardar(); await p.fechada(); assert.deepEqual([await p.evaluate(() => atual.id), (await p.ver()).titulo], ['quioto', 'Dia 2 – Quioto']);

    // a lista do roteiro, em "Mais opções", abre a mesma janela
    await p.click('#btn-inicio'); await p.click('#btn-mais'); await p.click('[data-ir-para=dias]'); await p.locator('#dias [data-id=c] [data-mudar]').click(); assert.equal(await p.inputValue('#ed-nota'), longo); await p.fill('#ed-nota', 'Pela lista'); await p.guardar(); await p.fechada(); assert(await p.locator('#dias [data-id=c]').getByText('Pela lista').isVisible()); assert.equal(await p.evaluate(() => abaAberta), 'roteiro');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.querySelector('#aba-roteiro').scrollWidth > document.querySelector('#aba-roteiro').clientWidth), false); await p.locator('#dias [data-id=c]').scrollIntoViewIfNeeded(); await p.foto(`${nome}-lista`);
    await p.context().close();
  }

  // ---------- na véspera: o dia seguinte é o do voo, e ainda não está no roteiro ----------
  const v = await abrir({ dias: [{ id: 'x', data: dia(4), cidade: 'toquio', nota: 'Chegada' }] });
  await v.evaluate(async d => { await Cofre.pronto; await Cofre.gravar({ ...lerReserva({ id: 'v1', que: 'voo', titulo: 'Voo de teste', data: d, hora: '23:00' }), anexos: [], docs: [] }, [], []); }, dia(1)); await v.reload(); await v.evaluate(() => Cofre.pronto);
  await v.click('[data-ir-para=hoje]'); assert.equal((await v.ver()).botoes[0], 'Anotar este dia'); await v.seguinte(); assert.equal((await v.ver()).titulo, 'Nada anotado ainda'); assert.equal(await v.locator('#hoje-programa').innerText().then(t => t.replace(/\s+/g, ' ').trim().toLowerCase()), 'programa do dia voo de teste 23:00 · voo', 'as reservas daquele dia'); await v.mudar(); assert.equal(await v.inputValue('#ed-cidade'), 'viagem', 'antes do primeiro dia, a sugestão é dia de viagem');
  await v.fill('#ed-nota', 'Sair de casa às 17 horas'); await v.guardar(); await v.fechada(); assert.deepEqual([(await v.ver()).titulo, (await v.ver()).texto, (await v.ver()).botoes], ['Dia de viagem', 'Sair de casa às 17 horas', ['Mudar este dia']]); await conferir(v, 'véspera'); await v.foto('vespera');
  await v.fill('#hoje-escolher', dia(4)); assert.equal((await v.ver()).titulo, 'Dia 1 – Tóquio', 'dia de viagem não conta como o primeiro'); await v.click('#btn-hoje'); assert.match((await v.ver()).texto, /^Faltam 4 dias|começa amanhã/);
  await v.click('#btn-inicio'); await v.click('#btn-mais'); await v.click('[data-ir-para=dias]'); assert.deepEqual(await v.locator('#dias>li').first().locator('h3, .acoes button').allTextContents(), ['Dia de viagem', 'Mudar', 'Apagar'], 'sem mapa para um dia sem cidade');

  // outra cidade, pela busca: cada motivo de não dar certo aparece, e a janela continua aberta
  await v.click('#btn-inicio'); await v.click('[data-ir-para=hoje]'); await v.seguinte(); await v.mudar(); await v.selectOption('#ed-cidade', 'outra'); await v.guardar(); await v.getByText('Escreva o nome da cidade.').locator('visible=true').waitFor();
  await v.fill('#ed-outra', 'Nenhures'); await v.guardar(); await v.getByText('Não encontrei essa cidade').locator('visible=true').waitFor(); await v.fill('#ed-outra', 'cai'); await v.guardar(); await v.getByText('Não consegui buscar').locator('visible=true').waitFor(); await conferir(v, 'outra cidade'); await v.foto('outra-cidade');
  await v.fill('#ed-outra', 'Matsumoto'); await v.guardar(); await v.fechada(); assert.equal((await v.ver()).titulo, 'Dia 1 – Matsumoto'); assert.equal(await v.inputValue('#hoje-escolher'), dia(1)); await v.context().close();

  // ---------- sem roteiro nenhum ----------
  const s = await abrir({ cidade: 'nara' }); await s.click('[data-ir-para=hoje]'); assert.deepEqual([(await s.ver()).titulo, (await s.ver()).botoes], ['Hoje em Nara', ['Anotar este dia']]); await s.seguinte(); await s.mudar(); assert.equal(await s.inputValue('#ed-cidade'), 'nara'); await s.guardar(); await s.fechada(); assert.equal((await s.ver()).titulo, 'Dia 1 – Nara'); await s.context().close();

  // ---------- app completo ----------
  const w = await abrir({ dias: roteiro, modo: '"completo"', cidade: 'toquio' }); assert.equal((await w.ver()).titulo, 'Dia 2 – Tóquio'); await conferir(w, 'completo'); await w.foto('completo-hoje');
  await w.locator('#hoje-mais').getByText('Amanhã: Nara').click(); assert.equal((await w.ver()).titulo, 'Dia 3 – Nara'); await w.waitForTimeout(300); assert(await w.evaluate(() => { const c = mapa.getCenter(); return metros({ lat: c.lat, lon: c.lng }, cidade('nara')) < 30000; }), 'o mapa do alto mostra a cidade do dia'); await conferir(w, 'completo'); await w.foto('completo-amanha');
  await w.click('#hoje-janela'); assert.deepEqual(await w.evaluate(() => [atual.id, abaAberta]), ['nara', 'mapa']); await w.click('[data-ir=hoje]'); assert.equal((await w.ver()).data.split(',')[0], 'Hoje'); await w.click('#hoje-outra button'); assert.equal((await w.ver()).titulo, 'Dia 2 – Tóquio');
  await w.seguinte(); await w.click('[data-ir=hoje]'); assert.equal((await w.ver()).titulo, 'Dia 2 – Tóquio', 'tocar em Hoje volta para hoje'); await w.seguinte(); await w.evaluate(() => escolherCidade(cidade('osaka'))); assert.deepEqual([(await w.ver()).data.split(',')[0], await w.evaluate(() => atual.id)], ['Hoje', 'osaka'], 'escolher a cidade volta para hoje'); await w.context().close();
  const larga = await abrir({ dias: roteiro, modo: '"completo"', cidade: 'toquio', tela: { width: 1100, height: 760 } }); await larga.seguinte(); await conferir(larga, 'tela larga'); await larga.foto('completo-larga'); await larga.context().close();

  // ---------- em família ----------
  const ana = await abrir({ dias: roteiro, cidade: 'toquio' }); await ana.click('#btn-mais'); await ana.evaluate(() => { irPara('roteiro'); document.querySelector('[data-familia=criar]').click(); }); await ana.entrar('Ana'); const codigo = await ana.evaluate(() => S.familia.codigo);
  const bia = await abrir({ hash: `#entrar=${codigo}` }); await bia.locator('#entrar[open]').waitFor(); await bia.entrar('Bia'); await bia.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  for (const p of [ana, bia]) { await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); irPara('inicio'); }); await p.click('[data-ir-para=hoje]'); await p.seguinte(); }
  await ana.mudar(); await ana.fill('#ed-nota', 'Trem às 10 horas'); await ana.guardar(); await ana.fechada(); await ana.sinc(); await bia.sinc(); assert.deepEqual([(await bia.ver()).data.split(',')[0], (await bia.ver()).texto], ['Amanhã', 'Trem às 10 horas'], 'a mudança aparece no outro celular, no dia que está aberto'); assert.deepEqual(await bia.dias(), await ana.dias());
  // as duas mexem no mesmo dia: quem guarda depois é avisada antes de trocar
  await bia.mudar(); await bia.fill('#ed-nota', 'Trem às 11 horas'); await ana.mudar(); await ana.fill('#ed-nota', 'Trem ao meio-dia'); await ana.guardar(); await ana.fechada(); await ana.sinc(); await bia.sinc();
  assert.equal(await bia.inputValue('#ed-nota'), 'Trem às 11 horas', 'o que ela escreveu continua na tela'); await bia.guardar(); await bia.getByText('Outra pessoa mudou este dia').waitFor(); assert.match(await bia.textContent('#msg-editar-dia'), /Trem ao meio-dia/); assert.equal((await bia.dias()).find(d => d.cidade === 'nara').nota, 'Trem ao meio-dia'); await conferir(bia, 'aviso'); await bia.foto('aviso');
  await bia.guardar(); await bia.fechada(); await bia.sinc(); await ana.sinc(); assert.equal((await ana.ver()).texto, 'Trem às 11 horas');
  // apagado por outra pessoa com a janela aberta
  await bia.mudar(); await ana.mudar(); await ana.click('#btn-apagar-dia'); await ana.click('#btn-apagar-dia'); await ana.fechada(); await ana.sinc(); await bia.sinc(); await bia.guardar(); await bia.getByText('Outra pessoa apagou este dia').waitFor(); assert.equal(await bia.locator('#btn-apagar-dia').isVisible(), false); await bia.guardar(); await bia.fechada(); await bia.sinc(); await ana.sinc(); assert.equal((await ana.ver()).texto, 'Trem às 11 horas');
  // dia sem cidade também vai para a família
  await ana.fill('#hoje-escolher', dia(6)); await ana.mudar(); await ana.selectOption('#ed-cidade', 'viagem'); await ana.fill('#ed-nota', 'Voo de volta'); await ana.guardar(); await ana.fechada(); await ana.sinc(); await bia.sinc(); assert.deepEqual((await bia.dias()).at(-1), { data: dia(6), cidade: 'viagem', nota: 'Voo de volta' });

  assert.deepEqual(erros, []); await b.close(); srv.fechar(); console.log('dias: ok');
})().catch(e => { console.error(e); process.exit(1); });
