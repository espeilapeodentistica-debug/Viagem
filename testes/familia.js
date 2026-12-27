// Testa a viagem em família com dois celulares ao mesmo tempo. APP=http://localhost:8787/ usa outro servidor (wrangler dev).
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS;
(async () => {
  const srv = process.env.APP ? { url: process.env.APP, fechar() { } } : await require('./servidor.js')(), b = await chromium.launch(), erros = [], corpos = [];
  const celular = async (dados, hash = '') => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    c.setDefaultTimeout(6000); await c.route(/^https:/, r => /nominatim/.test(r.request().url()) ? r.fulfill({ json: /Matsumoto/.test(r.request().url()) ? [{ osm_id: 7, name: 'Matsumoto', lat: '36.238', lon: '137.972', display_name: 'Matsumoto, Nagano' }] : [{ osm_id: 9, name: 'Kappabashi|1', lat: '35.7142', lon: '139.7887', display_name: 'Kappabashi, Taito' }] }) : r.abort());
    await c.addInitScript(() => { try { localStorage['viagem-modo'] ||= '"completo"'; } catch { /* idem */ } });   // aqui, o app completo; o modo simples fica em testes/facil.js
    if (dados) await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { /* página de erro do navegador, sem internet */ } }, JSON.stringify(dados));
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.on('request', r => { if (/api\/viagem/.test(r.url())) corpos.push(r.postData()); });
    p.tela = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) }); await p.goto(srv.url + hash); await p.evaluate(() => irPara('mapa')); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) { await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); } };
  const dias = p => p.evaluate(() => S.dias.map(d => `${d.data} ${d.cidade} ${d.nota}`).sort());
  const estado = p => p.evaluate(() => ({ dias: S.dias.map(d => JSON.stringify(d)).sort(), cidades: S.cidades.map(c => c.id).sort(), extras: Object.entries(S.extras).flatMap(([k, v]) => v.map(l => `${k} ${l.nome} ${l.por}`)).sort(), vistos: Object.keys(S.vistos).sort(), pessoas: Object.values(S.familia.pessoas).sort() }));
  const anotar = async (p, data, cid, nota = '') => { await p.click('[data-ir=roteiro]'); await p.fill('#d-data', data); await p.selectOption('#d-cidade', cid === 'Matsumoto' ? 'outra' : cid); if (cid === 'Matsumoto') await p.fill('#d-outra', cid); await p.fill('#d-nota', nota); const n = await p.evaluate(() => S.dias.length); await p.click('#form-dia [type=submit]'); await p.waitForFunction(n => S.dias.length > n, n); };

  // quem já usa o app cria a viagem e não perde nada
  const antes = { aqui: { cidade: 'toquio' }, dias: [{ id: 'd1', data: '2027-01-02', cidade: 'toquio', nota: 'Museu' }], compras: [{ id: 'c1', item: 'Segredo de Ana', loja: 'Daiso', nota: '', ok: false }], cidades: [], extras: { toquio: [{ nome: 'Café <b>', tipo: 'ver', lat: 35.7, lon: 139.7, dica: 'Adicionado por você.' }] }, vistos: { 'toquio|Senso-ji': 1 } };
  const a = await celular(antes); await a.click('[data-ir=roteiro]'); await a.tela('familia-inicio');
  await a.click('[data-familia=criar]'); await a.fill('#f-nome', 'Ana'); await a.tela('familia-criar'); await a.click('#form-familia button'); await a.locator('.codigo b').waitFor(); await sinc(a);
  const codigo = await a.textContent('.codigo b'); assert.match(codigo, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  assert.deepEqual(await a.evaluate(() => [S.dias, S.compras, S.vistos, S.extras.toquio[0].por]), [antes.dias, antes.compras, antes.vistos, 'Ana']);
  await a.getByText('Atualizado às').waitFor(); await a.tela('familia-criada');
  await a.click('[data-familia=convidar]'); await a.getByText('Convite copiado').waitFor(); const convite = await a.evaluate(() => navigator.clipboard.readText()); assert(convite.includes(`#entrar=${codigo.replace('-', '')}`) && convite.includes(codigo));

  // celular novo: código errado, depois certo; abre no dia do roteiro da família
  const c = await celular(null); await c.tela('familia-primeira-vez'); await c.click('#btn-tenho-codigo'); await c.fill('#f-nome', 'Bia'); await c.fill('#f-codigo', 'abc'); await c.click('#form-familia button'); await c.getByText('Confira o código').waitFor();
  await c.fill('#f-codigo', '22222-22222'); await c.click('#form-familia button'); await c.getByText('Não achei uma viagem').waitFor(); assert.equal(await c.evaluate(() => S.familia), null);
  await c.fill('#f-codigo', codigo.toLowerCase().replace('-', ' ')); await c.tela('familia-entrar'); await c.click('#form-familia button'); await c.locator('#escolha').waitFor({ state: 'hidden' });
  assert.equal(await c.textContent('.cid'), 'Tóquio'); await sinc(c, a); assert.deepEqual(await estado(c), await estado(a));
  await c.click('#btn-tamanho'); await c.getByText('Adicionado por Ana.').waitFor(); assert.equal(await c.locator('#lugares h3 b').count(), 0); await a.click('[data-ir=mapa]'); await a.click('#btn-tamanho'); await a.getByText('Adicionado por você.').waitFor(); await c.tela('familia-mapa');
  // a lista de compras de cada um fica no próprio celular
  assert.deepEqual(await c.evaluate(() => S.compras), []); assert(!corpos.join().includes('Segredo') && !corpos.join().includes('compras')); assert(corpos.length > 4);
  await c.click('[data-ir=compras]'); await c.getByText('Só você vê esta lista.').waitFor(); await c.tela('familia-compras');

  // cada um muda uma coisa, sem internet, e tudo se junta depois
  await a.context().setOffline(true); await c.context().setOffline(true);
  await anotar(a, '2027-01-03', 'Matsumoto').catch(() => { }); await a.context().setOffline(false); await sinc(a);
  await a.context().setOffline(true); await anotar(a, '2027-01-04', 'nara', 'da Ana'); await anotar(c, '2027-01-05', 'osaka', 'da Bia'); await c.click('#dias li:has-text("Museu") [data-apagar]');
  await sinc(a, c); await a.click('[data-ir=roteiro]'); await a.getByText('Suas mudanças estão guardadas').waitFor(); await a.tela('familia-sem-internet');
  await a.reload().catch(() => { }); await a.context().setOffline(false); await a.goto(srv.url); await c.context().setOffline(false); await sinc(a, c, a);
  assert.deepEqual(await dias(a), await dias(c)); assert.deepEqual((await dias(a)).filter(d => /Ana|Bia|Museu/.test(d)), ['2027-01-04 nara da Ana', '2027-01-05 osaka da Bia']); assert.deepEqual(await estado(a), await estado(c));

  // cidade fora da lista, lugar com barra no nome, visita, remoção
  await anotar(c, '2027-01-06', 'Matsumoto'); await sinc(c, a); assert.deepEqual(await estado(a), await estado(c)); await a.click('[data-ir=roteiro]'); assert.equal(await a.locator('#dias h3', { hasText: 'Matsumoto' }).count(), await c.locator('#dias h3', { hasText: 'Matsumoto' }).count());
  for (const p of [a, c]) await p.evaluate(() => { irPara('mapa'); trocar(cidade('toquio')); abrirQuadro('lista'); });
  await c.fill('#novo-lugar', 'Kappabashi'); await c.click('#form-lugar button'); await c.click('[data-i="0"]'); await sinc(c, a); const k = a.locator('#lugares>li', { hasText: 'Kappabashi|1' }); assert.match(await k.textContent(), /Adicionado por Bia/);
  await k.locator('[data-visto]').click(); await sinc(a, c); assert.match(await c.locator('#lugares>li', { hasText: 'Kappabashi|1' }).getAttribute('class'), /visto/); assert.match(await c.locator('#lugares>li', { hasText: 'Tokyo Tower' }).textContent(), /Já visitamos/);
  await k.locator('[data-excluir]').click(); await sinc(a, c); assert.equal(await c.locator('#lugares>li', { hasText: 'Kappabashi|1' }).count(), 0);

  // o mesmo dia anotado antes de entrar não vira dois; o que o terceiro celular já tinha entra na viagem; mesmo nome é a mesma pessoa
  const d = await celular({ aqui: { cidade: 'nara' }, dias: [{ id: 'z1', data: '2027-01-04', cidade: 'nara', nota: 'da Ana' }, { id: 'z2', data: '2027-01-08', cidade: 'quioto', nota: 'do Caio' }], compras: [], cidades: [], extras: {}, vistos: { 'nara|Todai-ji': 1 } }, `#entrar=${codigo.replace('-', '')}`);
  assert.equal(await d.evaluate(() => location.hash), ''); assert.equal(await d.inputValue('#f-codigo'), codigo); await d.fill('#f-nome', 'Caio'); await d.click('#form-familia button'); await d.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(d, a, c);
  assert.deepEqual(await estado(d), await estado(a)); assert.deepEqual(await estado(c), await estado(a)); assert.equal((await dias(a)).filter(x => /da Ana/.test(x)).length, 1); assert.equal((await dias(a)).filter(x => /do Caio/.test(x)).length, 1);
  const e = await celular({ aqui: { cidade: 'nara' } }, `#entrar=${codigo}`); await e.fill('#f-nome', 'ana'); await e.click('#form-familia button'); await e.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(e, a); assert.deepEqual((await estado(a)).pessoas, ['Ana', 'Bia', 'Caio']); assert.equal(await e.evaluate(() => S.familia.eu), await a.evaluate(() => S.familia.eu));

  // mudanças feitas enquanto o servidor responde
  await a.route(/api\/viagem/, async r => { const x = await r.fetch(); await new Promise(s => setTimeout(s, 500)); await r.fulfill({ response: x }); });
  await anotar(a, '2027-01-09', 'fuji', 'antes'); const indo = a.evaluate(() => { clearTimeout(relogio); return sincronizar(); }); await a.waitForTimeout(150); await a.click('#dias li:has-text("antes") [data-apagar]'); await anotar(a, '2027-01-10', 'fuji', 'durante'); await indo; await a.unroute(/api\/viagem/); await sinc(a, c);
  assert.deepEqual((await dias(c)).filter(x => /fuji/.test(x)), ['2027-01-10 fuji durante']); assert.deepEqual(await estado(a), await estado(c));

  // para as outras partes do app
  assert.deepEqual(await a.evaluate(() => { let n = 0; document.addEventListener('familia-mudou', () => n++); return [familia.ativa(), familia.guardar('reserva', 'r1', { titulo: 'Hotel' }), familia.guardar('dia', 'x', {}), familia.guardar('reserva', 'r2', { t: 'x'.repeat(20001) }), n]; }), [true, true, false, false, 1]);
  await sinc(a, c); const [l] = await c.evaluate(() => familia.lista('reserva')); assert.deepEqual([l.id, l.titulo, l.por, l.em > 1e12], ['r1', 'Hotel', 'Ana', true]); await c.evaluate(() => familia.guardar('reserva', 'r1', null)); await sinc(c, a); assert.deepEqual(await a.evaluate(() => familia.lista('reserva')), []);

  // uma reserva guardada para a família aparece nos outros celulares; sem marcar, fica só no próprio
  await a.click('[data-ir=roteiro]'); await a.click('[data-parte=reservas]'); for (const [t, f] of [['Hotel Exemplo', 1], ['Consulta particular', 0]]) { await a.click('#btn-nova-reserva'); await a.fill('#r-titulo', t); await a.fill('#r-codigo', 'COD-SECRETO'); if (f) await a.check('#r-familia'); await a.click('#form-reserva [type=submit]'); await a.waitForFunction(() => !document.querySelector('#reserva').open); }
  await sinc(a, c); await c.click('[data-ir=roteiro]'); await c.click('[data-parte=reservas]'); await c.locator('#lista-reservas li', { hasText: 'Hotel Exemplo' }).filter({ hasText: 'de Ana' }).waitFor(); assert.equal(await c.locator('#lista-reservas li', { hasText: 'Consulta' }).count(), 0); assert(!/COD-SECRETO|Consulta/.test(corpos.join())); for (const p of [a, c]) await p.click('[data-parte=dias]');

  // registros estragados não derrubam ninguém
  const lixo = [['dia:q', '{"data":"x"}'], ['dia:q2', 'nada'], ['cidade:constructor', '{"nome":"X","lat":1,"lon":1}'], ['cidade:toquio', '{"nome":"X","lat":1,"lon":1}'], ['extra:toquio|Y', '{"lat":999,"lon":1}'], ['extra:__proto__|Y', '{"lat":1,"lon":1}'], ['cidade:x7', null], ['visto:toString', '1']];
  assert.equal(await a.evaluate(async ([codigo, mudancas]) => (await pedir({ codigo, desde: 0, mudancas })).versao > 0, [codigo.replace('-', ''), lixo]), true); const certo = await estado(a); await sinc(a, c); assert.deepEqual(await estado(a), certo); assert.deepEqual(await estado(c), certo); await c.reload(); await sinc(c); assert.deepEqual(await estado(c), certo);

  // colar uma cópia só soma; a cópia não leva o código
  await a.click('[data-ir=roteiro]'); await a.click('#aba-roteiro details summary'); const n = (await dias(a)).length;
  await a.fill('#colar', JSON.stringify({ aqui: { cidade: 'nara' }, dias: [{ data: '2027-01-04', cidade: 'nara', nota: 'da Ana' }, { data: '2027-01-11', cidade: 'nara', nota: 'colado' }], compras: [{ item: 'Segredo de Ana', loja: 'daiso' }] })); await a.click('#btn-colar'); await a.getByText('somado à viagem').waitFor(); assert.equal((await dias(a)).length, n + 1); assert.equal(await a.evaluate(() => S.compras.length), 1);
  await a.click('#btn-copiar'); await a.getByText('Copiado.').waitFor(); assert(!(await a.evaluate(() => navigator.clipboard.readText())).includes(codigo.replace('-', '')));

  // sair: o roteiro fica no celular, e os outros continuam
  await sinc(a, c); await c.click('[data-ir=roteiro]'); await c.click('[data-familia=sair]'); await c.tela('familia-sair'); await c.click('#btn-sair'); await c.locator('[data-familia=criar]').waitFor(); assert.equal((await dias(c)).length, n + 1); await c.waitForTimeout(300); await sinc(a); assert.deepEqual((await estado(a)).pessoas, ['Ana', 'Caio']); assert.equal((await dias(a)).length, n + 1);
  // voltar: nada duplica
  await c.click('[data-familia=entrar]'); await c.fill('#f-nome', 'Bia'); await c.fill('#f-codigo', codigo); await c.click('#form-familia button'); await c.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(c, a); assert.deepEqual(await estado(c), await estado(a)); assert.equal((await dias(a)).length, n + 1);
  // chega sozinho, sem tocar em nada
  await anotar(a, '2027-01-12', 'osaka', 'sozinho'); await c.waitForFunction(() => S.dias.some(d => d.nota === 'sozinho'), null, { timeout: 40000 });
  await a.locator('#familia-caixa').scrollIntoViewIfNeeded(); await a.tela('familia-roteiro'); assert.equal(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert(!corpos.join().includes('Segredo')); assert.deepEqual(erros, []);
  await b.close(); srv.fechar(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
