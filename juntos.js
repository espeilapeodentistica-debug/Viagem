'use strict';
// O que a família combina no mapa: o ponto de encontro (lugar e horário) e os corações nos passeios.
// Este arquivo só define funções e liga os botões dele. Quem desenha é app.js, que carrega depois. Os registros viajam pelo familia.js.
const itensDaFamilia = tipo => Object.entries(S.familia?.itens || {}).filter(([k]) => k.startsWith(`${tipo}:`)).map(([k, t]) => { const v = JSON.parse(t); return { ...v, id: k.slice(tipo.length + 1), por: textoDe(v.por, 40), em: +v.em || 0 }; });

// ---------- corações: "voto:<lugar>|<pessoa>" ----------
function coracoes() {   // chave do lugar → pessoas que querem ir
  const f = S.familia, r = new Map();
  for (const k of Object.keys(f?.itens || {})) {
    if (!k.startsWith('voto:')) continue;
    const i = k.lastIndexOf('|'), lugar = k.slice(5, i), quem = k.slice(i + 1);
    if (quem === f.eu || Object.hasOwn(f.pessoas, quem)) r.set(lugar, [...(r.get(lugar) || []), quem]);
  }
  return r;
}
const temCoracao = l => !!S.familia && !['loja', 'live'].includes(l.tipo);
// Os mais queridos vêm antes; os que a família já visitou voltam para a ordem de distância.
const amorPor = () => { const c = coracoes(); return x => temCoracao(x) && !S.vistos[x.chave] ? c.get(x.chave)?.length || 0 : 0; };
function textoCoracoes(quem) {
  const f = S.familia, nomes = quem.filter(p => p !== f.eu).map(p => f.pessoas[p]).sort((a, b) => a.localeCompare(b, 'pt'));
  if (quem.includes(f.eu)) nomes.unshift('Você');
  return !nomes.length ? '' : nomes.length === 1 ? `${nomes[0]} quer ir` : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} querem ir`;
}
function botaoCoracao(l, quem = []) {
  if (!temCoracao(l)) return '';
  return `<button type="button" class="amar" data-amar aria-pressed="${quem.includes(S.familia.eu)}" aria-label="Quero ir: ${esc(l.nome)}">${icone('voto')}<b>${quem.length || ''}</b></button>`;
}
const linhaCoracao = (l, quem = []) => temCoracao(l) ? `<p class="querem"${quem.length ? '' : ' hidden'}>${esc(textoCoracoes(quem))}</p>` : '';
// Muda só este lugar na tela: a lista se reordena no próximo desenho, para não fugir do dedo.
function votar(li) {
  const k = li.dataset.chave, meu = S.familia.eu, tinha = coracoes().get(k)?.includes(meu);
  if (!familia.guardar('voto', `${k}|${meu}`, tinha ? null : {})) return;
  const quem = coracoes().get(k) || [], b = li.querySelector('[data-amar]'), p = li.querySelector('.querem');
  b.setAttribute('aria-pressed', !tinha); b.querySelector('b').textContent = quem.length || '';
  p.textContent = textoCoracoes(quem); p.hidden = !quem.length;
}

// ---------- ponto de encontro: "ponto:<id>" ----------
const UMA_HORA = 36e5, FICA = 3 * UMA_HORA;   // some do app 3 horas depois do horário
const instante = (data, hora) => /^\d{4}-\d\d-\d\d$/.test(data) && /^\d\d:\d\d$/.test(hora) ? Date.parse(`${data}T${hora}:00+09:00`) : NaN;   // o horário é sempre o do Japão
const foraDoFuso = () => new Date().getTimezoneOffset() !== -540;
const encontros = () => itensDaFamilia('ponto').map(p => ({ id: p.id, por: p.por, nome: textoDe(p.nome, 80), nota: textoDe(p.nota, 200), lat: p.lat, lon: p.lon, data: textoDe(p.data, 10), hora: textoDe(p.hora, 5), t: instante(p.data, p.hora) }))
  .filter(p => p.nome && noMapa(p) && p.t > Date.now() - FICA).sort((a, b) => a.t - b.t);
const maiuscula = t => t[0].toUpperCase() + t.slice(1);
const diaDoEncontro = p => { const { data } = agoraNoJapao(), amanha = new Date(Date.parse(data) + 24 * UMA_HORA).toISOString().slice(0, 10); return p.data === data ? 'Hoje' : p.data === amanha ? 'Amanhã' : maiuscula(dataBonita(p.data)); };
function faltaPara(t) {
  const m = Math.round((t - Date.now()) / 6e4), n = Math.abs(m), texto = n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;
  return n >= 1440 ? '' : m > 0 ? `em ${texto}` : m > -5 ? 'agora' : `há ${texto}`;
}
const cidadeDoPonto = p => { const c = cidades().map(c => ({ nome: c.nome, m: metros(c, p) })).sort((a, b) => a.m - b.m)[0]; return c.m < 45000 ? c.nome : ''; };

let pinosEncontro = [], telaPinos = '';
// Chamada a cada desenho da placa e de meio em meio minuto; só mexe no que mudou.
function desenharEncontros() {
  const ps = encontros(), p = ps.find(x => x.t > Date.now() - UMA_HORA / 2) || ps.at(-1), caixa = $('#placa .encontros');
  const tela = p ? `<button type="button" data-encontros aria-label="Ponto de encontro: ${esc(p.nome)}, ${diaDoEncontro(p)} às ${p.hora}">${icone('encontro')}<span><b>${diaDoEncontro(p) === 'Hoje' ? '' : `${diaDoEncontro(p)}, `}${p.hora}</b> ${esc(p.nome)}</span><em></em></button>` : '';
  if (caixa.tela !== tela) caixa.innerHTML = caixa.tela = tela;
  if (p) caixa.querySelector('em').textContent = faltaPara(p.t);
  $('#btn-encontro').hidden = !S.familia;
  if ($('#encontros').open) listarEncontros();
  const novos = JSON.stringify(ps.map(x => [x.id, x.nome, x.lat, x.lon, x.hora]));
  if (!mapa || novos === telaPinos) return;
  telaPinos = novos; pinosEncontro.forEach(x => x.remove());
  pinosEncontro = ps.map(x => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pino encontro'; b.setAttribute('aria-label', `Ponto de encontro: ${x.nome}, ${x.hora}`);
    b.innerHTML = `${icone('encontro')}<span>${x.hora} ${esc(x.nome)}</span>`; b.onclick = e => { e.stopPropagation(); abrirEncontros(); };
    return new maplibregl.Marker({ element: b }).setLngLat([x.lon, x.lat]).addTo(mapa);
  });
}

// ---------- lista dos encontros marcados ----------
function listarEncontros() {
  $('#btn-marcar').hidden = !S.familia;
  const ps = encontros(), foco = document.activeElement?.closest('#lista-encontros [data-fazer]'), qual = foco && [foco.closest('li').dataset.id, foco.dataset.fazer];
  const tela = ps.map(p => {
    const onde = [cidadeDoPonto(p), eu && metros(eu, p) < 100000 && `a ${textoDist(metros(eu, p))} de você`].filter(Boolean).join(', ');
    return `<li data-id="${esc(p.id)}"${p.por === S.familia?.nome ? ' class="meu"' : ''}><h3>${esc(p.nome)}</h3><p class="quando"><b>${diaDoEncontro(p)}, às ${p.hora}</b> ${faltaPara(p.t)}${foraDoFuso() ? ' (horário do Japão)' : ''}</p>${p.nota ? `<p>${esc(p.nota)}</p>` : ''}<p>${esc([onde, `Marcado por ${p.por === S.familia.nome ? 'você' : p.por}`].filter(Boolean).join('. '))}.</p>
      <button type="button" class="grupo" data-fazer="avisar">Avisar no grupo</button>
      <div class="acoes"><a href="${esc(comoChegar({ ...p, meu: true }))}" target="_blank" rel="noopener">Como chegar</a><button type="button" data-fazer="ver">Ver no mapa</button><button type="button" data-fazer="mudar">Mudar</button><button type="button" data-fazer="tirar">${tirando === p.id ? 'Toque de novo para cancelar' : 'Cancelar encontro'}</button></div></li>`;
  }).join('') || '<li class="vazio">Nenhum encontro marcado.</li>', l = $('#lista-encontros');
  if (l.tela === tela) return;
  l.innerHTML = l.tela = tela; if (qual) l.querySelector(`li[data-id="${CSS.escape(qual[0])}"] [data-fazer="${qual[1]}"]`)?.focus();
}
let tirando = null;   // encontro que espera o segundo toque para ser cancelado
function abrirEncontros(aviso = '') {
  tirando = null; listarEncontros(); avisar('#msg-encontros', aviso); if (!$('#encontros').open) $('#encontros').showModal();
}
async function avisarNoGrupo(p) {
  const text = `Ponto de encontro: ${p.nome}${p.nota ? ` (${p.nota})` : ''}, ${dataBonita(p.data)}, às ${p.hora}${foraDoFuso() ? ' no horário do Japão' : ''}. Mapa: https://www.google.com/maps/search/?${new URLSearchParams({ api: 1, query: `${p.lat},${p.lon}` })}`;
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); avisar('#msg-encontros', 'Mensagem copiada. Cole na conversa da família.'); }
  catch { avisar('#msg-encontros', 'Não consegui copiar a mensagem neste celular.'); }
}
function verNoMapa(p) {
  $('#encontros').close(); irPara('mapa'); mexeu = true; abrirQuadro('fechado');
  mapa?.[metros({ lat: mapa.getCenter().lat, lon: mapa.getCenter().lng }, p) > 5000 ? 'jumpTo' : 'easeTo']({ center: [p.lon, p.lat], zoom: Math.max(mapa.getZoom(), 16) });
}

