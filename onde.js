'use strict';
// Onde está cada um da família, com uma mini foto. A posição sai do celular só se a pessoa ligar, e só com o app aberto.
// Com o app fechado fica o último lugar, com a hora. Só define funções e liga os botões dele; os registros viajam pelo familia.js.
// "onde:<pessoa>" = { lat, lon, em }; "foto:<pessoa>" = { img }. S.familia.onde: esta pessoa escolheu aparecer.
const SOME_EM = 24 * UMA_HORA;
const LIFE360 = /Android/.test(navigator.userAgent) ? 'https://play.google.com/store/apps/details?id=com.life360.android.safetymapd' : eIphone() ? 'https://apps.apple.com/app/id384830320' : 'https://www.life360.com/';

const itemDe = (tipo, id) => { const t = S.familia?.itens[`${tipo}:${id}`]; return t ? JSON.parse(t) : null; };
const fotoDe = id => { const img = itemDe('foto', id)?.img; return typeof img === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,15000}$/.test(img) ? img : ''; };
function ondeDe(id) { const v = itemDe('onde', id), em = Math.min(+v?.em || 0, Date.now()); return noMapa(v) && Date.now() - em < SOME_EM ? { lat: v.lat, lon: v.lon, em } : null; }
const retrato = (id, nome) => fotoDe(id) ? `<img src="${fotoDe(id)}" alt="">` : `<b>${esc([...nome.trim()][0]?.toUpperCase() || '?')}</b>`;
const faz = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 3 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h`; };
function osOutros() { const f = S.familia; return f ? Object.entries(f.pessoas).filter(([id]) => id !== f.eu).map(([id, nome]) => ({ id, nome, onde: ondeDe(id) })).sort((a, b) => !a.onde - !b.onde || a.nome.localeCompare(b.nome, 'pt')) : []; }

// ---------- no mapa ----------
const marcas = new Map(); let vendo = '';   // vendo: a pessoa tocada, com nome e hora à mostra
function desenharPessoas() {
  const f = S.familia, ps = osOutros().filter(p => p.onde);
  $('#btn-gente').hidden = $('#btn-life360').hidden = !f;
  for (const [id, m] of marcas) if (!ps.some(p => p.id === id)) { m.remove(); marcas.delete(id); }
  if (mapa) for (const p of ps) {
    let m = marcas.get(p.id);
    if (!m) {
      const b = document.createElement('button'); b.type = 'button'; b.onclick = e => { e.stopPropagation(); vendo = vendo === p.id ? '' : p.id; desenharPessoas(); };
      marcas.set(p.id, m = new maplibregl.Marker({ element: b }).setLngLat([p.onde.lon, p.onde.lat]).addTo(mapa));
    }
    const b = m.getElement(), tela = `${retrato(p.id, p.nome)}<span>${esc(p.nome)}<em>${faz(p.onde.em)}</em></span>`;
    b.classList.add('gente'); b.classList.toggle('ativo', vendo === p.id); b.classList.toggle('antiga', faz(p.onde.em) !== 'agora'); b.setAttribute('aria-label', `${p.nome}, ${faz(p.onde.em)}`);
    if (b.tela !== tela) b.innerHTML = b.tela = tela;
    m.setLngLat([p.onde.lon, p.onde.lat]);
  }
  espalhar(); minhaFotoNoMapa();
  if ($('#pessoas').open) listarPessoas();
}
// A família costuma estar junta: as fotos no mesmo lugar ficam lado a lado, e acima do ponto de quem olha.
function espalhar() {
  if (!mapa || !marcas.size) return;
  const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), meu = eu && mapa.project([eu.lon, eu.lat]), grupos = [];
  for (const m of marcas.values()) { const p = mapa.project(m.getLngLat()), g = grupos.find(x => longe(x[0].p, p) < 36); if (g) g.push({ m, p }); else grupos.push([{ m, p }]); }
  for (const g of grupos) g.forEach((x, i) => x.m.setOffset([(i - (g.length - 1) / 2) * 42, meu && longe(g[0].p, meu) < 36 ? -40 : 0]));
}
function minhaFotoNoMapa() {
  const d = pinoEu?.getElement(), foto = S.familia ? fotoDe(S.familia.eu) : ''; if (!d) return;
  d.classList.toggle('com-foto', !!foto); d.style.backgroundImage = foto ? `url(${foto})` : '';
}

// ---------- a minha posição e a minha foto ----------
let mandei = null, posicaoEm = 0;   // mandei: a última posição enviada; posicaoEm: quando o celular deu a última
// Sem redesenhar o app inteiro: a posição muda toda hora.
function guardarMeu(tipo, v) {
  const f = S.familia, k = `${tipo}:${f.eu}`; if (v) f.itens[k] = JSON.stringify({ ...v, por: f.nome, em: Date.now() }); else delete f.itens[k];
  salvar(); desenharPessoas(); if (tipo === 'foto') desenharMinhaFoto();
}
// Ao andar 30 metros, no máximo a cada 20 segundos; parada, a cada 2 minutos, para a hora ficar certa.
function mandarOnde() {
  if (!S.familia?.onde || !eu || document.hidden) return;
  const passou = Date.now() - (mandei?.em || 0); if (mandei && (passou < 20000 || metros(eu, mandei) < 30 && passou < 12e4)) return;
  mandei = { ...eu, em: Date.now() }; guardarMeu('onde', { lat: +eu.lat.toFixed(5), lon: +eu.lon.toFixed(5) });
}
function aparecer(sim) {
  const f = S.familia; f.onde = sim; mandei = null; avisar('#msg-pessoas', '');
  if (!sim) return guardarMeu('onde', null);
  salvar(); if (vigia == null || !eu) { avisar('#msg-pessoas', 'Procurando você…'); localizar(); } else mandarOnde();
}
// A mesma caixa fica em Viagem, Roteiro, em "Viagem em família", e na lista da família no mapa.
function desenharMinhaFoto() {
  const f = S.familia, tela = retrato(f.eu, f.nome), tem = !!fotoDe(f.eu);
  for (const c of document.querySelectorAll('.minha-foto')) {
    if (!c.firstChild) c.innerHTML = `<span class="rosto"></span><label class="botao">${icone('foto')}<span></span><input type="file" accept="image/*"></label><button type="button" data-sem-foto>Tirar a foto</button><p class="aviso" role="status" hidden></p>`;
    if (c.tela !== tela) c.firstChild.innerHTML = c.tela = tela;
    c.querySelector('label span').textContent = tem ? 'Trocar foto' : 'Escolher minha foto'; c.querySelector('[data-sem-foto]').hidden = !tem;
  }
}
async function guardarFoto(arquivo, recado) {
  recado.hidden = true;
  try {
    const img = await abrirImagem(arquivo), l = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 112;
    c.getContext('2d').drawImage(img, (img.naturalWidth - l) / 2, (img.naturalHeight - l) / 3, l, l, 0, 0, 112, 112);   // em pé, o rosto costuma estar na parte de cima
    const jpeg = [.75, .6, .45, .3].map(q => c.toDataURL('image/jpeg', q)).find(t => t.length < 14000); if (!jpeg) throw 0;
    guardarMeu('foto', { img: jpeg });
  } catch { recado.textContent = 'Não consegui abrir essa foto. Tente outra.'; recado.hidden = false; }
}

// ---------- lista da família ----------
function listarPessoas() {
  const l = $('#lista-pessoas'); $('#onde-ligado').checked = !!S.familia.onde; desenharMinhaFoto();
  const tela = osOutros().map(p => `<li data-id="${esc(p.id)}"><span class="rosto">${retrato(p.id, p.nome)}</span><div><h3>${esc(p.nome)}</h3><p>${p.onde ? esc([maiuscula(faz(p.onde.em)), cidadeDoPonto(p.onde), eu && metros(eu, p.onde) < 100000 && `a ${textoDist(metros(eu, p.onde))} de você`].filter(Boolean).join(', ')) : 'Não aparece no mapa.'}</p>
    ${p.onde ? `<div class="acoes"><button type="button" data-ver-pessoa>Ver no mapa</button><a href="${esc(comoChegar({ ...p.onde, meu: true }))}" target="_blank" rel="noopener">Como chegar</a></div>` : ''}</div></li>`).join('') || '<li class="vazio">Ninguém mais entrou na viagem ainda. Mande o convite em Roteiro.</li>';
  if (l.tela !== tela) l.innerHTML = l.tela = tela;
}

addEventListener('DOMContentLoaded', () => {   // depois do app.js e do familia.js
  $('#btn-life360').href = LIFE360;
  $('#btn-gente').onclick = () => { avisar('#msg-pessoas', ''); listarPessoas(); $('#pessoas').showModal(); };
  $('#btn-pessoas-fechar').onclick = () => $('#pessoas').close();
  $('#onde-ligado').onchange = e => aparecer(e.target.checked);
  document.addEventListener('change', e => { const c = e.target.closest('.minha-foto'), a = c && e.target.files[0]; if (!a) return; e.target.value = ''; guardarFoto(a, c.querySelector('.aviso')); });
  document.addEventListener('click', e => { if (e.target.closest('[data-sem-foto]')) { guardarMeu('foto', null); e.target.closest('.minha-foto').querySelector('input').focus(); } });
  $('#lista-pessoas').onclick = e => {
    const id = e.target.closest('[data-ver-pessoa]')?.closest('[data-id]').dataset.id, onde = id && ondeDe(id); if (!onde) return;
    $('#pessoas').close(); vendo = id; desenharPessoas(); verNoMapa(onde);
  };
  document.addEventListener('posicao', () => { posicaoEm = Date.now(); if (S.familia?.onde && !mandei) avisar('#msg-pessoas', ''); mandarOnde(); setTimeout(() => { minhaFotoNoMapa(); espalhar(); }); });
  document.addEventListener('sem-posicao', e => {
    if (!S.familia?.onde) return;
    if (e.detail === 1) aparecer(false);   // a localização foi bloqueada: a chave da tela não pode dizer que está ligada
    avisar('#msg-pessoas', $('#aviso-local').textContent);
  });
  document.addEventListener('familia-mudou', () => { if (!S.familia) { mandei = null; vendo = ''; $('#pessoas').close(); } desenharPessoas(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) desenharPessoas(); });
  mapa?.on('moveend', espalhar);
  setInterval(() => {
    if (document.hidden || !S.familia) return; desenharPessoas();
    if (!S.familia.onde) return;
    if (vigia != null && Date.now() - posicaoEm > 9e4) navigator.geolocation.getCurrentPosition(p => posicao({ lat: p.coords.latitude, lon: p.coords.longitude }), () => {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 6e4 });
    else mandarOnde();
  }, 30000);
  desenharPessoas(); if (S.familia?.onde) { if (vigia == null) localizar(); else mandarOnde(); }
});
