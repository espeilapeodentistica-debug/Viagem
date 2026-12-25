// Guarda a viagem da família no Cloudflare: um Durable Object por código, que também envia os avisos para os celulares.
// Só recebe o que é da família: roteiro, lugares, visitas, nomes, encontros, reservas marcadas e, de quem ligar no próprio celular,
// os produtos com loja que a pessoa quer. O resto das listas de compras nunca sai do celular.
import { DurableObject } from 'cloudflare:workers';
import { assinar, assuntoDe, criarChave, enviar, limparAparelho } from './envio.js';
import { compor, dataNoJapao, horaDoLembrete, HORAS, lerDesejo, lerDia, lerJson, lerPonto, mesmoNome, mesmoPonto, MINUTO, UM_DIA } from './avisos.js';

const CODIGO = /^[2-9A-HJ-NP-Z]{10}$/, CHAVE = /^[a-z]{1,20}:[^]{1,600}$/;   // chave: tipo:id
const MAX_CORPO = 1e6, MAX_VALOR = 20000, MAX_POR_VEZ = 300, MAX_REGISTROS = 5000, MAX_APARELHOS = 40;
const json = (dados, status = 200) => Response.json(dados, { status, headers: { 'cache-control': 'no-store' } });
const eTexto = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;

export class Viagem extends DurableObject {
  sql(comando, ...valores) { return this.ctx.storage.sql.exec(comando, ...valores).toArray(); }
  existe() { return this.sql("SELECT 1 FROM sqlite_master WHERE name = 'registros'").length > 0; }
  valor(chave) { return this.sql('SELECT valor FROM registros WHERE chave = ?', chave)[0]?.valor ?? null; }
  nomeDe(pessoa) { const n = pessoa && lerJson(this.valor(`pessoa:${pessoa}`)); return typeof n === 'string' ? n.slice(0, 40) : ''; }

  // Grava as mudanças do celular e devolve tudo o que mudou depois da versão que ele já tem.
  // Cada registro guarda o número da versão em que mudou; apagado vira valor nulo, para os outros celulares apagarem também.
  async sincronizar({ criar, desde, mudancas, quem, rotulos }) {
    const existe = this.existe();
    if (criar && existe) return { status: 409 };
    if (!criar && !existe) return { status: 404 };
    let avisar = false;
    const r = this.ctx.storage.transactionSync(() => {
      if (criar) this.sql('CREATE TABLE registros (chave TEXT PRIMARY KEY, valor TEXT, versao INTEGER NOT NULL UNIQUE) WITHOUT ROWID');
      const versao = () => this.sql('SELECT COALESCE(MAX(versao), 0) AS v FROM registros')[0].v;
      if (mudancas.length && this.sql('SELECT COUNT(*) AS n FROM registros')[0].n + mudancas.length > MAX_REGISTROS) return { status: 413 };
      const comAvisos = mudancas.some(([k]) => /^(ponto|dia):/.test(k)) && this.temAparelhos();
      let v = versao();
      for (const [chave, valor] of mudancas) {
        const antes = comAvisos ? this.valor(chave) : null;
        this.sql('INSERT INTO registros VALUES (?1, ?2, ?3) ON CONFLICT (chave) DO UPDATE SET valor = ?2, versao = ?3 WHERE valor IS NOT ?2', chave, valor, ++v);
        if (comAvisos && antes !== valor) avisar = this.anotar(chave, antes, valor, quem, rotulos) || avisar;
      }
      const agora = versao();
      return { status: 200, versao: agora, registros: this.sql('SELECT chave, valor FROM registros WHERE versao > ? ORDER BY versao', desde > agora ? 0 : desde).map(x => [x.chave, x.valor]) };
    });
    if (avisar) await this.agendar();
    return r;
  }

