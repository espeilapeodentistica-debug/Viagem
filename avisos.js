'use strict';
// Avisos no celular, mesmo com o app fechado, e as lojas por perto que têm algo que alguém da família quer.
// Só define funções e liga os botões dele (app.js e familia.js carregam depois). Quem decide e envia é servidor/avisos.js; quem mostra é o sw.js.

// ---------- ligar e desligar neste celular ----------
// "viagem-avisos" guarda com que viagem, pessoa e endereço este celular foi inscrito.
let ligados = null, chaveDeAvisos = null, mexendoAvisos = false, recadoAvisos = '';
const pedirAviso = (codigo, corpo) => buscarJson('api/avisos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo, ...corpo }) }, 20000);
const guardarLigados = v => { ligados = v; if (v) gravar('viagem-avisos', v); else localStorage.removeItem('viagem-avisos'); };
const eIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const peloIcone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const sabeAvisar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const emBytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const emTexto = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const comPrazo = (p, ms) => Promise.race([p, new Promise((_, nao) => setTimeout(() => nao(new Error('prazo')), ms))]);

// A chave pública da viagem é buscada antes do toque: o iPhone só aceita o pedido logo depois dele.
async function buscarChaveDeAvisos() {
  const c = S.familia?.codigo; if (!c || !sabeAvisar()) return null;
  if (chaveDeAvisos?.codigo !== c) chaveDeAvisos = { codigo: c, chave: (await pedirAviso(c, { acao: 'chave' })).chave };
  return chaveDeAvisos.chave;
}
async function inscrever() {
  const f = S.familia, chave = await buscarChaveDeAvisos(), reg = await comPrazo(navigator.serviceWorker.ready, 15000);
  let i = await reg.pushManager.getSubscription();
  if (i && i.options?.applicationServerKey && emTexto(i.options.applicationServerKey) !== chave) { await i.unsubscribe(); i = null; }   // era de outra viagem
  i ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: emBytes(chave) });
  const novo = { codigo: f.codigo, pessoa: f.eu, endpoint: i.endpoint, noJapao: !foraDoFuso() };
  await pedirAviso(f.codigo, { acao: 'ligar', pessoa: f.eu, noJapao: novo.noJapao, aparelho: i.toJSON() });
  if (S.familia?.codigo === f.codigo) guardarLigados({ ...novo, em: Date.now() });
}
async function ligarAvisos() {
  if (mexendoAvisos) return; mexendoAvisos = true; recadoAvisos = 'Ligando…'; desenharAvisos();
  try {
    const p = await Notification.requestPermission();
    if (p === 'denied') recadoAvisos = eIphone() ? 'Os avisos estão bloqueados. No iPhone, abra Ajustes, Notificações, OHANA, e permita.' : 'Os avisos estão bloqueados. Toque e segure o ícone do app, abra as informações dele e permita as notificações.';
    else if (p !== 'granted') recadoAvisos = 'Para receber os avisos, toque em Ligar avisos e depois em Permitir.';
    else { await inscrever(); recadoAvisos = ''; }
  } catch { recadoAvisos = 'Não consegui ligar os avisos agora. Confira a internet e tente de novo.'; }
  mexendoAvisos = false; desenharAvisos();
}
// Primeiro no celular, que funciona até sem internet; o servidor esquece o endereço agora ou no próximo envio.
async function desligarAvisos() {
  const era = ligados; guardarLigados(null); recadoAvisos = ''; desenharAvisos(); if (!era) return;
  try { const reg = await comPrazo(navigator.serviceWorker.ready, 15000); await (await reg.pushManager.getSubscription())?.unsubscribe(); } catch { }
  await pedirAviso(era.codigo, { acao: 'desligar', endpoint: era.endpoint }).catch(() => {});
}
// Ao abrir o app: o celular pode ter trocado o endereço, a pessoa pode ter chegado ao Japão ou saído da viagem.
async function conferirAvisos() {
  const f = S.familia; if (!ligados || mexendoAvisos) return;
  if (ligados.codigo !== f?.codigo) return desligarAvisos();
  if (!sabeAvisar() || Notification.permission !== 'granted') { guardarLigados(null); return desenharAvisos(); }
  mexendoAvisos = true;
  try {
    const i = await (await comPrazo(navigator.serviceWorker.ready, 15000)).pushManager.getSubscription();
    if (i?.endpoint !== ligados.endpoint || ligados.pessoa !== f.eu || ligados.noJapao !== !foraDoFuso() || Date.now() - ligados.em > 24 * UMA_HORA) await inscrever();
  } catch { }   // sem internet: confere na próxima vez
  mexendoAvisos = false;
}
function desenharAvisos() {
  const caixa = $('#avisos-caixa'), convite = $('#avisos-convite'); let tela = '';
  if (caixa) {
    const recado = recadoAvisos ? `<p class="aviso" role="status">${esc(recadoAvisos)}</p>` : '';
    if (ligados) tela = `<h3>${icone('avisos')}Avisos ligados</h3><p>Este celular recebe o ponto de encontro, um lembrete antes do horário e as mudanças do roteiro de hoje e de amanhã.${S.familia?.quer ? '' : ' Para saber quando alguém passar perto de uma loja da sua lista, ligue também em Compras.'}</p>${recado}<button type="button" data-avisos="desligar">${icone('sem-avisos')}Desligar avisos</button>`;
    else {
      const so = sabeAvisar() ? '' : eIphone() ? peloIcone() ? 'Para receber avisos, atualize o iPhone: é preciso ter o iOS 16.4 ou mais novo.' : 'No iPhone, os avisos chegam só com o app na Tela de Início. Coloque o app lá, abra por ele e ligue os avisos aqui.' : 'Este navegador não recebe avisos. No Android, abra o app pelo Chrome.';
      tela = `<h3>${icone('avisos')}Avisos neste celular</h3><p>${so || 'Chegam mesmo com o app fechado: ponto de encontro marcado ou mudado, um lembrete antes do horário e mudança no roteiro de hoje ou de amanhã.'}</p>${recado}${so ? podePorIcone() ? `<button type="button" data-icone="ver">${icone('tela-inicio')}Ver como colocar</button>` : '' : `<button type="button" data-avisos="ligar"${mexendoAvisos ? ' disabled' : ''}>${icone('avisos')}Ligar avisos</button>`}`;
    }
    if (caixa.tela !== tela) caixa.innerHTML = caixa.tela = tela;
  }
  if (convite) convite.hidden = !S.familia || !!ligados || !sabeAvisar();
  $('#quer-avisos').hidden = !S.familia?.quer || !!ligados;
}

