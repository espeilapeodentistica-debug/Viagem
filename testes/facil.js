// Testa o modo simples: o convite que já abre nele, os quatro botões, voltar ao início, trocar de modo e o tamanho das letras. Nomes e dados inventados.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const dia = n => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  const banheiros = [['', 35.7104, 139.7953], ['Parque de teste', 35.7125, 139.7980]].map(([name, lat, lon]) => ({ lat, lon, tags: { amenity: 'toilets', fee: 'no', ...(name && { name }) } }));
  const abrir = async ({ guardado = {}, hash = '', tela = { width: 390, height: 844 }, icone = false, onde = { latitude: 35.7100, longitude: 139.7950 }, ...mais } = {}) => {
    const c = await b.newContext({ viewport: tela, deviceScaleFactor: fotos ? 2 : 1, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', geolocation: onde, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], ...mais }); c.setDefaultTimeout(8000);
    await c.route(/^https:/, r => { const u = r.request().url(); return /overpass/.test(u) ? r.fulfill({ json: { elements: banheiros } }) : /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /\.pbf$/.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort(); });
    await c.addInitScript(([g, icone]) => { if (icone) Object.defineProperty(navigator, 'standalone', { value: true }); try { for (const [k, v] of Object.entries(g)) localStorage[k] ??= typeof v === 'string' ? v : JSON.stringify(v); } catch { /* página de erro do navegador */ } }, [guardado, icone]);
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.foto = async n => { if (fotos) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(fotos, `${n}.png`) }); } };
    p.tela = () => p.evaluate(() => [document.body.classList.contains('facil') ? 'simples' : 'completo', [...document.querySelectorAll('main>section')].filter(s => !s.hidden && !s.inert).map(s => s.id.slice(4)).join()]);
    p.toque = k => p.click(`[data-ir-para=${k}]`); p.inicio = () => p.click('#btn-inicio'); p.modo = () => p.evaluate(() => ler('viagem-modo', ''));
    p.sinc = () => p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; });
    p.entrar = async (nome, codigo) => { if (codigo) await p.fill('#f-codigo', codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await p.sinc(); };
    await p.goto(srv.url + hash); return p;
  };

  // quem organiza a viagem usa o app completo e manda o convite
  const viagem = { aqui: { cidade: 'osaka' }, dias: [{ id: 'a', data: dia(-1), cidade: 'osaka', nota: '' }, { id: 'b', data: dia(0), cidade: 'toquio', nota: 'Templo de manhã e almoço no mercado' }, { id: 'c', data: dia(1), cidade: 'nara', nota: 'Trem às 9 horas' }], compras: [], vistos: {}, extras: {}, fora: {} };
  const ana = await abrir({ guardado: { viagem, 'viagem-vista': '"2d"' } });
  assert.deepEqual(await ana.tela(), ['completo', 'hoje']); assert.equal(await ana.locator('nav button').count(), 4); assert.equal(await ana.locator('#hoje-facil').isVisible(), false, 'sem viagem em família, nada muda');
  await ana.evaluate(() => { delete Navigator.prototype.share; }); await ana.click('[data-ir=roteiro]'); await ana.click('[data-familia=criar]'); await ana.entrar('Ana'); await ana.click('[data-familia=convidar]');
  const convite = await ana.evaluate(() => navigator.clipboard.readText()), codigo = await ana.evaluate(() => S.familia.codigo), link = `#entrar=${codigo}`;
  assert(convite.includes(`${srv.url.replace(/\/$/, '')}/${link}`), convite); assert.deepEqual(await ana.tela(), ['completo', 'roteiro']);
  await ana.evaluate(() => { familia.guardar('ponto', 'p1', { nome: 'Saída norte da estação', lat: 35.7112, lon: 139.7967, data: agoraNoJapao().data, hora: '23:59', nota: '' }); aparecer(true); }); await ana.sinc();
  await ana.click('[data-ir=hoje]'); assert(await ana.locator('#hoje-facil').isVisible(), 'quem já estava na viagem recebe a pergunta uma vez'); await ana.foto('completo-hoje');
  await ana.click('#hoje-facil [data-modo=completo]'); assert.deepEqual([await ana.tela(), await ana.locator('#hoje-facil').isVisible(), await ana.modo()], [['completo', 'hoje'], false, 'completo']);

  // o convite: só falta o nome, sem lista de cidades, e já abre nos quatro botões
  const vera = await abrir({ hash: link }); await vera.locator('#entrar[open]').waitFor();
  assert.deepEqual([await vera.locator('#f-codigo').isVisible(), await vera.inputValue('#f-codigo') !== '', await vera.locator('#escolha').isVisible(), await vera.evaluate(() => location.hash)], [false, true, false, '']); await vera.foto('convite');
  await vera.entrar('Vera'); assert.deepEqual(await vera.tela(), ['simples', 'inicio']); assert.equal(await vera.textContent('#inicio-titulo'), 'Olá, Vera!'); assert.equal(await vera.evaluate(() => atual.id), 'toquio', 'a cidade é a do roteiro de hoje');
  assert.deepEqual(await vera.locator('#aba-inicio button:visible').allTextContents(), ['O que vamos fazer hoje', 'Ver o mapa', 'Achar um banheiro', 'Onde está a família', 'Mais opções']); assert.equal(await vera.locator('nav, #placa').locator('visible=true').count(), 0); await vera.foto('inicio');

  await vera.toque('hoje'); assert.deepEqual(await vera.tela(), ['simples', 'hoje']); assert.equal(await vera.textContent('#hoje-titulo'), 'Dia 2 – Tóquio'); assert.equal(await vera.textContent('#hoje-resumo'), 'Templo de manhã e almoço no mercado'); assert(await vera.locator('#hoje-programa').getByText('Saída norte da estação').isVisible()); await vera.foto('hoje');
  assert.deepEqual(await vera.locator('nav button:visible').allTextContents(), ['Voltar ao início']); await vera.inicio(); assert.deepEqual(await vera.tela(), ['simples', 'inicio']);
  await vera.toque('mapa'); assert.deepEqual(await vera.tela(), ['simples', 'mapa']); await vera.waitForTimeout(800); assert.equal(await vera.evaluate(() => mapa.getPitch()), 0, 'mapa plano'); await vera.foto('mapa');
  await vera.inicio(); await vera.toque('banheiro'); await vera.locator('#lugares .topo').first().waitFor(); assert.deepEqual(await vera.tela(), ['simples', 'mapa']); assert.equal(await vera.locator('#lugares>li').count(), 2); assert.equal(await vera.locator('#lugares>li').first().locator('a:visible').count(), 1); await vera.foto('banheiro');
  await vera.inicio(); await vera.toque('familia'); assert(await vera.locator('#lista-pessoas').getByText('Ana').isVisible()); await vera.foto('familia'); await vera.click('[data-ver-pessoa]'); assert.deepEqual(await vera.tela(), ['simples', 'mapa']); await vera.foto('familia-no-mapa');
  await vera.inicio(); await vera.click('#btn-mais'); assert.deepEqual(await vera.tela(), ['simples', 'mais']); await vera.foto('mais');
  // cada linha de "Mais opções" abre a sua tela, e o início fica sempre a um toque
  const pronto = { encontro: '#encontros[open]', dias: '#dias', perto: '#servicos', saque: '#btn-taxas', iene: '#v-iene', frases: '#guia [data-jp]', compras: '#lista-setores', codigo: '#codigo[open]', reservas: '#btn-nova-reserva', mala: '#grupos-mala', diario: '#btn-novo-registro', cidade: '#escolha[open]' };
  assert.deepEqual(await vera.locator('#mais-botoes button').evaluateAll(bs => bs.map(x => x.dataset.irPara)), Object.keys(pronto));
  for (const [k, sel] of Object.entries(pronto)) {
    await vera.toque(k); await vera.locator(sel).first().waitFor();
    if (k === 'encontro') { assert.deepEqual(await vera.locator('#lista-encontros :is(a,button):visible').allTextContents(), ['Avisar no grupo', 'Como chegar', 'Ver no mapa'], 'sem mudar nem cancelar por engano'); await vera.foto('encontro'); }
    await vera.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); assert(await vera.locator('#btn-inicio').isVisible(), k); await vera.inicio(); assert.deepEqual(await vera.tela(), ['simples', 'inicio'], k); await vera.click('#btn-mais');
  }
  await vera.inicio();

  // o Voltar do celular também leva ao início; depois de reabrir, ou tocar no convite de novo, continua tudo igual
  await vera.toque('mapa'); await vera.goBack(); assert.deepEqual(await vera.tela(), ['simples', 'inicio']); await vera.toque('hoje'); await vera.inicio(); await vera.click('#btn-mais'); await vera.goBack(); assert.deepEqual(await vera.tela(), ['simples', 'inicio']);
  await vera.reload(); assert.deepEqual(await vera.tela(), ['simples', 'inicio']); await vera.goto('about:blank'); await vera.goto(srv.url + link); assert.deepEqual([await vera.tela(), await vera.locator('dialog[open]').count(), await vera.textContent('#inicio-titulo')], [['simples', 'inicio'], 0, 'Olá, Vera!']);
  // um aviso tocado abre o encontro, e o início continua a um toque
  await vera.evaluate(() => { location.hash = '#encontros'; }); await vera.locator('#encontros[open]').waitFor(); await vera.click('#btn-encontros-fechar'); await vera.inicio(); assert.deepEqual(await vera.tela(), ['simples', 'inicio']);

  // lugar no mapa: sem excluir para a família toda, sem girar
  await vera.toque('hoje'); await vera.locator('#hoje-lugares .trilha button').first().click(); assert.deepEqual(await vera.tela(), ['simples', 'mapa']); assert.deepEqual(await vera.locator('#lugares .acoes :is(a,button):visible').allTextContents(), ['Como chegar', 'Japonês']); await vera.foto('lugar');
  assert.equal(await vera.evaluate(() => mapa.dragRotate.isEnabled() || mapa.touchPitch.isEnabled()), false);

  // letras: nada abaixo de 16 px nas telas do modo simples, e nenhuma letra de mão
  const miudas = (p = vera) => p.evaluate(() => [...document.querySelectorAll('main *, nav *, dialog[open] *, #placa *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && e.getClientRects().length && !e.closest('.maplibregl-control-container, .so-voz, svg, .pino') && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => `${e.closest('section, dialog, nav, header')?.id} ${e.className || e.id || e.tagName}: ${e.textContent.trim().slice(0, 30)}`));
  const pequenas = []; await vera.inicio(); for (const k of ['hoje', 'mapa', 'banheiro', 'familia']) { await vera.toque(k); pequenas.push(...await miudas()); if (k === 'familia') await vera.click('#btn-pessoas-fechar'); else await vera.inicio(); }
  assert.equal(pequenas.join('\n'), '');
  assert(!/mao|anuscrita/.test(await vera.evaluate(() => [...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).join(''))));

  // todo botão do início cabe na tela e é grande, do menor iPhone ao maior; em "Mais opções", a barra não cobre nenhum
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [844, 390]]) {
    await vera.setViewportSize({ width, height }); await vera.waitForTimeout(150);
    const ruins = await vera.evaluate(() => [...document.querySelectorAll('#aba-inicio button:not([hidden])')].filter(x => { x.scrollIntoView({ block: 'nearest' }); const r = x.getBoundingClientRect(), y = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.height < 56 || r.width < 250 || !x.contains(y) || x.scrollWidth > x.clientWidth; }).map(x => x.textContent));
    assert.deepEqual(ruins, [], `${width}x${height}`); if (height >= 568) assert(await vera.evaluate(() => $('#aba-inicio').scrollHeight <= $('#aba-inicio').clientHeight), `sem rolar em ${width}x${height}`);
    if (width === 320) await vera.foto('inicio-320'); await vera.click('#btn-mais');
    const cobertos = await vera.evaluate(() => [...document.querySelectorAll('#aba-mais button')].filter(x => { x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); return r.height < 50 || !x.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 4)); }).map(x => x.textContent));
    assert.deepEqual(cobertos, [], `mais ${width}x${height}`); await vera.inicio();
  }
  await vera.setViewportSize({ width: 390, height: 844 });

  // trocar de modo, nos dois sentidos; o convite não muda quem escolheu o app completo
  await vera.click('#btn-mais'); await vera.click('#aba-mais [data-modo=completo]'); assert.deepEqual([await vera.tela(), await vera.locator('nav button').count(), await vera.locator('#placa').isVisible()], [['completo', 'hoje'], 4, true]);
  await vera.goto('about:blank'); await vera.goto(srv.url + link); assert.deepEqual(await vera.tela(), ['completo', 'hoje']);
  await vera.click('[data-ir=mapa]'); assert(await vera.locator('#filtros').isVisible() && await vera.locator('#btn-3d').isVisible() && await vera.evaluate(() => em3d && mapa.dragRotate.isEnabled()), 'o 3D volta como estava');
  await vera.click('[data-ir=roteiro]'); await vera.foto('trocar-de-modo'); await vera.click('#facil-caixa [data-modo=simples]'); assert.deepEqual([await vera.tela(), await vera.evaluate(() => em3d)], [['simples', 'inicio'], false]);

  // já estava na viagem e nunca escolheu: o convite tocado de novo liga o modo simples
  const rui = await abrir({ guardado: { viagem: { aqui: { cidade: 'toquio' } } } }); assert.deepEqual(await rui.tela(), ['completo', 'hoje']); await rui.evaluate(() => abrirEntrada(false)); await rui.entrar('Rui', codigo); assert.deepEqual(await rui.tela(), ['completo', 'hoje'], 'quem já usava o app não muda sozinho');
  await rui.goto('about:blank'); await rui.goto(srv.url + link); assert.deepEqual(await rui.tela(), ['simples', 'inicio']);

  // o ícone do iPhone, na primeira vez: pede o código, e aceita a mensagem inteira do convite
  const leo = await abrir({ icone: true }); await leo.locator('#entrar[open]').waitFor(); assert(await leo.locator('#f-codigo').isVisible()); await leo.foto('icone-primeira-vez'); await leo.entrar('Léo', convite.replace(/\n/g, ' ')); assert.deepEqual([await leo.tela(), await leo.locator('dialog[open]').count()], [['simples', 'inicio'], 0]);
  // sem convite, a primeira vez continua na escolha da cidade; quem entra com o código por ali também começa no simples
  const bia = await abrir(); await bia.locator('#escolha[open]').waitFor(); assert.equal(await bia.locator('#entrar').isVisible(), false); await bia.click('#btn-tenho-codigo'); await bia.entrar('Bia', codigo.toLowerCase()); assert.deepEqual([await bia.tela(), await bia.locator('dialog[open]').count()], [['simples', 'inicio'], 0]);

  // convite cancelado: a tela simples abre mesmo sem a família, e o botão da família pede o código
  const teo = await abrir({ hash: link }); await teo.click('#btn-familia-fechar'); assert.deepEqual([await teo.tela(), await teo.textContent('#inicio-titulo')], [['simples', 'inicio'], 'Olá!']); await teo.toque('familia'); assert(await teo.locator('#f-codigo').isVisible());

  // sem roteiro: a cidade é a de onde a pessoa está
  const eva = await abrir({ guardado: { 'viagem-modo': '"simples"', 'viagem-local': 1, viagem: { aqui: { cidade: 'toquio' } } }, onde: { latitude: 34.6851, longitude: 135.8048 } }); await eva.waitForFunction(() => atual.id === 'nara'); assert.deepEqual(await eva.tela(), ['simples', 'inicio']); await eva.toque('hoje'); assert.equal(await eva.textContent('#hoje-titulo'), 'Hoje em Nara');

  // ---------- pôr o ícone na Tela de Início (instalar.js) ----------
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', CHROME = IPHONE.replace('Version/26.0', 'CriOS/140.0'), passos = p => p.locator('#por-icone[open]'), linha = p => p.locator('#inicio-icone'), mais = p => p.locator('[data-ir-para=tela-inicio]');
  for (const p of [vera, rui]) assert.deepEqual([await linha(p).isVisible(), await mais(p).count()], [false, 0], 'só no iPhone');
  assert.equal(await vera.evaluate(async () => 'start_url' in await (await fetch('manifest.webmanifest')).json()), false, 'com start_url, o ícone não leva o convite');
  // no Safari, os passos abrem sozinhos logo depois do nome, com o convite no endereço que o iPhone guarda no ícone
  const mari = await abrir({ hash: link, userAgent: IPHONE }); assert.equal(await passos(mari).count(), 0); await mari.entrar('Mari'); await passos(mari).waitFor(); await mari.foto('icone-passos');
  assert.deepEqual([await mari.locator('#icone-passos li').count(), await mari.textContent('#icone-codigo strong'), await mari.textContent('#icone-nome'), await mari.locator('#icone-outro').isVisible(), await mari.evaluate(() => location.hash)], [4, `${codigo.slice(0, 5)}-${codigo.slice(5)}`, 'Escreva o mesmo nome de antes: Mari.', false, link]);
  assert.equal((await miudas(mari)).join('\n'), ''); await mari.click('[data-icone=codigo]'); await mari.getByText('Copiado').waitFor(); assert.equal(await mari.evaluate(() => navigator.clipboard.readText()), `${codigo.slice(0, 5)}-${codigo.slice(5)}`);
  for (const [width, height] of [[320, 568], [375, 667], [430, 932]]) {
    await mari.setViewportSize({ width, height }); await mari.evaluate(() => { $('#por-icone').scrollTop = 0; }); await mari.foto(`icone-passos-${width}`);
    assert.deepEqual(await mari.evaluate(() => [...document.querySelectorAll('#por-icone :is(li,button,strong)')].filter(x => x.getClientRects().length).filter(x => { x.scrollIntoView({ block: 'nearest' }); const r = x.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || x.scrollWidth > x.clientWidth + 1 || (x.tagName === 'BUTTON' && r.height < 56); }).map(x => x.textContent.trim())), [], `passos em ${width}`);
  }
  // "Agora não" deixa o aviso no início, que continua cabendo sem rolar; os passos não abrem sozinhos de novo
  await mari.click('#por-icone [data-icone=fechar]'); await mari.waitForFunction(() => !location.hash); assert.deepEqual([await mari.tela(), await mari.evaluate(() => location.hash), await linha(mari).isVisible()], [['simples', 'inicio'], '', true]);
  for (const [width, height] of [[320, 568], [375, 553], [390, 664], [430, 932]]) {   // 553 e 664: o que sobra no Safari, com as barras dele
    await mari.setViewportSize({ width, height }); await mari.waitForTimeout(150); await mari.foto(`icone-aviso-${width}`);
    assert.deepEqual(await mari.evaluate(() => [[...document.querySelectorAll('#aba-inicio button')].filter(x => { const r = x.getBoundingClientRect(); return r.height < 56 || r.bottom > innerHeight || x.scrollWidth > x.clientWidth; }).map(x => x.textContent), $('#aba-inicio').scrollHeight <= $('#aba-inicio').clientHeight]), [[], true], `aviso em ${width}x${height}`);
  }
  await mari.setViewportSize({ width: 390, height: 844 }); assert.equal((await miudas(mari)).join('\n'), ''); await mari.reload(); assert.deepEqual([await mari.locator('dialog[open]').count(), await linha(mari).isVisible()], [0, true]);
  await linha(mari).click(); await passos(mari).waitFor(); await mari.click('#por-icone [data-icone=pronto]'); assert.equal(await linha(mari).isVisible(), false); await mari.reload(); assert.equal(await linha(mari).isVisible(), false, 'quem já colocou não vê mais o aviso');
  await mari.click('#btn-mais'); await mais(mari).click(); await passos(mari).waitFor(); await mari.goBack(); await mari.waitForFunction(() => !location.hash); assert.deepEqual([await passos(mari).count(), await mari.tela(), await mari.evaluate(() => location.hash)], [0, ['simples', 'inicio'], '']);
  // o ícone que levou o convite: só falta o nome, e nada de ensinar de novo
  const nina = await abrir({ hash: link, icone: true, userAgent: IPHONE }); assert.equal(await nina.locator('#f-codigo').isVisible(), false); await nina.entrar('Mari'); assert.deepEqual([await nina.tela(), await nina.locator('dialog[open]').count(), await linha(nina).isVisible()], [['simples', 'inicio'], 0, false]);
  assert.equal(await nina.evaluate(() => Object.values(S.familia.pessoas).filter(n => n === 'Mari').length), 1, 'o mesmo nome é a mesma pessoa');
  // fora do Safari: copia o convite para abrir lá
  const gil = await abrir({ hash: link, userAgent: CHROME }); await gil.entrar('Gil'); await passos(gil).waitFor(); await gil.foto('icone-outro-navegador'); assert.deepEqual([await gil.locator('#icone-passos, #icone-codigo').locator('visible=true').count(), await gil.evaluate(() => location.hash)], [0, '']); assert.equal((await miudas(gil)).join('\n'), '');
  await gil.click('[data-icone=endereco]'); await gil.getByText('Copiado').waitFor(); assert((await gil.evaluate(() => navigator.clipboard.readText())).endsWith(link));
  // no app completo: um cartão em Hoje, depois da pergunta do modo simples, e o caminho em Viagem em família
  const isa = await abrir({ guardado: { viagem }, userAgent: IPHONE }); assert.equal(await isa.locator('#hoje-icone').isVisible(), false, 'sem viagem em família, nada muda'); await isa.evaluate(() => abrirEntrada(false)); await isa.entrar('Isa', codigo); await passos(isa).waitFor(); await isa.click('#por-icone [data-icone=fechar]');
  assert.deepEqual([await isa.tela(), await isa.locator('#hoje-facil').isVisible(), await isa.locator('#hoje-icone').isVisible()], [['completo', 'hoje'], true, false], 'um convite de cada vez');
  await isa.click('#hoje-facil [data-modo=completo]'); assert(await isa.locator('#hoje-icone').isVisible()); await isa.foto('icone-completo'); await isa.click('#hoje-icone [data-icone=pronto]'); assert.equal(await isa.locator('#hoje-icone').isVisible(), false); await isa.reload(); assert.equal(await isa.locator('#hoje-icone').isVisible(), false);
  await isa.click('[data-ir=roteiro]'); await isa.evaluate(() => { delete globalThis.PushManager; desenharAvisos(); }); await isa.foto('icone-avisos'); await isa.click('#avisos-caixa [data-icone=ver]');   // fora do ícone, o iPhone não tem PushManager
  await passos(isa).waitFor(); await isa.click('#por-icone [data-icone=fechar]');

  assert.deepEqual(erros, []); console.log('ok'); await b.close(); srv.fechar?.(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