  // ---------- fila de avisos ----------
  // quando: a hora de enviar; nulo se já foi. A linha enviada fica até "ate", para o mesmo aviso não sair duas vezes.
  temAparelhos() { return this.sql("SELECT 1 FROM sqlite_master WHERE name = 'aparelhos'").length > 0 && this.sql('SELECT 1 FROM aparelhos LIMIT 1').length > 0; }
  preparar() {
    this.sql('CREATE TABLE IF NOT EXISTS aparelhos (endpoint TEXT PRIMARY KEY, dados TEXT NOT NULL, em INTEGER NOT NULL) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS fila (chave TEXT PRIMARY KEY, quando INTEGER, dados TEXT NOT NULL, ate INTEGER NOT NULL) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS segredos (nome TEXT PRIMARY KEY, valor TEXT NOT NULL) WITHOUT ROWID');
  }
  naFila(chave) { const l = this.sql('SELECT quando, dados FROM fila WHERE chave = ?', chave)[0]; return l && { ...JSON.parse(l.dados), quando: l.quando }; }
  enfileirar(chave, quando, dados, ate) { this.sql('INSERT OR REPLACE INTO fila VALUES (?, ?, ?, ?)', chave, quando, JSON.stringify(dados), ate); return true; }
  tirarDaFila(chave) { this.sql('DELETE FROM fila WHERE chave = ?', chave); return true; }

  // Decide o que uma mudança avisa. Devolve true quando a fila mudou.
  anotar(chave, antes, valor, quem, rotulos) {
    const agora = Date.now(), id = chave.slice(chave.indexOf(':') + 1);
    if (chave.startsWith('ponto:')) {
      const era = lerPonto(antes), p = lerPonto(valor), naHora = `ponto:${id}`; if (mesmoPonto(era, p)) return false;
      this.lembrar(id, p, agora);
      const espera = this.naFila(naHora), como = !p ? 'cancelado' : !era || espera?.quando && espera.como === 'novo' ? 'novo' : 'mudou';
      if (como === 'cancelado' && espera?.quando && espera.como === 'novo') return this.tirarDaFila(naHora);   // ninguém chegou a saber
      if ((p || era).t <= agora) return true;
      return this.enfileirar(naHora, agora, { tipo: 'ponto', como, p: p || era, autor: quem, nome: this.nomeDe(quem), grupo: naHora }, agora + UM_DIA);
    }
    if (!chave.startsWith('dia:')) return false;
    const era = lerDia(antes), ficou = lerDia(valor), perto = [dataNoJapao(agora), dataNoJapao(agora + UM_DIA)];
    if (JSON.stringify(era) === JSON.stringify(ficou) || ![era, ficou].some(d => perto.includes(d?.data))) return false;
    // Várias mudanças seguidas viram um aviso só, dois minutos depois da última e no máximo dez depois da primeira.
    const espera = this.naFila('roteiro'), a = espera?.quando ? espera : { tipo: 'roteiro', desde: agora, dias: {}, autores: [] };
    for (const k of ['quando', 'vez', 'so']) delete a[k]; a.dias[id] ||= { antes: era, lugarAntes: this.lugar(era, rotulos) }; a.dias[id].lugar = this.lugar(ficou, rotulos);
    if (!a.autores.includes(quem || '')) a.autores.push(quem || '');
    return this.enfileirar('roteiro', Math.min(agora + 2 * MINUTO, a.desde + 10 * MINUTO), a, agora + UM_DIA);
  }
  lugar(d, rotulos) { return !d ? '' : eTexto(rotulos?.[d.cidade], 60) ? rotulos[d.cidade] : (lerJson(this.valor(`cidade:${d.cidade}`))?.nome || '').slice(0, 60); }
  lembrar(id, p, agora) {
    const chave = `lembrete:${id}`, espera = this.naFila(chave);
    if (p && espera && !espera.quando && espera.p.t === p.t) return;   // já lembrado deste horário
    const quando = p && horaDoLembrete(p.t, agora);
    if (quando) this.enfileirar(chave, quando, { tipo: 'lembrete', p, grupo: chave }, p.t + UM_DIA); else if (espera) this.tirarDaFila(chave);
  }
  async agendar() {
    const { quando } = this.sql('SELECT MIN(quando) AS quando FROM fila')[0];
    if (quando) await this.ctx.storage.setAlarm(Math.max(quando, Date.now())); else await this.ctx.storage.deleteAlarm();
  }

