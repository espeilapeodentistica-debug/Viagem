'use strict';
// Aba "Hoje", a tela inicial: no alto, o mapa da cidade, suave; embaixo, os atalhos, o programa do dia e os passeios mais próximos.
// Funciona sem roteiro. Com ele, mostra em que dia da viagem ela está. Nada é guardado aqui: tudo vem das outras abas.
// No modo simples é a tela "O que vamos fazer hoje". Nos dois modos dá para ir a outro dia e mudar o roteiro dele (dia.js).
const QUANTOS = 4;   // passeios à mostra; os outros ficam no mapa
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const mesmaCidade = (a, b) => !!a && !!b && cidadeMae(a) === cidadeMae(b);   // o bairro conta como a cidade dele

// ---------- atalhos: um toque para o que mais se usa na rua ----------
const abrirFiltro = f => { irPara('mapa'); $(`[data-filtro=${f}]`).click(); };
const abrirViagem = parte => { irPara('roteiro'); abrirParte(parte); $('#aba-roteiro').scrollTop = 0; };
const ATALHOS = [
  ['perto', 'Perto de mim', () => abrirFiltro('perto')],
  ['saque', 'Sacar dinheiro', () => abrirFiltro('saque')],
  ['iene', 'Ienes em reais', () => { irPara('loja'); $('#aba-loja').scrollTop = 0; $('#v-iene').focus(); }],
  ['codigo', 'Ler código', () => $('#btn-codigo').click()],
  ['frases', 'Frases', () => { irPara('loja'); $('#partes [data-parte=frases]').click(); }],
  ['reservas', 'Reservas', () => abrirViagem('reservas')],
  ['mala', 'Mala', () => abrirViagem('mala')],
  ['diario', 'Diário', () => abrirViagem('diario')],
];
$('#atalhos').innerHTML = ATALHOS.map(([k, n]) => `<li><button type="button" data-atalho="${k}">${icone(k)}<span>${n}</span></button></li>`).join('');
$('#atalhos').onclick = e => { const b = e.target.closest('[data-atalho]'); if (b) ATALHOS.find(([k]) => k === b.dataset.atalho)[2](); };
$('#hoje-janela').onclick = () => mapaDoDia();

// ---------- o dia à mostra ----------
// Ver outro dia não troca a cidade do app: isso só acontece quando ela abre o mapa ou um passeio desse dia.
let outroDia = '';   // data à mostra. Vazio é hoje, e continua sendo hoje quando vira a meia-noite
const dataVista = () => { if (outroDia === hoje()) outroDia = ''; return outroDia || hoje(); };
const dataMais = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const nomeDaData = iso => ({ '-1': 'Ontem', 0: 'Hoje', 1: 'Amanhã' })[diasEntre(hoje(), iso)];
// ls: o que está anotado na data. d: o dia do roteiro com a cidade da tela. c: essa cidade; em outro dia, pode não haver.
function diaNaTela() {
  const v = dataVista(), outro = v !== hoje(), ls = diasAnotados().filter(x => x.data === v), cs = ls.filter(x => x.cidade !== SEM_CIDADE);
  const d = cs.find(x => x.cidade === atual.id) || cs.find(x => mesmaCidade(cidade(x.cidade), atual)) || cs[0];
  return { v, outro, ls, d, c: outro ? cidade(d?.cidade) : atual };
}
function verDia(data) { outroDia = data; desenharHoje(); enquadrarHoje(); }
function mapaDoDia() { const { d, c } = diaNaTela(); irPara('mapa'); if (c && c !== atual) trocar(c, d); }
// Chamada por dia.js: mostra o dia guardado. Se ela mudou a cidade de hoje, o app vai junto.
function depoisDeEditar(data, trocou) {
  verDia(data); const { outro, d } = diaNaTela();
  if (trocou && !outro && d && !mesmaCidade(cidade(d.cidade), atual)) trocar(cidade(d.cidade), d);
}
document.addEventListener('aba', e => { if (e.detail === 'hoje') outroDia = ''; });   // entrar na tela, ou tocar de novo em Hoje, é sempre hoje
$('#hoje-escolher').onchange = e => verDia(e.target.value);
$('#hoje-escolher').onclick = e => { if (matchMedia('(pointer: fine)').matches) try { e.target.showPicker(); } catch { /* sem suporte: dá para digitar */ } };   // no iPhone, o toque já abre o calendário

