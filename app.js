'use strict';
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- dados guardados no aparelho ----------
const VAZIO = { aqui: null, dias: [], compras: [], cidades: [], extras: {}, vistos: {}, fora: {}, familia: null };
const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) || padrao; } catch { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let S = { ...VAZIO, ...ler('viagem', {}) };
let cacheLojas = ler('viagem-lojas', {});
const salvar = () => { gravar('viagem', S); globalThis.aoSalvar?.(); };   // aoSalvar: familia.js manda as mudanças para a família


// ---------- limpeza do que vem de fora: texto colado e viagem em família ----------
const listaDe = v => Array.isArray(v) ? v : [], textoDe = (v, max = 2000) => String(v ?? '').slice(0, max);
const idValido = id => /^[a-z0-9][^|]{0,60}$/i.test(id) && !(id in {});
const noMapa = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const limparDia = d => /^\d{4}-\d\d-\d\d$/.test(d?.data) && d.cidade ? { data: d.data, cidade: textoDe(d.cidade, 61), nota: textoDe(d.nota) } : null;
const limparCidade = c => c?.nome && noMapa(c) ? { nome: textoDe(c.nome, 200), jp: textoDe(c.jp, 200), cor: /^#[0-9a-f]{6}$/i.test(c.cor) ? c.cor : '#3f51b5', lat: c.lat, lon: c.lon, raio: c.raio > 0 && c.raio <= 50000 ? c.raio : 8000 } : null;
const limparLugar = l => noMapa(l) ? { tipo: ['ver', 'comer', 'comprar'].includes(l.tipo) ? l.tipo : 'ver', lat: l.lat, lon: l.lon, dica: textoDe(l.dica), ...(l.jp ? { jp: textoDe(l.jp, 200) } : {}), ...(l.por ? { por: textoDe(l.por, 40) } : {}) } : null;
const limparExcluido = (v, id) => id.includes('|') && v?.nome ? { nome: textoDe(v.nome, 200), cid: textoDe(v.cid, 61), ...(v.por ? { por: textoDe(v.por, 40) } : {}) } : null;

// ---------- cidades e datas ----------
const cidades = () => [...CIDADES, ...S.cidades];
const cidade = id => cidades().find(c => c.id === id);
// Cidade que não está na viagem sai da escolha e volta quando ela quiser. Fica em S.fora, como os lugares excluídos, com a chave "cidade|id".
const chaveDaCidade = c => `cidade|${c.id}`, cidadeFora = c => S.fora[chaveDaCidade(c)];
const cidadesNaEscolha = () => cidades().filter(c => !cidadeFora(c) || c === atual);   // a que está aberta continua, se foi outra pessoa que excluiu
const hoje = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const dataBonita = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); };
const SEM_CIDADE = 'viagem';   // dia no avião ou no caminho, sem cidade. Não é o id de nenhuma, e as versões antigas do app só não mostram o dia
const diasAnotados = () => S.dias.filter(d => d.cidade === SEM_CIDADE || cidade(d.cidade)).sort((a, b) => a.data.localeCompare(b.data));
const diasEmOrdem = () => diasAnotados().filter(d => d.cidade !== SEM_CIDADE);   // os que têm cidade
const nomeDoDia = d => cidade(d.cidade)?.nome || 'Dia de viagem';
const diaPadrao = () => { const ds = diasEmOrdem(); return ds.find(d => d.data === hoje()) || ds.find(d => d.data > hoje()) || ds.at(-1); };

// O app abre na última cidade escolhida (S.aqui). O roteiro é opcional e só serve de ponto de partida se nada foi escolhido.
const semCidade = () => !cidade(S.aqui?.cidade) && !diaPadrao();   // facil.js: no app completo, abre a escolha
let dia = cidade(S.aqui?.cidade) ? S.dias.find(d => d.id === S.aqui.dia && d.cidade === S.aqui.cidade) : diaPadrao(); // dia do roteiro em exibição (pode não haver)
let atual = cidade(S.aqui?.cidade) || cidade(dia?.cidade) || CIDADES[0];
let eu = null;                    // { lat, lon }
let filtro = 'todos', escolhido = null, aoRedor = [], msgAoRedor = '';

function trocar(novaCidade, novoDia) {
  atual = novaCidade; dia = novoDia; escolhido = null; lojaVista = null; vista = null; aoRedor = []; msgAoRedor = ''; abrirQuadro('fechado');
  S.aqui = { cidade: atual.id, dia: dia?.id }; salvar();
  $('#achados-lugar').innerHTML = '';
  if (/^(vivo:|perto|saque|coberto)/.test(filtro)) filtro = 'todos';
  if (eu) avisarDistancia();
  desenhar(); centralizar(); verificarLojas();
}

// ---------- distâncias ----------
function metros(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
const textoDist = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`;
const naCidade = (c = atual) => eu && metros(eu, c) < 45000;
const origem = (c = atual) => naCidade(c) ? eu : c;

// ---------- consultas ao OpenStreetMap ----------
const SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function buscarJson(url, opcoes = {}, limite = 30000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), limite);
  try { const r = await fetch(url, { ...opcoes, signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
async function overpass(consulta) {
  let erro;
  for (const s of SERVIDORES) {
    try {
      const j = await buscarJson(s, { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:25];${consulta}` }) });
      if (/error|timed out/i.test(j.remark || '')) throw new Error(j.remark);
      return j.elements.map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, t: e.tags || {} })).filter(e => e.lat != null);
    } catch (e) { erro = e; }
  }
  throw erro;
}
async function nominatim(texto, perto, mais = {}) {
  const p = new URLSearchParams({ q: texto, format: 'jsonv2', countrycodes: 'jp', limit: 5, 'accept-language': 'pt,en', namedetails: 1, ...mais });
  if (perto) { p.set('viewbox', [perto.lon - .4, perto.lat + .4, perto.lon + .4, perto.lat - .4].join()); p.set('bounded', 1); }
  return buscarJson(`https://nominatim.openstreetmap.org/search?${p}`);
}

// Primeiro só cidades e vilas; se não houver, qualquer lugar do Japão com esse nome (ilhas, montanhas).
async function buscarCidades(texto) {
  const r = await nominatim(texto, null, { featureType: 'settlement' });
  return r.length ? r : nominatim(texto);
}
function cidadeAchada(a, texto) {
  const p = { lat: +a.lat, lon: +a.lon }, id = `x${a.osm_id}`;
  const c = cidade(id) || CIDADES.find(x => !x.base && metros(x, p) < 6000);   // já está na lista, com lugares prontos
  if (c) { delete S.fora[chaveDaCidade(c)]; return c; }   // procurar de novo traz de volta a excluída
  const nova = { id, nome: a.name || texto, jp: originalAchado(a), cor: '#3f51b5', ...p, raio: 8000, lugares: [] };
  S.cidades.push(nova); salvar(); return nova;
}