  // Antes de enviar, a linha é adiada: se o servidor cair no meio, o aviso sai de novo depois; se ela mudar no meio, a mudança vale.
  async alarm() {
    const agora = Date.now(), adiado = agora + 3 * MINUTO, linhas = this.sql('SELECT chave, dados FROM fila WHERE quando <= ? ORDER BY quando LIMIT 20', agora);
    for (const l of linhas) this.sql('UPDATE fila SET quando = ? WHERE chave = ?', adiado, l.chave);
    this.sql('DELETE FROM fila WHERE quando IS NULL AND ate < ?', agora);
    await this.agendar();
    for (const l of linhas) {
      const a = JSON.parse(l.dados), falharam = await this.despachar(a).catch(e => { console.error('aviso', e); return a.so || null; }), vez = (a.vez || 0) + 1;
      if ((!falharam || falharam.length) && vez < 4) this.sql('UPDATE fila SET quando = ?, dados = ? WHERE chave = ? AND quando = ?', Date.now() + vez * MINUTO, JSON.stringify({ ...a, vez, so: falharam || undefined }), l.chave, adiado);
      else this.sql('UPDATE fila SET quando = NULL WHERE chave = ? AND quando = ?', l.chave, adiado);
    }
    await this.agendar();
  }
  // Envia a todos os celulares e devolve os que falharam. so: tentar de novo só nestes.
  async despachar(a) {
    if (a.tipo === 'roteiro') a = { ...a, dias: Object.entries(a.dias).map(([id, d]) => ({ ...d, depois: lerDia(this.valor(`dia:${id}`)) })).filter(d => JSON.stringify(d.antes) !== JSON.stringify(d.depois)) };
    const agora = Date.now(), alvos = this.sql('SELECT endpoint, dados FROM aparelhos').map(x => ({ endpoint: x.endpoint, ...JSON.parse(x.dados) })).filter(x => !a.so || a.so.includes(x.endpoint));
    const r = await Promise.all(alvos.map(async alvo => {
      const m = compor(a, alvo, agora); if (!m || m.vale <= 0) return null;
      const como = await enviar(alvo, JSON.stringify({ titulo: m.titulo, corpo: m.corpo, grupo: m.grupo, abre: m.abre }), { autorizacao: await this.autorizacao(alvo), validade: Math.round(m.vale / 1000), urgente: m.urgente, assunto: await assuntoDe(m.grupo) });
      if (como === 'fim') this.sql('DELETE FROM aparelhos WHERE endpoint = ?', alvo.endpoint);
      return como === 'erro' ? alvo.endpoint : null;
    }));
    return r.filter(Boolean);
  }

  // ---------- chaves: nascem aqui e não saem daqui ----------
  async chave() {
    const ler = () => this.sql("SELECT valor FROM segredos WHERE nome = 'vapid'")[0];
    if (!ler()) { const nova = JSON.stringify(await criarChave()); this.sql("INSERT OR IGNORE INTO segredos VALUES ('vapid', ?)", nova); }
    return JSON.parse(ler().valor);
  }
  // A mesma assinatura serve por horas: a Apple pede para não trocar toda hora.
  async autorizacao({ endpoint, site }) {
    const destino = new URL(endpoint).origin, nome = `jwt:${destino}|${site}`, chave = await this.chave(), g = lerJson(this.sql('SELECT valor FROM segredos WHERE nome = ?', nome)[0]?.valor);
    if (g?.vence > Date.now() + 2 * HORAS) return `vapid t=${g.jwt}, k=${chave.publica}`;
    const vence = Date.now() + 12 * HORAS, jwt = await assinar(chave, destino, site, vence);
    this.sql('INSERT OR REPLACE INTO segredos VALUES (?, ?)', nome, JSON.stringify({ jwt, vence }));
    return `vapid t=${jwt}, k=${chave.publica}`;
  }

