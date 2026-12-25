// Guarda a viagem da família no Cloudflare: um Durable Object por código. Só recebe o que é da família
// (roteiro, lugares, visitas, nomes e as reservas que a pessoa marcar); as listas de compras nunca saem do celular.
import { DurableObject } from 'cloudflare:workers';

const CODIGO = /^[2-9A-HJ-NP-Z]{10}$/, CHAVE = /^[a-z]{1,20}:[^]{1,600}$/;   // chave: tipo:id
const MAX_CORPO = 1e6, MAX_VALOR = 20000, MAX_POR_VEZ = 300, MAX_REGISTROS = 5000;
const json = (dados, status = 200) => Response.json(dados, { status, headers: { 'cache-control': 'no-store' } });

export class Viagem extends DurableObject {
  // Grava as mudanças do celular e devolve tudo o que mudou depois da versão que ele já tem.
  // Cada registro guarda o número da versão em que mudou; apagado vira valor nulo, para os outros celulares apagarem também.
  sincronizar({ criar, desde, mudancas }) {
    const sql = this.ctx.storage.sql, existe = sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'registros'").toArray().length > 0;
    if (criar && existe) return { status: 409 };
    if (!criar && !existe) return { status: 404 };
    return this.ctx.storage.transactionSync(() => {
      if (criar) sql.exec('CREATE TABLE registros (chave TEXT PRIMARY KEY, valor TEXT, versao INTEGER NOT NULL UNIQUE) WITHOUT ROWID');
      const versao = () => sql.exec('SELECT COALESCE(MAX(versao), 0) AS v FROM registros').one().v;
      if (mudancas.length && sql.exec('SELECT COUNT(*) AS n FROM registros').one().n + mudancas.length > MAX_REGISTROS) return { status: 413 };
      let v = versao();
      for (const [chave, valor] of mudancas) sql.exec('INSERT INTO registros VALUES (?1, ?2, ?3) ON CONFLICT (chave) DO UPDATE SET valor = ?2, versao = ?3 WHERE valor IS NOT ?2', chave, valor, ++v);
      const agora = versao();
      return { status: 200, versao: agora, registros: sql.exec('SELECT chave, valor FROM registros WHERE versao > ? ORDER BY versao', desde > agora ? 0 : desde).toArray().map(r => [r.chave, r.valor]) };
    });
  }
}

export default {
  async fetch(pedido, env, ctx) {
    if (new URL(pedido.url).pathname !== '/api/viagem') return new Response('Não encontrado', { status: 404 });
    // Exigir JSON impede que outro site mande dados pelo navegador da família.
    if (pedido.method !== 'POST' || !/^application\/json/i.test(pedido.headers.get('content-type') || '')) return json({ erro: 'pedido' }, 405);
    let d;
    try { const texto = await pedido.text(); if (texto.length > MAX_CORPO) return json({ erro: 'tamanho' }, 413); d = JSON.parse(texto); } catch { return json({ erro: 'pedido' }, 400); }
    const valida = m => Array.isArray(m) && m.length === 2 && typeof m[0] === 'string' && CHAVE.test(m[0]) && (m[1] === null || typeof m[1] === 'string' && m[1].length <= MAX_VALOR);
    if (!CODIGO.test(d?.codigo) || !Number.isInteger(d.desde) || d.desde < 0 || !Array.isArray(d.mudancas) || d.mudancas.length > MAX_POR_VEZ || !d.mudancas.every(valida)) return json({ erro: 'pedido' }, 400);
    const { status, ...resposta } = await ctx.exports.Viagem.getByName(d.codigo).sincronizar({ criar: d.criar === true, desde: d.desde, mudancas: d.mudancas });
    return json(resposta, status);
  },
};