// ---------- lojas da lista de compras ----------
const chaveLoja = (loja, c = atual) => `${c.id}|${loja.trim().toLowerCase()}`;
function padraoLoja(loja) {
  const k = Object.keys(LOJAS).find(n => n.toLowerCase() === loja.trim().toLowerCase());
  return (k ? LOJAS[k] : [loja.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')]).join('|').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}
const pendentes = () => S.compras.filter(c => !c.ok);
const lojasPedidas = () => [...new Map(pendentes().filter(c => c.loja).map(c => [c.loja.trim().toLowerCase(), c.loja.trim()])).values()];
const mesmaLoja = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const semRepetir = ls => ls.filter((l, i) => ls.findIndex(x => mesmaLoja(x, l)) === i);
// Setor: o que ela escolheu ou, se não escolheu, o sugerido pelo nome do item e pela loja.
let setorAberto = null, itemAberto = null, lojaVista = null;   // itemAberto: o item com as opções à mostra. lojaVista: loja do setor aberta no mapa sem estar na lista
const setorDe = c => SETORES.some(s => s.id === c.setor) ? c.setor : sugerirSetor(c.item, c.loja);
const lojasDoSetor = s => semRepetir([...pendentes().filter(c => c.loja && setorDe(c) === s.id).map(c => c.loja.trim()), ...s.lojas]);
const lojasAVerificar = () => { const s = SETORES.find(x => x.id === setorAberto); return semRepetir([...(s ? lojasDoSetor(s) : []), ...lojasPedidas(), ...lojasDaFamilia()]); };
const lojaEmDia = v => v?.itens && Date.now() - v.em < 12096e5;   // duas semanas
async function buscarLoja(loja, c) {
  const r = await overpass(`nwr[shop][~"^(name|name:en|brand|brand:en)$"~"${padraoLoja(loja)}",i](around:${c.raio},${c.lat},${c.lon});out center tags 300;`);
  cacheLojas[chaveLoja(loja, c)] = { em: Date.now(), itens: r.map(e => ({ ...nomesOsm(e.t, loja), lat: e.lat, lon: e.lon, horas: e.t.opening_hours })) };
  gravar('viagem-lojas', Object.fromEntries(Object.entries(cacheLojas).filter(([, x]) => x.itens)));
}
let rodada = 0;
async function verificarLojas(forcar) {
  const minha = ++rodada, c = atual;
  for (const loja of lojasAVerificar()) {
    if (minha !== rodada) return;
    const k = chaveLoja(loja, c), v = cacheLojas[k];
    if (lojaEmDia(v) && !forcar) continue;
    if (!v?.itens) { cacheLojas[k] = { estado: 'buscando' }; desenhar(); }
    try { await buscarLoja(loja, c); }
    catch { if (!v?.itens) cacheLojas[k] = { estado: 'erro' }; }
    desenhar();
    if (em3d && !mexeu && !escolhido && !naCidade() && !noPerto()) centralizar();
  }
}
function lojaPerto(loja) {
  const v = cacheLojas[chaveLoja(loja)];
  if (!v?.itens) return { estado: v?.estado || 'buscando' };
  const itens = v.itens.map(i => ({ ...separarNome(i, loja), m: metros(origem(), i) })).sort((a, b) => a.m - b.m);
  return { estado: itens.length ? 'tem' : 'nao', itens };
}

// ---------- lista de lugares ----------
const VIVOS = {
  atracoes: ['Mais atrações', 'nwr[tourism~"^(attraction|museum|viewpoint|gallery)$"][name]', 2500],
  comida: ['Restaurantes', 'nwr[amenity~"^(restaurant|cafe|fast_food)$"][name]', 600],
  estacao: ['Estações', 'nwr[railway=station][name]', 2500],
};
const lugaresFixos = c => todosFixos(c).filter(aMostra);
function todosFixos(c = atual) {   // com os excluídos
  return [...c.lugares.map(([nome, tipo, lat, lon, dica]) => ({ nome, tipo, lat, lon, dica })), ...(S.extras[c.id] || []).map(e => ({ ...e, meu: true, dica: [e.dica, e.por && `Adicionado por ${e.por === S.familia?.nome ? 'você' : e.por}.`].filter(Boolean).join(' ') }))]
    .map(l => ({ ...l, chave: `${l.meu ? c.id : c.base || c.id}|${l.nome}` }));   // a visita vale na cidade e no bairro
}
function lugaresLojas() {
  return semRepetir([...lojasPedidas(), ...lojasDaFamilia(), ...(lojaVista ? [lojaVista] : [])]).flatMap(loja => {
    const r = lojaPerto(loja), quer = quemQuer(loja);   // avisos.js
    return (r.itens || []).slice(0, 3).map(i => ({ nome: i.nome, jp: i.jp || lojaOriginal(loja), tipo: 'loja', lat: i.lat, lon: i.lon, dica: quer.texto, rotulo: quer.meus.length ? '' : quer.outros.length ? 'Da lista da família' : 'Loja', chave: `loja|${i.lat},${i.lon}` })).filter(aMostra);
  });
}
function lugaresVisiveis() {
  const l = filtro === 'perto' ? lugaresPerto() : filtro === 'saque' ? lugaresSaque() : filtro === 'coberto' ? lugaresCobertos() : filtro.startsWith('vivo:') ? aoRedor : filtro === 'loja' ? lugaresLojas() : filtro === 'todos' ? [...lugaresFixos(), ...lugaresLojas()] : lugaresFixos().filter(x => x.tipo === filtro);
  const amor = amorPor();   // corações da família: juntos.js
  return l.filter(aMostra).map(x => ({ m: metros(origem(), x), amor: amor(x), ...comOriginal(x) })).sort((a, b) => b.amor - a.amor || a.m - b.m);
}
// ---------- lugares excluídos do mapa ----------
// S.fora: chave do lugar → { nome, cid, por }. O lugar não se apaga, só deixa de aparecer, e a família divide isso (familia.js).
// O que ela pede para ver, como a loja de um item, aparece enquanto está escolhido.
const eDaLista = chave => chave.startsWith('loja|');   // loja da lista de compras, que é só dela: a exclusão fica no aparelho
const aMostra = l => !S.fora[l.chave] || l.chave === escolhido;
const excluidosDaqui = () => Object.entries(S.fora).filter(([, v]) => v.cid === (atual.base || atual.id)).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt'));   // o bairro mostra os da cidade toda
function excluirDoMapa(l) {
  S.fora[l.chave] = { nome: l.nome, cid: atual.base || atual.id, ...(S.familia && !eDaLista(l.chave) ? { por: S.familia.nome } : {}) };
  if (escolhido === l.chave) escolhido = null;
  salvar(); desenharLugares(); desenharCarimbos(); avisarExcluido(l);   // carimbos.js
}
function trazerDeVolta(chave) { delete S.fora[chave]; salvar(); desenharLugares(); desenharCarimbos(); }
function desenharExcluidos() {
  const ls = excluidosDaqui(); $('#excluidos').hidden = !ls.length; $('#excluidos summary').textContent = `Excluídos do mapa (${ls.length})`;
  $('#excluidos ul').innerHTML = ls.map(([k, v]) => `<li data-chave="${esc(k)}"><p><b>${esc(v.nome)}</b>${S.familia && v.por ? ` Excluído por ${v.por === S.familia.nome ? 'você' : esc(v.por)}.` : ''}</p><button type="button" aria-label="Trazer de volta: ${esc(v.nome)}">Trazer de volta</button></li>`).join('');
}
async function buscarAoRedor(tipo) {
  filtro = `vivo:${tipo}`; escolhido = null; aoRedor = []; msgAoRedor = 'Buscando no mapa…'; desenhar();
  const [, consulta, raio] = VIVOS[tipo], o = origem(), meuFiltro = filtro, c = atual;
  try {
    const r = await overpass(`${consulta}(around:${raio},${o.lat.toFixed(4)},${o.lon.toFixed(4)});out center tags 200;`);
    if (filtro !== meuFiltro || c !== atual) return;
    aoRedor = r.map(e => ({ ...nomesOsm(e.t), tipo: 'live', lat: e.lat, lon: e.lon, dica: horarioOsm(e.t.opening_hours), chave: `v|${e.lat},${e.lon}` }))
      .sort((a, b) => metros(o, a) - metros(o, b)).slice(0, 40);
    msgAoRedor = aoRedor.length ? '' : `Não encontrei nada em ${textoDist(raio)}.`;
  } catch { if (filtro !== meuFiltro || c !== atual) return; msgAoRedor = 'Não consegui buscar agora. Confira a internet e toque de novo no filtro.'; }
  desenhar();
}
function comoChegar(l) {
  const destino = ['loja', 'live'].includes(l.tipo) || l.meu ? `${l.lat},${l.lon}` : `${l.nome} ${l.onde || atual.jp || atual.nome}`;
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: 1, destination: destino })}`;
}

// ---------- desenho da tela ----------
// No alto fica só o nome da cidade, que abre a escolha, e o ponto de encontro da família quando houver um marcado.
function desenharPlaca() {
  $('#placa').innerHTML = `<button class="nome" type="button" data-trocar><span class="so-voz">Trocar de cidade: </span><span class="cid">${esc(atual.nome)}</span></button><div class="encontros" aria-live="off"></div>`; desenharEncontros();
}
const TIPOS = { ver: 'Passeio', comer: 'Comer', comprar: 'Compras', loja: 'Da sua lista', live: '' };
function desenharLugares() {
  const fixos = [['todos', 'Todos'], ['perto', 'Perto de mim'], ['saque', 'Sacar dinheiro'], ['ver', 'Passeios'], ['comer', 'Comer'], ['comprar', 'Compras'], ['loja', lojasDaFamilia().length ? 'Nossas listas' : 'Minha lista'], ['coberto', 'Lugares cobertos'], ...Object.entries(VIVOS).map(([k, v]) => [`vivo:${k}`, v[0]])];
  const rol = $('#filtros').scrollLeft;
  $('#filtros').innerHTML = fixos.map(([k, n]) => `<button type="button" data-filtro="${k}" aria-pressed="${filtro === k}">${icone(k === 'loja' ? 'minha-lista' : k.replace('vivo:', ''))}${n}</button>`).join('');
  $('#filtros').scrollLeft = rol;
  $('#cabeca-lista').innerHTML = noPerto() ? painelPerto() : filtro === 'coberto' ? painelCobertos() : '';
  const ls = lugaresVisiveis(), quer = coracoes();
  const vazio = noPerto() ? vazioPerto() : filtro === 'coberto' ? vazioCobertos() : filtro.startsWith('vivo:') ? msgAoRedor : filtro === 'loja' ? (lojasPedidas().length || lojasDaFamilia().length ? 'Nenhuma loja da sua lista apareceu no mapa desta cidade até agora.' : 'Coloque itens com loja na aba Compras e as lojas aparecem aqui.') : todosFixos().some(x => S.fora[x.chave] && ['todos', x.tipo].includes(filtro)) ? 'Você excluiu os lugares daqui. Para trazer de volta, abra "Excluídos do mapa", abaixo.' : 'Nada por aqui ainda. Use os filtros ao lado, como Mais atrações, ou adicione um lugar abaixo.';
  $('#lugares').innerHTML = ls.map((l, i) => `<li data-chave="${esc(l.chave)}" class="${S.vistos[l.chave] ? 'visto ' : ''}${escolhido === l.chave ? 'ativo' : ''}">
    <button class="topo" type="button" data-lugar><span class="ponto ${l.tipo} ${l.nivel || ''}">${i + 1}</span><h3>${esc(l.nome)}</h3>${l.jp ? `<span class="original">${emOriginal(l.jp)}${l.traducao ? ` <span>${esc(l.traducao)}</span>` : ''}</span>` : ''}<span class="dist">${l.rotulo || TIPOS[l.tipo] ? `${l.rotulo || TIPOS[l.tipo]} · ` : ''}${textoDist(l.m)}</span></button>${botaoCoracao(l, quer.get(l.chave))}
    ${l.dica ? `<p>${esc(l.dica)}</p>` : ''}${linhaCoracao(l, quer.get(l.chave))}
    <div class="acoes"><a href="${esc(comoChegar(l))}" target="_blank" rel="noopener">Como chegar</a>${['loja', 'live'].includes(l.tipo) ? '' : `<button type="button" data-visto>${S.vistos[l.chave] ? 'Desmarcar visita' : S.familia ? 'Já visitamos' : 'Já visitei'}</button>`}${l.jp ? '<button type="button" data-nome>Japonês</button>' : ''}${S.familia && escolhido === l.chave ? '<button type="button" data-encontro-aqui>Encontro aqui</button>' : ''}${S.fora[l.chave] ? '<button type="button" data-voltar>Trazer de volta</button>' : `<button type="button" data-excluir>${icone('excluir')}<span class="so-voz">Excluir do mapa</span></button>`}</div></li>`).join('') || `<li class="vazio">${esc(vazio)}</li>`;
  desenharExcluidos(); desenharPinos(ls); destacar(ls);
  if (quadro === 'lugar' && !$('#lugares .ativo')) abrirQuadro('fechado');   // o lugar do cartão saiu da lista
  globalThis.desenharHoje?.();   // hoje.js
}
const plural = n => `${n} ${n === 1 ? 'item' : 'itens'}`;
const temAqui = c => !c.ok && c.loja && lojaPerto(c.loja).estado === 'tem';
const doCentro = c => naCidade(c) ? '' : ' do centro';
const noGoogle = loja => `<a href="https://www.google.com/maps/search/?${esc(new URLSearchParams({ api: 1, query: `${loja} ${atual.nome}` }))}" target="_blank" rel="noopener">Procurar no Google Maps</a>`;
function desenharCompras() {
  const pend = pendentes(), aqui = pend.filter(temAqui).length, s = SETORES.find(x => x.id === setorAberto);
  $('#selo').hidden = !aqui; $('#selo').textContent = aqui;
  $('#setores').hidden = !!s; $('#setor').hidden = !s;
  const total = globalThis.totalDasCompras?.(s ? pend.filter(c => setorDe(c) === s.id) : pend) || '';   // compras.js
  for (const p of document.querySelectorAll('#total-compras,#total-setor')) { p.innerHTML = total; p.hidden = !total; }
  if (s) return desenharSetor(s);
  $('#resumo-compras').textContent = !S.compras.length ? 'Escolha um setor para montar sua lista.' : !pend.length ? 'Tudo comprado!' : aqui ? `Em ${atual.nome} você encontra a loja de ${aqui} de ${plural(pend.length)}.` : `${plural(pend.length)} para comprar.`;
  $('#lista-setores').innerHTML = SETORES.map(x => {
    const todos = S.compras.filter(c => setorDe(c) === x.id), falta = todos.filter(c => !c.ok), n = falta.filter(temAqui).length;
    return `<li><button type="button" data-setor="${x.id}">${icone(x.id)}<b>${x.nome}</b><span>${falta.length ? plural(falta.length) : todos.length ? 'Tudo comprado' : 'Nenhum item'}</span>${n ? `<em>${n} em ${esc(atual.nome)}</em>` : ''}</button></li>`;
  }).join('');
}
function desenharSetor(s) {
  const itens = S.compras.filter(c => setorDe(c) === s.id), peso = c => c.ok ? 2 : temAqui(c) ? 0 : 1;
  $('#setor-nome').innerHTML = icone(s.id) + s.nome;
  $('#compras').innerHTML = [...itens].sort((a, b) => peso(a) - peso(b)).map(c => {
    let st = '', acoes = '';
    if (!c.ok && c.loja) {
      const r = lojaPerto(c.loja), google = noGoogle(c.loja);
      if (r.estado === 'tem') { st = `<span class="tem"><span>Tem em ${esc(atual.nome)}, </span>a ${textoDist(r.itens[0].m)}${doCentro()}</span>`; acoes = '<button type="button" data-ver-loja>Ver no mapa</button>'; }
      else if (r.estado === 'nao') { st = `<span class="nao">Não achei esta loja no mapa de ${esc(atual.nome)}.</span>`; acoes = google; }
      else if (r.estado === 'erro') { st = '<span class="nao">Não consegui verificar agora.</span>'; acoes = `<button type="button" data-repetir>Tentar de novo</button>${google}`; }
      else st = `<span class="nao">Procurando em ${esc(atual.nome)}…</span>`;
    }
    const sobre = [c.loja && `${esc(c.loja)}${lojaOriginal(c.loja) ? ` ${emOriginal(lojaOriginal(c.loja))}` : ''}`, esc(c.nota)].filter(Boolean).join('. ');
    return `<li data-id="${esc(c.id)}" class="${c.ok ? 'ok' : ''}${c.id === itemAberto ? ' aberto' : ''}"><input type="checkbox" id="ok-${esc(c.id)}" ${c.ok ? 'checked' : ''}><div class="produto"><h3><label for="ok-${esc(c.id)}">${esc(c.item)}</label></h3>${globalThis.valorNaLista?.(c) || ''}${sobre ? `<p>${sobre}</p>` : ''}${st}</div>${fotoNaLista(c)}${globalThis.botaoOpcoes?.(c) || ''}<div class="acoes" id="opcoes-${esc(c.id)}">${linkNaLista(c)}${acoes}${S.familia?.quer && !c.ok && c.loja ? `<button type="button" data-oculto>${c.oculto ? 'Mostrar para a família' : 'Esconder da família'}</button>` : ''}<button type="button" data-editar>Editar</button><button type="button" data-mudar>Mudar setor</button><button type="button" data-apagar>Apagar</button></div></li>`;
  }).join('') || '<li class="vazio">Nenhum item neste setor ainda.</li>';
  // lojas do setor na cidade: primeiro as dos itens dela, depois as mais próximas
  const ls = lojasDoSetor(s).map(loja => ({ loja, r: lojaPerto(loja), itens: itens.filter(c => !c.ok && mesmaLoja(c.loja, loja)).map(c => c.item) }));
  const nomes = e => ls.filter(l => l.r.estado === e).map(l => l.loja).join(', '), erro = nomes('erro'), nao = nomes('nao');
  $('#lojas-titulo').innerHTML = `${icone('lojas-setor')}Lojas em ${esc(atual.nome)}`;
  $('#lojas-setor').innerHTML = ls.filter(l => l.r.estado === 'tem').sort((a, b) => !a.itens.length - !b.itens.length || a.r.itens[0].m - b.r.itens[0].m).map(l => `<li data-loja="${esc(l.loja)}"><h3>${esc(l.loja)}</h3>${emOriginal(lojaOriginal(l.loja))}<p>A ${textoDist(l.r.itens[0].m)}${doCentro()}${l.r.itens.length > 1 ? `. ${l.r.itens.length} lojas na cidade` : ''}</p>${l.itens.length ? `<span class="tem">Na sua lista: ${esc(l.itens.join(', '))}</span>` : ''}<div class="acoes"><button type="button" data-mapa-loja>Ver no mapa</button><a href="${esc(comoChegar({ tipo: 'loja', ...l.r.itens[0] }))}" target="_blank" rel="noopener">Como chegar</a></div></li>`).join('')
    + (nomes('buscando') ? `<li class="vazio">Procurando lojas em ${esc(atual.nome)}…</li>` : '')
    + (erro ? `<li class="vazio">Não consegui verificar agora: ${esc(erro)}.<div class="acoes"><button type="button" data-repetir-lojas>Tentar de novo</button></div></li>` : '')
    + (nao ? `<li class="vazio">Não achei no mapa de ${esc(atual.nome)}: ${esc(nao)}.</li>` : '');
}
const opcoesDeCidade = cs => `${cs.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}<option value="outra">Outra cidade…</option><option value="${SEM_CIDADE}">Sem cidade (dia de viagem)</option>`;
function desenharRoteiro() {
  const sel = $('#d-cidade'), antes = sel.value;
  sel.innerHTML = opcoesDeCidade(cidadesNaEscolha());
  if (antes) sel.value = antes;
  if (!sel.value) sel.selectedIndex = 0;   // a cidade marcada foi excluída
  $('#dias').innerHTML = diasAnotados().map(d => `<li data-id="${esc(d.id)}" class="${d.data === hoje() ? 'hoje' : ''}"><h3>${iconeCidade(d.cidade)}${esc(nomeDoDia(d))}${emOriginal(cidade(d.cidade)?.jp)}</h3><p>${esc(dataBonita(d.data))}${d.nota ? `. ${esc(d.nota)}` : ''}</p><div class="acoes">${d.cidade === SEM_CIDADE ? '' : '<button type="button" data-abrir>Ver no mapa</button>'}<button type="button" data-mudar>Mudar</button><button type="button" data-apagar>Apagar</button></div></li>`).join('') || '<li class="vazio">Nenhum dia anotado.</li>';
}
function desenhar() { desenharPlaca(); desenharLugares(); desenharCompras(); desenharRoteiro(); desenharMapas(); if ($('#escolha').open && !$('#escolha-lista [data-achada]')) listarCidades(); }
function avisar(sel, texto) { $(sel).textContent = texto; $(sel).hidden = !texto; }

// ---------- mapa ----------
const RASTER = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };
let mapa = null, pinos = [], pinoEu = null;
let predios = null, em3d = ler('viagem-vista', '3d') === '3d', mexeu = false;   // mexeu: ela já moveu o mapa, então ele não anda sozinho
const INCLINADO = { pitch: 52, bearing: -32 }, PLANO = { pitch: 0, bearing: 0 };
// Cada lugar com pino, e cada loja da lista, tem o prédio pintado de vinho: em 3D quem pinta é mapa3d.js; no mapa plano, a planta.
let destacados = [];
function destacar(ls) {
  destacados = [...new Map([...ls, ...lugaresLojas()].map(({ tipo, lat, lon, meu }) => [`${lat},${lon}`, { tipo, lat, lon, meu }])).values()];
  predios?.destacar(destacados); pintarPlantas();
}
function pintarPlantas() {
  if (!predios || !mapa.getSource('destaques')) return;
  mapa.getSource('destaques').setData({ type: 'FeatureCollection', features: (em3d ? [] : predios.plantas(destacados)).map(coordinates => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } })) });
}
try {
  mapa = new maplibregl.Map({ container: 'mapa', style: ESTILO, transformRequest: pedirMapa, center: [atual.lon, atual.lat], zoom: atual.zoom || 11.500, attributionControl: false, maxPitch: 60, pixelRatio: Math.min(devicePixelRatio, 2), canvasContextAttributes: { antialias: true } });
  mapa.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
  mapa.setVerticalFieldOfView(18);   // quase sem perspectiva, como uma maquete
  // Se o estilo principal não abrir, usa o mapa padrão do OpenStreetMap.
  let chegou = false, trocou = false;
  const reserva = () => { if (!trocou && !chegou) { trocou = true; em3d = false; $('#btn-3d').hidden = true; mapa.setStyle(RASTER, { diff: false }); centralizar(); } };
  mapa.on('sourcedata', e => { if (e.sourceId === FONTE && e.sourceDataType === 'metadata') chegou = true; });
  mapa.on('error', e => { if (e.sourceId === FONTE) reserva(); }); setTimeout(reserva, 12000);
  mapa.on('load', async () => {
    if (trocou) return;
    try { const { criar3d } = await import('./mapa3d.js'); predios = criar3d(mapa, { fonte: FONTE, antesDe: 'nome-estacao', aoMontar: () => { subirPinos(); subirBanheiros(); } }); predios.ligar(em3d);
      mapa.addSource('destaques', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }); mapa.addLayer({ id: 'destaques', type: 'fill', source: 'destaques', minzoom: 13, paint: { 'fill-color': '#8a1a30' } }, mapa.getLayer('nome-rua') ? 'nome-rua' : undefined);
      mapa.on('moveend', () => mapa.once('idle', pintarPlantas)); destacar(lugaresVisiveis()); mapa.once('idle', pintarPlantas); mostrarBanheiros(); }
    catch { em3d = false; $('#btn-3d').hidden = true; centralizar(); }
  });
  mapa.on('move', subirPinos); mapa.on('zoom', mostrarNomes); mostrarNomes(); mapa.on('dragstart', () => { mexeu = true; }); mapa.on('zoomstart', e => { if (e.originalEvent) mexeu = true; });
} catch { $('#mapa').innerHTML = '<p class="sem-mapa">O mapa não abriu neste aparelho, mas a lista e as distâncias funcionam.</p>'; }
// De perto, os pinos mostram também o nome do lugar.
function mostrarNomes() { $('#mapa-caixa').classList.toggle('perto', mapa.getZoom() >= 15); }
function desenharPinos(ls) {
  if (!mapa) return;
  pinos.forEach(p => p.remove());
  pinos = ls.map((l, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `pino ${l.tipo}${l.taxa ? ` taxa ${l.nivel}` : ''}${S.vistos[l.chave] ? ' visto' : ''}${escolhido === l.chave ? ' ativo' : ''}`;
    b.innerHTML = `${i + 1}${l.taxa ? `<em>${l.taxa}</em>` : ''}<span>${esc(l.nome)}${emOriginal(l.jp)}</span>`; b.setAttribute('aria-label', l.taxa ? `${l.nome}. ${l.rotulo}` : l.nome);
    b.onclick = e => { e.stopPropagation(); escolher(l.chave, true); };
    return Object.assign(new maplibregl.Marker({ element: b }).setLngLat([l.lon, l.lat]).addTo(mapa), { lugar: l });
  });
  subirPinos();
}
// Em 3D, o pino fica acima do prédio pintado, para não cobrir a fachada.
function subirPinos() {
  const alto3d = em3d && mapa.getZoom() >= 14.2;
  for (const p of pinos) {
    const l = p.lugar, t = alto3d && predios?.topos.get(`${l.lat},${l.lon}`), porMetro = 512 * 2 ** mapa.getZoom() / (40075017 * Math.cos(l.lat * Math.PI / 180));
    p.setLngLat(t ? t.centro : [l.lon, l.lat]).setOffset(t ? [0, -t.alto * porMetro * Math.sin(mapa.getPitch() * Math.PI / 180) - 24] : [0, 0]);
  }
}
// ---------- abas ----------
// A barra tem quatro. "loja" é a outra metade de Compras, e "roteiro" é a aba Viagem: o nome antigo continua nos avisos já enviados.
const ABAS = ['hoje', 'mapa', 'compras', 'loja', 'roteiro', 'inicio', 'mais'], NA_BARRA = { loja: 'compras' };
let abaAberta = 'hoje', vista = null, vistaDeHoje = true;   // vista: onde ela deixou o mapa. vistaDeHoje: a aba Hoje mexeu nele depois disso
const mapaDeFundo = () => abaAberta === 'hoje';             // em Hoje o mapa fica atrás, suave, só no alto da tela

// O mapa ocupa a tela toda; o centro dele fica na parte que os painéis deixam livre.
let margens = { top: 0, bottom: 0, left: 0, right: 0 };
function medir() {
  const topo = $('#placa').getBoundingClientRect().bottom; document.documentElement.style.setProperty('--topo', `${topo}px`);
  if ($('#aba-mapa').hidden) return;
  if (mapaDeFundo()) return globalThis.medirHoje?.(topo);   // hoje.js
  const p = $('#lista-caixa').getBoundingClientRect(), lado = innerWidth >= 800; document.documentElement.style.setProperty('--quadro', `${p.height}px`);
  if (!mapa) return;
  const base = lado || !p.height ? $('nav').getBoundingClientRect().top : p.top, antes = JSON.stringify(margens);
  const fila = $('#botoes-familia').offsetHeight;   // os botões da família ficam em uma segunda fila
  margens = { top: topo, bottom: innerHeight - base + 56 + (fila && fila + 8), left: lado ? p.right : 0, right: 0 };
  mapa.resize(); if (JSON.stringify(margens) !== antes) mapa.setPadding(margens);   // setPadding interrompe o mapa que está andando até um lugar
}
// O quadro dos lugares começa recolhido, para o mapa aparecer: 'fechado' mostra só os filtros; 'lugar', o cartão do lugar escolhido; 'lista', todos.
let quadro = 'fechado';
function abrirQuadro(como) {
  if (como === 'lugar' && !$('#lugares .ativo')) como = 'fechado';
  quadro = $('#aba-mapa').dataset.quadro = como; const aberta = como === 'lista', b = $('#btn-tamanho');
  b.innerHTML = aberta ? `${icone('ampliar')}Fechar<span class="so-voz"> a lista</span>` : `${icone('ver-lista')}Ver lista`; b.setAttribute('aria-expanded', aberta);
  $('#aviso-local').classList.remove('fala'); $('#lista-caixa').scrollTop = 0; medir();
}
function alternarLista() {
  abrirQuadro(quadro === 'lista' ? 'fechado' : 'lista');
  if (quadro === 'lista') $('#lugares .ativo')?.scrollIntoView({ block: 'center' });
}
function centralizar() {
  if (!mapa) return;
  mexeu = false;
  if (mapaDeFundo()) return globalThis.enquadrarHoje?.();
  const o = em3d ? foco() : origem();
  mapa.jumpTo({ center: [o.lon, o.lat], zoom: em3d ? 16.2 : naCidade() ? 14 : atual.zoom || 11.500, padding: margens, ...(em3d ? INCLINADO : PLANO) });
}
// Em 3D o mapa abre de perto: onde ela está, a loja da lista mais próxima ou o primeiro lugar da cidade.
function foco() {
  if (naCidade()) return eu;
  const perto = ls => ls.map(l => ({ ...l, m: metros(atual, l) })).sort((a, b) => a.m - b.m)[0];
  return perto(lugaresLojas()) || perto(lugaresFixos()) || atual;
}
function alternar3d() {
  em3d = !em3d; gravar('viagem-vista', em3d ? '3d' : '2d'); mostrarBotao3d(); predios?.ligar(em3d); pintarPlantas();
  const l = lugaresVisiveis().find(x => x.chave === escolhido);
  centralizar(); if (l) mapa.jumpTo({ center: [l.lon, l.lat], zoom: em3d ? 16.5 : 14.500 });
}
function mostrarBotao3d() { $('#btn-3d').innerHTML = em3d ? `${icone('ver-2d')}Ver em 2D` : `${icone('ver-3d')}Ver em 3D`; }
function escolher(chave, doMapa) {
  escolhido = chave; desenharLugares(); abrirQuadro('lugar');
  const l = lugaresVisiveis().find(x => x.chave === chave);
  if (l && mapa) mapa.easeTo({ center: [l.lon, l.lat], zoom: Math.max(mapa.getZoom(), em3d ? 17.2 : 14.500) });
  if (doMapa) $('#lugares .ativo')?.scrollIntoView({ block: 'nearest' });   // em tela larga, a lista fica sempre aberta ao lado
}

// ---------- localização ----------
const daquiMesmo = () => naCidade() || (noPerto() && noJapao(eu));   // as distâncias da tela partem dela, não do centro
let vigia = null, irAteMim = false, ultimoDesenho = null;
function localizar() {
  if (!navigator.geolocation) return avisar('#aviso-local', 'Este navegador não informa a localização.');
  irAteMim = true;
  if (vigia != null) { if (eu) posicao(eu); return; }
  $('#btn-local span').textContent = 'Localizando…';
  vigia = navigator.geolocation.watchPosition(p => posicao({ lat: p.coords.latitude, lon: p.coords.longitude }), e => {
    if (e.code !== 1 && eu) return;                       // falha passageira: mantém a última posição
    navigator.geolocation.clearWatch(vigia); vigia = null; $('#btn-local span').textContent = 'Onde estou';
    if (e.code === 1) gravar('viagem-local', 0);
    avisar('#aviso-local', e.code === 1 ? 'A localização está bloqueada. No iPhone, abra Ajustes, Privacidade e Segurança, Serviços de Localização, Sites do Safari, e escolha "Durante o uso".' : 'Não consegui achar sua localização. Tente de novo em um lugar mais aberto.');
    pertoSemLocal(); document.dispatchEvent(new CustomEvent('sem-posicao', { detail: e.code }));
  }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}
function avisarDistancia() {
  avisar('#aviso-local', daquiMesmo() ? '' : `Você está a ${textoDist(metros(eu, atual))} de ${atual.nome}. As distâncias da lista são a partir do centro da cidade.`);
}
function posicao(p) {
  eu = p; gravar('viagem-local', 1); $('#btn-local span').textContent = 'Onde estou';
  document.dispatchEvent(new Event('posicao'));
  if (mapa) {
    if (!pinoEu) { const d = document.createElement('div'); d.className = 'eu'; d.setAttribute('aria-label', 'Você está aqui'); pinoEu = new maplibregl.Marker({ element: d }).setLngLat([p.lon, p.lat]).addTo(mapa); }
    pinoEu.setLngLat([p.lon, p.lat]);
  }
  const dentro = daquiMesmo(); avisarDistancia();
  if (irAteMim) { irAteMim = false; if (dentro && !mapaDeFundo()) mapa?.easeTo({ center: [p.lon, p.lat], zoom: em3d ? 16.2 : 15 }); }
  if (!ultimoDesenho || metros(ultimoDesenho, p) > 25) { ultimoDesenho = p; desenharLugares(); desenharCompras(); }
  seguirPerto();
}

// ---------- toques e formulários ----------
// Marca ou desmarca uma visita e avisa os carimbos e o diário.
function marcarVisita(chave, sim) {
  if (sim) S.vistos[chave] = 1; else delete S.vistos[chave];
  salvar(); desenharLugares(); document.dispatchEvent(new CustomEvent('visita', { detail: { chave, sim } }));
}
function irPara(aba) {
  document.dispatchEvent(new CustomEvent('aba', { detail: aba }));
  if (abaAberta === 'mapa' && aba !== 'mapa' && mapa) vista = mexeu || escolhido ? { center: mapa.getCenter(), zoom: mapa.getZoom(), pitch: mapa.getPitch(), bearing: mapa.getBearing() } : null;
  abaAberta = document.body.dataset.aba = aba;
  for (const a of ABAS) $(`#aba-${a}`).hidden = a !== aba && !(a === 'mapa' && mapaDeFundo());
  $('#aba-mapa').inert = $('#aba-mapa').classList.toggle('fundo', mapaDeFundo());
  document.querySelectorAll('nav button').forEach(b => b.dataset.ir === (NA_BARRA[aba] || aba) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  medir();
  if (aba === 'hoje') { globalThis.desenharHoje?.(); globalThis.enquadrarHoje?.(); }
  if (aba === 'mapa' && vistaDeHoje) { vistaDeHoje = false; if (vista) mapa?.jumpTo({ ...vista, padding: margens }); else centralizar(); }   // o mapa volta para onde ela deixou
}
$('nav').onclick = e => { const b = e.target.closest('[data-ir]'); if (!b) return; if (b.dataset.ir === 'compras' && !$('#aba-compras').hidden) abrirSetor(null); irPara(b.dataset.ir); };
document.querySelectorAll('.duas').forEach(d => { d.onclick = e => { const lado = e.target.closest('[data-lado]')?.dataset.lado; if (!lado || lado === abaAberta) return; irPara(lado); $(`#aba-${lado} [data-lado=${lado}]`).focus(); }; });
$('#placa').onclick = e => {
  if (!e.target.closest('[data-trocar]')) return;
  abrirEscolha();
};

// ---------- escolha da cidade ----------
const OUTRO_NOME = { toquio: 'tokyo', quioto: 'kyoto', nagoia: 'nagoya', fuji: 'kawaguchiko' };
const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
let cidadesAchadas = [], buscaCidade = 0, primeiraVezAberta = false, excluindoCidades = false;
const cidadesFiltradas = () => { const q = simples($('#q-cidade').value); return cidades().filter(c => [c.nome, c.jp, OUTRO_NOME[c.id] || ''].some(n => simples(n).includes(q))); };
function listarCidades() {
  const q = $('#q-cidade').value.trim(), visiveis = cidadesNaEscolha(), fora = cidades().filter(cidadeFora).length;
  const botao = c => `<button type="button" data-cidade="${esc(c.id)}" ${c === atual && !primeiraVezAberta ? 'aria-current="true"' : ''}>${iconeCidade(c.id)}${esc(c.nome)}<span>${visiveis.includes(c) ? `${emOriginal(c.jp)}${c.base ? ` ${esc(cidade(c.base).nome)}` : ''}` : 'Excluída. Trazer de volta'}</span></button>`;
  const emOrdem = (ls, linha) => { const topo = DESTAQUES.map(cidade).filter(c => ls.includes(c)), resto = ls.filter(c => !topo.includes(c)); return `${topo.map(linha).join('')}${resto.length ? `<h3>Outras cidades</h3>${resto.map(linha).join('')}` : ''}`; };
  $('#btn-excluir-cidades').hidden = !!q || primeiraVezAberta || excluindoCidades; $('#dica-excluir').hidden = !excluindoCidades;
  $('#japao').hidden = !!q || excluindoCidades;
  if (excluindoCidades) { $('#dica-excluir').textContent = `Toque nas cidades que não estão na viagem. Para trazer de volta, toque de novo.${S.familia ? ' Vale para toda a família.' : ''}`; $('#escolha-lista').innerHTML = emOrdem(cidades(), linhaExcluir); return; }
  if (!q) { desenharJapao(visiveis); $('#escolha-lista').innerHTML = `${emOrdem(visiveis, botao)}${fora ? `<button type="button" data-ver-fora>${fora === 1 ? '1 cidade excluída' : `${fora} cidades excluídas`}<span>Trazer de volta</span></button>` : ''}`; return; }
  const ls = cidadesFiltradas();
  $('#escolha-lista').innerHTML = ls.map(botao).join('') || '<p class="vazio">Não está na lista pronta. Toque em Buscar para procurar no Japão inteiro.</p>';
}
// Na hora de excluir, todas aparecem no mesmo lugar, e o toque tira ou traz de volta.
function linhaExcluir(c) {
  const f = cidadeFora(c), nota = f ? `Excluída${S.familia && f.por ? ` por ${f.por === S.familia.nome ? 'você' : f.por}` : ''}` : [c.base && cidade(c.base).nome, S.dias.some(d => d.cidade === c.id) && 'No roteiro'].filter(Boolean).join('. ');
  return `<button type="button" data-tirar="${esc(c.id)}" class="${f ? 'fora' : ''}">${iconeCidade(c.id)}<b>${esc(c.nome)}${nota ? `<small>${esc(nota)}</small>` : ''}</b><span>${f ? 'Trazer de volta' : `${icone('excluir')}<span class="so-voz">Excluir</span>`}</span></button>`;
}
function excluirCidade(c) {
  if (cidadeFora(c)) delete S.fora[chaveDaCidade(c)]; else S.fora[chaveDaCidade(c)] = { nome: c.nome, cid: '', ...(S.familia ? { por: S.familia.nome } : {}) };
  salvar(); listarCidades(); desenharRoteiro(); desenharMapas();
  [...$('#escolha-lista').querySelectorAll('[data-tirar]')].find(b => b.dataset.tirar === c.id)?.focus({ preventScroll: true });
}
function modoExcluir(liga) {
  excluindoCidades = liga; $('#escolha').classList.toggle('excluindo', liga);
  $('#escolha-titulo').textContent = liga ? 'Que cidades ficam de fora?' : 'Onde você está passeando?'; $('#btn-fechar').textContent = liga ? 'Pronto' : 'Fechar';
  if (!liga && cidadeFora(atual)) {   // ela excluiu a cidade aberta: o mapa vai para outra
    const c = [diaPadrao()?.cidade, ...DESTAQUES].map(cidade).concat(cidades()).find(c => c && !cidadeFora(c));
    if (c) trocar(c, S.dias.find(d => d.data === hoje() && d.cidade === c.id));
  }
  listarCidades(); $('#escolha').scrollTop = 0;
}
// Japão em relevo, com etiquetas ligadas a cada cidade.
function desenharJapao(visiveis) {
  const M = MAPA_JAPAO, ps = ETIQUETAS.filter(([id]) => visiveis.includes(cidade(id))).map(([id, nome, x, y]) => { const c = cidade(id); return { id, nome, x, y, cx: (c.lon - M.oeste) / (M.leste - M.oeste) * 100, cy: (M.norte - c.lat) / (M.norte - M.sul) * 100, aqui: !primeiraVezAberta && (c === atual || c.id === atual.base) }; });
  $('#japao').innerHTML = `<img src="japao.webp" alt="" width="1100" height="1205"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ps.map(p => `<path d="M${p.x} ${p.y}L${p.cx} ${p.cy}"/>`).join('')}</svg>${ps.map(p => `<i style="left:${p.cx}%;top:${p.cy}%"></i><button type="button" data-ponto="${p.id}" class="${p.aqui ? 'aqui' : ''}" style="left:${p.x}%;top:${p.y}%">${esc(p.nome)}</button>`).join('')}`;
}
function abrirEscolha(primeira = false) {
  primeiraVezAberta = primeira; buscaCidade++; $('#form-cidade').reset(); avisar('#msg-cidade', ''); listarCidades();
  $('#escolha').showModal(); $('#escolha').scrollTop = 0;
}
function escolherCidade(c) {
  if (c !== atual) delete S.fora[chaveDaCidade(c)];   // escolher uma excluída, pela busca, traz de volta
  $('#escolha').close(); irPara(mapaDeFundo() ? 'hoje' : 'mapa');   // em Hoje, ela continua em Hoje, já na cidade nova
  trocar(c, S.dias.find(d => d.data === hoje() && d.cidade === c.id));
}
$('#q-cidade').oninput = () => { buscaCidade++; avisar('#msg-cidade', ''); listarCidades(); };
$('#form-cidade').onsubmit = async e => {
  e.preventDefault(); const q = $('#q-cidade').value.trim(); if (!q) return;
  const prontas = cidadesFiltradas(); if (prontas.length === 1) return escolherCidade(prontas[0]);
  const minha = ++buscaCidade; avisar('#msg-cidade', 'Buscando…');
  try {
    const r = await buscarCidades(q); if (minha !== buscaCidade) return;
    cidadesAchadas = r; avisar('#msg-cidade', r.length ? '' : 'Não encontrei essa cidade no Japão. Tente o nome em inglês.');
    $('#japao').hidden = true; if (r.length) $('#escolha-lista').innerHTML = r.map((a, i) => `<button type="button" data-achada="${i}">${esc(a.name || q)}<span>${emOriginal(originalAchado(a))} ${esc(a.display_name)}</span></button>`).join('');
  } catch { if (minha === buscaCidade) avisar('#msg-cidade', 'Não consegui buscar agora. Confira a internet.'); }
};
$('#escolha-lista').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tirar) return excluirCidade(cidade(b.dataset.tirar));
  if ('verFora' in b.dataset) return modoExcluir(true);
  escolherCidade(b.dataset.cidade ? cidade(b.dataset.cidade) : cidadeAchada(cidadesAchadas[b.dataset.achada], $('#q-cidade').value.trim()));
};
$('#japao').onclick = e => { const b = e.target.closest('[data-ponto]'); if (b) escolherCidade(cidade(b.dataset.ponto)); };
$('#btn-fechar').onclick = () => { if (excluindoCidades) modoExcluir(false); else $('#escolha').close(); };
$('#btn-excluir-cidades').onclick = () => modoExcluir(true);
$('#escolha').addEventListener('close', () => { if (excluindoCidades) modoExcluir(false); });   // fechou pelo gesto de voltar
$('#btn-local').onclick = () => { if (quadro === 'lugar') abrirQuadro('fechado'); $('#aviso-local').classList.add('fala'); localizar(); };   // fala: o aviso aparece também com o quadro recolhido
$('#btn-tamanho').onclick = $('#btn-puxar').onclick = alternarLista;
$('#btn-fechar-lugar').onclick = () => { abrirQuadro('fechado'); $('#btn-tamanho').focus({ preventScroll: true }); };
mapa?.on('click', () => { if (!$('#aba-mapa').classList.contains('mirando')) abrirQuadro('fechado'); });
// Arrastar o quadro para cima abre a lista; para baixo, recolhe. Com a lista aberta, só pela alça, porque o resto rola.
let puxada = null;
$('#lista-caixa').addEventListener('touchstart', e => { puxada = e.touches.length === 1 && !trajeto && (quadro !== 'lista' || e.target.closest('#btn-puxar,#filtros')) ? e.touches[0] : null; }, { passive: true });
$('#lista-caixa').addEventListener('touchend', e => {
  if (!puxada) return; const f = e.changedTouches[0], x = f.clientX - puxada.clientX, y = f.clientY - puxada.clientY; puxada = null;
  if (Math.abs(y) > 30 && Math.abs(y) > Math.abs(x)) abrirQuadro(y < 0 ? 'lista' : 'fechado');
}, { passive: true });
$('#btn-3d').onclick = alternar3d;
$('#filtros').onclick = e => {
  const b = e.target.closest('[data-filtro]'); if (!b) return; const f = b.dataset.filtro; abrirQuadro('lista');
  if (f === 'perto' || f === 'saque') abrirPerto(f); else if (f === 'coberto') abrirCobertos(); else if (f.startsWith('vivo:')) buscarAoRedor(f.slice(5));
  else { filtro = f; escolhido = null; lojaVista = null; desenharLugares(); }
  if (eu) avisarDistancia();
};
$('#cabeca-lista').onclick = tocarPerto;
$('#lugares').onclick = e => {
  const li = e.target.closest('[data-chave]'); if (!li) return; const k = li.dataset.chave;
  if (e.target.closest('[data-lugar]')) return escolher(k);
  if (e.target.closest('[data-nome]')) { const l = lugaresVisiveis().find(x => x.chave === k); return l && mostrarGrande(l.jp, l.nome, l.traducao, true); }
  if (e.target.closest('[data-visto]')) marcarVisita(k, !S.vistos[k]);
  if (e.target.closest('[data-excluir]')) excluirDoMapa(lugaresVisiveis().find(x => x.chave === k));
  if (e.target.closest('[data-voltar]')) trazerDeVolta(k);
};
$('#excluidos').onclick = e => { if (e.target.closest('button')) { trazerDeVolta(e.target.closest('[data-chave]').dataset.chave); $('#excluidos summary').focus(); } };
let achados = [];
$('#form-lugar').onsubmit = async e => {
  e.preventDefault(); const q = $('#novo-lugar').value.trim(); if (!q) return;
  $('#achados-lugar').innerHTML = '<li class="vazio">Buscando…</li>';
  try {
    achados = await nominatim(q, atual);
    $('#achados-lugar').innerHTML = achados.map((a, i) => `<li><h3>${esc(a.name || q)}</h3>${emOriginal(originalAchado(a))}<p>${esc(a.display_name)}</p><div class="acoes"><button type="button" data-i="${i}">Adicionar</button></div></li>`).join('') || '<li class="vazio">Não encontrei. Tente o nome em inglês ou japonês.</li>';
  } catch { $('#achados-lugar').innerHTML = '<li class="vazio">Não consegui buscar agora. Confira a internet.</li>'; }
};
$('#achados-lugar').onclick = e => {
  const b = e.target.closest('[data-i]'); if (!b) return; const a = achados[b.dataset.i];
  const nome = a.name || $('#novo-lugar').value.trim(), lista = S.extras[atual.id] ||= [];
  if (!todosFixos().some(x => x.nome === nome)) lista.push({ nome, tipo: 'ver', lat: +a.lat, lon: +a.lon, ...(originalAchado(a) ? { jp: originalAchado(a) } : {}), ...(S.familia ? { dica: '', por: S.familia.nome } : { dica: 'Adicionado por você.' }) });
  const { chave } = todosFixos().find(x => x.nome === nome); delete S.fora[chave];   // adicionar de novo traz de volta o que foi excluído
  salvar(); $('#achados-lugar').innerHTML = ''; $('#form-lugar').reset(); filtro = 'todos'; escolher(chave, true);
};
// ---------- setores da lista de compras ----------
function abrirSetor(id) {
  setorAberto = id; itemAberto = null; const s = SETORES.find(x => x.id === id);
  if (s) {
    $('#lojas').innerHTML = semRepetir([...s.lojas, ...Object.keys(LOJAS)]).map(l => `<option value="${esc(l)}">`).join('');
    $('#c-setor').value = id; $('#novo-item').open = false;
  }
  desenharCompras(); $('#aba-compras').scrollTop = 0; if (s) verificarLojas();
}
function verLoja(loja) {
  const l = lojaPerto(loja).itens[0], naLista = [...lojasPedidas(), ...lojasDaFamilia()].some(x => mesmaLoja(x, loja));
  lojaVista = naLista ? null : loja; irPara('mapa'); filtro = naLista ? 'loja' : 'todos'; escolher(`loja|${l.lat},${l.lon}`, true);
}
function repetirLojas(lojas) { for (const l of lojas) delete cacheLojas[chaveLoja(l)]; desenhar(); verificarLojas(); }
$('#c-setor').innerHTML = SETORES.map(s => `<option value="${s.id}">${s.nome}</option>`).join('');
$('#lista-setores').onclick = e => { const b = e.target.closest('[data-setor]'); if (b) { abrirSetor(b.dataset.setor); $('#setor-nome').focus(); } };
$('#btn-setores').onclick = () => { const id = setorAberto; abrirSetor(null); $(`[data-setor=${id}]`).focus(); };
$('#lojas-setor').onclick = e => {
  if (e.target.closest('[data-mapa-loja]')) verLoja(e.target.closest('[data-loja]').dataset.loja);
  if (e.target.closest('[data-repetir-lojas]')) repetirLojas(lojasDoSetor(SETORES.find(s => s.id === setorAberto)).filter(l => lojaPerto(l).estado === 'erro'));
};
let mudando = null;
$('#mudar-lista').onclick = e => {
  const b = e.target.closest('[data-para]'); if (!b) return;
  mudando.setor = b.dataset.para; salvar(); $('#mudar').close(); desenhar(); verificarLojas();
};
$('#btn-mudar-fechar').onclick = () => $('#mudar').close();
$('#form-compra').onsubmit = async e => {
  e.preventDefault(); const item = $('#c-item').value.trim(); if (!item) return;
  const setor = $('#c-setor').value;
  const c = { id: novoId(), item, loja: $('#c-loja').value.trim(), nota: $('#c-nota').value.trim(), setor, ok: false, ...($('#c-oculto').checked && S.familia?.quer ? { oculto: true } : {}) };
  if (!await produtoNovo.guardar(c)) return;   // valor, link e foto: compras.js
  S.compras.push(c); salvar(); $('#form-compra').reset(); produtoNovo.abrir(null); desenhar(); abrirSetor(setor);
};
$('#compras').onclick = e => {
  const li = e.target.closest('[data-id]'); if (!li) return; const c = S.compras.find(x => x.id === li.dataset.id);
  if (e.target.matches('input')) { c.ok = e.target.checked; salvar(); desenhar(); verificarLojas(); }
  else if (e.target.closest('[data-apagar]')) { S.compras = S.compras.filter(x => x !== c); salvar(); soltarFoto(c.foto); desenhar(); }
  else if (e.target.closest('[data-oculto]')) { c.oculto = !c.oculto; salvar(); desenharCompras(); }
  else if (e.target.closest('[data-repetir]')) repetirLojas([c.loja]);
  else if (e.target.closest('[data-ver-loja]')) verLoja(c.loja);
  else if (e.target.closest('[data-ver-foto]')) verFotos(Cofre.item(c.foto), 0);   // diario.js
  else if (e.target.closest('[data-opcoes]')) mostrarOpcoes(c);
  else if (e.target.closest('[data-editar]')) abrirEdicao(c, !!e.target.closest('.valor'));
  else if (e.target.closest('[data-mudar]')) {
    mudando = c; $('#mudar-item').textContent = c.item;
    $('#mudar-lista').innerHTML = SETORES.map(s => `<button type="button" data-para="${s.id}"${s.id === setorDe(c) ? ' aria-current="true"' : ''}>${s.nome}</button>`).join('');
    $('#mudar').showModal();
  }
};
$('#d-cidade').onchange = () => { $('#outra-cidade').hidden = $('#d-cidade').value !== 'outra'; };
// O id da cidade escolhida em um formulário de dia. "Outra cidade…" é buscada pelo nome; se não der, o motivo aparece em msg e não devolve nada.
async function cidadeDoFormulario(sel, outra, msg) {
  const id = $(sel).value; if (id !== 'outra') return id;
  const q = $(outra).value.trim(); if (!q) { avisar(msg, 'Escreva o nome da cidade.'); return ''; }
  try {
    const [a] = await buscarCidades(q); if (a) return cidadeAchada(a, q).id;
    avisar(msg, 'Não encontrei essa cidade no Japão. Tente o nome em inglês.');
  } catch { avisar(msg, 'Não consegui buscar a cidade agora. Confira a internet.'); }
  return '';
}
$('#form-dia').onsubmit = async e => {
  e.preventDefault(); avisar('#msg-dia', '');
  const data = $('#d-data').value, nota = $('#d-nota').value.trim(), id = await cidadeDoFormulario('#d-cidade', '#d-outra', '#msg-dia'); if (!id) return;
  S.dias.push({ id: novoId(), data, cidade: id, nota }); salvar();
  $('#d-nota').value = ''; $('#d-outra').value = ''; desenhar();
};
$('#dias').onclick = e => {
  const li = e.target.closest('[data-id]'); if (!li) return; const d = S.dias.find(x => x.id === li.dataset.id);
  if (e.target.closest('[data-abrir]')) { irPara('mapa'); trocar(cidade(d.cidade), d); }
  if (e.target.closest('[data-mudar]')) editarDia(d);   // dia.js
  if (e.target.closest('[data-apagar]')) { S.dias = S.dias.filter(x => x !== d); salvar(); if (dia === d) dia = undefined; desenhar(); }
};
$('#btn-copiar').onclick = async () => {
  const t = JSON.stringify({ ...S, familia: undefined, mala: ler('viagem-mala', undefined), carimbos: ler('viagem-carimbos', undefined) });   // o código da família não vai na cópia
  try { await navigator.clipboard.writeText(t); avisar('#msg-dados', 'Copiado. Cole em uma nota para guardar.'); }
  catch { $('#colar').value = t; $('#colar').select(); avisar('#msg-dados', 'Selecione e copie o texto acima.'); }
};
// O texto colado pode trazer o setor pelo nome ("Skincare") ou pelo id; sem ele, o app sugere.
const setorColado = t => { const s = SETORES.find(x => [x.id, simples(x.nome)].includes(simples(String(t || '')))); return s ? { setor: s.id } : {}; };
// Soma itens à lista, sem repetir item da mesma loja. Devolve quantos entraram.
function somarCompras(compras) {
  const chave = c => JSON.stringify([c.item.trim().toLowerCase(), c.loja.trim().toLowerCase()]), ja = new Set(S.compras.map(chave));
  const novas = compras.filter(c => !ja.has(chave(c)) && ja.add(chave(c)));
  S.compras.push(...novas); return novas.length;
}
// Na viagem em família o texto colado só acrescenta: substituir apagaria o roteiro de todos.
function somarCopia(novo) {
  const igual = d => JSON.stringify(limparDia(d)), ja = new Set(S.dias.map(igual));
  S.cidades.push(...novo.cidades.filter(c => !cidade(c.id)));
  S.dias.push(...novo.dias.filter(d => !ja.has(igual(d)) && ja.add(igual(d))));
  for (const [k, v] of Object.entries(novo.extras)) { const tem = S.extras[k] ||= []; tem.push(...v.filter(l => !novo.fora[`${k}|${l.nome}`] && !tem.some(x => x.nome === l.nome))); }
  Object.assign(S.vistos, novo.vistos); somarCompras(novo.compras);
}
$('#btn-colar').onclick = () => {
  try {
    const n = JSON.parse($('#colar').value);
    if (n?.tipo === 'roteiro') { if (!oferecerRoteiro(n)) throw 0; $('#colar').value = ''; return avisar('#msg-dados', ''); }   // roteiro.js: só acrescenta
    // O texto leva o link, mas da foto só o número: ela reaparece se o texto voltar para o celular em que está.
    const compras = listaDe(n.compras).filter(c => c?.item).map(c => ({ id: novoId(), item: String(c.item).trim(), loja: String(c.loja || '').trim(), nota: String(c.nota || ''), ...setorColado(c.setor), ok: !!c.ok, ...(c.oculto ? { oculto: true } : {}), ...(lerValor(c.valor) ? { valor: lerValor(c.valor) } : {}), ...(lerLink(c.link) ? { link: lerLink(c.link) } : {}), ...(fotoDaCompra(c) ? { foto: c.foto } : {}) }));
    // Texto só com compras: soma à lista e não mexe no resto.
    if (compras.length && Object.keys(n).join() === 'compras') {
      const novas = somarCompras(compras); salvar(); $('#colar').value = ''; desenhar(); verificarLojas();
      return avisar('#msg-dados', !novas ? 'Esses itens já estavam na sua lista de compras.' : novas === 1 ? 'Pronto, 1 item novo na lista de compras.' : `Pronto, ${novas} itens novos na lista de compras.`);
    }
    const novo = {
      ...VAZIO, compras, extras: {}, aqui: n.aqui?.cidade ? { cidade: String(n.aqui.cidade) } : null,
      dias: listaDe(n.dias).filter(limparDia).map(d => ({ id: novoId(), ...limparDia(d) })),
      cidades: listaDe(n.cidades).filter(c => idValido(String(c?.id)) && limparCidade(c)).map(c => ({ id: String(c.id), ...limparCidade(c), lugares: [] })),
      vistos: Object.fromEntries(Object.keys(n.vistos || {}).filter(k => k.includes('|')).map(k => [k, 1])),
      fora: Object.fromEntries(Object.entries(n.fora || {}).map(([k, v]) => [k, limparExcluido(v, k)]).filter(([, v]) => v)),
    };
    for (const [k, v] of Object.entries(n.extras || {})) if (idValido(k)) novo.extras[k] = listaDe(v).filter(x => x?.nome && limparLugar(x)).map(x => ({ nome: String(x.nome), ...limparLugar(x) }));
    if (!novo.aqui && !novo.dias.length && !novo.compras.length && !Object.keys(novo.extras).length) throw 0;
    if (n.mala) receberMala(n.mala, S.familia);
    if (n.carimbos) receberCarimbos(n.carimbos, S.familia);
    if (S.familia) { somarCopia(novo); salvar(); $('#colar').value = ''; desenhar(); verificarLojas(); return avisar('#msg-dados', 'Pronto. O texto foi somado à viagem da família, sem apagar nada.'); }
    S = novo; salvar(); $('#colar').value = '';
    const c = cidade(S.aqui?.cidade), p = c ? undefined : diaPadrao(); trocar(c || cidade(p?.cidade) || CIDADES[0], p); avisar('#msg-dados', 'Pronto, dados carregados.');
  } catch { avisar('#msg-dados', 'Esse texto não parece ser uma cópia do app. Nada foi alterado.'); }
};
// Ao voltar para o app, atualiza o que depende da data ("Hoje"). A cidade só muda quando ela é escolhida.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { desenharPlaca(); desenharRoteiro(); globalThis.desenharHoje?.(); } });

$('#d-data').value = hoje();
mostrarBotao3d(); desenhar(); abrirQuadro(mapa ? 'fechado' : 'lista'); centralizar();
{ const r = new ResizeObserver(medir); r.observe($('#placa')); r.observe($('#lista-caixa')); r.observe($('#botoes-familia')); } addEventListener('resize', medir); verificarLojas();
if (ler('viagem-local', 0)) localizar();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
