// Viagem em família: um código, o mesmo mapa e roteiro em todos os celulares. A lista de compras continua no aparelho:
// só o produto e a loja saem dele, e só se a pessoa ligar (avisos.js).
// Cada coisa dividida é um registro "tipo:id". S.familia.base guarda o último valor combinado com o servidor;
// o que está diferente dela ainda precisa ser enviado, e por isso as mudanças feitas sem internet não se perdem.
'use strict';
const LETRAS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // sem 0, 1, I e O, que se confundem
const novoCodigo = () => [...crypto.getRandomValues(new Uint8Array(10))].map(n => LETRAS[n & 31]).join('');
const mostrarCodigo = c => `${c.slice(0, 5)}-${c.slice(5)}`;
// Aceita também a mensagem inteira do convite, colada no campo.
const lerCodigo = t => { const c = (t.match(/#entrar=([\w-]+)/)?.[1] || t.match(/\b[\w]{5}-[\w]{5}\b/)?.[0] || t).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[1I]/g, 'L'); return /^[2-9A-HJ-NP-Z]{10}$/.test(c) ? c : ''; };
const mudouFamilia = () => document.dispatchEvent(new Event('familia-mudou'));

// ---------- registros ----------
// limpar: valida o que chega e devolve sempre a mesma forma. aplicar: põe no app (valor nulo = apagado).
const separar = id => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
const DIVIDIDO = {
  cidade: {
    limpar: (v, id) => idValido(id) && !CIDADES.some(c => c.id === id) ? limparCidade(v) : null,
    aplicar(id, v) { const c = S.cidades.find(x => x.id === id); if (c) Object.assign(c, v); else S.cidades.push({ id, ...v, lugares: [] }); },
  },
  dia: {
    limpar: (v, id) => idValido(id) ? limparDia(v) : null,
    aplicar(id, v) {
      const d = S.dias.find(x => x.id === id);
      if (!v) { S.dias = S.dias.filter(x => x !== d); if (dia === d) dia = undefined; return; }
      if (d) return Object.assign(d, v);
      const igual = S.dias.find(x => !(`dia:${x.id}` in S.familia.base) && JSON.stringify(limparDia(x)) === JSON.stringify(v));   // os dois anotaram o mesmo dia
      if (!igual) return S.dias.push({ id, ...v });
      if (S.aqui?.dia === igual.id) S.aqui.dia = id;
      igual.id = id;
    },
  },
  extra: {
    limpar: (v, id) => { const [c, nome] = separar(id); return idValido(c) && nome ? limparLugar(v) : null; },
    aplicar(id, v) {
      const [c, nome] = separar(id), l = (S.extras[c] ||= []).find(x => x.nome === nome);
      if (!v) S.extras[c] = S.extras[c].filter(x => x !== l); else if (l) Object.assign(l, v); else S.extras[c].push({ nome, ...v });
    },
  },
  visto: { limpar: (v, id) => id.includes('|') ? 1 : null, aplicar(id, v) { if (v) S.vistos[id] = 1; else delete S.vistos[id]; } },
  fora: { limpar: (v, id) => eDaLista(id) ? null : limparExcluido(v, id), aplicar(id, v) { if (v) { S.fora[id] = v; if (escolhido === id) escolhido = null; } else delete S.fora[id]; } },   // lugares excluídos do mapa; some também de quem estava com ele aberto
  pessoa: { limpar: (v, id) => idValido(id) && textoDe(v, 40).trim() || null, aplicar(id, v) { if (v) S.familia.pessoas[id] = v; else delete S.familia.pessoas[id]; } },
};
function registros() {
  const r = {}, por = (tipo, id, v) => { const k = `${tipo}:${id}`, limpo = DIVIDIDO[tipo].limpar(v, id); if (limpo && k.length <= 600) r[k] = JSON.stringify(limpo); };
  for (const c of S.cidades) por('cidade', c.id, c);   // antes dos dias, que dependem delas
  for (const [id, nome] of Object.entries(S.familia.pessoas)) por('pessoa', id, nome);
  for (const d of S.dias) por('dia', d.id, d);
  for (const [c, ls] of Object.entries(S.extras)) for (const l of ls) por('extra', `${c}|${l.nome}`, l);
  for (const k of Object.keys(S.vistos)) por('visto', k, 1);
  for (const [k, v] of Object.entries(S.fora)) por('fora', k, v);
  return Object.assign(r, S.familia.itens);
}
// O que falta enviar, em porções que o servidor aceita.
function porEnviar(tem, base) {
  const mud = []; let tamanho = 0;
  for (const k of new Set([...Object.keys(tem), ...Object.keys(base)])) {
    const v = tem[k] ?? null; if (v === (base[k] ?? null)) continue;
    tamanho += (k.length + (v?.length || 4)) * 2; if (mud.length === 300 || mud.length && tamanho > 8e5) break;
    mud.push([k, v]);
  }
  return mud;
}
// Junta a resposta do servidor. antes: como estava ao enviar; o que mudou no celular nesse meio-tempo vale e vai na próxima vez.
function receber(r, antes, enviado) {
  const f = S.familia, agora = registros(), foi = new Set(enviado.map(([k]) => k)); let mudou = false, andou = false;
  for (const [k, v] of enviado) if (v === null) delete f.base[k]; else f.base[k] = v;
  for (const [k, v] of r.registros) {
    const i = k.indexOf(':'), tipo = k.slice(0, i), id = k.slice(i + 1), meu = Object.hasOwn(DIVIDIDO, tipo) && DIVIDIDO[tipo]; let limpo = null;
    if (v !== null) { try { limpo = JSON.parse(v); if (meu) limpo = meu.limpar(limpo, id); } catch { } if (!limpo) continue; }
    else if (tipo === 'cidade' || tipo !== 'dia' && !foi.has(k) && k in agora && agora[k] !== f.base[k]) continue;   // apagado lá, mas este celular tem o seu para somar
    const novo = limpo === null ? undefined : JSON.stringify(limpo);
    if (novo === undefined) delete f.base[k]; else f.base[k] = novo;
    if (agora[k] !== antes[k] || agora[k] === novo) continue;
    if (meu) meu.aplicar(id, limpo); else if (novo === undefined) delete f.itens[k]; else f.itens[k] = novo;
    if (tipo === 'onde' || tipo === 'foto') andou = true; else mudou = true;   // a posição muda toda hora: só o mapa se redesenha
  }
  f.n = r.versao;
  if (enviado.length || r.registros.length) gravar('viagem', S);
  if (mudou) { desenhar(); mudouFamilia(); } else if (andou) desenharPessoas();
}

// ---------- conversa com o servidor ----------
// O nome da cidade vai junto com o dia, porque o servidor não conhece as cidades prontas e precisa dele para o aviso.
function rotulosDosDias(enviado, base) {
  const ids = enviado.filter(([k]) => k.startsWith('dia:')).flatMap(([k, v]) => [v, base[k]]).filter(Boolean).map(v => JSON.parse(v).cidade);
  return Object.fromEntries(ids.map(cidade).filter(Boolean).map(c => [c.id, c.nome.slice(0, 60)]));
}
const pedir = (corpo, opcoes) => buscarJson('api/viagem', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), ...opcoes }, 20000);
let conversa = null, repetir = false, relogio = 0, atualizado = 0, falhou = '';
function sincronizar(opcoes) {
  if (!S.familia) return Promise.resolve();
  if (conversa) { repetir = true; return conversa; }
  return conversa = conversar(opcoes).finally(() => { conversa = null; desenharFamilia(); if (repetir) { repetir = false; sincronizar(); } });
}
async function conversar(opcoes) {
  try {
    for (let vez = 0; vez < 30; vez++) {
      const s = S, f = S.familia, antes = registros(), enviado = porEnviar(antes, f.base);
      const r = await pedir({ codigo: f.codigo, desde: f.n, mudancas: enviado, quem: f.eu, rotulos: rotulosDosDias(enviado, f.base) }, opcoes);
      if (S !== s || S.familia !== f) { repetir = true; return; }   // os dados foram trocados no meio: começa de novo com os atuais
      receber(r, antes, enviado); atualizado = Date.now(); falhou = '';
      if (!porEnviar(registros(), f.base).length) return;
    }
  } catch (e) { falhou = e.message === '404' ? 'sumiu' : e.message === '413' ? 'cheia' : 'rede'; }
}
globalThis.aoSalvar = () => { if (!S.familia) return; if (acertarDesejos()) gravar('viagem', S); clearTimeout(relogio); relogio = setTimeout(sincronizar, 800); };
setInterval(() => { if (!document.hidden) sincronizar(); }, 30000);
addEventListener('online', () => sincronizar());
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); else if (S.familia && porEnviar(registros(), S.familia.base).length) sincronizar({ keepalive: true }); });
// O app aberto em outra aba deste aparelho gravou: usa os dados dela, para uma não desfazer a outra.
addEventListener('storage', e => {
  if (e.key !== 'viagem' || !e.newValue) return;
  S = { ...VAZIO, ...ler('viagem', {}) }; dia = S.dias.find(d => d.id === dia?.id); atual = cidade(atual.id) || atual; desenhar(); desenharFamilia(); mudouFamilia();
});

