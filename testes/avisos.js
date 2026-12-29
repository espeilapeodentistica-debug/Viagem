// Testa os avisos: primeiro o servidor sozinho (o que avisa, a quem, quando), depois dois celulares. Nada sai para a internet.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const fotos = process.env.FOTOS, MIN = 6e4, HORA = 36e5, japao = t => new Date(t + 9 * HORA).toISOString();
const ponto = (t, mais = {}) => JSON.stringify({ nome: 'Hachiko', lat: 35.659, lon: 139.7, data: japao(t).slice(0, 10), hora: japao(t).slice(11, 16), nota: '', por: 'Ana', em: 1, ...mais });
const dia = (t, nota, cidade = 'toquio') => JSON.stringify({ data: japao(t).slice(0, 10), cidade, nota });
const CODIGO = '23456789AB';

async function servidor() {
  const srv = await require('./servidor.js')(); let versao = 0;
  const post = async (c, d, h = {}) => { const r = await fetch(srv.url + c, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ codigo: CODIGO, ...d }) }); return [r.status, await r.json()]; };
  const mudar = async (quem, ...mudancas) => { const [s, r] = await post('api/viagem', { desde: versao, quem, mudancas, rotulos: { toquio: 'Tóquio', nara: 'Nara' } }); assert.equal(s, 200); versao = r.versao; await srv.sossegar(); };
  const novos = () => srv.avisos.splice(0).map(a => `${a.para}: ${a.titulo} | ${a.corpo}`);
  const ligar = (a, pessoa, noJapao = true) => post('api/avisos', { acao: 'ligar', pessoa, noJapao, aparelho: a.inscricao });

  // a mesma conta do exemplo oficial da regra de cifra (RFC 8291)
  const { cifrar } = await require('./servidor.js').parte('envio.js'), de = t => Buffer.from(t, 'base64url');
  const pub = de('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), jwk = { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, curva = { name: 'ECDH', namedCurve: 'P-256' };
  const par = { publicKey: await crypto.subtle.importKey('jwk', jwk, curva, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curva, true, ['deriveBits']) };
  const cifrado = await cifrar('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, par, de('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(Buffer.from(cifrado).toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');

  // pedidos errados
  assert.equal((await post('api/avisos', { acao: 'chave' }))[0], 404); await post('api/viagem', { criar: true, desde: 0, mudancas: [['pessoa:a', '"Ana"'], ['pessoa:b', '"Bia"'], ['pessoa:c', '"Caio"']] }); versao = 3;
  const A = srv.aparelho('ana'), B = srv.aparelho('bia', 'https://web.push.apple.com/'), C = srv.aparelho('caio', 'https://updates.push.services.mozilla.com/wpush/v2/');
  assert.equal((await post('api/avisos', { acao: 'ligar', pessoa: 'a', aparelho: { ...A.inscricao, endpoint: 'https://malvado.example/x' } }))[0], 400); assert.equal((await post('api/avisos', { acao: 'ligar', pessoa: 'a', aparelho: { endpoint: A.endpoint, keys: { p256dh: 'x', auth: 'y' } } }))[0], 400);
  for (const d of [{}, { acao: 'toString' }, { acao: 'desligar' }, { acao: 'loja', pessoa: 'a', loja: ' ', m: 3 }, { acao: 'loja', pessoa: 'a', loja: 'Daiso', m: 'x' }]) assert.equal((await post('api/avisos', d))[0], 400);
  assert.equal((await post('api/avisos', { acao: 'chave' }, { 'content-type': 'text/plain' }))[0], 405); assert.equal((await fetch(`${srv.url}api/toString`, { method: 'POST' })).status, 404);

  // encontro marcado antes de ligar os avisos também tem lembrete; ligar de novo não repete o aviso
  const oito = Math.ceil((Date.now() - 23 * HORA) / (24 * HORA)) * 24 * HORA + 23 * HORA; await srv.adiantar(oito - Date.now());   // 8 da manhã no Japão
  const t0 = oito; await mudar('a', ['ponto:p0', ponto(t0 + 3 * HORA, { nome: 'Torre' })]); assert.deepEqual(novos(), []);
  assert.deepEqual(await post('api/avisos', { acao: 'chave' }), await post('api/avisos', { acao: 'chave' })); for (const [x, q, j] of [[A, 'a', true], [B, 'b', true], [C, 'c', false], [A, 'a', true]]) assert.equal((await ligar(x, q, j))[0], 200);
  await srv.sossegar(); const l = srv.avisos.slice(); assert.deepEqual(l.map(x => x.para).sort(), ['ana', 'bia', 'caio']); novos();
  for (const x of l) { assert(x.assinado); assert.equal(x.dados.aud, new URL({ ana: A, bia: B, caio: C }[x.para].endpoint).origin); assert(x.dados.exp * 1000 - Date.now() < 24 * HORA); assert.match(x.dados.sub, /^http/); assert(+x.cabecalhos.TTL > 0); assert.match(x.cabecalhos.Topic, /^[\w-]{1,32}$/); assert(!JSON.stringify(x.dados).includes('@')); }
  assert.equal(new Set(l.map(x => x.chave)).size, 1);

  // marcar, mudar, cancelar: quem fez não recebe; quem está fora do Japão recebe a data inteira
  const t1 = t0 + 5 * HORA; await mudar('a', ['ponto:p1', ponto(t1, { nota: 'Perto da saída' })]); const n = novos(); assert.equal(n.length, 2);
  assert.match(n.find(x => /^bia/.test(x)), /^bia: Ponto de encontro: Hachiko \| (Hoje|Amanhã), às \d\d:\d\d\. Perto da saída\. Marcado por Ana\.$/); assert.match(n.find(x => /^caio/.test(x)), /\| \S+, \d+ de \S+, às \d\d:\d\d no Japão\. Perto da saída\. Marcado por Ana\.$/i);
  await mudar('b', ['ponto:p1', ponto(t1, { nota: 'Perto da saída', por: 'Bia', em: 9 })]); assert.deepEqual(novos(), []);   // nada mudou de verdade
  await mudar('b', ['ponto:p1', ponto(t1 + HORA)]); const m = novos(); assert.deepEqual(m.map(x => x.split(':')[0]).sort(), ['ana', 'caio']); assert.match(m[0], /O encontro mudou: Hachiko.*Mudado por Bia/);
  // lembrete meia hora antes do horário novo, para todos, uma vez
  await srv.adiantar(t0 + 2.5 * HORA - Date.now() + 1000); assert.deepEqual(novos().map(x => x.split(' | ')[0]).sort(), ['ana: Encontro em 30 minutos', 'bia: Encontro em 30 minutos', 'caio: Encontro em 30 minutos']);
  await srv.adiantar(t1 - Date.now() - 20 * MIN); assert.deepEqual(novos(), []); await srv.adiantar(HORA); assert.equal(novos().filter(x => /Hachiko/.test(x)).length, 3); await srv.adiantar(5 * MIN); assert.deepEqual(novos(), []);
  // cancelar tira o lembrete
  const t2 = Date.now() + 4 * HORA; await mudar('a', ['ponto:p2', ponto(t2)]); novos(); await mudar('a', ['ponto:p2', null]); assert.match(novos()[0], /Encontro cancelado: Hachiko \| Era /); await srv.adiantar(5 * HORA); assert.deepEqual(novos(), []);

  // roteiro: várias mudanças de hoje viram um aviso; dias distantes, não; desfazer não avisa
  const h = Date.now(); await mudar('a', ['dia:d1', dia(h, 'Museu')]); await srv.adiantar(MIN); await mudar('a', ['dia:d1', dia(h, 'Museu e parque')], ['dia:d9', dia(h + 9 * 24 * HORA, 'Longe')]); assert.deepEqual(novos(), []);
  await srv.adiantar(2 * MIN + 1000); const r = novos(); assert.equal(r.length, 2); assert.match(r.find(x => /^bia/.test(x)), /^bia: O roteiro de hoje mudou \| Tóquio: Museu e parque\.$/); assert.match(r.find(x => /^caio/.test(x)), /O roteiro de \d+\/\d+ mudou/);
  await mudar('b', ['dia:d1', dia(h, 'Outro')]); await mudar('b', ['dia:d1', dia(h, 'Museu e parque')]); await srv.adiantar(11 * MIN); assert.deepEqual(novos(), []);
  await mudar('b', ['dia:d1', dia(h + 5 * 24 * HORA, 'Museu e parque', 'nara')]); await srv.adiantar(11 * MIN); assert.match(novos().find(x => /^ana/.test(x)), /Saiu de hoje: Tóquio, Museu e parque/);

  // loja por perto: só quem quer algo de lá, com o que quer; quem está perto não recebe; não repete por três horas
  await mudar('b', ['quer:b|1', JSON.stringify({ item: 'Curativos', loja: 'Daiso' })], ['quer:b|2', JSON.stringify({ item: 'Meias', loja: 'daiso ' })], ['quer:c|1', JSON.stringify({ item: 'Fone', loja: 'Yodobashi' })], ['quer:a|1', JSON.stringify({ item: 'Fita', loja: 'Daiso' })]); assert.deepEqual(novos(), []);
  const loja = async (pessoa, l) => { assert.equal((await post('api/avisos', { acao: 'loja', pessoa, loja: l, m: 120 }))[0], 200); await srv.sossegar(); return novos(); };
  assert.deepEqual(await loja('a', 'Daiso'), ['bia: Daiso por perto | Ana está a 120 m da loja. Na sua lista: Curativos, Meias.']); assert.deepEqual(await loja('c', 'DAISO'), []); assert.deepEqual(await loja('c', 'Yodobashi'), []); assert.deepEqual(await loja('a', 'Loft'), []);
  await srv.adiantar(3.1 * HORA); assert.equal((await loja('c', 'Daiso')).length, 2);

  // celular que saiu é esquecido; falha passageira tenta de novo só naquele; desligado não recebe
  A.resposta = 410; B.resposta = 500; const t3 = Date.now() + 8 * HORA; await mudar('c', ['ponto:p3', ponto(t3)]); assert.deepEqual(novos(), []); delete A.resposta; delete B.resposta;
  await srv.adiantar(MIN + 1000); assert.deepEqual(novos().map(x => x.split(':')[0]), ['bia']); await mudar('c', ['ponto:p3', ponto(t3 + HORA)]); assert.deepEqual(novos().map(x => x.split(':')[0]), ['bia']);
  await post('api/avisos', { acao: 'desligar', endpoint: B.endpoint }); await post('api/avisos', { acao: 'desligar', endpoint: C.endpoint }); await mudar('c', ['ponto:p3', ponto(t3)]); assert.deepEqual(novos(), []);
  srv.fechar();
}

// ---------- dois celulares: ligar, desejos, loja por perto e onde está cada um ----------
const bloco = require('./bloco.js')();
async function celulares() {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const LOJA = { lat: 35.7112, lon: 139.7950 };   // 133 m do ponto de partida
  const celular = async (nome, mais = {}, viagem = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', geolocation: { latitude: 35.7100, longitude: 139.7950 }, permissions: ['geolocation'], ...mais }); await require('./completo.js')(c);
    c.setDefaultTimeout(20000);
    await c.route(/^https:/, r => {
      const u = r.request().url(); if (/overpass/.test(u)) { const q = new URLSearchParams(r.request().postData()).get('data'); return r.fulfill({ json: { elements: /ダイソー|Daiso/i.test(q) ? [{ ...LOJA, tags: { name: 'ダイソー 浅草店', 'name:en': 'Daiso Asakusa' } }] : [] } }); }
      return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort();
    });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { } }, JSON.stringify({ aqui: { cidade: 'toquio' }, ...viagem }));
    // o serviço de avisos do celular, que o navegador de teste não tem
    await c.addInitScript(i => {
      try { localStorage.length; } catch { return; }
      const chave = () => localStorage.testeChave, insc = () => chave() ? { endpoint: i.endpoint, options: { applicationServerKey: Uint8Array.from(JSON.parse(chave())).buffer }, toJSON: () => i, unsubscribe: async () => { delete localStorage.testeChave; return true; } } : null;
      const reg = { pushManager: { getSubscription: async () => insc(), subscribe: async o => { localStorage.testeChave = JSON.stringify([...o.applicationServerKey]); return insc(); } } };
      Object.defineProperty(Notification, 'permission', { get: () => localStorage.testePode || 'default' }); Notification.requestPermission = async () => localStorage.testePode = window.responde || 'granted';
      Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), register: async () => reg, addEventListener() {} } });
    }, srv.aparelho(nome).inscricao);
    const p = await c.newPage(); p.on('pageerror', e => erros.push(`${nome}: ${e.message}`)); p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.andar = async (latitude, longitude) => { await c.setGeolocation({ latitude, longitude }); await p.waitForFunction(l => eu?.lat === l, latitude); };
    await p.goto(srv.url); await p.evaluate(() => irPara('mapa')); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); await srv.sossegar(); };
  const entrar = async (p, nome, codigo) => { await p.evaluate(c => abrirEntrada(!c, c || ''), codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(p); };
  const novos = () => srv.avisos.splice(0).map(x => `${x.para}: ${x.titulo} | ${x.corpo}`), avisos = p => p.locator('#avisos-caixa');

  // fora da viagem em família, nada disso aparece
  const compra = (id, item, loja) => ({ id, item, loja, nota: 'segredo-da-nota', setor: 'papelaria', ok: false });
  const a = await celular('ana'); for (const s of ['#avisos-caixa', '#quer-caixa', '#btn-gente', '#btn-life360', '#por-perto']) assert.equal(await a.locator(s).isVisible(), false, s);
  await entrar(a, 'Ana'); const codigo = await a.evaluate(() => S.familia.codigo);
  const c = await celular('bia', { geolocation: { latitude: 35.7200, longitude: 139.7950 } }, { compras: [compra('1', 'Caderno', 'Daiso'), compra('2', 'Presente da Ana', 'Daiso'), compra('3', 'Meias', '')] }); await entrar(c, 'Bia', codigo); await sinc(a);

  // ligar: recusado, depois aceito; continua ligado ao abrir de novo
  await a.click('[data-ir=roteiro]'); await avisos(a).scrollIntoViewIfNeeded(); await a.foto('avisos-ligar'); await a.evaluate(() => { window.responde = 'denied'; }); await a.click('[data-avisos=ligar]'); await avisos(a).getByText('Os avisos estão bloqueados').waitFor();
  await a.evaluate(() => { window.responde = 'granted'; }); await a.click('[data-avisos=ligar]'); await avisos(a).getByText('Avisos ligados').waitFor(); await a.foto('avisos-ligados');
  await a.reload(); await a.click('[data-ir=roteiro]'); await avisos(a).getByText('Avisos ligados').waitFor();
  await c.click('[data-ir=roteiro]'); await c.click('[data-avisos=ligar]'); await avisos(c).getByText('Avisos ligados').waitFor(); await srv.sossegar(); assert.deepEqual(novos().map(x => x.split(' | ')[0]), ['ana: Avisos ligados', 'bia: Avisos ligados']);
  const jst = m => new Date(Date.now() + 9 * HORA + m * MIN).toISOString(), encontro = (p, id, m, nome = 'Portão') => p.evaluate(([id, data, hora, nome]) => familia.guardar('ponto', id, { nome, lat: 35.7105, lon: 139.796, data, hora, nota: '' }), [id, jst(m).slice(0, 10), jst(m).slice(11, 16), nome]);
  await encontro(c, 'e1', 120); await sinc(c); assert.deepEqual(novos().map(x => x.split(' | ')[0]), ['ana: Ponto de encontro: Portão']);   // quem marcou não recebe

  // tocar no aviso abre o lugar certo
  await sinc(a); await a.click('[data-ir=compras]'); await a.evaluate(() => { location.hash = '#encontros'; }); await a.locator('#encontros').getByText('Portão').waitFor(); assert.equal(await a.evaluate(() => location.hash), ''); assert.equal(await a.locator('#avisos-convite').isVisible(), false); await a.click('#btn-encontros-fechar');
  await a.evaluate(() => { location.hash = '#roteiro'; }); await a.locator('#aba-roteiro').waitFor(); await a.goto(`${srv.url}#encontros`); await a.locator('#encontros').getByText('Portão').waitFor(); await a.click('#btn-encontros-fechar');

  // cada um tem sua lista: nada sai do celular até ligar; ligado, só o produto e a loja, e dá para esconder
  assert(!srv.pedidos.some(x => /Caderno|segredo|Presente da Ana/.test(x))); await c.click('[data-ir=compras]'); await c.getByText('Só você vê esta lista.').waitFor(); await c.locator('#quer').check(); assert.equal(await c.locator('#quer-avisos').isVisible(), false); await c.foto('desejos-ligados'); await sinc(c, a);
  assert(srv.pedidos.some(x => /Caderno/.test(x))); assert(!srv.pedidos.some(x => /segredo|Meias/.test(x))); assert.equal(await c.getByText('Só você vê esta lista.').count(), 0);
  assert.deepEqual(await a.evaluate(() => [S.compras?.length || 0, lojasDaFamilia(), desejosDaFamilia().map(d => `${d.nome}: ${d.item}`)]), [0, ['Daiso'], ['Bia: Caderno', 'Bia: Presente da Ana']]);
  await c.click('[data-setor=papelaria]'); const item = c.locator('#compras [data-id="2"]'); await item.waitFor(); await item.locator('[data-opcoes]').click(); await item.locator('[data-oculto]').click(); await c.foto('desejo-escondido'); await sinc(c, a); assert.deepEqual(await a.evaluate(() => desejosDaFamilia().map(d => d.item)), ['Caderno']);
  await item.getByText('Mostrar para a família').waitFor();

  // no mapa da Ana, a loja do que a Bia quer
  await a.click('[data-ir=mapa]'); await a.click('[data-filtro=loja]'); assert.match(await a.locator('[data-filtro=loja]').textContent(), /Nossas listas/); await a.locator('#lugares').getByText('Bia quer: Caderno').waitFor(); await a.foto('nossas-listas');

  // perto da loja: aviso na tela da Ana; a Bia só recebe no celular se a Ana também participa
  await a.click('#btn-local'); await a.locator('#por-perto').getByText('Bia quer: Caderno').waitFor(); assert.match(await a.locator('#por-perto').textContent(), /^Daiso a 13\d m\./); await a.waitForTimeout(400); await a.foto('loja-por-perto'); await srv.sossegar(); assert.deepEqual(novos(), []);
  await a.click('[data-perto=ver]'); assert.equal(await a.locator('#por-perto').isVisible(), false); await a.waitForFunction(() => escolhido?.startsWith?.('loja|') || escolhido);
  await a.click('[data-ir=compras]'); await a.locator('#quer').check(); await a.andar(35.7101, 139.7950); await a.waitForTimeout(300); await srv.sossegar(); const n = novos(); assert.equal(n.length, 1, String(n)); assert.match(n[0], /^bia: Daiso por perto \| Ana está a 1\d\d m da loja\. Na sua lista: Caderno\.$/);
  await a.andar(35.7102, 139.7950); await a.waitForTimeout(300); await srv.sossegar(); assert.deepEqual(novos(), []); assert.equal(await a.locator('#por-perto').isVisible(), false);   // não repete
  await c.evaluate(() => { location.hash = '#loja=Daiso'; }); await c.waitForFunction(() => !document.querySelector('#aba-mapa').hidden || !document.querySelector('#aba-compras').hidden);
  await c.click('[data-ir=compras]'); if (await c.locator('#setor').isVisible()) await c.click('#btn-setores'); await c.locator('#quer').uncheck(); await sinc(c, a); assert.deepEqual(await a.evaluate(() => [lojasDaFamilia(), Object.keys(S.familia.itens).filter(k => k.startsWith('quer:'))]), [[], []]);

  // onde está cada um: só aparece quem ligou
  await a.click('[data-ir=mapa]'); assert.equal(await a.locator('.gente').count(), 0); assert(!srv.pedidos.some(x => /"onde:/.test(x))); await c.click('[data-ir=mapa]'); await c.click('#btn-gente'); await c.locator('#lista-pessoas').getByText('Não aparece no mapa.').waitFor(); await c.waitForTimeout(300); await c.foto('familia-dialogo');
  await c.locator('#onde-ligado').check(); await c.waitForFunction(() => itemDe('onde', S.familia.eu)); await c.setInputFiles('#pessoas .minha-foto input', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await c.locator('#pessoas').getByText('Não consegui abrir essa foto').waitFor(); await c.setInputFiles('#pessoas .minha-foto input', path.join(__dirname, '..', 'icons', 'icon-512.png')); await c.locator('#pessoas .minha-foto img').waitFor(); assert.equal(await c.locator('#familia-caixa .minha-foto img').count(), 1); await c.foto('familia-minha-foto'); await sinc(c, a);
  await a.locator('.gente img').waitFor(); assert.equal(await a.locator('.gente').getAttribute('aria-label'), 'Bia, agora'); await a.click('#btn-gente'); await a.locator('#lista-pessoas').getByText(/Agora, .*a 1,1 km de você/).waitFor(); await a.waitForTimeout(300); await a.foto('familia-outra');
  await a.click('[data-ver-pessoa]'); await a.waitForFunction(() => !mapa.isMoving()); await a.locator('.gente.ativo span').getByText('Bia').waitFor(); await a.waitForTimeout(300); await a.foto('familia-no-mapa');
  const foto = JSON.parse(await a.evaluate(() => S.familia.itens[Object.keys(S.familia.itens).find(k => k.startsWith('foto:'))])).img; assert(foto.length < 15000, `foto com ${foto.length} letras`);
  // app fechado: fica o último lugar, com a hora; um dia depois, some
  const passar = min => a.evaluate(min => { const k = Object.keys(S.familia.itens).find(k => k.startsWith('onde:')), v = JSON.parse(S.familia.itens[k]); v.em = Date.now() - min * 6e4; S.familia.itens[k] = JSON.stringify(v); desenharPessoas(); return document.querySelector('.gente')?.getAttribute('aria-label') || ''; }, min);
  assert.equal(await passar(12), 'Bia, há 12 min'); await a.foto('familia-antiga'); assert.equal(await passar(200), 'Bia, há 3 h'); assert.equal(await passar(25 * 60), ''); await a.evaluate(() => { const f = S.familia, k = Object.keys(f.itens).find(k => k.startsWith('onde:')); f.itens[k] = f.base[k]; desenharPessoas(); });
  // andar pouco não manda nada; andar mais, sim
  await c.click('#btn-pessoas-fechar'); const conta = () => c.evaluate(() => itemDe('onde', S.familia.eu)); const o1 = await conta(); await c.andar(35.72001, 139.7950); assert.deepEqual(await conta(), o1); await c.evaluate(() => { mandei.em -= 21000; }); await c.andar(35.7210, 139.7950); assert.equal((await conta()).lat, 35.721);
  // juntas: a foto não cobre o ponto de quem olha
  await c.evaluate(() => { mandei.em -= 21000; }); await c.andar(35.7102, 139.7950); await sinc(c, a); await a.evaluate(() => { verNoMapa(eu); }); await a.waitForFunction(() => !mapa.isMoving()); await a.waitForTimeout(200);
  const d = await a.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), g = r('.gente'), e = r('.eu'); return e.top - g.bottom; }); assert(d > -14, `a foto cobre o ponto: ${d}`); await a.foto('familia-juntas');
  // lixo no registro não quebra nem entra na tela
  await a.evaluate(() => { const f = S.familia, id = Object.keys(f.pessoas).find(x => x !== f.eu); f.itens[`foto:${id}`] = JSON.stringify({ img: 'data:image/svg+xml,<svg onload=alert(1)>' }); f.itens[`onde:${id}`] = JSON.stringify({ lat: 'x', lon: 1, em: 1 }); desenharPessoas(); }); assert.equal(await a.locator('.gente').count(), 0);
  // desligar apaga; sair da viagem também
  await sinc(a); await c.click('#btn-gente'); await c.locator('#onde-ligado').uncheck(); await sinc(c, a); assert.equal(await a.evaluate(() => Object.keys(S.familia.itens).filter(k => k.startsWith('onde:')).length), 0); assert.equal(await a.locator('.gente').count(), 0);
  await c.locator('#onde-ligado').check(); await sinc(c, a); assert.equal(await a.locator('.gente').count(), 1); await c.click('#btn-pessoas-fechar'); await c.evaluate(() => document.querySelector('#btn-sair').click()); await c.waitForTimeout(400); await sinc(a);
  assert.deepEqual(await a.evaluate(() => Object.keys(S.familia.itens).filter(k => /^(onde|foto|quer):/.test(k))), []); assert.equal(await a.locator('.gente').count(), 0); assert.equal(await c.locator('#btn-gente').isVisible(), false);
  assert.equal(await c.evaluate(() => localStorage['viagem-avisos'] || ''), ''); await encontro(a, 'e2', 200); await sinc(a); assert.deepEqual(novos(), []);   // quem saiu não recebe mais

  // desligar os avisos neste celular
  await a.click('[data-ir=roteiro]'); await a.click('[data-avisos=desligar]'); await a.locator('[data-avisos=ligar]').waitFor(); assert.equal(await a.evaluate(() => localStorage.testeChave || ''), ''); await a.click('[data-ir=compras]'); await a.click('#quer-avisos'); await a.locator('[data-avisos=ligar]').waitFor();

  // localização bloqueada: a chave não fica ligada
  const e = await celular('caio', { permissions: [], viewport: { width: 360, height: 640 } }); await entrar(e, 'Caio', codigo); await e.click('#btn-gente'); await e.locator('#onde-ligado').click(); await e.locator('#msg-pessoas:not([hidden])').waitFor(); await e.waitForFunction(() => !S.familia.onde); assert.equal(await e.locator('#onde-ligado').isChecked(), false); await e.foto('localizacao-bloqueada'); await e.click('#btn-pessoas-fechar'); await e.waitForTimeout(300); await e.foto('mapa-360');
  for (const width of [320, 375, 390, 360]) { await e.setViewportSize({ width, height: 640 }); await e.waitForTimeout(100);
    assert(await e.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#botoes-mapa .flutua')].filter(x => x.offsetParent).every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 40; })), `botões fora da tela em ${width}`); }
  // Life360: a loja certa em cada celular
  assert.equal(await e.locator('#btn-life360').getAttribute('href'), 'https://www.life360.com/');
  for (const [ua, link] of [['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', 'https://apps.apple.com/app/id384830320'], ['Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36', 'https://play.google.com/store/apps/details?id=com.life360.android.safetymapd']]) { const x = await celular('dora', { userAgent: ua }); assert.equal(await x.locator('#btn-life360').getAttribute('href'), link); await x.context().close(); }
  assert.deepEqual(erros, []); await b.close(); srv.fechar();
}

// ---------- o aviso chega com o app fechado: o sw.js de verdade ----------
async function recebido() {
  const srv = await require('./servidor.js')(), b = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] }), c = await b.newContext({ permissions: ['notifications'] }); c.setDefaultTimeout(8000);
  const p = await c.newPage(), cdp = await c.newCDPSession(p); let id; cdp.on('ServiceWorker.workerRegistrationUpdated', e => { id = e.registrations[0]?.registrationId || id; }); await cdp.send('ServiceWorker.enable');
  await p.goto(srv.url); await p.evaluate(() => navigator.serviceWorker.ready); const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker');
  const chegar = async data => { await cdp.send('ServiceWorker.deliverPushMessage', { origin: srv.url.slice(0, -1), registrationId: id, data }); await p.waitForTimeout(400); return p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => [n.title, n.body, n.tag, n.data.abre])); };
  assert.deepEqual(await chegar(JSON.stringify({ titulo: 'Ponto de encontro: Portão', corpo: 'Hoje, 15:00', grupo: 'ponto-1', abre: '#encontros' })), [['Ponto de encontro: Portão', 'Hoje, 15:00', 'ponto-1', '#encontros']]);
  assert.deepEqual(await chegar(JSON.stringify({ titulo: 'Encontro mudou: Portão', corpo: 'Hoje, 16:00', grupo: 'ponto-1', abre: '#encontros' })), [['Encontro mudou: Portão', 'Hoje, 16:00', 'ponto-1', '#encontros']]);   // toma o lugar do anterior
  assert.equal((await chegar('estragado')).some(n => n[0] === 'OHANA'), true);
  await p.evaluate(() => { window.recados = []; navigator.serviceWorker.addEventListener('message', e => recados.push(e.data)); });
  await sw.evaluate(async () => { const n = (await registration.getNotifications({ tag: 'ponto-1' }))[0]; self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n })); }); await p.waitForFunction(() => recados.some(r => r.abrir === '#encontros')); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'ponto-1' })).length), 0); await b.close(); srv.fechar();
}
(async () => {
  const partes = { servidor, celulares, recebido };
  for (const [nome, f] of Object.entries(partes)) if (!process.argv[2] || process.argv[2] === nome) { await f(); console.log(`${nome}: ok`); }
})().then(() => process.exit(), e => { console.error(e); process.exit(1); });