// ---------- programa do dia: reservas e ponto de encontro ----------
function programa(h, outro) {
  const rs = reservas(), fim = r => r.ate || r.data;
  const linha = (r, hora, quando) => ({ hora, titulo: r.titulo, texto: [TIPOS_RESERVA[r.que][0], quando].filter(Boolean).join(' · '), desenho: iconeReserva(r.que), cor: TIPOS_RESERVA[r.que][2], dado: `data-hoje-reserva="${esc(r.id)}"` });
  const doDia = rs.filter(r => r.data && r.data <= h && fim(r) >= h).map(r => linha(r, r.data === h ? r.hora : '', fim(r) > h ? `até ${dataCurta(fim(r))}` : ''));
  const ponto = encontros().filter(p => p.data === (outro ? h : agoraNoJapao().data)).map(p => ({ hora: p.hora, titulo: p.nome, texto: ['Ponto de encontro', faltaPara(p.t)].filter(Boolean).join(' · '), desenho: icone('encontro'), cor: 'destaque', dado: 'data-hoje-encontro' }));
  const ls = [...doDia, ...ponto].sort((a, b) => (a.hora || '00').localeCompare(b.hora || '00'));
  if (ls.length || outro) return { titulo: outro ? 'Programa do dia' : 'Programa de hoje', ls };
  const r = rs.find(x => x.data > h);
  return { titulo: 'Próxima reserva', ls: r ? [linha(r, '', [dataCurta(r.data), r.hora].filter(Boolean).join(', '))] : [] };
}

// ---------- passeios ----------
const passeios = c => !c ? [] : lugaresFixos(c).filter(l => !S.fora[l.chave]).map(l => ({ ...l, m: metros(origem(c), l) })).sort((a, b) => a.m - b.m);
const passeiosDoDia = c => passeios(c).filter(l => !S.vistos[l.chave]).slice(0, QUANTOS);
const CORES_FIGURA = ['azul', 'moca', 'lavanda', 'amarelo'];
// O desenho do carimbo do lugar, sem a moldura.
function figura(l) {
  const f = figuraDe(l);
  return `<svg class="figura" viewBox="0 0 48 48" aria-hidden="true">${FIGURAS[f].map(d => d[0] === '#' ? `<path class="cheio" d="${d.slice(1)}"/>` : `<path d="${circulos(d)}"/>`).join('')}${FURO[f] ? `<path class="furo" d="${circulos(FURO[f])}"/>` : ''}</svg>`;
}

// ---------- contagem ----------
// O dia do primeiro voo, se estiver nas reservas até uma semana antes do primeiro dia do roteiro: a viagem começa nele, não na chegada.
const partida = primeiro => reservas().find(r => r.que === 'voo' && r.data && r.data < primeiro && diasEntre(r.data, primeiro) <= 7)?.data || '';
function contagem(h, sai, primeiro) {
  const ate = diasEntre(h, sai || primeiro.data), chega = diasEntre(h, primeiro.data), onde = cidade(primeiro.cidade).nome;
  if (ate > 1) return `Faltam ${ate} dias para a viagem.`;
  if (ate === 1) return 'A viagem começa amanhã!';
  return `${ate === 0 ? 'A viagem começa hoje! ' : ''}${chega === 1 ? `A chegada a ${onde} é amanhã.` : `Faltam ${chega} dias para chegar a ${onde}.`}`;
}