// ---------- para as outras partes do app ----------
// Tipo em letras minúsculas, só dele; id com até 580 letras; objeto com até 20 mil letras em JSON. Quem lê confere os campos e usa esc().
const familia = {
  ativa: () => !!S.familia,
  eu: () => S.familia?.eu, nome: () => S.familia?.nome,
  guardar(tipo, id, v) {
    const f = S.familia, k = `${tipo}:${id}`; if (!f || Object.hasOwn(DIVIDIDO, tipo) || !/^[a-z]{1,20}:[^]{1,580}$/.test(k)) return false;
    if (v == null) delete f.itens[k];
    else { const t = JSON.stringify({ ...v, por: f.nome, em: Date.now() }); if (t.length > 20000) return false; f.itens[k] = t; }
    salvar(); mudouFamilia(); return true;
  },
  lista: itensDaFamilia,   // juntos.js
};

// ---------- tela ----------
const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function situacao() {
  const falta = porEnviar(registros(), S.familia.base).length;
  if (falhou === 'sumiu') return 'Não achei esta viagem no servidor. O que está neste celular continua guardado.';
  if (falhou === 'cheia') return 'A viagem está cheia: as últimas mudanças ficaram só neste celular.';
  if (falhou) return falta ? 'Sem conexão. Suas mudanças estão guardadas e vão para a família quando a internet voltar.' : 'Sem conexão. Você está vendo a última versão guardada.';
  return atualizado ? `Atualizado às ${hora(atualizado)}.` : 'Atualizando…';
}
let telaFamilia = '';
function desenharFamilia() {
  const f = S.familia, nomes = f && Object.entries(f.pessoas).map(([id, n]) => id === f.eu ? `${n} (você)` : n).sort((a, b) => a.localeCompare(b, 'pt'));
  const tela = f ? `<h2>${icone('familia')}Viagem em família</h2><p id="familia-pessoas">${esc(nomes.join(', '))}</p><div class="minha-foto"></div>
    <p class="codigo"><span>Código</span><b>${mostrarCodigo(f.codigo)}</b></p><button type="button" class="principal" data-familia="convidar">${icone('convidar')}Convidar</button>
    <p id="msg-convite" class="aviso" role="status" hidden></p><p>Quem abre o convite começa no modo simples, com quatro botões grandes.</p><p>No mapa, marque o ponto de encontro e dê um coração nos passeios que você quer fazer. Os mais queridos aparecem primeiro.</p><div id="avisos-caixa"></div><p id="familia-situacao"></p><button type="button" data-familia="sair">${icone('sair')}Sair da viagem</button>`
    : `<h2>${icone('familia')}Viagem em família</h2><p>O mapa e o roteiro ficam iguais no celular de todos. A lista de compras continua só sua.</p>
    <button type="button" class="principal" data-familia="criar">${icone('criar')}Criar a viagem da família</button><button type="button" data-familia="entrar">${icone('entrar')}Tenho um código</button>`;
  if (tela !== telaFamilia) $('#familia-caixa').innerHTML = telaFamilia = tela;   // só redesenha o que mudou, para não tirar o foco
  if (f) $('#familia-situacao').textContent = situacao();
  desenharAvisos(); if (f) desenharMinhaFoto();
  $('#so-minha').hidden = !f; $('#btn-tenho-codigo').hidden = !!f;
  $('#sobre-dados').textContent = f ? 'Sua lista de compras fica neste celular; o produto e a loja só vão para a família se você ligar isso na aba Compras. O roteiro, os lugares e as visitas da família ficam também no servidor do app, para chegar a todos. Copie o texto e guarde em uma nota, ou cole aqui um texto salvo: ele é somado, sem apagar nada.'
    : 'O roteiro e as compras ficam guardados só neste celular. Copie o texto e guarde em uma nota, ou cole aqui um texto salvo para recuperar. Uma lista só de compras é somada à sua, sem apagar nada.';
}
let criando = false;
function abrirEntrada(criar, codigo = '') {
  criando = criar; avisar('#msg-familia', '');
  $('#entrar-titulo').textContent = criar ? 'Criar a viagem da família' : 'Entrar na viagem da família';
  const usado = S.dias.length || Object.keys(S.extras).length;   // já há algo neste celular
  $('#f-explica').textContent = !criar && !usado ? 'Escreva seu nome e toque em Entrar. O mapa e o roteiro da família aparecem aqui. Sua lista de compras é só sua.' : criar ? 'O roteiro e os lugares deste celular passam para a viagem. Quem tiver o código pode ver e mudar o roteiro, então mande só para a família.' : 'O roteiro e os lugares que já estão neste celular são somados aos da família. Sua lista de compras continua só sua.';
  $('#f-com-codigo').hidden = criar || !!codigo;   // pelo link, o código já veio: falta só o nome
  $('#f-codigo').required = !criar; $('#f-codigo').value = codigo; $('#form-familia button').textContent = criar ? 'Criar' : 'Entrar';
  $('#entrar').showModal();
}
$('#form-familia').onsubmit = async e => {
  e.preventDefault(); const nome = $('#f-nome').value.trim(), codigo = criando ? novoCodigo() : lerCodigo($('#f-codigo').value), botao = $('#form-familia button');
  if (!nome) return avisar('#msg-familia', 'Escreva seu nome.');
  if (!codigo) return avisar('#msg-familia', 'Confira o código: são 10 letras e números.');
  botao.disabled = true; avisar('#msg-familia', criando ? 'Criando…' : 'Entrando…');
  try {
    const r = await pedir({ codigo, criar: criando, desde: 0, mudancas: [] });
    if (!criando) { for (const [c, ls] of Object.entries(S.extras)) S.extras[c] = ls.filter(l => !S.fora[`${c}|${l.nome}`]); S.fora = Object.fromEntries(Object.entries(S.fora).filter(([k]) => eDaLista(k))); }   // o que ela excluiu sozinha não some do mapa dos outros
    S.familia = { codigo, eu: '', nome, n: 0, base: {}, pessoas: {}, itens: {} };
    for (const ls of Object.values(S.extras)) for (const l of ls) if (l.dica === 'Adicionado por você.') Object.assign(l, { dica: '', por: nome });
    receber(r, registros(), []);
    // Mesmo nome é a mesma pessoa, em outro celular ou de volta à viagem.
    const f = S.familia, ja = Object.entries(f.pessoas).find(([, n]) => simples(n) === simples(nome));
    f.eu = ja ? ja[0] : novoId(); f.nome = ja ? ja[1] : nome; f.pessoas[f.eu] = f.nome;
    salvar(); $('#entrar').close(); atualizado = Date.now(); falhou = '';
    const p = diaPadrao(), convidada = !criando && $('#escolha').open && primeiraVezAberta;
    if ($('#escolha').open && p) { $('#escolha').close(); trocar(cidade(p.cidade), p); } else desenhar();
    desenharFamilia(); mudouFamilia(); sincronizar(); if (convidada) globalThis.aoEntrarConvidada?.();   // facil.js
  } catch (erro) { avisar('#msg-familia', erro.message === '404' && !criando ? 'Não achei uma viagem com esse código. Confira com quem mandou.' : 'Não consegui falar com o servidor agora. Confira a internet e tente de novo.'); }
  botao.disabled = false;
};
async function convidar() {
  const c = S.familia.codigo, link = `${location.origin}${location.pathname}#entrar=${c}`;
  const text = `OHANA, o app da nossa viagem ao Japão.\nToque aqui, escreva seu nome e pronto: ${link}\nPara abrir de novo, toque neste mesmo link.\n\nSe quiser o ícone no iPhone, que também traz os avisos: abra o link no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Na primeira vez, o ícone pede este código: ${mostrarCodigo(c)}`;
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); avisar('#msg-convite', 'Convite copiado. Cole na conversa da família.'); }
  catch { avisar('#msg-convite', 'Mande o código acima para a família.'); }
}
$('#familia-caixa').onclick = e => {
  const o = e.target.closest('[data-familia]')?.dataset.familia; if (!o) return;
  if (o === 'convidar') return convidar();
  if (o !== 'sair') return abrirEntrada(o === 'criar');
  $('#sair-codigo').textContent = mostrarCodigo(S.familia.codigo); $('#sair').showModal();
};
$('#btn-tenho-codigo').onclick = () => abrirEntrada(false);
$('#btn-familia-fechar').onclick = () => $('#entrar').close();
$('#btn-ficar').onclick = () => $('#sair').close();
$('#btn-sair').onclick = () => {
  const f = S.familia; pedir({ codigo: f.codigo, desde: f.n, mudancas: [[`pessoa:${f.eu}`, null], ...Object.keys(f.itens).filter(k => k.startsWith(`quer:${f.eu}|`) || [`onde:${f.eu}`, `foto:${f.eu}`].includes(k)).slice(0, 250).map(k => [k, null])] }, { keepalive: true }).catch(() => {});
  S.familia = null; salvar(); $('#sair').close(); desenhar(); desenharFamilia(); mudouFamilia();
};

// A versão anterior do app guardou sem entender os lugares que a família excluiu: agora eles valem.
{ const guardados = Object.keys(S.familia?.itens || {}).filter(k => k.startsWith('fora:'));
  for (const k of guardados) { const id = k.slice(5), v = limparExcluido(JSON.parse(S.familia.itens[k]), id); delete S.familia.itens[k]; if (v) S.fora[id] = v; }
  if (guardados.length) { salvar(); desenhar(); } }
desenharFamilia(); sincronizar();
// Link do convite: o código sai do endereço assim que é lido.
const convite = lerCodigo(location.hash.match(/^#entrar=(.+)/)?.[1] || '');
if (convite) { history.replaceState(null, '', location.pathname); if (!S.familia) abrirEntrada(false, mostrarCodigo(convite)); }
