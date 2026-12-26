// Serve o app e o servidor da família (os mesmos arquivos de servidor/), com o SQLite do Node no lugar do Cloudflare.
// Os avisos não saem daqui: ficam em "avisos", já decifrados como o celular faria.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { pathToFileURL } = require('url'), { DatabaseSync } = require('node:sqlite');
const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let modulo, pasta;
function carregar() {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'viagem-')); process.on('exit', () => fs.rmSync(pasta, { recursive: true, force: true }));
  fs.writeFileSync(path.join(pasta, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(pasta, 'cloudflare.js'), 'export class DurableObject { constructor(ctx) { this.ctx = ctx; } }');
  for (const f of fs.readdirSync(path.join(raiz, 'servidor'))) fs.writeFileSync(path.join(pasta, f), fs.readFileSync(path.join(raiz, 'servidor', f), 'utf8').replace("'cloudflare:workers'", "'./cloudflare.js'"));
  return import(pathToFileURL(path.join(pasta, 'viagem.js')));
}
const b64 = b => Buffer.from(b).toString('base64url'), hkdf = (chave, sal, info, n) => Buffer.from(crypto.hkdfSync('sha256', chave, sal, info, n));
module.exports = async () => {
  const m = await (modulo ||= carregar()), viagens = new Map(), pedidos = [], avisos = [], aparelhos = new Map(), relogio = Date.now, rede = globalThis.fetch;
  let adiantado = 0; Date.now = () => relogio() + adiantado;
  const guardar = tocar => {
    const db = new DatabaseSync(':memory:'), al = { hora: null, espera: 0 };
    const exec = (sql, ...v) => { const c = db.prepare(sql), l = /^SELECT/.test(sql) ? c.all(...v) : (c.run(...v), []); return { toArray: () => l, one: () => l[0] }; };
    const disparar = async () => { clearTimeout(al.espera); if (al.hora === null) return; const falta = al.hora - Date.now(); if (falta > 0) { al.espera = setTimeout(disparar, falta); al.espera.unref(); return; } al.hora = null; await tocar(); };
    return { sql: { exec }, transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }, setAlarm: async t => { al.hora = t; clearTimeout(al.espera); al.espera = setTimeout(disparar, Math.min(Math.max(0, t - Date.now()), 2 ** 31 - 1)); al.espera.unref(); }, deleteAlarm: async () => { al.hora = null; clearTimeout(al.espera); }, disparar, alarme: al };
  };
  const ctx = { exports: { Viagem: { getByName: n => { if (!viagens.has(n)) { const storage = guardar(() => v.alarm()), v = new m.Viagem({ storage }); viagens.set(n, v); } return viagens.get(n); } } } };
  // O serviço de avisos (Google, Apple): confere a entrega como eles e abre a mensagem como o celular.
  globalThis.fetch = async (u, o) => {
    const a = aparelhos.get(String(u)); if (!a) { if (/^https:/.test(u)) throw new Error(`rede: ${u}`); return rede(u, o); }
    if (a.resposta) return new Response('', { status: a.resposta });
    const [, jwt, k] = o.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/), [c, d, s] = jwt.split('.'), pub = Buffer.from(k, 'base64url');
    const chave = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } }), dados = JSON.parse(Buffer.from(d, 'base64url'));
    const corpo = Buffer.from(o.body), sal = corpo.subarray(0, 16), dele = corpo.subarray(21, 86), base = hkdf(a.ecdh.computeSecret(dele), a.auth, Buffer.concat([Buffer.from('WebPush: info\0'), a.ecdh.getPublicKey(), dele]), 32);
    const abre = crypto.createDecipheriv('aes-128-gcm', hkdf(base, sal, 'Content-Encoding: aes128gcm\0', 16), hkdf(base, sal, 'Content-Encoding: nonce\0', 12)); abre.setAuthTag(corpo.subarray(-16));
    const texto = Buffer.concat([abre.update(corpo.subarray(86, -16)), abre.final()]);
    avisos.push({ para: a.nome, ...JSON.parse(texto.subarray(0, -1)), cabecalhos: o.headers, jwt, chave: k, assinado: crypto.verify('sha256', Buffer.from(`${c}.${d}`), { key: chave, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), dados, tamanho: corpo.length });
    return new Response('', { status: 201 });
  };
  const aparelho = (nome, casa = 'https://fcm.googleapis.com/fcm/send/') => { const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const auth = crypto.randomBytes(16), endpoint = `${casa}${nome}`, a = { nome, ecdh, auth, endpoint }; aparelhos.set(endpoint, a); return Object.assign(a, { inscricao: { endpoint, keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } } }); };
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if (!u.startsWith('/api/')) return fs.readFile(path.join(raiz, u === '/' ? 'index.html' : u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(u) || '.html'] || 'text/plain' }); r.end(b); });
    const partes = []; q.on('data', p => partes.push(p)).on('end', async () => {
      const corpo = Buffer.concat(partes).toString(); pedidos.push(corpo);
      const x = await m.default.fetch(new Request(`http://localhost${q.url}`, { method: q.method, headers: q.headers, body: corpo || undefined }), {}, ctx).catch(e => { console.error(e); return new Response('', { status: 500 }); });
      r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(await x.text());
    });
  });
  await new Promise(r => srv.listen(0, r));
  return {
    url: `http://localhost:${srv.address().port}/`, pedidos, avisos, aparelho,
    // Passa o tempo no servidor (os celulares não percebem) e espera os avisos que venceram.
    async adiantar(ms) { adiantado += ms; for (const v of viagens.values()) for (let i = 0; i < 20 && v.ctx.storage.alarme.hora !== null && v.ctx.storage.alarme.hora <= Date.now(); i++) await v.ctx.storage.disparar(); },
    async sossegar() { for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 40)); await this.adiantar(0); } },
    viagem: n => viagens.get(n),
    fechar: () => { Date.now = relogio; globalThis.fetch = rede; srv.closeAllConnections(); srv.close(); },
  };
};
// Uma parte do servidor, para testar sozinha.
module.exports.parte = async f => { await (modulo ||= carregar()); return import(pathToFileURL(path.join(pasta, f))); };