// ---------- desenho ----------
const por = (sel, html) => { const e = $(sel); if (e.tela !== html) e.innerHTML = e.tela = html; };   // só mexe no que mudou, para não tirar o foco do dedo
const parada = p => `<li><button type="button" ${p.dado}><span class="marca-tipo ${p.cor || ''}">${p.desenho}</span><span class="corpo"><b>${esc(p.titulo)}</b><span class="dist">${p.hora ? `<strong>${esc(p.hora)}</strong> · ` : ''}${esc(p.texto)}</span></span>${p.figura || ''}</button></li>`;
const trilha = (titulo, ls) => ls.length ? `<h3 class="subtitulo">${esc(titulo)}</h3><ol class="trilha">${ls.map(parada).join('')}</ol>` : '';
function desenharHoje() {
  if (!mapaDeFundo()) return;   // desenhada de novo quando ela volta para cá
  const { v, outro, ls, d, c } = diaNaTela(), h = hoje(), ds = diasEmOrdem(), aqui = d && mesmaCidade(cidade(d.cidade), c), qual = nomeDaData(v);
  const faltam = !outro && ds.length ? diasEntre(h, ds[0].data) : 0, sai = faltam > 0 ? partida(ds[0].data) : '';
  por('#hoje-data', qual ? `<b>${qual}</b>, ${esc(dataBonita(v))}` : esc(maiuscula(dataBonita(v)))); $('#btn-hoje').hidden = !outro;
  if ($('#hoje-escolher').value !== v) $('#hoje-escolher').value = v;
  const nomes = outro ? [...new Set(ls.map(nomeDoDia))] : [atual.nome];
  $('#hoje-titulo').textContent = aqui ? `Dia ${diasEntre(ds[0].data, v) + 1} – ${new Intl.ListFormat('pt-BR').format(nomes)}` : outro ? (ls.length ? 'Dia de viagem' : 'Nada anotado ainda') : faltam > 0 ? atual.nome : `Hoje em ${atual.nome}`;
  const varias = new Set(ls.map(x => cidadeMae(cidade(x.cidade)))).size > 1, notas = aqui || !d ? ls.map(x => [varias && nomeDoDia(x), x.nota].filter(Boolean).join(': ')) : [];
  avisar('#hoje-resumo', [!aqui && faltam > 0 && contagem(h, sai, ds[0]), ...notas, outro && !ls.length && 'Toque em “Anotar este dia” para escrever o que vocês vão fazer.'].filter(Boolean).join('\n'));
  $('#hoje-outra').hidden = outro || !d || aqui;
  por('#hoje-outra', !outro && d && !aqui ? `No roteiro, hoje é dia de ${esc(cidade(d.cidade).nome)}. <button type="button" data-hoje-cidade="${esc(d.id)}">Ver ${esc(cidade(d.cidade).nome)}</button>` : '');
  por('#hoje-mudar', (ls.length ? ls : [null]).map(x => `<button type="button" data-hoje-mudar="${esc(x?.id || '')}">${icone('mudar-dia')}${!x ? 'Anotar este dia' : ls.length > 1 ? `Mudar ${esc(nomeDoDia(x))}` : 'Mudar este dia'}</button>`).join(''));

  const prog = programa(v, outro); por('#hoje-programa', trilha(prog.titulo, prog.ls));
  const todos = passeios(c), perto = passeiosDoDia(c), vistos = todos.filter(l => S.vistos[l.chave]).length;
  por('#hoje-lugares', !c ? '' : trilha(!outro && naCidade() ? 'Mais perto de você' : `Passeios em ${c.nome}`, perto.map((l, i) => ({ titulo: l.nome, texto: `${TIPOS[l.tipo]} · ${textoDist(l.m)}${doCentro(c)}`, desenho: icone(l.tipo), dado: `data-hoje-lugar="${esc(l.chave)}"`, figura: `<span class="quadrinho ${CORES_FIGURA[i % 4]}">${figura(l)}</span>` })))
    + (!todos.length ? '' : !perto.length ? '<p class="explica">Você já visitou todos os lugares desta cidade.</p>' : '') + `<button type="button" class="pilula" data-hoje-mapa>${icone('no-mapa')}${todos.length ? `Ver ${todos.length === 1 ? 'o lugar' : `os ${todos.length} lugares`} no mapa` : 'Abrir o mapa'}</button>${vistos ? `<p class="dist">${vistos} de ${todos.length} visitados</p>` : ''}`);

  const pend = pendentes(), naLoja = pend.filter(temAqui).length, anotados = diasAnotados(), prox = anotados.find(x => x.data > v), mais = [];
  if (prox) mais.push(['dias', `${nomeDaData(prox.data) || maiuscula(dataCurta(prox.data))}: ${nomeDoDia(prox)}`, prox.nota || 'Ver este dia', prox.data]);
  else if (!anotados.length) mais.push(['dias', 'Montar o roteiro', 'Opcional: anote a cidade de cada dia', 'roteiro']);
  else mais.push(['dias', 'Roteiro completo', `${anotados.length} ${anotados.length === 1 ? 'dia anotado' : 'dias anotados'}`, 'roteiro']);
  mais.push(['compras', 'Minha lista de compras', !pend.length ? (S.compras.length ? 'Tudo comprado!' : 'Nenhum item ainda') : naLoja ? `Em ${atual.nome} há loja para ${naLoja} de ${plural(pend.length)}` : `${plural(pend.length)} para comprar`, 'compras']);
  por('#hoje-mais', mais.map(([ic, t, s, vai]) => `<li><button type="button" data-hoje-vai="${vai}">${icone(ic)}<span class="corpo"><b>${esc(t)}</b><span class="dist">${esc(s)}</span></span></button></li>`).join(''));
  marcar(perto, c || atual);
}
$('#hoje-folha').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
  if (d.hojePasso) verDia(dataMais(dataVista(), +d.hojePasso));
  else if (b.id === 'btn-hoje') { verDia(''); $('#aba-hoje').scrollTop = 0; }
  else if ('hojeMudar' in d) editarDia(diaDoId(d.hojeMudar), dataVista());
  else if (d.hojeCidade) { const x = S.dias.find(y => y.id === d.hojeCidade); if (x) trocar(cidade(x.cidade), x); }
  else if (d.hojeReserva) { const r = reserva(d.hojeReserva); r ? mostrarReserva(r) : desenharHoje(); }
  else if ('hojeEncontro' in d) { irPara('mapa'); abrirEncontros(); }
  else if (d.hojeLugar) { mapaDoDia(); filtro = 'todos'; lojaVista = null; escolher(d.hojeLugar, true); }
  else if ('hojeMapa' in d) { mapaDoDia(); filtro = 'todos'; escolhido = null; desenharLugares(); abrirQuadro('lista'); }
  else if (d.hojeVai === 'roteiro') abrirViagem('dias');
  else if (d.hojeVai === 'compras') { abrirSetor(null); irPara('compras'); }
  else if (d.hojeVai) { verDia(d.hojeVai); $('#aba-hoje').scrollTop = 0; }   // uma data
};

