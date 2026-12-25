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
(async () => { await servidor(); console.log('servidor: ok'); })().then(() => process.exit(), e => { console.error(e); process.exit(1); });
