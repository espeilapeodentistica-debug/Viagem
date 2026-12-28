// Testa a navegação: Hoje na abertura, as quatro abas, os atalhos com um toque, os dados antigos e se a barra não cobre nenhum botão. Dados inventados.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const dia = n => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  const abrir = async ({ guardado = {}, hash = '', tela = { width: 390, height: 844 }, ...mais } = {}) => {
    const c = await b.newContext({ viewport: tela, deviceScaleFactor: fotos ? 2 : 1, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', ...mais }); await require('./completo.js')(c); c.setDefaultTimeout(8000);
    await c.route(/^https:/, r => { const u = r.request().url(); return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /\.pbf$/.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort(); });
    await c.addInitScript(g => { try { for (const [k, v] of Object.entries(g)) localStorage[k] ??= typeof v === 'string' ? v : JSON.stringify(v); } catch { /* página de erro do navegador */ } }, guardado);
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.aba = () => p.evaluate(() => [$('nav [aria-current]').dataset.ir, ...[...document.querySelectorAll('main>section')].filter(s => !s.hidden && !s.inert).map(s => s.id)]);
    p.ir = a => p.click(`[data-ir=${a}]`); await p.goto(srv.url + hash); return p;
  };
  const plano = { 'viagem-vista': '"2d"' }, toquio = { viagem: { aqui: { cidade: 'toquio' } }, ...plano };

  const semRoteiro = async () => {
    // primeira vez: escolhe a cidade e já está em Hoje, sem precisar de roteiro
    const p = await abrir({ guardado: plano }); await p.locator('#escolha[open]').waitFor(); await p.click('#escolha [data-cidade=quioto]');
    assert.deepEqual(await p.locator('nav button').evaluateAll(bs => bs.map(x => x.textContent.replace(/\d/g, '').trim())), ['Hoje', 'Mapa', 'Compras', 'Viagem']);
    assert.deepEqual(await p.aba(), ['hoje', 'aba-hoje']); assert.equal(await p.textContent('#hoje-titulo'), 'Hoje em Quioto'); assert(await p.getByText('Montar o roteiro').isVisible());
    assert.equal(await p.locator('#hoje-lugares .trilha li').count(), 4); assert.equal(await p.locator('.marco').count(), 4); assert.equal(await p.locator('.pino:visible, #lista-caixa:visible, #botoes-mapa:visible').count(), 0, 'o mapa de trás está suave, sem botões');
    await p.waitForTimeout(800); await p.foto('hoje-sem-roteiro');
    // campo com letra menor que 16 px faz o iPhone dar zoom na tela
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=file]), select, textarea')].filter(c => parseFloat(getComputedStyle(c).fontSize) < 16).map(c => c.id)), []);
    // os passeios aparecem na janela do mapa, entre o nome da cidade e o texto
    assert(await p.evaluate(() => { const t = $('#placa').getBoundingClientRect().top, f = $('#hoje-data').getBoundingClientRect().top; return [...document.querySelectorAll('.marco')].every(m => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top > t && r.bottom <= f + 4; }); }), 'um passeio ficou fora da janela do mapa');

    // um toque em Hoje leva a cada função
    for (const [atalho, aba, pronto] of [['perto', 'mapa', '[data-servico]'], ['saque', 'mapa', '#btn-taxas'], ['iene', 'loja', '#v-iene:focus'], ['frases', 'loja', '#guia [data-jp]'], ['codigo', 'hoje', '#c-codigo'], ['reservas', 'roteiro', '#btn-nova-reserva'], ['mala', 'roteiro', '#mala-conta'], ['diario', 'roteiro', '#diario']]) {
      await p.ir('hoje'); await p.click(`[data-atalho=${atalho}]`); await p.locator(pronto).first().waitFor(); assert.deepEqual(await p.aba(), [aba === 'loja' ? 'compras' : aba, `aba-${aba}`], atalho);
      if (atalho === 'codigo') await p.evaluate(() => document.querySelector('dialog[open]').close());
    }
    await p.ir('hoje'); await p.click('#hoje-janela', { position: { x: 300, y: 30 } }); assert.deepEqual(await p.aba(), ['mapa', 'aba-mapa'], 'tocar no mapa de trás abre o Mapa');
    await p.ir('hoje'); const nome = await p.locator('#hoje-lugares .trilha b').first().textContent(); await p.locator('#hoje-lugares .trilha button').first().click(); assert.deepEqual(await p.locator('#lugares h3:visible').allTextContents(), [nome]); assert.equal(await p.locator('.marco:visible').count(), 0);
    await p.ir('hoje'); await p.click('[data-hoje-mapa]'); assert.equal(await p.getAttribute('#aba-mapa', 'data-quadro'), 'lista'); assert((await p.locator('#lugares h3:visible').count()) > 4);
    // visitado sai da lista de Hoje
    await p.evaluate(n => marcarVisita(lugaresFixos().find(l => l.nome === n).chave, true), nome); await p.ir('hoje'); assert(!(await p.locator('#hoje-lugares .trilha b').allTextContents()).includes(nome));

    // Compras: as duas metades, e tocar em Compras volta à lista
    await p.ir('compras'); await p.click('#aba-compras [data-lado=loja]'); assert.deepEqual(await p.aba(), ['compras', 'aba-loja']); await p.click('#aba-loja [data-lado=compras]'); assert.deepEqual(await p.aba(), ['compras', 'aba-compras']);
    await p.click('#aba-compras [data-lado=loja]'); await p.ir('compras'); assert.deepEqual(await p.aba(), ['compras', 'aba-compras']);
    // Viagem: as cinco partes, todas à vista
    await p.ir('roteiro'); assert.deepEqual(await p.locator('#partes-roteiro button').evaluateAll(bs => bs.map(x => x.textContent.trim())), ['Roteiro', 'Reservas', 'Mala', 'Diário', 'Carimbos']);

    // o mapa volta para onde ela deixou, depois de passar por Hoje
    await p.ir('mapa'); await p.evaluate(() => { filtro = 'todos'; escolhido = null; desenharLugares(); abrirQuadro('fechado'); }); await p.click('#btn-3d'); await p.waitForFunction(() => em3d && !mapa.isMoving()); await p.mouse.move(200, 300); await p.mouse.down(); await p.mouse.move(120, 380, { steps: 5 }); await p.mouse.up(); await p.waitForFunction(() => mexeu && !mapa.isMoving());
    const onde = () => p.evaluate(() => [mapa.getCenter().lng, mapa.getCenter().lat, mapa.getZoom(), mapa.getPitch(), mapa.getBearing()].map(n => +n.toFixed(4))), antes = await onde();
    await p.ir('hoje'); assert.notDeepEqual(await onde(), antes); await p.ir('compras'); await p.ir('mapa'); assert.deepEqual(await onde(), antes);
    // trocar a cidade em Hoje continua em Hoje, e o mapa abre na cidade nova
    await p.ir('hoje'); await p.click('[data-trocar]'); await p.click('[data-cidade=nara]'); assert.deepEqual(await p.aba(), ['hoje', 'aba-hoje']); assert.equal(await p.textContent('#hoje-titulo'), 'Hoje em Nara'); await p.ir('mapa'); assert(await p.evaluate(() => metros({ lat: mapa.getCenter().lat, lon: mapa.getCenter().lng }, atual) < 3000)); await p.context().close();

  };

  // com roteiro, reserva e tudo o que já estava guardado no celular: nada se perde
  const guardado = {
    viagem: { aqui: { cidade: 'toquio' }, dias: [{ id: 'a', data: dia(-1), cidade: 'osaka', nota: '' }, { id: 'b', data: dia(0), cidade: 'toquio', nota: 'Templo de manhã, compras à tarde' }, { id: 'c', data: dia(1), cidade: 'nara', nota: 'Trem cedo' }], compras: [{ id: 'k', item: 'Caneta', loja: 'Loft', nota: '', ok: false }], cidades: [], extras: {}, vistos: { 'toquio|Senso-ji': 1 } },
    'viagem-parte': '"mala"', 'viagem-mala': { ok: { x: 1 }, fora: {}, meus: [{ id: 'm1', grupo: 'mao', texto: 'Livro' }] }, 'viagem-carimbos': { 'toquio|Senso-ji': { data: dia(-1), hora: '10:00' } }, 'viagem-vista': '"2d"',
  };
  const comRoteiro = async () => {
    const r = await abrir({ guardado, geolocation: { latitude: 35.7148, longitude: 139.7967 }, permissions: ['geolocation'] });
    await r.evaluate(h => Cofre.gravar({ id: 'r1', tipo: 'reserva', que: 'ingresso', titulo: 'Museu de teste', data: h, hora: '14:30', anexos: [] }), dia(0)); await r.reload();
    assert.equal(await r.textContent('#hoje-titulo'), 'Dia 2 – Tóquio'); assert.equal(await r.textContent('#hoje-resumo'), 'Templo de manhã, compras à tarde'); assert(await r.getByText('Amanhã: Nara').isVisible()); await r.locator('#hoje-mais').getByText('1 item para comprar').waitFor();
    await r.locator('#hoje-programa').getByText('Museu de teste').click(); await r.locator('dialog[open]').getByText('Museu de teste').first().waitFor(); assert.deepEqual(await r.aba(), ['hoje', 'aba-hoje']); await r.waitForTimeout(500); await r.foto('hoje-com-roteiro'); await r.evaluate(() => document.querySelector('dialog[open]').close());
    await r.waitForTimeout(500); await r.foto('hoje-roteiro');
    for (const a of ['mapa', 'compras', 'roteiro', 'hoje']) await r.ir(a);
    await r.ir('roteiro'); assert(await r.locator('#mala').isVisible(), 'volta à parte que estava aberta'); assert.equal(await r.getByText('Livro').count(), 1);
    const depois = await r.evaluate(() => Object.fromEntries(Object.entries(localStorage))); assert.deepEqual(JSON.parse(depois.viagem).dias, guardado.viagem.dias); assert.deepEqual(JSON.parse(depois.viagem).compras.map(x => x.item), ['Caneta']); assert.match(depois['viagem-mala'], /Livro/); assert.match(depois['viagem-carimbos'], /Senso-ji/); assert.equal(depois['viagem-parte'], '"mala"');
    // o roteiro diz outra cidade: avisa e troca com um toque
    await r.click('[data-trocar]'); await r.click('[data-cidade=osaka]'); await r.ir('hoje'); assert.equal(await r.textContent('#hoje-titulo'), 'Hoje em Osaka'); await r.click('[data-hoje-cidade]'); assert.equal(await r.textContent('#hoje-titulo'), 'Dia 2 – Tóquio'); assert.equal(await r.locator('#hoje-outra').isVisible(), false);
    // um bairro da cidade do dia conta como ela
    await r.click('[data-trocar]'); await r.click('[data-cidade=shibuya]'); assert.equal(await r.textContent('#hoje-titulo'), 'Dia 2 – Shibuya e Harajuku'); assert.equal(await r.locator('#hoje-outra').isVisible(), false); await r.context().close();
    // antes da viagem, conta os dias
    const f = await abrir({ guardado: { viagem: { aqui: { cidade: 'toquio' }, dias: [{ id: 'a', data: dia(3), cidade: 'osaka', nota: '' }] }, ...plano } }); assert.equal(await f.textContent('#hoje-titulo'), 'Tóquio'); assert.equal(await f.textContent('#hoje-resumo'), 'Faltam 3 dias para a viagem.'); await f.context().close();

    // os avisos que já chegaram nos celulares continuam abrindo o lugar certo
    for (const [hash, aba] of [['#roteiro', ['roteiro', 'aba-roteiro']], ['#encontros', ['mapa', 'aba-mapa']]]) { const q = await abrir({ guardado: toquio, hash }); await q.waitForFunction(a => $('nav [aria-current]').dataset.ir === a, aba[0]); assert.deepEqual(await q.aba(), aba, hash); await q.context().close(); }

  };

  // nenhum botão fica debaixo da barra: em cada tela, todo botão pode ser levado para um ponto livre, e no fim da página o último fica acima dela
  const conferir = async (q, sel, onde) => {
    const ruins = await q.evaluate(sel => {
      const nav = $('nav').getBoundingClientRect().top, caixa = $(sel), ruins = [], vivos = [...caixa.querySelectorAll('button,a[href],input,select,textarea,summary')].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 2);
      for (const e of vivos) { e.scrollIntoView({ block: 'center', inline: 'center' }); const c = e.getBoundingClientRect(), alvo = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); if (!alvo || !(e.contains(alvo) || alvo.contains(e) && alvo.matches('label'))) ruins.push(`${e.id || e.textContent.trim().slice(0, 30) || e.type} <- ${alvo?.id || alvo?.className || alvo?.tagName}`); }
      caixa.scrollTop = 1e6; const fim = Math.max(...vivos.map(e => e.getBoundingClientRect().bottom)); if (fim > nav) ruins.push(`fim da página ${Math.round(fim - nav)} px atrás da barra`);
      if (document.documentElement.scrollWidth > innerWidth || caixa.scrollWidth > caixa.clientWidth + 1) ruins.push('passa da largura da tela');
      return [vivos.length, ruins];
    }, sel);
    assert(ruins[0] > 0, `${onde}: nenhum botão`); assert.deepEqual(ruins[1], [], onde);
  };
  const tamanho = async ([width, height]) => {
    const q = await abrir({ guardado: { ...guardado, 'viagem-parte': '"dias"' }, tela: { width, height } }), t = `${width}x${height}`;
    await conferir(q, '#aba-hoje', `${t} hoje`);
    await q.ir('compras'); await conferir(q, '#aba-compras', `${t} compras`); await q.locator('[data-setor=papelaria]').click(); await conferir(q, '#aba-compras', `${t} setor`);
    await q.evaluate(() => { $('#aba-compras').scrollTop = 0; }); await q.click('#aba-compras [data-lado=loja]'); await conferir(q, '#aba-loja', `${t} na loja`);
    await q.ir('roteiro'); for (const parte of ['dias', 'reservas', 'mala', 'diario', 'carimbos']) { await q.evaluate(() => { $('#aba-roteiro').scrollTop = 0; }); await q.click(`#partes-roteiro [data-parte=${parte}]`); await conferir(q, '#aba-roteiro', `${t} viagem, ${parte}`); }
    await q.ir('mapa'); assert(await q.evaluate(() => { const nav = $('nav').getBoundingClientRect().top; return [...document.querySelectorAll('#botoes-mapa button,#filtros button')].filter(e => e.checkVisibility()).every(e => e.getBoundingClientRect().bottom <= nav); }), `${t}: botão do mapa atrás da barra`);
    await q.context().close();
  };
  // tela larga: Hoje fica no painel da esquerda, com o mapa ao lado
  const telaLarga = async () => {
    const l = await abrir({ guardado: toquio, tela: { width: 1100, height: 760 }, isMobile: false }); await l.waitForTimeout(600); assert(await l.evaluate(() => [...document.querySelectorAll('.marco')].every(m => m.getBoundingClientRect().left > 404))); await l.foto('hoje-tela-larga');

  };

  await Promise.all([semRoteiro(), (async () => { await comRoteiro(); await telaLarga(); })(), (async () => { for (const t of [[320, 568], [375, 667], [390, 844], [430, 932]]) await tamanho(t); })()]);
  assert.deepEqual(erros, []); await b.close(); srv.fechar(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