// ---------- marcar ou mudar ----------
let alvo = null, editando = '', lugaresDoForm = [];   // alvo: { lat, lon, nome } de um lugar da lista, ou sem nome, que ela escreve
function mostrarAlvo() {
  lugaresDoForm = lugaresFixos().map(l => ({ ...l, m: metros(origem(), l) })).sort((a, b) => a.m - b.m);
  const op = (v, t) => `<option value="${v}">${esc(t)}</option>`;
  $('#n-lugar').innerHTML = (alvo ? op('alvo', alvo.nome || 'Ponto marcado') : op('', 'Escolha o lugar')) + (mapa ? op('mapa', 'Marcar no mapa') : '') + (navigator.geolocation ? op('eu', 'Onde estou agora') : '')
    + `<optgroup label="${esc(`Lugares em ${atual.nome}`)}">${lugaresDoForm.map((l, i) => op(i, l.nome)).join('')}</optgroup>`;
  $('#n-nome-caixa').hidden = !alvo || !!alvo.nome; $('#n-nome').required = !$('#n-nome-caixa').hidden;
}
function abrirEncontro(p, novoAlvo = null) {
  terminarMira(); $('#encontros').close(); editando = p?.id || ''; alvo = p ? { lat: p.lat, lon: p.lon } : novoAlvo;
  const t = new Date(Math.ceil((Date.now() + UMA_HORA / 2) / (UMA_HORA / 2)) * UMA_HORA / 2 + 9 * UMA_HORA).toISOString();   // a próxima meia hora cheia, no Japão
  $('#n-nome').value = p?.nome || ''; $('#n-data').value = p?.data || t.slice(0, 10); $('#n-hora').value = p?.hora || t.slice(11, 16); $('#n-nota').value = p?.nota || '';
  $('#encontro-titulo').textContent = p ? 'Mudar o encontro' : 'Marcar ponto de encontro'; $('#form-encontro [type=submit]').textContent = p ? 'Guardar' : 'Marcar';
  $('#n-fuso').hidden = !foraDoFuso(); avisar('#msg-encontro', ''); mostrarAlvo(); $('#encontro').showModal();
}
function escolherAlvo(v) {
  avisar('#msg-encontro', ''); if (v === 'alvo') return;
  if (v === 'mapa') return mirar();
  $('#n-nome').value = '';
  if (v !== 'eu') { const l = lugaresDoForm[v]; alvo = { nome: l.nome, lat: l.lat, lon: l.lon }; return mostrarAlvo(); }
  alvo = null; avisar('#msg-encontro', 'Procurando você…');
  const usar = p => { alvo = { lat: p.lat, lon: p.lon }; avisar('#msg-encontro', ''); mostrarAlvo(); }, aqui = () => vigia != null && eu;   // parada, a pessoa não gera posição nova: vale a que o mapa já acompanha
  navigator.geolocation.getCurrentPosition(g => { if ($('#n-lugar').value === 'eu') usar({ lat: g.coords.latitude, lon: g.coords.longitude }); }, () => {
    if ($('#n-lugar').value !== 'eu') return; if (aqui()) return usar(eu);
    mostrarAlvo(); avisar('#msg-encontro', 'Não consegui achar sua localização. Escolha um lugar da lista ou marque no mapa.');
  }, { enableHighAccuracy: true, timeout: aqui() ? 3000 : 20000, maximumAge: 30000 });
}
function guardarEncontro(e) {
  e.preventDefault(); const nome = alvo?.nome || $('#n-nome').value.trim(), data = $('#n-data').value, hora = $('#n-hora').value, t = instante(data, hora);
  if (!alvo) return avisar('#msg-encontro', 'Escolha o lugar do encontro.');
  if (!nome) return avisar('#msg-encontro', 'Escreva um nome para o lugar.');
  if (!(t > Date.now() - 5 * 6e4)) return avisar('#msg-encontro', 'Esse horário já passou no Japão.');
  for (const p of itensDaFamilia('ponto')) if (!(instante(p.data, p.hora) > Date.now() - 24 * UMA_HORA)) familia.guardar('ponto', p.id, null);   // os antigos não se acumulam
  if (!familia.guardar('ponto', editando || novoId(), { nome: nome.slice(0, 80), lat: +alvo.lat.toFixed(6), lon: +alvo.lon.toFixed(6), data, hora, nota: $('#n-nota').value.trim().slice(0, 200) })) return avisar('#msg-encontro', 'Não consegui guardar. Tente de novo.');
  $('#encontro').close(); desenharEncontros();
  abrirEncontros(navigator.onLine ? 'Pronto. Quem ligou os avisos recebe agora no celular. Para os outros, mande também no grupo.' : 'Guardado neste celular. A família só vê quando a internet voltar.');
}

