// Testa excluir cidades da escolha e trazer de volta, sozinha e na viagem em família (dois celulares e o servidor de verdade).
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const achada = { sapporo: { osm_id: 9, name: 'Sapporo', lat: '43.0621', lon: '141.3544' }, matsumoto: { osm_id: 8, name: 'Matsumoto', lat: '36.2380', lon: '137.9720' } };
  const celular = async (nome, viagem = { aqui: { cidade: 'toquio' } }) => {
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }); await require('./completo.js')(c); c.setDefaultTimeout(6000);
    await c.route(/^https:/, r => {
      const u = r.request().url();
      if (/overpass/.test(u)) return r.fulfill({ json: { elements: [] } });
      if (/nominatim/.test(u)) { const a = achada[new URL(u).searchParams.get('q').toLowerCase()]; return r.fulfill({ json: a ? [{ ...a, display_name: `${a.name}, Japão` }] : [] }); }
      return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort();
    });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { } }, JSON.stringify(viagem));
    const p = await c.newPage(); p.on('pageerror', e => erros.push(`${nome}: ${e.message}`));
    p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.abrir = () => p.click('[data-trocar]'); p.cid = () => p.evaluate(() => atual.id); p.fora = () => p.evaluate(() => Object.keys(S.fora).sort());
    p.lista = () => p.locator('#escolha-lista [data-cidade]').evaluateAll(bs => bs.map(x => x.dataset.cidade)); p.etiquetas = () => p.locator('#japao [data-ponto]').evaluateAll(bs => bs.map(x => x.dataset.ponto));
    p.tocar = id => p.click(`#escolha-lista [data-tirar="${id}"]`); p.linha = id => p.locator(`#escolha-lista [data-tirar="${id}"]`).textContent(); p.opcoes = s => p.locator(`${s} option`).evaluateAll(os => os.map(o => o.value));
    await p.goto(srv.url); await p.evaluate(() => irPara('mapa')); await p.locator('.pino').first().waitFor(); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); };
  const entrar = async (p, nome, codigo) => { await p.evaluate(c => abrirEntrada(!c, c || ''), codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(p); };

  // excluir Sapporo: sai da lista, do Japão em relevo e das outras escolhas; as demais ficam
  const p = await celular('Ana'); await p.abrir(); const todas = await p.lista(), noJapao = await p.etiquetas(); assert(todas.includes('sapporo') && noJapao.includes('sapporo')); assert.equal(await p.locator('[data-ver-fora]').count(), 0); await p.foto('c1-escolha');
  await p.evaluate(() => { $('#d-cidade').value = 'sapporo'; });
  await p.click('#btn-excluir-cidades'); assert.equal(await p.textContent('#btn-fechar'), 'Pronto'); for (const s of ['#form-cidade', '#japao', '#btn-tenho-codigo', '#btn-excluir-cidades']) assert.equal(await p.locator(s).isVisible(), false, s); assert.equal(await p.locator('[data-tirar]').count(), todas.length);
  await p.tocar('sapporo'); await p.tocar('fukuoka'); await p.tocar('himeji'); assert.match(await p.linha('sapporo'), /Excluída.*Trazer de volta/); assert.equal(await p.evaluate(() => document.activeElement.dataset.tirar), 'himeji'); await p.tocar('himeji'); assert.doesNotMatch(await p.linha('himeji'), /Excluída/);
  await p.waitForTimeout(200); await p.foto('c2-excluir');
  for (const largura of [393, 360, 320]) { await p.setViewportSize({ width: largura, height: 852 }); assert(await p.evaluate(() => $('#escolha').scrollWidth <= innerWidth && [...document.querySelectorAll('#escolha-lista button')].every(x => { const r = x.getBoundingClientRect(), s = x.lastElementChild.getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth && s.right <= r.right; })), `não cabe em ${largura}`); }
  await p.setViewportSize({ width: 393, height: 852 });
  await p.click('#btn-fechar'); assert.deepEqual(await p.lista(), todas.filter(c => !['sapporo', 'fukuoka'].includes(c))); assert.deepEqual(await p.etiquetas(), noJapao.filter(c => !['sapporo', 'fukuoka'].includes(c))); assert.match(await p.textContent('[data-ver-fora]'), /2 cidades excluídas/); await p.foto('c3-sem-sapporo'); await p.locator('[data-ver-fora]').scrollIntoViewIfNeeded(); await p.foto('c5-fim');
  await p.click('#btn-fechar'); assert.equal(await p.locator('#escolha[open]').count(), 0); assert.equal(await p.cid(), 'toquio');
  assert(!(await p.opcoes('#d-cidade')).includes('sapporo')); assert.equal(await p.inputValue('#d-cidade'), 'toquio'); assert(!(await p.opcoes('#outro-mapa')).includes('sapporo'));
  await p.reload(); await p.evaluate(() => irPara('mapa')); await p.locator('.pino').first().waitFor(); assert.deepEqual(await p.fora(), ['cidade|fukuoka', 'cidade|sapporo']);

  // o fim da lista traz de volta; escrever o nome também
  await p.abrir(); await p.click('[data-ver-fora]'); await p.tocar('fukuoka'); await p.click('#btn-fechar'); assert.match(await p.textContent('[data-ver-fora]'), /1 cidade excluída/);
  await p.fill('#q-cidade', 'sapporo'); assert.match(await p.textContent('#escolha-lista [data-cidade=sapporo]'), /Excluída. Trazer de volta/); assert.equal(await p.locator('#btn-excluir-cidades').isVisible(), false); await p.click('#escolha-lista [data-cidade=sapporo]'); assert.equal(await p.cid(), 'sapporo'); assert.deepEqual(await p.fora(), []);

  // a cidade aberta: o mapa vai para outra, com "Pronto" ou com o gesto de voltar
  await p.abrir(); await p.click('#btn-excluir-cidades'); await p.tocar('sapporo'); assert.equal(await p.cid(), 'sapporo'); await p.click('#btn-fechar'); assert.equal(await p.cid(), 'toquio'); assert(!(await p.lista()).includes('sapporo'));
  await p.click('#btn-excluir-cidades'); await p.tocar('toquio'); await p.keyboard.press('Escape'); await p.waitForFunction(() => atual.id === 'shibuya'); await p.abrir(); assert.equal(await p.textContent('#btn-fechar'), 'Fechar'); assert(!(await p.lista()).includes('toquio')); assert((await p.lista()).includes('shibuya'));
  // todas de fora: a aberta continua
  await p.click('#btn-excluir-cidades'); await p.evaluate(() => { for (const c of cidades()) if (!cidadeFora(c)) excluirCidade(c); }); await p.click('#btn-fechar'); assert.deepEqual(await p.lista(), ['shibuya']); await p.evaluate(() => { S.fora = {}; salvar(); }); await p.click('#btn-fechar');

  // cidade que ela adicionou; anotar um dia em uma excluída traz de volta
  await p.abrir(); await p.fill('#q-cidade', 'Matsumoto'); await p.click('#form-cidade button'); await p.click('[data-achada]'); assert.equal(await p.cid(), 'x8');
  await p.abrir(); await p.click('#btn-excluir-cidades'); await p.tocar('x8'); await p.tocar('sapporo'); await p.click('#btn-fechar'); assert(!(await p.lista()).includes('x8')); await p.click('#btn-fechar');
  await p.click('[data-ir=roteiro]'); await p.evaluate(() => { $('#form-dia').closest('details')?.setAttribute('open', ''); }); await p.fill('#d-data', '2027-01-03'); await p.selectOption('#d-cidade', 'outra'); await p.locator('#outra-cidade input').fill('Sapporo'); await p.click('#form-dia [type=submit]'); await p.waitForFunction(() => S.dias.length === 1);
  assert.deepEqual(await p.fora(), ['cidade|x8']); await p.click('[data-ir=mapa]'); await p.abrir(); await p.click('#btn-excluir-cidades'); assert.match(await p.linha('sapporo'), /No roteiro/); await p.tocar('sapporo'); await p.click('#btn-fechar'); await p.click('#btn-fechar'); assert.equal(await p.locator('#dias h3', { hasText: 'Sapporo' }).count(), 1);   // o dia anotado não some

  // cópia dos dados
  await p.evaluate(() => { irPara('roteiro'); $('#btn-copiar').click(); }); await p.waitForTimeout(200); const copia = await p.evaluate(() => navigator.clipboard.readText()), q = await celular('Cris'); await q.evaluate(t => { $('#colar').value = t; $('#btn-colar').click(); }, copia); assert.deepEqual(await q.fora(), ['cidade|sapporo', 'cidade|x8']);

  // família: vale para todos, diz quem excluiu, e qualquer um traz de volta; quem está na cidade continua nela
  await entrar(p, 'Ana'); const codigo = await p.evaluate(() => S.familia.codigo), c = await celular('Bia', { aqui: { cidade: 'nara' } }); await entrar(c, 'Bia', codigo); await c.click('[data-ir=mapa]');
  await c.abrir(); assert(!(await c.lista()).includes('sapporo')); await p.click('[data-ir=mapa]'); await p.abrir(); await p.click('#btn-excluir-cidades'); await p.getByText('Vale para toda a família').waitFor(); await p.tocar('nara'); await p.tocar('kobe'); await p.click('#btn-fechar'); await sinc(p, c);
  assert.equal(await c.cid(), 'nara'); const deBia = await c.lista(); assert(deBia.includes('nara') && !deBia.includes('kobe'), 'a escolha aberta não se atualizou'); assert(!(await p.lista()).includes('nara'));
  await c.click('#btn-excluir-cidades'); assert.match(await c.linha('kobe'), /Excluída por Ana/); await c.waitForTimeout(200); await c.foto('c4-familia'); await c.tocar('kobe'); await c.tocar('nara'); await c.click('#btn-fechar'); assert.equal(await c.cid(), 'nara'); await sinc(c, p); assert((await p.lista()).includes('kobe') && (await p.lista()).includes('nara'));
  assert.deepEqual(await p.fora(), await c.fora());

  assert.deepEqual(erros, []); await b.close(); srv.fechar?.(); console.log('Tudo certo'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
