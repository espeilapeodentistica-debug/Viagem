// Testa o uso sem internet: guardar o mapa de uma cidade, abrir sem sinal, retomar, limites e apagar.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';   // para simular também os pedidos do service worker
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const fotos = process.env.FOTOS;
(async () => {
  const srv = await require('./servidor.js')(), b = await chromium.launch(), bloco = require('./bloco.js')(), erros = [];
  const rede = { versao: 'v1', pedidos: [], juntos: 0, maximo: 0, falharApos: Infinity, lojas: [], fora: false };
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'Asia/Tokyo' }); await require('./completo.js')(c); c.setDefaultTimeout(15000);
  await c.route(/^https:/, async r => {
    const u = r.request().url().replace(/#.*/, '');
    if (rede.fora) return r.abort('internetdisconnected');
    if (/overpass/.test(u)) { rede.lojas.push(new URLSearchParams(r.request().postData()).get('data')); return r.fulfill({ json: { elements: [{ lat: 34.6805, lon: 135.8190, tags: { name: 'ダイソー 奈良店', 'name:en': 'Daiso Nara' } }] } }); }
    if (/planet$/.test(u)) return r.fulfill({ json: { tilejson: '3.0.0', attribution: '© OpenStreetMap', tiles: [`https://tiles.openfreemap.org/planet/${rede.versao}/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 } });
    if (!/openfreemap/.test(u)) return r.abort();
    rede.pedidos.push(u); if (rede.pedidos.length > rede.falharApos) return r.abort();
    rede.maximo = Math.max(rede.maximo, ++rede.juntos); await new Promise(ok => setTimeout(ok, 3)); rede.juntos--;
    return /fonts/.test(u) ? r.fulfill({ status: 404 }) : /\/14\//.test(u) ? r.fulfill({ body: bloco, contentType: 'application/x-protobuf' }) : r.fulfill({ body: Buffer.alloc(0), contentType: 'application/x-protobuf' });
  });
  await c.addInitScript(d => { try { localStorage.viagem ||= d; localStorage['viagem-vista'] ||= '"2d"'; } catch { /* página de erro do navegador */ } }, JSON.stringify({ aqui: { cidade: 'quioto' }, dias: [{ id: 'a', data: '2027-01-02', cidade: 'quioto', nota: '' }, { id: 'b', data: '2027-01-03', cidade: 'nara', nota: '' }], compras: [{ id: 'c', item: 'Caneta', loja: 'Daiso', nota: '', ok: false }] }));
  const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); const foto = n => fotos && p.screenshot({ path: path.join(fotos, `${n}.png`) });
  const linha = nome => p.locator('#mapas-caixa li', { has: p.locator('h3', { hasText: new RegExp(`^${nome}$`) }) }), roteiro = () => p.click('[data-ir=roteiro]');
  const pronto = () => p.evaluate(() => navigator.serviceWorker.ready).then(() => p.waitForFunction(() => navigator.serviceWorker.controller));
  // vai a um ponto do mapa e conta os prédios desenhados ali
  const predios = (lat, lon) => p.evaluate(async ([lat, lon]) => { irPara('mapa'); mapa.jumpTo({ center: [lon, lat], zoom: 15 }); await Promise.race([new Promise(ok => mapa.once('idle', ok)), new Promise(ok => setTimeout(ok, 5000))]); return mapa.queryRenderedFeatures({ layers: ['plantas'] }).length; }, [lat, lon]);
  const NARA = [34.6690, 135.8420], QUIOTO = [34.9400, 135.7300];   // pontos nunca abertos no mapa

  await p.goto(srv.url); await pronto(); await roteiro();
  assert.deepEqual(await p.locator('#mapas-caixa h3').allTextContents(), ['Quioto', 'Nara']); await linha('Nara').getByText('Ainda não guardado').waitFor();
  await p.locator('#mapas-caixa').scrollIntoViewIfNeeded(); await foto('mapas-antes');

  // guarda Nara: no máximo 4 pedidos por vez, sem repetir, e procura as lojas da lista nessa cidade
  const vistos = () => p.evaluate(() => caches.open('mapa-v1').then(m => m.keys()).then(ks => ks.filter(k => /\/14\//.test(k.url)).length)), jaVistos = await vistos();
  rede.pedidos = []; rede.maximo = 0; rede.lojas = []; await linha('Nara').locator('[data-fazer=guardar]').click(); await p.waitForTimeout(150); await linha('Nara').scrollIntoViewIfNeeded(); await foto('mapas-guardando');
  await linha('Nara').getByText(/^Guardado, \d+\sMB$/).waitFor({ timeout: 60000 }); await linha('Nara').scrollIntoViewIfNeeded(); await foto('mapas-guardado');
  const baixados = rede.pedidos.filter(u => !/fonts/.test(u)); assert(rede.maximo <= 4, `${rede.maximo} pedidos juntos`); assert.equal(new Set(baixados).size, baixados.length); assert(baixados.length > 50 && baixados.length < 3000);
  assert(rede.lojas.some(q => /34\.68\d*,135\.8/.test(q)), 'lojas de Nara'); assert.equal(await vistos(), jaVistos, 'guardar não enche a parte do mapa já visto');

  // sem internet: o app abre, o mapa de Nara aparece até onde ela nunca olhou, e o de Quioto avisa que falta
  rede.fora = true; await c.setOffline(true); await p.reload({ waitUntil: 'commit' }); await p.locator('.cid').waitFor(); await p.click('[data-trocar]'); await p.click('[data-cidade=nara]'); await p.click('[data-ir=mapa]');
  await p.getByText('Sem internet. O mapa de Nara').waitFor({ state: 'attached' }); assert.equal(await p.locator('#sem-rede').isVisible(), false, 'com o mapa guardado, o aviso não cobre o mapa'); await p.click('#btn-tamanho');   // fica na lista
  await p.getByText('Sem internet. O mapa de Nara está guardado neste celular.').waitFor(); assert(await predios(...NARA) > 20, 'mapa de Nara sem internet'); await foto('sem-internet-guardado');
  await p.click('[data-ir=compras]'); await p.click('[data-setor=diferentes]').catch(() => { }); assert.equal(await p.evaluate(() => lojaPerto('Daiso').estado), 'tem');
  await p.click('[data-trocar]'); await p.click('[data-cidade=quioto]'); await p.getByText('o mapa de Quioto não foi guardado').waitFor(); assert.equal(await predios(...QUIOTO), 0); await foto('sem-internet-falta');
  await roteiro(); await linha('Quioto').locator('[data-fazer=guardar]').click(); await linha('Quioto').getByText('Conecte o celular à internet').waitFor();
  rede.fora = false; await c.setOffline(false); await p.click('[data-ir=mapa]'); await p.locator('#sem-rede').waitFor({ state: 'hidden' });

  // o OpenFreeMap publica um mapa novo, com outro endereço: o guardado continua valendo e não é baixado de novo
  rede.versao = 'v2'; await p.reload(); await p.waitForTimeout(500); rede.pedidos = []; assert(await predios(...NARA) > 20); assert.equal(rede.pedidos.filter(u => /\/14\//.test(u)).length, 0);

  // a internet cai no meio: avisa, e depois baixa só o que faltava
  await roteiro(); rede.pedidos = []; rede.falharApos = 60; await linha('Quioto').locator('[data-fazer=guardar]').click(); await linha('Quioto').getByText('A internet falhou no meio').waitFor(); await linha('Quioto').scrollIntoViewIfNeeded(); await foto('mapas-falhou');
  const antes = new Set(rede.pedidos.slice(0, 60)); rede.pedidos = []; rede.falharApos = Infinity; await linha('Quioto').locator('[data-fazer=guardar]').click(); await linha('Quioto').getByText(/^Guardado, \d+\sMB$/).waitFor({ timeout: 60000 });
  assert(rede.pedidos.filter(u => antes.has(u)).length <= 4, 'só os pedidos interrompidos se repetem');

  // limite por vez: para, avisa e só continua se ela pedir; Parar interrompe
  await p.evaluate(() => { LIMITE_MAPA.blocos = 40; }); rede.pedidos = []; await p.selectOption('#outro-mapa', 'kobe'); await linha('Kobe').getByText(/^Só uma parte, /).waitFor({ timeout: 30000 }); assert(rede.pedidos.length <= 40); await linha('Kobe').scrollIntoViewIfNeeded(); await foto('mapas-parcial');
  await p.evaluate(() => { LIMITE_MAPA.blocos = 2900; }); await linha('Kobe').locator('[data-fazer=guardar]').click(); await linha('Kobe').getByText(/^Guardado, /).waitFor({ timeout: 60000 });
  await p.selectOption('#outro-mapa', 'fukuoka'); await p.selectOption('#outro-mapa', 'himeji'); await linha('Himeji').getByText('Na fila').waitFor(); await linha('Himeji').locator('[data-fazer=parar]').click(); await linha('Fukuoka').locator('[data-fazer=parar]').click(); await linha('Fukuoka').locator('progress').waitFor({ state: 'detached' }); assert.equal(await linha('Himeji').count(), 0);

  // um bairro divide blocos com a cidade: apagar um não estraga o outro
  await p.selectOption('#outro-mapa', 'arashiyama'); await linha('Arashiyama').getByText(/^Guardado, /).waitFor({ timeout: 60000 }); await linha('Quioto').locator('[data-fazer=apagar]').click(); await linha('Quioto').getByText('Ainda não guardado').waitFor(); await p.waitForTimeout(500);
  assert.equal(await p.evaluate(async () => { const m = await cofreMapa(); for (const k of blocosDe(cidade('arashiyama'))) if (!await m.match(new URL(`mapa-guardado/${k}`, location.href))) return k; return 'todos'; }), 'todos');
  assert.equal(await p.evaluate(async () => !!await (await cofreMapa()).match(new URL(`mapa-guardado/14/${paraBloco(14, { lat: 34.94, lon: 135.73 }).map(Math.floor).join('/')}`, location.href))), false);

  // o sistema apagou os mapas para liberar espaço: o app percebe e não promete o que não tem
  await p.evaluate(() => caches.delete('mapas-guardados-v1')); await p.reload(); await roteiro(); await linha('Nara').getByText('Ainda não guardado').waitFor(); assert.deepEqual(await p.evaluate(() => ler('viagem-mapas', {})), {});
  // nenhuma cidade passa do limite de blocos por download
  const n = await p.evaluate(() => CIDADES.map(c => [c.nome, blocosDe(c).length])); console.log(n.map(x => x.join(' ')).join(', ')); assert(n.every(([, x]) => x < 2900));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(erros, []);
  await b.close(); srv.fechar(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
