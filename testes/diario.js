// Testa o diário (fotos, notas, caminho no mapa e cópia) em tamanho de celular. Dados inventados.
// Foto de mentira com a data, a hora e o ponto que a câmera grava (EXIF).
function comExif(jpeg, quando, lat, lon) {
  const t = Buffer.alloc(400); let fim = 0; const u16 = (o, v) => t.writeUInt16BE(v, o), u32 = (o, v) => t.writeUInt32BE(v, o);
  t.write('MM', 0); u16(2, 42); u32(4, 8);
  const campo = (o, id, tipo, n, v) => { u16(o, id); u16(o + 2, tipo); u32(o + 4, n); if (typeof v === 'string') t.write(v, o + 8); else u32(o + 8, v); };
  u16(8, 2); campo(10, 0x8769, 4, 1, 60); campo(22, 0x8825, 4, 1, 120);
  u16(60, 1); campo(62, 0x9003, 2, 20, 90); t.write(quando, 90);
  u16(120, 4); campo(122, 1, 2, 2, lat < 0 ? 'S' : 'N'); campo(134, 2, 5, 3, 200); campo(146, 3, 2, 2, lon < 0 ? 'W' : 'E'); campo(158, 4, 5, 3, 230);
  for (const [o, g] of [[200, Math.abs(lat)], [230, Math.abs(lon)]]) { const m = (g % 1) * 60; [[Math.floor(g), 1], [Math.floor(m), 1], [Math.round((m % 1) * 6000), 100]].forEach(([a, b], i) => { u32(o + i * 8, a); u32(o + i * 8 + 4, b); }); }
  fim = 260; const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 0]), Buffer.from('Exif\0\0'), t.subarray(0, fim)]); app1.writeUInt16BE(app1.length - 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
}
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..'), fotos = process.env.FOTOS;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
let fora = false;
const srv = http.createServer((q, r) => { if (fora) return r.destroy(); const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), erros = [];
  process.on('exit', c => c && erros.length && console.error('erros na página:', erros));
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); await require('./completo.js')(ctx);
  ctx.setDefaultTimeout(8000); await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message));
  const foto = n => fotos && p.screenshot({ path: path.join(fotos, `diario-${n}.png`) });
  await p.goto(url); await p.click('#escolha [data-cidade=toquio]'); await p.click('[data-ir=roteiro]'); await p.click('[data-parte=diario]');
  const jpeg = async (cor, l = 2400, a = 1800) => Buffer.from(await p.evaluate(([cor, l, a]) => { const c = document.createElement('canvas'); c.width = l; c.height = a; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, a); g.addColorStop(0, '#dfe9f5'); g.addColorStop(.6, cor); g.addColorStop(1, '#4a2e27'); x.fillStyle = g; x.fillRect(0, 0, l, a); x.fillStyle = '#fff8'; x.beginPath(); x.arc(l * .7, a * .3, a * .12, 0, 7); x.fill(); x.fillStyle = '#4a2e27'; x.beginPath(); x.moveTo(0, a); x.lineTo(l * .35, a * .5); x.lineTo(l * .75, a); x.fill(); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, [cor, l, a]), 'base64');
  const arq = (name, buffer) => ({ name, mimeType: 'image/jpeg', buffer }), dia = d => p.locator(`[data-dia-diario="${d}"]`), guardar = async () => { await p.click('#form-registro [type=submit]'); await p.locator('#registro').waitFor({ state: 'hidden' }); };
  await foto('1-vazio'); const prontas = () => p.waitForFunction(() => !preparando);
  // vazia não guarda; texto de fora não vira código
  await p.click('#btn-novo-registro'); await p.click('#form-registro [type=submit]'); assert.match(await p.locator('#msg-registro').textContent(), /Escreva algo/);
  // a foto traz dia, hora e lugar
  const senso = await p.evaluate(() => { const l = lugaresTodos().find(l => l.nome === 'Senso-ji'); return [l.lat, l.lon]; });
  await p.click('#btn-registro-fechar');
  await p.clock.setSystemTime(new Date('2026-01-04T12:00:00Z')); await p.click('#btn-novo-registro');
  await p.setInputFiles('#g-arquivos', [arq('IMG_1.jpg', comExif(await jpeg('#c98'), '2026:01:03 09:12:44', ...senso)), arq('IMG_2.jpg', await jpeg('#9ab', 1800, 2400)), arq('IMG_3.jpg', await jpeg('#ab9'))]); await prontas();
  assert.deepEqual(await p.evaluate(() => [$('#g-data').value, $('#g-hora').value, localEscolhido()?.nome]), ['2026-01-03', '09:12', 'Senso-ji']);
  await p.fill('#g-nota', 'Chegamos cedo <img src=x onerror=alert(1)>\nO portão estava vazio.'); await foto('2-nova'); await guardar();
  assert.equal(await dia('2026-01-03').locator('.fotos img').count(), 3); assert.equal(await dia('2026-01-03').locator('.nota img').count(), 0); assert.match(await dia('2026-01-03').locator('summary').textContent(), /3 de janeiro.*1 lugar, 3 fotos/);
  // a foto guardada é menor que a original e perde os dados da câmera
  const guardada = await p.evaluate(async () => { const r = anotacoes()[0], a = await Cofre.arquivo(r.fotos[0].id), i = await abrirImagem(new Blob([a.bytes])); return [i.naturalWidth, i.naturalHeight, JSON.stringify(await lerExif(new Blob([a.bytes])))]; }); assert.deepEqual(guardada, [1600, 1200, '{}']);
  // carimbos do dia entram sozinhos, na ordem das horas, e formam o caminho
  await p.evaluate(() => { const usar = (n, h) => { const l = lugaresTodos().find(l => l.nome === n); marcarVisita(l.chave, true); datarCarimbo(l.chave, { data: '2026-01-03', hora: h }); }; usar('Shibuya Sky', '17:40'); usar('Ameyoko', '11:30'); usar('Santuário Meiji', '15:05'); usar('Senso-ji', '09:00'); mudouCarimbo(); esconderChegou(); });
  // o nome do lugar tem de aparecer em tinta escura sobre o cartão branco
  assert.equal(await dia('2026-01-03').locator('.visita strong').first().evaluate(e => getComputedStyle(e).color), await p.evaluate(() => getComputedStyle(document.body).color));
  assert.deepEqual(await p.evaluate(() => pontosDoDia(itensDoDia('2026-01-03')).map(x => x.nome)), ['Senso-ji', 'Ameyoko', 'Santuário Meiji', 'Shibuya Sky']);
  assert.equal(await dia('2026-01-03').locator('li').count(), 4, 'o carimbo do lugar da anotação não pode aparecer duas vezes'); assert.equal(await dia('2026-01-03').locator('.trajeto circle').count(), 4);
  await p.evaluate(() => { $('#aba-roteiro').scrollTop = 0; }); await foto('3-dia'); await dia('2026-01-03').locator('li').last().scrollIntoViewIfNeeded(); await foto('4-dia-fim');
  assert.equal(await p.evaluate(() => $('#aba-roteiro').scrollWidth <= innerWidth), true, 'a tela rola para o lado');
  // caminho no mapa: linha, números na ordem, a lista some e volta
  await p.evaluate(() => { $('#aba-roteiro').scrollTop = 0; }); await dia('2026-01-03').locator('[data-caminho]').click(); await p.locator('#caminho').waitFor(); await p.waitForFunction(() => mapa.getLayer('caminho') && mapa.queryRenderedFeatures({ layers: ['caminho'] }).length); await p.waitForTimeout(1200); await foto('5-caminho');
  assert.equal(await p.locator('.passo:visible').count(), 4); assert.equal(await p.locator('.pino:not(.passo):visible').count(), 0); assert(!await p.locator('#lugares').isVisible());
  const naTela = await p.evaluate(() => [...document.querySelectorAll('.passo')].every(e => { const b = e.getBoundingClientRect(); return b.top > $('#placa').getBoundingClientRect().bottom && b.bottom < $('#lista-caixa').getBoundingClientRect().top && b.left > 0 && b.right < innerWidth; })); assert(naTela, 'um passo ficou atrás dos painéis');
  await p.click('[data-passo="2"]'); await p.waitForTimeout(700); assert(await p.locator('.passo.ativo span').isVisible()); await p.evaluate(() => mapa.setStyle(RASTER)); await p.waitForFunction(() => mapa.getLayer('caminho'));
  await p.click('#btn-caminho-fechar'); assert(await p.locator('#diario').isVisible()); await p.click('[data-ir=mapa]'); assert.equal(await p.locator('#caminho').isVisible(), false); assert(await p.locator('.pino:visible').count()); await p.click('#btn-tamanho'); assert(await p.locator('#lugares').isVisible()); assert.equal(await p.locator('.passo').count(), 0); assert.equal(await p.evaluate(() => !!mapa.getLayer('caminho')), false);
  await p.click('[data-ir=roteiro]'); await dia('2026-01-03').locator('[data-caminho]').click(); await p.click('[data-ir=mapa]'); assert(!await p.locator('#caminho').isVisible() && await p.locator('.pino:visible').count(), 'tocar em Mapa volta ao mapa normal');
  // foto em tela cheia
  await p.click('[data-ir=roteiro]'); await dia('2026-01-03').locator('[data-foto="1"]').click(); await p.waitForFunction(() => $('#fotos-conta').textContent === 'Foto 2 de 3' && !$('#btn-foto-enviar').disabled); await foto('6-foto');
  assert(await p.evaluate(() => { const b = $('#fotos-tira').children[1].firstChild.getBoundingClientRect(), t = $('#fotos-tira').getBoundingClientRect(); return b.height <= t.height + 1 && b.width <= t.width + 1; }), 'a foto passa da tela'); await p.click('#btn-fotos-fechar'); await p.waitForFunction(() => !$('#fotos-tira').children.length);
  // do carimbo para o diário
  await p.click('[data-parte=carimbos]'); await p.locator('#caderno li', { hasText: 'Ameyoko' }).locator('button').click(); await p.click('#btn-carimbo-diario');
  assert.deepEqual(await p.evaluate(() => [$('#g-data').value, $('#g-hora').value, localEscolhido()?.nome]), ['2026-01-03', '11:30', 'Ameyoko']); await p.fill('#g-nota', 'Espetinho de morango.'); await guardar(); assert.equal(await dia('2026-01-03').locator('li').count(), 4);
  // editar: tirar uma foto, mudar o dia e o lugar
  await dia('2026-01-03').locator('li').first().locator('[data-editar-anotacao]').click(); await p.click('[data-tirar-foto="2"]'); await p.fill('#g-data', '2026-01-02'); await p.dispatchEvent('#g-data', 'change'); assert.equal(await p.evaluate(() => localEscolhido()?.nome), 'Senso-ji'); await p.selectOption('#g-local', '0'); await guardar();
  assert.equal(await dia('2026-01-02').locator('.fotos img').count(), 2); assert.equal(await p.evaluate(async () => (await new Promise(ok => { const r = indexedDB.open('viagem-cofre'); r.onsuccess = () => { const q = r.result.transaction('arquivos').objectStore('arquivos').getAllKeys(); q.onsuccess = () => ok(q.result); }; })).length), 2, 'a foto tirada ficou guardada');
  // cópia: guarda, apaga e recupera; arquivo errado não estraga nada
  if (!await p.locator('#btn-copia-diario').isVisible()) await p.locator('#copia-diario summary').click();
  let baixado = p.waitForEvent('download'); await p.click('#btn-copia-diario'); const copia = fs.readFileSync(await (await baixado).path()); assert.match(await p.locator('#msg-copia-diario').textContent(), /Cópia pronta/);
  await dia('2026-01-02').locator('[data-editar-anotacao]').click(); await p.click('#btn-apagar-registro'); assert.match(await p.locator('#btn-apagar-registro').textContent(), /mesmo/); await p.click('#btn-apagar-registro'); await p.locator('#registro').waitFor({ state: 'hidden' }); assert.equal(await dia('2026-01-02').count(), 0);
  await p.setInputFiles('#copia-diario-arquivo', { name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('nada') }); await p.getByText('não parece ser uma cópia do diário').waitFor();
  await p.setInputFiles('#copia-diario-arquivo', { name: 'd.zip', mimeType: 'application/zip', buffer: copia }); await p.getByText('2 anotações recuperadas').waitFor(); assert.equal(await dia('2026-01-02').count(), 1);
  // a cópia das reservas não aceita a do diário
  await p.click('[data-parte=reservas]'); await p.locator('#copia-reservas summary').click(); await p.setInputFiles('#copia-arquivo', { name: 'd.zip', mimeType: 'application/zip', buffer: copia }); await p.getByText('não parece ser uma cópia das reservas').waitFor(); await p.click('[data-parte=diario]');
  // preparação demorada: o segundo toque entrega
  baixado = p.waitForEvent('download'); await p.evaluate(() => { Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } }); }); if (!await p.locator('#btn-copia-diario').isVisible()) await p.locator('#copia-diario summary').click(); await p.click('#btn-copia-diario'); await p.getByText('Toque de novo no botão').waitFor(); await p.click('#btn-copia-diario'); await baixado;
  // nada do diário vai para os dados do app nem para "Cópia dos meus dados"
  assert(!await p.evaluate(() => JSON.stringify(localStorage).includes('Espetinho')));
  // família: só texto, dia e lugar das marcadas; desmarcar tira; a do outro celular aparece sem botão de editar
  await p.evaluate(() => { window.itens = {}; Object.assign(familia, { ativa: () => true, nome: () => 'Bia', eu: () => 'Bia', lista: t => Object.entries(itens).filter(([k]) => k.startsWith(t + ':')).map(([k, v]) => ({ id: k.slice(t.length + 1), ...v })), guardar: (t, id, v) => { if (v) itens[`${t}:${id}`] = { ...v, por: 'Bia' }; else delete itens[`${t}:${id}`]; document.dispatchEvent(new Event('familia-mudou')); return true; } }); itens['nota:outra'] = { data: '2026-01-03', hora: '13:00', nota: 'Almoço <b>bom</b>', lugar: 'Ueno', por: 'Leo' }; document.dispatchEvent(new Event('familia-mudou')); });
  const doLeo = dia('2026-01-03').locator('li', { hasText: 'de Leo' }); if (!await doLeo.count()) await dia('2026-01-03').locator('summary').click(); assert.match(await doLeo.textContent(), /13:00.*Ueno.*Almoço <b>bom<\/b>/); assert.equal(await doLeo.locator('button').count(), 0);
  const notas = () => p.evaluate(() => Object.entries(itens).filter(([k, v]) => k.startsWith('nota:') && v.por === 'Bia').map(([, v]) => v)); assert.equal((await notas()).length, 0);
  const minha = dia('2026-01-03').locator('li', { hasText: 'Espetinho' }); await minha.locator('[data-editar-anotacao]').click(); await p.check('#g-familia'); await p.locator('#g-familia').scrollIntoViewIfNeeded(); await foto('7-familia'); await guardar(); assert.deepEqual(await notas(), [{ data: '2026-01-03', hora: '11:30', nota: 'Espetinho de morango.', lugar: 'Ameyoko', por: 'Bia' }]);
  await minha.locator('[data-editar-anotacao]').click(); await p.uncheck('#g-familia'); await guardar(); assert.equal((await notas()).length, 0);
  // reabrir sem internet: tudo continua no celular
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => { for (const k of await caches.keys()) if (await (await caches.open(k)).match('diario.js')) return true; }); fora = true; await p.reload(); await p.click('[data-ir=roteiro]'); await dia('2026-01-03').waitFor(); assert(await p.locator('#diario').isVisible()); assert.equal(await dia('2026-01-02').count(), 1); fora = false;
  assert.deepEqual(erros, []); await b.close(); srv.close(); console.log('Tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
