// Serve o app e o servidor da família (o mesmo servidor/viagem.js), com o SQLite do Node no lugar do Cloudflare.
const http = require('http'), fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');
const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
module.exports = async () => {
  const codigo = fs.readFileSync(path.join(raiz, 'servidor/viagem.js'), 'utf8').replace(/^import .*cloudflare:workers.*$/m, 'class DurableObject { constructor(ctx) { this.ctx = ctx; } }');
  const m = await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`), viagens = new Map(), pedidos = [];
  const guardar = () => {
    const db = new DatabaseSync(':memory:');
    const exec = (sql, ...v) => { const c = db.prepare(sql), l = /^SELECT/.test(sql) ? c.all(...v) : (c.run(...v), []); return { toArray: () => l, one: () => l[0] }; };
    return { sql: { exec }, transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
  };
  const ctx = { exports: { Viagem: { getByName: n => { if (!viagens.has(n)) viagens.set(n, new m.Viagem({ storage: guardar() })); return viagens.get(n); } } } };
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if (u !== '/api/viagem') return fs.readFile(path.join(raiz, u === '/' ? 'index.html' : u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': tipos[path.extname(u) || '.html'] || 'text/plain' }); r.end(b); });
    const partes = []; q.on('data', p => partes.push(p)).on('end', async () => {
      const corpo = Buffer.concat(partes).toString(); pedidos.push(corpo);
      const x = await m.default.fetch(new Request(`http://localhost${q.url}`, { method: q.method, headers: q.headers, body: corpo || undefined }), {}, ctx).catch(e => { console.error(e); return new Response('', { status: 500 }); });
      r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(await x.text());
    });
  });
  await new Promise(r => srv.listen(0, r));
  return { url: `http://localhost:${srv.address().port}/`, pedidos, fechar: () => { srv.closeAllConnections(); srv.close(); } };
};