// ---------- o mapa suave do alto ----------
let marcos = [], telaMarcos = '';
// Um ícone para cada passeio da lista. Os pinos numerados e os botões do mapa ficam escondidos pelo CSS (.fundo).
function marcar(ls, c) {
  const nova = JSON.stringify([c.id, naCidade(c) && [eu.lat.toFixed(3), eu.lon.toFixed(3)], ls.map(l => l.chave)]);
  if (!mapa || nova === telaMarcos) return;
  telaMarcos = nova; marcos.forEach(m => m.remove());
  marcos = ls.map(l => { const d = document.createElement('div'); d.className = 'marco'; d.innerHTML = icone(l.tipo); return new maplibregl.Marker({ element: d }).setLngLat([l.lon, l.lat]).addTo(mapa); });
  enquadrarHoje();
}
function medirHoje(topo) {
  if (!mapa) return;
  const lado = innerWidth >= 800, antes = JSON.stringify(margens);
  margens = { top: topo, bottom: lado ? 40 : Math.max(0, innerHeight - topo - $('#hoje-janela').offsetHeight), left: lado ? $('#aba-hoje').offsetWidth : 0, right: 0 };
  mapa.resize(); if (JSON.stringify(margens) !== antes) enquadrarHoje();
}
function enquadrarHoje() {
  if (!mapa || !mapaDeFundo()) return;
  vistaDeHoje = true;
  const da = diaNaTela().c, c = da || atual, ls = passeiosDoDia(da); if (naCidade(c)) ls.push(eu);
  mapa.jumpTo({ center: [c.lon, c.lat], zoom: ls.length ? 12 : c.zoom || 11.500, padding: margens, ...PLANO });
  if (!ls.length) return;
  const [x, y] = ['lon', 'lat'].map(k => ls.map(l => l[k])), vista = mapa.cameraForBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: 32, bearing: 0, maxZoom: 14.500 });
  if (vista) mapa.jumpTo(vista);
}

if (!mapa) $('#aba-hoje').classList.add('sem-janela');
document.addEventListener('familia-mudou', desenharHoje);
document.addEventListener('close', desenharHoje, true);   // uma reserva ou um encontro pode ter mudado na janela que ela fechou
Cofre.pronto.then(desenharHoje, () => {});
setInterval(() => { if (!document.hidden) desenharHoje(); }, 60000);   // o ponto de encontro conta os minutos, e à meia-noite o dia muda
desenharHoje(); medir(); enquadrarHoje();
