// Testa o ponto de encontro e os corações com dois celulares e o servidor de verdade. Nomes e lugares são inventados.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS, bloco = require('./bloco.js')();
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), erros = [];
  const celular = async (nome, mais = {}, viagem = null) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', geolocation: { latitude: 35.7100, longitude: 139.7950 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], ...mais }); await require('./completo.js')(c);
    c.setDefaultTimeout(6000);
    await c.route(/^https:/, r => { const u = r.request().url(); return /planet$/.test(u) ? r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/teste/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : /teste\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.abort(); });
    await c.addInitScript(d => { try { localStorage.viagem ||= d; } catch { } }, JSON.stringify(viagem || { aqui: { cidade: 'toquio' } }));
    const p = await c.newPage(); p.on('pageerror', e => erros.push(`${nome}: ${e.message}`));
    p.foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
    p.lugar = t => p.locator('#lugares>li', { has: p.locator('h3', { hasText: t }) });
    p.ordem = () => p.locator('#lugares h3').allTextContents();
    await p.goto(srv.url); await p.evaluate(() => irPara('mapa')); return p;
  };
  const sinc = async (...ps) => { for (const p of ps) await p.evaluate(async () => { clearTimeout(relogio); await sincronizar(); await conversa; }); };
  const entrar = async (p, nome, codigo) => { await p.evaluate(c => abrirEntrada(!c, c || ''), codigo); await p.fill('#f-nome', nome); await p.click('#form-familia button'); await p.locator('#entrar').waitFor({ state: 'hidden' }); await sinc(p); };

  // sem viagem em família, nada disso aparece
  const a = await celular('Ana'); assert.equal(await a.locator('.amar, .querem, [data-encontros]').count(), 0); assert.equal(await a.locator('#btn-encontro').isVisible(), false);
  const semFamilia = await a.ordem();
  await entrar(a, 'Ana'); const codigo = await a.evaluate(() => S.familia.codigo);
  const c = await celular('Bia'); await entrar(c, 'Bia', codigo); await sinc(a);
  assert.deepEqual(await a.ordem(), semFamilia); assert.equal(await a.locator('#btn-encontro').isVisible(), true);

  // corações: o toque não move a lista na hora; no próximo desenho o favorito sobe, nos dois celulares
  const longe = semFamilia.at(-1), outro = semFamilia.at(-2);
  for (const p of [a, c]) await p.click('#btn-tamanho');
  await a.lugar(longe).locator('[data-amar]').click(); assert.deepEqual(await a.ordem(), semFamilia); assert.equal(await a.lugar(longe).locator('.querem').textContent(), 'Você quer ir'); await a.foto('coracao');
  await sinc(a, c); assert.equal((await c.ordem())[0], longe); assert.equal(await c.lugar(longe).locator('.querem').textContent(), 'Ana quer ir'); assert.equal(await c.lugar(longe).locator('[data-amar]').getAttribute('aria-pressed'), 'false');
  await c.lugar(outro).locator('[data-amar]').click(); await c.lugar(longe).locator('[data-amar]').click(); await sinc(c, a); assert.deepEqual((await a.ordem()).slice(0, 2), [longe, outro]);
  assert.equal(await a.lugar(longe).locator('.querem').textContent(), 'Você e Bia querem ir'); assert.equal(await a.lugar(longe).locator('.amar b').textContent(), '2'); await a.foto('favoritos');
  await a.lugar(longe).locator('[data-visto]').click(); assert.equal((await a.ordem())[0], outro); await a.lugar(longe).locator('[data-visto]').click();   // já visitado não fica no alto
  await a.lugar(longe).locator('[data-amar]').click(); await c.lugar(longe).locator('[data-amar]').click(); await c.lugar(outro).locator('[data-amar]').click(); await sinc(a, c, a); assert.deepEqual(await a.ordem(), semFamilia); assert.equal(await a.evaluate(() => familia.lista('voto').length), 0);

  // ponto de encontro em um lugar da lista
  await a.lugar(outro).locator('[data-lugar]').click(); await a.foto('lugar-escolhido'); await a.click('[data-encontro-aqui]'); await a.waitForTimeout(300); await a.foto('encontro-form');
  assert.equal(await a.locator('#n-lugar option:checked').textContent(), outro); assert.equal(await a.locator('#n-nome-caixa').isVisible(), false);
  const jst = m => new Date(Date.now() + 9 * 36e5 + m * 6e4).toISOString(), hora = async (p, m) => { await p.fill('#n-data', jst(m).slice(0, 10)); await p.fill('#n-hora', jst(m).slice(11, 16)); };
  await hora(a, -90); await a.click('#form-encontro [type=submit]'); await a.getByText('Esse horário já passou').waitFor();
  await hora(a, 45); await a.fill('#n-nota', 'Perto da <b>loja</b>'); await a.click('#form-encontro [type=submit]'); await a.getByText('mande também no grupo').waitFor(); await a.waitForTimeout(300); await a.foto('encontro-marcado');
  await a.click('[data-fazer=avisar]'); await a.getByText('Mensagem copiada').waitFor(); const msg = await a.evaluate(() => navigator.clipboard.readText()); assert(msg.includes(outro) && msg.includes(`às ${jst(45).slice(11, 16)}`) && /query=35\.\d+%2C139\.\d+/.test(msg) && !msg.includes(codigo), msg);
  await a.click('#btn-encontros-fechar'); await sinc(a, c);
  const faixa = p => p.locator('#placa [data-encontros]'); assert.match(await faixa(c).textContent(), new RegExp(`${jst(45).slice(11, 16)}.*em 4[3-6] min`)); assert.equal(await c.locator('.pino.encontro').count(), 1); await c.foto('encontro-outro-celular');
  await c.click('[data-ir=compras]'); await faixa(c).click(); await c.getByText('Marcado por Ana').waitFor(); assert.equal(await c.locator('#lista-encontros b b').count(), 0);
  await c.click('[data-fazer=ver]'); await c.waitForFunction(() => !document.querySelector('#aba-mapa').hidden && !mapa.isMoving()); const p0 = await c.evaluate(() => { const p = encontros()[0], q = mapa.getCenter(); return metros(p, { lat: q.lat, lon: q.lng }); }); assert(p0 < 30, `mapa longe do encontro: ${p0} m`); await c.foto('encontro-no-mapa');

  // marcar no mapa, por outra pessoa, sem internet; chega quando a conexão volta
  await c.context().setOffline(true); await c.click('#btn-encontro'); await c.selectOption('#n-lugar', 'mapa'); await c.waitForTimeout(700);
  const mira = await c.evaluate(() => { const m = document.querySelector('#mira').getBoundingClientRect(), q = mapa.getCenter(), topo = document.querySelector('#placa').getBoundingClientRect().bottom, base = document.querySelector('#mira-caixa').getBoundingClientRect().top; return { x: m.x, y: m.y, topo, base, q }; });
  assert.equal(await c.locator('.pino.encontro').first().isVisible(), false); assert(mira.x > 150 && mira.x < 240 && mira.y > mira.topo + 40 && mira.y < mira.base - 10, JSON.stringify(mira)); await c.foto('mira');
  await c.mouse.move(195, 400); await c.mouse.down(); await c.mouse.move(120, 330, { steps: 6 }); await c.mouse.up(); await c.waitForFunction(() => !mapa.isMoving());
  const ali = await c.evaluate(() => { const m = document.querySelector('#mira').getBoundingClientRect(), q = mapa.unproject([m.x, m.y]); return [q.lat, q.lng]; });
  await c.click('#btn-mira'); assert.equal(await c.locator('#n-nome-caixa').isVisible(), true); await c.fill('#n-nome', 'Saída norte'); await hora(c, 20); await c.foto('encontro-form-mapa'); await c.click('#form-encontro [type=submit]'); await c.getByText('Guardado neste celular').waitFor();
  const novo = await c.evaluate(() => encontros().find(p => p.nome === 'Saída norte')); assert(Math.abs(novo.lat - ali[0]) < 2e-5 && Math.abs(novo.lon - ali[1]) < 2e-5, JSON.stringify([novo, ali])); assert.equal(await c.evaluate(() => document.querySelector('#aba-mapa').className), '');
  await c.click('#btn-encontros-fechar'); await c.context().setOffline(false); await sinc(c, a); assert.match(await faixa(a).textContent(), /Saída norte/); assert.equal(await a.locator('.pino.encontro').count(), 2);

  // mudar o encontro do outro, e cancelar com dois toques
  await faixa(a).click(); await a.foto('encontros-dois'); await a.locator('#lista-encontros li', { hasText: 'Saída norte' }).locator('[data-fazer=mudar]').click(); assert.equal(await a.inputValue('#n-nome'), 'Saída norte'); await hora(a, 25); await a.click('#form-encontro [type=submit]'); await sinc(a, c);
  assert.deepEqual(await c.evaluate(() => encontros().map(p => [p.nome, p.por])), [['Saída norte', 'Ana'], [outro, 'Ana']]);
  const tirar = a.locator('#lista-encontros li', { hasText: 'Saída norte' }).locator('[data-fazer=tirar]'); await tirar.click(); assert.equal(await a.evaluate(() => encontros().length), 2); await tirar.click(); await a.getByText('Encontro cancelado').waitFor(); await sinc(a, c); assert.equal(await c.evaluate(() => encontros().length), 1); assert.equal(await c.locator('.pino.encontro').count(), 1);
  await a.click('#btn-encontros-fechar');

  // ir para outra aba desiste de marcar no mapa
  await a.click('#btn-encontro'); await a.selectOption('#n-lugar', 'mapa'); await a.locator('#mira-caixa').waitFor(); await a.click('[data-ir=compras]'); await a.click('[data-ir=mapa]'); assert.equal(await a.locator('#mira-caixa').isVisible(), false); assert.equal(await a.evaluate(() => document.querySelector('#aba-mapa').className), '');

  // onde estou agora
  await a.click('#btn-encontro'); await a.click('#form-encontro [type=submit]'); await a.getByText('Escolha o lugar do encontro').waitFor(); await a.selectOption('#n-lugar', 'eu'); await a.waitForFunction(() => alvo && !document.querySelector('#n-nome-caixa').hidden); assert.deepEqual(await a.evaluate(() => [alvo.lat, alvo.lon]), [35.71, 139.795]); await a.click('#btn-encontro-fechar');
  // parada, o celular pode não mandar posição nova: vale a que o mapa já acompanha; sem ela, o app explica
  await a.evaluate(() => { localizar(); window.antes = Geolocation.prototype.getCurrentPosition; Geolocation.prototype.getCurrentPosition = (ok, erro) => setTimeout(erro, 10, { code: 3 }); }); await a.waitForFunction(() => vigia != null && eu);
  await a.click('#btn-encontro'); await a.selectOption('#n-lugar', 'eu'); await a.waitForFunction(() => alvo && !document.querySelector('#n-nome-caixa').hidden); assert.deepEqual(await a.evaluate(() => [alvo.lat, alvo.lon]), [35.71, 139.795]); await a.click('#btn-encontro-fechar');
  await a.evaluate(() => { window.era = vigia; vigia = null; }); await a.click('#btn-encontro'); await a.selectOption('#n-lugar', 'eu'); await a.getByText('Não consegui achar sua localização. Escolha um lugar').waitFor(); assert.equal(await a.inputValue('#n-lugar'), ''); await a.click('#btn-encontro-fechar');
  await a.evaluate(() => { vigia = window.era; Geolocation.prototype.getCurrentPosition = window.antes; });

  // registros estragados e horário antigo não aparecem; pessoa que saiu não conta
  await a.evaluate(() => { for (const [i, v] of [{ nome: 'x' }, { nome: 'x', lat: 999, lon: 1, data: '2030-01-01', hora: '10:00' }, { nome: 'x', lat: 35, lon: 139, data: 'ontem', hora: '10:00' }, { nome: '', lat: 35, lon: 139, data: '2030-01-01', hora: '10:00' }, { nome: 'antigo', lat: 35, lon: 139, data: '2020-01-01', hora: '10:00' }].entries()) familia.guardar('ponto', `lixo${i}`, v); familia.guardar('voto', `${lugaresFixos()[0].chave}|ninguem`, {}); desenhar(); });
  assert.equal(await a.evaluate(() => encontros().length), 1); assert.equal(await a.locator('.querem:visible').count(), 0);

  // quem planeja do Brasil: o horário é o do Japão
  const d = await celular('Caio', { timezoneId: 'America/Sao_Paulo', viewport: { width: 360, height: 640 } }); await entrar(d, 'Caio', codigo); assert.match(await faixa(d).textContent(), /\d\d:\d\d.*em 4\d min/);
  await faixa(d).click(); await d.getByText('horário do Japão').first().waitFor(); await d.click('#btn-encontros-fechar'); await d.click('#btn-encontro'); assert.equal(await d.locator('#n-fuso').isVisible(), true); assert([jst(30), jst(60)].map(x => x.slice(0, 10)).includes(await d.inputValue('#n-data'))); await d.waitForTimeout(300); await d.foto('encontro-360'); await d.click('#btn-encontro-fechar'); await d.foto('mapa-360');
  assert.equal(await d.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // sair da viagem limpa a tela
  await d.evaluate(() => document.querySelector('#btn-sair').click()); assert.equal(await d.locator('.amar, [data-encontros], .pino.encontro').count(), 0); assert.equal(await d.locator('#btn-encontro').isVisible(), false);
  assert.deepEqual(erros, []); await b.close(); srv.fechar(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