  // ---------- pedidos do celular sobre avisos ----------
  async avisos({ acao, aparelho, endpoint, pessoa, noJapao, site, loja, m }) {
    if (!this.existe()) return { status: 404 };
    this.preparar(); const agora = Date.now();
    if (acao === 'chave') return { status: 200, chave: (await this.chave()).publica };
    if (acao === 'desligar') { this.sql('DELETE FROM aparelhos WHERE endpoint = ?', endpoint); return { status: 200 }; }
    if (acao === 'ligar') {
      const novo = !this.sql('SELECT 1 FROM aparelhos WHERE endpoint = ?', aparelho.endpoint).length;
      this.sql('INSERT OR REPLACE INTO aparelhos VALUES (?, ?, ?)', aparelho.endpoint, JSON.stringify({ p256dh: aparelho.p256dh, auth: aparelho.auth, pessoa, noJapao, site }), agora);
      this.sql('DELETE FROM aparelhos WHERE endpoint NOT IN (SELECT endpoint FROM aparelhos ORDER BY em DESC LIMIT ?)', MAX_APARELHOS);
      if (novo) {
        this.enfileirar(`ligou:${await assuntoDe(aparelho.endpoint)}`, agora, { tipo: 'ligou', so: [aparelho.endpoint] }, agora);
        // Encontros marcados antes de alguém ligar os avisos também ganham lembrete.
        for (const { chave, valor } of this.sql("SELECT chave, valor FROM registros WHERE chave >= 'ponto:' AND chave < 'ponto;' AND valor IS NOT NULL")) { const p = lerPonto(valor), id = chave.slice(6); if (p && p.t > agora && !this.naFila(`lembrete:${id}`)) this.lembrar(id, p, agora); }
        await this.agendar();
      }
      return { status: 200 };
    }
    // loja: alguém está perto de uma loja. Avisa quem quer algo de lá, no máximo uma vez a cada três horas.
    const chave = `loja:${loja.trim().toLowerCase()}`;
    if (this.sql('SELECT 1 FROM fila WHERE chave = ? AND ate > ?', chave, agora).length || !this.temAparelhos()) return { status: 200 };
    const itens = this.sql("SELECT chave, valor FROM registros WHERE chave >= 'quer:' AND chave < 'quer;' AND valor IS NOT NULL").map(x => ({ ...lerDesejo(x.valor), de: x.chave.slice(5, x.chave.indexOf('|')) })).filter(x => x.loja && x.de !== pessoa && mesmoNome(x.loja, loja));
    if (itens.length) { this.enfileirar(chave, agora, { tipo: 'loja', loja: loja.trim(), m, autor: pessoa, nome: this.nomeDe(pessoa), itens: itens.slice(0, 40), grupo: chave }, agora + 3 * HORAS); await this.agendar(); }
    return { status: 200 };
  }
}

const CAMINHOS = {
  '/api/viagem'(d) {
    const valida = m => Array.isArray(m) && m.length === 2 && typeof m[0] === 'string' && CHAVE.test(m[0]) && (m[1] === null || typeof m[1] === 'string' && m[1].length <= MAX_VALOR);
    if (!Number.isInteger(d.desde) || d.desde < 0 || !Array.isArray(d.mudancas) || d.mudancas.length > MAX_POR_VEZ || !d.mudancas.every(valida)) return null;
    return v => v.sincronizar({ criar: d.criar === true, desde: d.desde, mudancas: d.mudancas, quem: eTexto(d.quem, 64) ? d.quem : '', rotulos: d.rotulos && typeof d.rotulos === 'object' ? d.rotulos : {} });
  },
  '/api/avisos'(d, site) {
    const p = { acao: d.acao, site, pessoa: d.pessoa };
    if (d.acao === 'ligar') { p.aparelho = limparAparelho(d.aparelho); p.noJapao = d.noJapao === true; if (!p.aparelho || !eTexto(d.pessoa, 64)) return null; }
    else if (d.acao === 'desligar') { if (!eTexto(d.endpoint, 1000)) return null; p.endpoint = d.endpoint; }
    else if (d.acao === 'loja') { if (!eTexto(d.pessoa, 64) || !eTexto(d.loja, 80) || !d.loja.trim() || !Number.isInteger(d.m) || d.m < 0 || d.m > 1000) return null; p.loja = d.loja; p.m = d.m; }
    else if (d.acao !== 'chave') return null;
    return v => v.avisos(p);
  },
};
export default {
  async fetch(pedido, env, ctx) {
    const u = new URL(pedido.url), ler = Object.hasOwn(CAMINHOS, u.pathname) && CAMINHOS[u.pathname]; if (!ler) return new Response('Não encontrado', { status: 404 });
    // Exigir JSON impede que outro site mande dados pelo navegador da família.
    if (pedido.method !== 'POST' || !/^application\/json/i.test(pedido.headers.get('content-type') || '')) return json({ erro: 'pedido' }, 405);
    let d;
    try { const texto = await pedido.text(); if (texto.length > MAX_CORPO) return json({ erro: 'tamanho' }, 413); d = JSON.parse(texto); } catch { return json({ erro: 'pedido' }, 400); }
    const fazer = CODIGO.test(d?.codigo) && ler(d, u.origin); if (!fazer) return json({ erro: 'pedido' }, 400);
    const { status, ...resposta } = await fazer(ctx.exports.Viagem.getByName(d.codigo));
    return json(resposta, status);
  },
};