// ---------- ao tocar em um aviso ----------
function abrirAviso(para) {
  const loja = /^#loja=(.+)/.exec(para)?.[1];
  if (para === '#encontros') { irPara('mapa'); abrirEncontros(); }
  else if (para === '#roteiro') { irPara('roteiro'); abrirParte('dias'); $('#aba-roteiro').scrollTop = 0; }
  else if (loja) { let nome = ''; try { nome = decodeURIComponent(loja); } catch { return; } if (lojaPerto(nome).estado === 'tem') verLoja(nome); else irPara('compras'); }
}
function lerEndereco() {
  if (!/^#(encontros$|roteiro$|loja=)/.test(location.hash)) return;
  const para = location.hash; history.replaceState(null, '', location.pathname); abrirAviso(para);
}

// ---------- o que cada um quer comprar: "quer:<pessoa>|<item>" ----------
// Cada lista continua no celular do dono. Só se ele ligar, a família recebe o produto e a loja do que falta comprar.
// S.familia.quer: ligado neste celular. S.familia.quis: os itens que este celular mandou, para não apagar os de outro celular da mesma pessoa.
function acertarDesejos() {
  const f = S.familia; if (!f) return false;
  const quero = new Map(f.quer ? pendentes().filter(c => c.loja?.trim() && c.item?.trim() && !c.oculto).slice(0, 150).map(c => [`quer:${f.eu}|${c.id}`, { item: c.item.trim().slice(0, 80), loja: c.loja.trim().slice(0, 80) }]) : []);
  let mudou = false;
  for (const id of f.quis || []) { const k = `quer:${f.eu}|${id}`; if (!quero.has(k) && k in f.itens) { delete f.itens[k]; mudou = true; } }
  for (const [k, v] of quero) {
    const tem = k in f.itens && JSON.parse(f.itens[k]); if (tem && tem.item === v.item && tem.loja === v.loja) continue;
    f.itens[k] = JSON.stringify({ ...v, por: f.nome, em: Date.now() }); mudou = true;
  }
  f.quis = [...quero.keys()].map(k => separar(k)[1]);
  return mudou;
}
function desejosDaFamilia() {   // dos outros
  const f = S.familia; if (!f) return [];
  return itensDaFamilia('quer').map(v => { const [de] = separar(v.id); return { de, nome: f.pessoas[de], item: textoDe(v.item, 80).trim(), loja: textoDe(v.loja, 80).trim() }; })
    .filter(v => v.de !== f.eu && v.nome && Object.hasOwn(f.pessoas, v.de) && v.item && v.loja);
}
const lojasDaFamilia = () => semRepetir(desejosDaFamilia().map(d => d.loja));
// "Na sua lista: tinta. Ana quer: caderno, caneta."
function quemQuer(loja) {
  const meus = pendentes().filter(c => mesmaLoja(c.loja, loja)).map(c => c.item), outros = new Map();
  for (const d of desejosDaFamilia()) if (mesmaLoja(d.loja, loja)) outros.set(d.nome, [...(outros.get(d.nome) || []), d.item]);
  return { meus, outros: [...outros].map(([nome, itens]) => `${nome} quer: ${itens.join(', ')}`), texto: [meus.length && `Na sua lista: ${meus.join(', ')}`, ...[...outros].map(([nome, itens]) => `${nome} quer: ${itens.join(', ')}`)].filter(Boolean).join('. ') };
}
function desenharDesejos() {
  const f = S.familia; $('#quer-caixa').hidden = !f; $('#c-oculto-caixa').hidden = !f?.quer; if (!f) return;
  $('#quer').checked = !!f.quer;
  $('#so-minha').textContent = f.quer ? 'Só você muda esta lista. A família vê o produto e a loja do que falta comprar.' : 'Só você vê esta lista.';
}
let lojasVistasDaFamilia = '';
function conferirLojasDaFamilia() {   // chegou um desejo novo: procura a loja dele nesta cidade
  const ls = lojasDaFamilia().join('|'); if (ls === lojasVistasDaFamilia) return;
  lojasVistasDaFamilia = ls; if (ls) verificarLojas();
}

// ---------- loja por perto ----------
const PERTO_DA_LOJA = 200, SILENCIO = 3 * UMA_HORA;
let lojaNaTela = '', lojasAvisadas = null;   // { m: {loja: hora do aviso na tela}, f: {loja: hora do aviso para a família} }
// A filial mais próxima, em qualquer cidade já procurada.
function filialPerto(loja) {
  const fim = `|${loja.trim().toLowerCase()}`;
  return Object.entries(cacheLojas).filter(([k, v]) => k.endsWith(fim) && v.itens).flatMap(([, v]) => v.itens).map(i => ({ ...i, m: Math.round(metros(eu, i)) })).sort((a, b) => a.m - b.m)[0];
}
const fecharPorPerto = () => { lojaNaTela = ''; $('#por-perto').hidden = true; };
function verPorPerto() {
  if (!eu) return;
  lojasAvisadas ||= { m: {}, f: {}, ...ler('viagem-lojas-avisadas', {}) };
  const agoraMesmo = Date.now(), quieta = (onde, l) => agoraMesmo - (lojasAvisadas[onde][l.toLowerCase()] || 0) < SILENCIO;
  const perto = semRepetir([...lojasPedidas(), ...lojasDaFamilia()]).map(loja => ({ loja, ...filialPerto(loja) })).filter(l => l.m <= PERTO_DA_LOJA).sort((a, b) => a.m - b.m);
  for (const l of perto) {
    const k = l.loja.toLowerCase();
    // Quem quer algo daqui recebe um aviso no celular, se esta pessoa também participa.
    if (S.familia?.quer && !quieta('f', l.loja) && quemQuer(l.loja).outros.length) {
      lojasAvisadas.f[k] = agoraMesmo;
      pedirAviso(S.familia.codigo, { acao: 'loja', pessoa: S.familia.eu, loja: l.loja, m: l.m }).catch(() => { lojasAvisadas.f[k] = Date.now() - SILENCIO + 6e4; });   // sem internet: tenta de novo daqui a um minuto
    }
  }
  if (lojaNaTela) { const f = filialPerto(lojaNaTela); if (!(f?.m <= 2 * PERTO_DA_LOJA)) fecharPorPerto(); }
  const l = !lojaNaTela && perto.find(x => !quieta('m', x.loja));
  if (l) {
    lojaNaTela = l.loja; lojasAvisadas.m[l.loja.toLowerCase()] = agoraMesmo;
    $('#por-perto').innerHTML = `<p><strong>${esc(l.loja)}</strong> a ${textoDist(l.m)}. ${esc(quemQuer(l.loja).texto)}.</p><button type="button" data-perto="ver">Ver no mapa</button><button type="button" data-perto="fechar">Fechar</button>`; $('#por-perto').hidden = false;
  }
  for (const onde of ['m', 'f']) for (const [k, t] of Object.entries(lojasAvisadas[onde])) if (agoraMesmo - t > SILENCIO) delete lojasAvisadas[onde][k];
  gravar('viagem-lojas-avisadas', lojasAvisadas);
}

addEventListener('DOMContentLoaded', () => {   // depois do app.js e do familia.js
  ligados = ler('viagem-avisos', null); desenharAvisos(); desenharDesejos(); conferirAvisos();
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-avisos]')?.dataset.avisos; if (!o) return;
    if (o === 'desligar') return desligarAvisos();
    if (o === 'ir') { $('#encontros').close(); irPara('roteiro'); abrirParte('dias'); return $('#avisos-caixa')?.scrollIntoView({ block: 'center' }); }
    ligarAvisos();
  });
  document.addEventListener('aba', e => { if (e.detail === 'roteiro' && !ligados) buscarChaveDeAvisos().catch(() => {}); });
  document.addEventListener('familia-mudou', () => { conferirAvisos(); desenharAvisos(); desenharDesejos(); conferirLojasDaFamilia(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirAvisos(); });
  document.addEventListener('posicao', verPorPerto);
  $('#quer').onchange = e => { S.familia.quer = e.target.checked; salvar(); desenhar(); desenharDesejos(); desenharAvisos(); };
  $('#por-perto').onclick = e => {
    const o = e.target.closest('[data-perto]')?.dataset.perto; if (!o) return; const loja = lojaNaTela, f = filialPerto(loja); fecharPorPerto();
    if (o === 'ver' && f) mostrarFilial(loja, f);
  };
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.abrir) abrirAviso(e.data.abrir); if (e.data?.atualizar) sincronizar(); });
  addEventListener('hashchange', lerEndereco); lerEndereco(); conferirLojasDaFamilia();
});
// A filial por perto pode ser de outra cidade do app (ela está em Shibuya e o app, em Tóquio): só leva o mapa até lá.
function mostrarFilial(loja, f) {
  irPara('mapa'); mexeu = true;
  if (lojaPerto(loja).itens?.slice(0, 3).some(i => i.lat === f.lat && i.lon === f.lon)) { filtro = 'todos'; if (!semRepetir([...lojasPedidas(), ...lojasDaFamilia()]).some(x => mesmaLoja(x, loja))) lojaVista = loja; return escolher(`loja|${f.lat},${f.lon}`, true); }
  abrirQuadro('fechado'); mapa?.easeTo({ center: [f.lon, f.lat], zoom: Math.max(mapa.getZoom(), 17) });
}
