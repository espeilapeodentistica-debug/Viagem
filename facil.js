'use strict';
// Modo simples, para quem se perde com muitos botões: a tela inicial tem quatro, e "Voltar ao início" fica sempre no mesmo lugar.
// Cada celular tem o seu modo. Quem entra pelo convite começa no simples. O visual está no fim do style.css, em body.facil.
const MODO = 'viagem-modo';   // 'simples', 'completo' ou nada: a pessoa ainda não escolheu
const noSimples = () => document.body.classList.contains('facil');

const INICIO = [
  ['hoje', 'O que vamos fazer hoje', () => { seguirViagem(); irPara('hoje'); $('#aba-hoje').scrollTop = 0; }],
  ['mapa', 'Ver o mapa', () => { filtro = 'todos'; escolhido = null; lojaVista = null; irPara('mapa'); desenharLugares(); abrirQuadro('fechado'); localizar(); }],   // na cidade, o mapa já abre onde a pessoa está
  ['banheiro', 'Achar um banheiro', () => { abrirFiltro('perto'); perto.tipo = 'banheiro'; desenharLugares(); }],
  ['familia', 'Onde está a família', () => comFamilia(() => $('#btn-gente').click())],
];
const MAIS = [
  ['encontro', 'Ponto de encontro', () => comFamilia(abrirEncontros)],
  ['dias', 'Roteiro da viagem', () => abrirViagem('dias')],
  ['perto', 'O que tem perto de mim', () => abrirFiltro('perto')],
  ['saque', 'Sacar dinheiro', () => abrirFiltro('saque')],
  ['iene', 'Ver um preço em reais', () => atalho('iene')],
  ['frases', 'Frases em japonês', () => atalho('frases')],
  ['compras', 'Minha lista de compras', () => { abrirSetor(null); irPara('compras'); }],
  ['codigo', 'Ler código de barras', () => atalho('codigo')],
  ['reservas', 'Minhas reservas', () => abrirViagem('reservas')],
  ['mala', 'Minha mala', () => abrirViagem('mala')],
  ['diario', 'Meu diário', () => abrirViagem('diario')],
  ['cidade', 'Escolher outra cidade', () => abrirEscolha()],
  ...(podePorIcone() ? [['tela-inicio', 'Pôr o app na tela do iPhone', () => abrirPassosIcone()]] : []),
];
const atalho = k => ATALHOS.find(([a]) => a === k)[2]();
const comFamilia = f => S.familia ? f() : abrirEntrada(false);
const botoes = ls => ls.map(([k, n]) => `<li><button type="button" data-ir-para="${k}"><span>${icone(k)}</span>${n}</button></li>`).join('');
$('#inicio-botoes').innerHTML = botoes(INICIO); $('#mais-botoes').innerHTML = botoes(MAIS);
for (const [sel, ls] of [['#inicio-botoes', INICIO], ['#mais-botoes', MAIS]]) $(sel).onclick = e => { const k = e.target.closest('[data-ir-para]')?.dataset.irPara; if (k) { document.body.dataset.de = k; ls.find(x => x[0] === k)[2](); } };
$('#btn-mais').onclick = () => { irPara('mais'); $('#aba-mais').scrollTop = 0; };

// ---------- a cidade certa, sem a pessoa precisar escolher ----------
// A do roteiro de hoje; antes da viagem, a do primeiro dia. Sem nada anotado para hoje, a cidade onde ela está.
function seguirViagem() {
  const h = hoje(), ds = diasEmOrdem(), deHoje = ds.filter(d => d.data === h), d = deHoje.find(x => mesmaCidade(cidade(x.cidade), atual)) || deHoje[0] || (ds[0]?.data > h && ds[0]);
  if (d) { if (!mesmaCidade(cidade(d.cidade), atual)) trocar(cidade(d.cidade), d); return; }
  const c = eu && !naCidade() && cidades().filter(x => !cidadeFora(x)).map(x => ({ x, m: metros(x, eu) })).sort((a, b) => a.m - b.m)[0];
  if (c && c.m < 45000 && !mesmaCidade(c.x, atual)) trocar(c.x);
}
function desenharInicio() {
  const nome = S.familia?.nome;
  $('#inicio-titulo').textContent = nome ? `Olá, ${nome}!` : 'Olá!'; $('#inicio-data').textContent = maiuscula(dataBonita(hoje()));
}
const noInicio = () => { if (noSimples() && abaAberta === 'inicio') { seguirViagem(); desenharInicio(); } };
document.addEventListener('familia-mudou', () => { noInicio(); mostrarOferta(); });
document.addEventListener('posicao', noInicio);
document.addEventListener('visibilitychange', () => { if (!document.hidden) noInicio(); });

// ---------- voltar ----------
const aoInicio = () => { irPara('inicio'); noInicio(); };
// O botão Voltar do Android e o gesto do iPhone também levam ao início, em vez de fechar o app.
document.addEventListener('aba', e => { if (noSimples() && e.detail !== 'inicio' && !history.state?.facil) history.pushState({ facil: 1 }, ''); });
addEventListener('popstate', () => { if (!noSimples() || location.hash || abaAberta === 'inicio') return; document.querySelectorAll('dialog[open]').forEach(d => d.close()); aoInicio(); });

// ---------- ligar e desligar ----------
const voltar = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-inicio', innerHTML: `${icone('inicio')}Voltar ao início`, onclick: aoInicio });
// No modo simples o mapa é plano e não gira com os dedos.
function acertarMapa(sim) {
  if (!mapa) return;
  mapa.dragRotate[sim ? 'disable' : 'enable'](); mapa.touchPitch[sim ? 'disable' : 'enable'](); mapa.touchZoomRotate[sim ? 'disableRotation' : 'enableRotation']();
  const quer3d = !sim && !$('#btn-3d').hidden && ler('viagem-vista', '3d') === '3d'; if (em3d === quer3d) return;
  em3d = quer3d; mostrarBotao3d(); predios?.ligar(em3d); pintarPlantas(); vista = null; vistaDeHoje = true;   // o mapa abre de novo na cidade
}
function usarModo(modo) {
  const sim = modo === 'simples'; gravar(MODO, modo); document.body.classList.toggle('facil', sim);
  if (sim) { $('nav').append(voltar); if ($('#escolha').open) $('#escolha').close(); } else voltar.remove();
  acertarMapa(sim); mostrarOferta(); if (sim) aoInicio(); else { abrirParte('dias'); irPara('hoje'); }   // em Viagem, Roteiro: é onde fica o botão que traz o modo simples de volta
}
document.addEventListener('click', e => { const m = e.target.closest('[data-modo]')?.dataset.modo; if (m) usarModo(m); });
// Quem já estava na viagem antes do modo simples: uma pergunta em Hoje, até a pessoa responder.
function mostrarOferta() { $('#hoje-facil').hidden = noSimples() || !S.familia || !!ler(MODO, ''); avisarIcone(); }
// familia.js: `convidada` entrou com o código logo na primeira vez que abriu o app. Depois de entrar, os passos do ícone (instalar.js).
globalThis.aoEntrarNaFamilia = convidada => { if (convidada && !ler(MODO, '')) usarModo('simples'); oferecerIcone(); };

if (ler(MODO, '') === 'simples' || (convite && !ler(MODO, ''))) usarModo('simples');
// O ícone do iPhone não recebe o que foi feito no Safari. Se ele também não trouxe o convite no endereço (instalar.js), pede logo o código.
else if (primeiraVez && !S.familia && !convite && peloIcone()) abrirEntrada(false);
mostrarOferta();
