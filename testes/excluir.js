// Testa excluir lugares do mapa, desfazer e trazer de volta, sozinha e na viagem em família (dois celulares e o servidor de verdade).
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const loja = [{ type: 'node', lat: 35.6720, lon: 139.7650, tags: { shop: 'stationery', name: 'Loft Ginza' } }, { type: 'node', lat: 35.6600, lon: 139.7000, tags: { shop: 'stationery', name: 'Loft Shibuya' } }];
  const cafe = [{ type: 'node', lat: 35.6815, lon: 139.7660, tags: { amenity: 'cafe', name: 'Café <b>Um</b>' } }, { type: 'node', lat: 35.6817, lon: 139.7665, tags: { amenity: 'cafe', name: 'Café Dois' } }];
  const banheiro = [{ type: 'node', lat: 35.6813, lon: 139.7672, tags: { amenity: 'toilets', name: 'Banheiro A' } }, { type: 'node', lat: 35.6830, lon: 139.7690, tags: { amenity: 'toilets', name: 'Banheiro B' } }];
  const celular = async (nome, viagem = { aqui: { cidade: 'toquio' } }) => {
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }); await require('./completo.js')(c); c.setDefaultTimeout(6000);
    await c.route(/^https:/, r => {
      const u = r.request().url(), q = decodeURIComponent((r.request().postData() || '').replace(/\+/g, ' '));
      if (/overpass/.test(u)) return r.fulfill({ json: { elements: /loft/i.test(q) ? loja : /restaurant/.test(q) ? cafe : /toilets/.test(q) ? banheiro : [] } });
      if (/nominatim/.test(u)) return r.fulfill({ json: [{ osm_id: 1, name: 'Kappabashi', display_name: 'Kappabashi, Tóquio', lat: '35.7140', lon: '139.7885' }] });
      return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort();
    });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { } }, JSON.stringify(viagem));
    const p = await c.newPage(); p.on('pageerror', e => erros.push(`${nome}: ${e.message}`));
    p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.lugar = t => p.locator('#lugares>li', { has: p.getByRole('heading', { name: t, exact: true }) }); p.nomes = () => p.locator('#lugares h3').allTextContents(); p.estado = () => p.getAttribute('#aba-mapa', 'data-quadro');
    p.excluir = async t => { await p.lugar(t).locator('[data-excluir]').click(); await p.locator('#chegou').getByText('saiu do mapa').waitFor(); };
    p.fora = () => p.locator('#excluidos li b').allTextContents(); p.pino = t => p.locator(`.pino[aria-label="${t}"]`).count();
    await p.goto(srv.url); await p.evaluate(() => irPara('mapa')); await p.locator('.pino').first().waitFor(); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); };
  const entrar = async (p, nome, codigo) => { await p.evaluate(c => abrirEntrada(!c, c || ''), codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(p); };

  // pelo pino: o cartão fecha, o pino some e o aviso aparece; Desfazer traz de volta
  const p = await celular('Ana'), todos = await p.nomes(); assert.equal(await p.locator('#excluidos').isVisible(), false);
  await p.evaluate(() => escolher(lugaresVisiveis().find(l => l.nome === 'Ginza').chave, true)); await p.waitForTimeout(900); await p.foto('1-cartao');
  await p.excluir('Ginza'); assert.equal(await p.estado(), 'fechado'); assert.equal(await p.pino('Ginza'), 0); assert(!(await p.nomes()).includes('Ginza')); await p.waitForTimeout(300); await p.foto('2-desfazer');
  await p.click('[data-desfazer]'); assert.equal(await p.locator('#chegou').isVisible(), false); assert.deepEqual(await p.nomes(), todos); assert.equal(await p.pino('Ginza'), 1);

  // pela lista: ela continua aberta; os excluídos ficam no fim, e o bairro e a cidade dividem
  await p.click('#btn-tamanho'); await p.excluir('Ginza'); await p.excluir('Akihabara'); assert.equal(await p.estado(), 'lista');
  await p.click('#excluidos summary'); assert.deepEqual(await p.fora(), ['Akihabara', 'Ginza']); assert.equal(await p.locator('#excluidos summary').textContent(), 'Excluídos do mapa (2)'); await p.locator('#form-lugar').scrollIntoViewIfNeeded(); await p.evaluate(() => esconderChegou()); await p.foto('3-excluidos');
  assert(await p.evaluate(() => [...document.querySelectorAll('#excluidos button')].every(x => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.height >= 44; })));
  await p.reload(); await p.evaluate(() => irPara('mapa')); await p.locator('.pino').first().waitFor(); assert.equal((await p.nomes()).length, todos.length - 2);
  assert(!(await p.evaluate(() => lugaresTodos().map(l => l.nome))).includes('Ginza'), 'o caderno e a sugestão de carimbo ainda contam com o lugar');
  await p.evaluate(() => trocar(cidade('quioto'))); assert.equal(await p.locator('#excluidos li').count(), 0); await p.evaluate(() => trocar(cidade('toquio')));
  await p.click('#btn-tamanho'); await p.click('#excluidos summary'); await p.locator('#excluidos li', { hasText: 'Ginza' }).locator('button').click(); assert.deepEqual(await p.fora(), ['Akihabara']); assert.equal(await p.pino('Ginza'), 1);

  // o lugar que ela adicionou: excluir, e adicionar de novo traz de volta sem repetir
  const adicionar = async q => { await q.fill('#novo-lugar', 'Kappabashi'); await q.click('#form-lugar button'); await q.click('#achados-lugar [data-i="0"]'); await q.evaluate(() => abrirQuadro('lista')); };
  await adicionar(p); await p.excluir('Kappabashi'); assert(!(await p.nomes()).includes('Kappabashi')); await p.evaluate(() => esconderChegou()); await adicionar(p); assert.equal((await p.nomes()).filter(n => n === 'Kappabashi').length, 1); assert.deepEqual(await p.fora(), ['Akihabara']);

  // loja da lista, restaurante e banheiro
  await p.evaluate(() => { S.compras.push({ id: 'x1', item: 'Caneta', loja: 'Loft', nota: '', ok: false }); salvar(); desenhar(); return verificarLojas(); });
  await p.excluir('Loft Ginza'); assert.equal(await p.pino('Loft Ginza'), 0); assert((await p.nomes()).includes('Loft Shibuya'));
  await p.click('[data-ir=compras]'); await p.evaluate(() => abrirSetor(setorDe(S.compras[0]))); await p.click('#compras [data-opcoes]'); await p.locator('#compras [data-ver-loja]').click(); assert.equal(await p.estado(), 'lugar');   // pedir para ver mostra, sem trazer de volta
  assert.equal(await p.locator('#lugares .ativo h3').textContent(), 'Loft Ginza'); assert(await p.locator('#lugares .ativo [data-voltar]').isVisible()); await p.evaluate(() => { abrirQuadro('lista'); }); await p.click('[data-filtro=todos]'); assert.equal(await p.pino('Loft Ginza'), 0);
  await p.click('[data-filtro="vivo:comida"]'); await p.lugar('Café Dois').waitFor(); await p.excluir('Café <b>Um</b>'); assert.deepEqual(await p.nomes(), ['Café Dois']); assert.equal(await p.locator('#chegou b, #excluidos b b').count(), 0);
  await p.click('[data-filtro=perto]'); await p.lugar('Banheiro A').waitFor(); await p.excluir('Banheiro A'); await p.lugar('Banheiro B').waitFor();   // entra o próximo mais perto
  await p.click('[data-filtro=todos]');

  // cópia dos dados leva os excluídos; texto estragado não entra
  await p.evaluate(() => { irPara('roteiro'); $('#btn-copiar').click(); }); await p.waitForTimeout(200); const copia = JSON.parse(await p.evaluate(() => navigator.clipboard.readText())); assert.equal(Object.keys(copia.fora).length, 4);
  const q = await celular('Cris'); await q.evaluate(t => { $('#colar').value = t; $('#btn-colar').click(); }, JSON.stringify({ ...copia, fora: { ...copia.fora, semBarra: { nome: 'x' }, 'toquio|y': 7 } })); assert.equal(await q.evaluate(() => Object.keys(S.fora).length), 4); assert(!(await q.nomes()).includes('Akihabara'));

  // cidade sem mais nada a mostrar
  await q.evaluate(() => { for (const l of lugaresFixos().filter(l => l.tipo === 'comer')) excluirDoMapa(l); }); await q.click('[data-ir=mapa]'); await q.evaluate(() => esconderChegou()); await q.click('[data-filtro=comer]'); await q.locator('#lugares').getByText('Você excluiu os lugares daqui').waitFor();

  // família: vale para todos, diz quem excluiu, e qualquer um traz de volta
  await entrar(p, 'Ana'); const codigo = await p.evaluate(() => S.familia.codigo), c = await celular('Bia', { aqui: { cidade: 'toquio' }, fora: { 'toquio|Ginza': { nome: 'Ginza', cid: 'toquio' }, 'toquio|Meu canto': { nome: 'Meu canto', cid: 'toquio' } }, extras: { toquio: [{ nome: 'Meu canto', tipo: 'ver', lat: 35.7, lon: 139.7, dica: '' }] } });
  assert(!(await c.nomes()).includes('Ginza')); await entrar(c, 'Bia', codigo); await sinc(p);
  for (const x of [p, c]) { const n = await x.nomes(); assert(n.includes('Ginza') && !n.includes('Meu canto') && !n.includes('Akihabara'), n.join()); }   // o que Bia excluiu sozinha não some para a família
  await p.click('[data-ir=mapa]'); await p.evaluate(() => abrirQuadro('lista')); await p.excluir('Ginza'); await p.locator('#chegou').getByText('do mapa da família').waitFor(); await sinc(p, c); assert(!(await c.nomes()).includes('Ginza')); assert.equal(await c.pino('Ginza'), 0);
  // a loja da lista de compras é só dela: a exclusão não sai do celular
  assert(await p.evaluate(() => 'loja|35.672,139.765' in S.fora)); for (const x of [p, c]) assert(!(await x.evaluate(() => JSON.stringify(S.familia.base) + JSON.stringify(registros()))).includes('Loft')); assert(!(await c.evaluate(() => JSON.stringify(S))).includes('Loft'));
  await c.evaluate(() => abrirQuadro('lista')); await c.click('#excluidos summary'); await c.locator('#excluidos li', { hasText: 'Ginza' }).getByText('Excluído por Ana.').waitFor(); await c.locator('#form-lugar').scrollIntoViewIfNeeded(); await c.foto('4-familia');
  await c.locator('#excluidos li', { hasText: 'Ginza' }).locator('button').click(); await sinc(c, p); assert((await p.nomes()).includes('Ginza')); assert.equal(await p.pino('Ginza'), 1);
  // sem internet, vai depois
  await c.context().setOffline(true); await c.excluir('Ginza'); await c.context().setOffline(false); await sinc(c, p); assert(!(await p.nomes()).includes('Ginza'));
  // celular que recebeu a exclusão com a versão anterior do app passa a usá-la
  await c.evaluate(() => { S.familia.itens['fora:toquio|Ginza'] = S.familia.base['fora:toquio|Ginza']; delete S.fora['toquio|Ginza']; gravar('viagem', S); }); await c.reload(); await c.evaluate(() => irPara('mapa')); await c.locator('.pino').first().waitFor(); await sinc(c, p);
  for (const x of [c, p]) { assert(!(await x.nomes()).includes('Ginza')); } assert.equal(await c.evaluate(() => Object.keys(S.familia.itens).filter(k => k.startsWith('fora:')).length), 0);

  assert.deepEqual(erros, []); await b.close(); srv.fechar?.(); console.log('Tudo certo'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