// ---------- marcar no mapa: ela arrasta o mapa e o ponto fica no meio ----------
const mirando = () => $('#aba-mapa').classList.contains('mirando');
function posicionarMira() { if (!mirando()) return; const p = mapa.project(mapa.getCenter()); $('#mira').style.transform = `translate(${p.x}px,${p.y}px)`; }
function mirar() {
  $('#encontro').close(); irPara('mapa'); $('#aba-mapa').classList.add('mirando'); medir();
  mexeu = true; mapa.easeTo({ ...PLANO, zoom: Math.max(mapa.getZoom(), 16), ...(alvo ? { center: [alvo.lon, alvo.lat] } : {}) }); posicionarMira(); $('#btn-mira').focus();
}
function terminarMira() {
  if (!mirando()) return;
  $('#aba-mapa').classList.remove('mirando'); medir();
  if (em3d) mapa.easeTo(INCLINADO);
}

addEventListener('DOMContentLoaded', () => {   // depois do app.js
  $('#lugares').addEventListener('click', e => {
    const li = e.target.closest('[data-chave]'); if (!li) return;
    if (e.target.closest('[data-amar]')) votar(li);
    if (e.target.closest('[data-encontro-aqui]')) { const l = lugaresVisiveis().find(x => x.chave === li.dataset.chave); abrirEncontro(null, { nome: l.nome, lat: l.lat, lon: l.lon }); }
  });
  $('#placa').addEventListener('click', e => { if (e.target.closest('[data-encontros]')) abrirEncontros(); });
  $('#btn-encontro').onclick = $('#btn-marcar').onclick = () => abrirEncontro();
  $('#btn-encontros-fechar').onclick = () => $('#encontros').close();
  $('#btn-encontro-fechar').onclick = () => $('#encontro').close();
  $('#n-lugar').onchange = e => escolherAlvo(e.target.value);
  $('#form-encontro').onsubmit = guardarEncontro;
  $('#lista-encontros').onclick = e => {
    const b = e.target.closest('[data-fazer]'); if (!b) return; const id = b.closest('li').dataset.id, p = encontros().find(x => x.id === id), o = b.dataset.fazer;
    if (!p) return listarEncontros();
    if (o === 'ver') return verNoMapa(p);
    if (o === 'avisar') return avisarNoGrupo(p);
    if (o === 'mudar') return abrirEncontro(p);
    if (tirando !== id) { tirando = id; return listarEncontros(); }
    tirando = null; familia.guardar('ponto', id, null); desenharEncontros(); avisar('#msg-encontros', 'Encontro cancelado.');
  };
  $('#btn-mira').onclick = () => { const c = mapa.getCenter(); alvo = { lat: c.lat, lon: c.lng }; $('#n-nome').value = ''; terminarMira(); mostrarAlvo(); $('#encontro').showModal(); };
  $('#btn-mira-fechar').onclick = () => { terminarMira(); mostrarAlvo(); $('#encontro').showModal(); };
  document.addEventListener('aba', terminarMira);   // ir para outra aba desiste de marcar no mapa
  mapa?.on('move', posicionarMira); mapa?.on('resize', posicionarMira);
  setInterval(() => { if (!document.hidden && S.familia) desenharEncontros(); }, 30000);
});
