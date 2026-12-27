'use strict';
// Carimbos: um para cada lugar visitado, como nos cadernos de carimbos das estações japonesas.
// O que vale é S.vistos, que a família divide. Aqui ficam só o dia, a hora e quem carimbou.
const lerCarimbos = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, c]) => k.includes('|') && DATA.test(c?.data)).map(([k, c]) => [k, { data: c.data, hora: HORA.test(c.hora) ? c.hora : '', ...(c.por ? { por: texto(c.por, 40) } : {}) }]));
let carimbadas = lerCarimbos(ler('viagem-carimbos', {})), publicando = false;
const guardarCarimbos = () => gravar('viagem-carimbos', carimbadas);
const agora = () => { const d = new Date(); return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':'); };

// ---------- lugares ----------
const cidadeMae = c => cidade(c?.base) || c;
const LUGARES_PRONTOS = new Map(CIDADES.flatMap(c => c.lugares.map(([nome, tipo, lat, lon]) => { const id = c.base || c.id, chave = `${id}|${nome}`; return [chave, { chave, nome, tipo, lat, lon, cid: id }]; })));
const lugaresTodos = () => [...LUGARES_PRONTOS.values(), ...Object.entries(S.extras).flatMap(([cid, ls]) => ls.map(l => ({ chave: `${cid}|${l.nome}`, nome: l.nome, tipo: l.tipo, lat: l.lat, lon: l.lon, cid })))].filter(l => !S.fora[l.chave]);
function lugarDaChave(chave) {
  const i = chave.indexOf('|'), cid = chave.slice(0, i), nome = chave.slice(i + 1), l = LUGARES_PRONTOS.get(chave) || (S.extras[cid] || []).find(x => x.nome === nome);
  return { chave, nome, tipo: l?.tipo || 'ver', cid, ...(noMapa(l) ? { lat: l.lat, lon: l.lon } : {}) };   // sem ponto: lugar que saiu da lista
}
const lugarPerto = (p, raio) => lugaresTodos().map(l => ({ ...l, m: metros(p, l) })).filter(l => l.m <= raio).sort((a, b) => a.m - b.m)[0];

// ---------- desenho ----------
// Figuras em área de 48 x 48. "#" no começo é parte cheia; o resto é traço. "@x,y,r" é um círculo.
const FIGURAS = {
  portal: ['#M2 8c10 2.500 34 2.500 44 0l1 5c-12 2.500-34 2.500-46 0z', '#M7 19h34v4H7z', '#M11 14.500h5L15 45h-5zM32 14.500h5L38 45h-5zM22 14h4v6h-4z'],
  portais: ['M4 45V9M44 45V9M1 9h46M4 15h40', 'M12 45V21M36 45V21M9.500 21h29M12 26h24', 'M19 45V31M29 45V31M17 31h14'],
  templo: ['#M24 3c2.500 6 10 11 22 13v3.500H2V16C14 14 21.500 9 24 3z', '#M8 22h4.500v16H8zM35.500 22H40v16h-4.500zM19 22h10v16H19z', '#M4 40.500h40V45H4z'],
  pagode: ['M24 1v9', '#M24 7c3 4 7 5 12 6v3H12v-3c5-1 9-2 12-6zM18 17.500h12v4H18z', '#M15.500 21.500h17c2 2 4.500 3 8.500 3.500v3H7v-3c4-.5 6.500-1.500 8.500-3.500zM16 29.500h16v4H16z', '#M13 33.500h22c2 2 5 3 10 3.500v3H3v-3c5-.5 8-1.500 10-3.500zM14 41.500h20V46H14z'],
  castelo: ['#M24 2l9 7v3H15V9zM18 13.500h12v5H18z', '#M16 18.500h16c1 3 4 4.500 7 5v3H9v-3c3-.5 6-2 7-5zM13 28h9v5h-9zM26 28h9v5h-9z', '#M11 34.500h26L43 46H5z'],
  torre: ['M24 1v8', 'M24 9L9 46M24 9l15 37', '#M19.500 18h9v3.500h-9zM15 29h18v4H15z', 'M18.500 22l12 7M29.500 22l-12 7M14.500 34L36 45M33.500 34L12 45'],
  antena: ['M24 1v12', '#M18 13h12l-1.500 5h-9zM19 22.500h10l-1 4h-8z', 'M21 18l-3.500 28M27 18l3.500 28M24 27v19', 'M19 34h10M18 40h12'],
  lanterna: ['#M15 3h18v5H15zM15 40h18v5H15z', 'M14 9.500h20c7 7 7 22 0 29H14c-7-7-7-22 0-29z', 'M19.500 9.500c-3 8-3 21 0 29M28.500 9.500c3 8 3 21 0 29', '#M21 17h6v14h-6z'],
  buda: ['@24,10,6.5', '#M24 1.500l3 3h-6z', '#M15 19c5 3 13 3 18 0 5 3 7 9 7.500 16h-33C8 28 10 22 15 19z', '#M3 38h42c-1.500 5-5 7.500-9 7.500H12C8 45.500 4.500 43 3 38z'],
  bambu: ['M12 2v44M25 2v44M37 2v44', 'M8.500 15h7M8.500 31h7M21.500 9h7M21.500 24h7M21.500 39h7M33.500 17h7M33.500 33h7', '#M12 15c-6-1-9-5-10-9 6 0 10 4 10 9zM25 24c6-1 9-5 9.500-9-6 0-9.500 4-9.500 9zM37 33c-6-1-8-5-8.500-9 5.500 0 8.500 4 8.500 9z'],
  pinheiro: ['#M12 14c-1-6 6-10 11-7 5-4 13 0 12 7 5 0 5 6 0 6H12c-5 0-5-6 0-6z', '#M5 29c0-4 4-6 7-4 3-3 8-2 9 2 2 4-1 6-3 6H9c-3 0-4-2-4-4zM28 28c1-4 6-5 9-3 4-1 7 2 6 5 0 3-2 4-4 4h-8c-2 0-4-3-3-6z', 'M24 20c0 8 3 11 0 18-1 3-2 5-3 8M22 36c-4-1-6-2-8-4M25 34c3 0 6-1 8-2', 'M8 46h32'],
  onda: ['M2 33c6 0 8-4 9-10C13 11 22 4 33 6c7 1.500 11 6 11 11-4-5-10-5-13-2-4 4-1 11 6 12 4 .5 6 0 9-1', '#M33 6c2 4 1 7-2 9 3-3 9-3 13 2 0-5-4-9.500-11-11z', 'M2 39.500c4 0 4 3 8 3s4-3 8-3 4 3 8 3 4-3 8-3 4 3 8 3 3-1 4-2'],
  ponte: ['#M1 35C10 17 38 17 47 35l-6 1C34 25 14 25 7 36z', 'M2 24C11 5 37 5 46 24', 'M2 20v13M12.500 11v14M24 7v15M35.500 11v14M46 20v13', 'M4 42c3.500 0 3.500 2.500 7 2.500S14.500 42 18 42s3.500 2.500 7 2.500S28.500 42 32 42s3.500 2.500 7 2.500 3-1 5-2'],
  montanha: ['M1 42L18 12c2-2 10-2 12 0l17 30z', '#M18 12c2-2 10-2 12 0l5 9-4 3-3.500-4-3.500 5-4-5-3 4-4-3z', '#M38 3.500a5 5 0 1 0 .1 0z'],
  cervo: ['#M17 22c-6 0-9-2-11-5 5 0 9 0 12 2h12c3-2 7-2 12-2-2 3-5 5-11 5 0 9-2 21-7 24-5-3-7-15-7-24z', 'M19 18C14 15 12 10 12 3M12.500 9C9 8 7 6 6 3M29 18c5-3 7-8 7-15M35.500 9c3.500-1 5.500-3 6.500-6'],
  trem: ['M14 3h20c5 0 8 4 8 9v19c0 4-3 6-6 6H12c-3 0-6-2-6-6V12c0-5 3-9 8-9z', '#M12 11h24v11H12z', '#M13 27a2.500 2.500 0 1 0 .1 0zM35 27a2.500 2.500 0 1 0 .1 0z', 'M14 37l-6 9M34 37l6 9M11 42h26'],
  museu: ['#M24 2l21 11v3H3v-3z', '#M8 19h5v18H8zM17.500 19h4.500v18h-4.500zM26 19h4.500v18H26zM35 19h5v18h-5z', '#M4 40h40v5H4z'],
  roda: ['@24,20,17', '@24,20,3', 'M24 3v14M24 23v14M7 20h14M27 20h14M12 8l10 10M26 22l10 10M36 8L26 18M22 22L12 32', '#M24 26l10 20h-4.500L24 34l-5.500 12H14z'],
  faixa: ['#M2 6h6l6 36H4zM13 6h6l3 36h-7zM29 6h6l-2 36h-7zM40 6h6l-2 36h-9z'],
  lamen: ['#M3 24h42c0 9-5 15-12 18v3H15v-3C8 39 3 33 3 24z', 'M4 20.500C10 15 16 18 20 20.500M20 20.500c5-5 12-4 15 0', 'M44 3L25 20M46 8L33 20', 'M12 3c-3 3 3 5 0 9M20 2c-3 3 3 5 0 9'],
  dango: ['M8 46L42 3', '#M35 5a7 7 0 1 0 .1 0zM25 17.500a7 7 0 1 0 .1 0zM15 30a7 7 0 1 0 .1 0z'],
  peixe: ['#M2 24C9 11 25 9 35 20l11-9c-2 8-2 18 0 26l-11-9C25 39 9 37 2 24z'],
  cerveja: ['M10 14h22v31H10z', 'M32 20h6c3 0 4 2 4 4v8c0 2-1 4-4 4h-6', '#M8 14c-3-5 2-9 6-7 2-5 10-5 12 0 5-2 9 3 7 7z', 'M16 21v17M21 21v17M26 21v17'],
  sacola: ['M8 15h32l3 31H5z', 'M16 21v-9c0-11 16-11 16 0v9', '#M24 25c2 0 3 2 2.500 4 2-1 4 0 4.500 2s-1 3.500-3 3.500c1 2 0 4-2 4.500s-3.500-1-3.500-3c-2 1-4 0-4.500-2s1-3.500 3-3.500c-1-2 0-5 3-5.500z'],
  leque: ['M24 44L3 20C14 4 34 4 45 20z', 'M24 44L11 13M24 44L24 8M24 44l13-31', 'M13 32c6-7 16-7 22 0', '#M24 39a4 4 0 1 0 .1 0z'],
  termas: ['M9 27c-10 7-5 18 15 18s25-11 15-18', 'M24 4c-6 7 6 12 0 20-2 4-1 7 0 10M13 9c-5 6 5 9 0 16-1.500 3-1 5 0 7M35 9c-5 6 5 9 0 16-1.500 3-1 5 0 7'],
  jogo: ['#M13 13h22c7 0 11 9 11 19 0 7-7 8-10 2l-2-4H14l-2 4C9 40 2 39 2 32c0-10 4-19 11-19z'],
  tsuru: ['#M24 22L4 6l9 25zM24 22L44 6l-9 25zM24 20l12 14-12 12-12-12z', 'M13 31L2 40M35 31l8 11 3-7'],
  casa: ['#M24 2l19 34h-6L24 13 11 36H5z', 'M13 33v13h22V33', '#M20 34h8v12h-8zM21 22h6v5h-6z', 'M2 46h44'],
  neve: ['M24 2v44M5 13l38 22M43 13L5 35', 'M18 5l6 6 6-6M18 43l6-6 6 6M5 21l8-3-2-8M43 27l-8 3 2 8M5 27l8 3-2 8M43 21l-8-3 2-8'],
  flor: ['#M24 21c-7-6-6-14-3-18l3 3 3-3c3 4 4 12-3 18zM27 23c2-9 9-12 14-11l-1.500 4 4 1.500c-3 5-9 9-16.500 5.500zM26 27c9-1 14 5 15 10h-4.500v4C31 40 26 35 26 27zM22 27c0 8-5 13-10.500 14v-4H7c1-5 6-11 15-10zM21 23C13.500 26.500 7.500 22.500 4.500 17.500l4-1.500L7 12c5-1 12 2 14 11z'],
};
// Do nome do lugar para a figura; a primeira regra que serve vale. As cavidades (olhos, botões) são furadas por cima, em branco.
const FURO = { jogo: 'M14 19v8M10 23h8@32,20,1.4@36,25,1.4', peixe: '@11,21,1.6M20 17c2 4 2 9 0 13M27 18c2 4 2 8 0 12', faixa: '', trem: 'M24 11v11', buda: 'M16 28c4 5 12 5 16 0', cervo: '@20,27,1@28,27,1', casa: '' };
const FIGURA_DE = [
  [/fushimi inari/i, 'portais'], [/buda|kotoku/i, 'buda'], [/pagode|yasaka \(/i, 'pagode'], [/castelo|jinya|nagamachi|posto de controle/i, 'castelo'], [/oasis|skytree|torre de tv|fukuoka tower|landmark|tsutenkaku/i, 'antena'], [/tower|torre|sky/i, 'torre'],
  [/senso-ji|yokocho|susukino|pontocho/i, 'lanterna'], [/bambu/i, 'bambu'], [/parque de nara|naramachi|higashimuki|kasuga/i, 'cervo'], [/bomba|paz/i, 'tsuru'], [/cruzamento/i, 'faixa'], [/onsen|owakudani|yumoto/i, 'termas'],
  [/shirakawa|hida no sato|oshino/i, 'casa'], [/cerveja/i, 'cerveja'], [/ramen|noodles|gyoza/i, 'lamen'], [/mochi|okonomi|yatai|dotonbori|nakatanidou/i, 'dango'], [/mercado (externo|nishiki|kuromon|omicho|nijo)|ameyoko/i, 'peixe'],
  [/akihabara|den den|broadway|parco/i, 'jogo'], [/universal|fuji-q|disney/i, 'roda'], [/trem|railway/i, 'trem'], [/ponte|togetsukyo/i, 'ponte'], [/gion|chaya|kamishichiken|ninenzaka|quimonos|teramachi|komachi|sanmachi/i, 'leque'],
  [/fuji|oishi|monte|gora|teleférico/i, 'montanha'], [/lago|cachoeira|canal|enoshima|yamashita|kanmangafuchi|aquário|red brick/i, 'onda'], [/odori|hokkaido/i, 'neve'], [/museu/i, 'museu'],
  [/santuário|taisha|tenmangu|hachimangu|toshogu|benten/i, 'portal'], [/-(ji|dera|in|do)\b|kannon/i, 'templo'], [/jardi|gyoen|yoyogi|ohori|maruyama|sanso|filósofo/i, 'pinheiro'],
];
const figuraDe = l => FIGURA_DE.find(([r]) => r.test(l.nome))?.[1] || { comer: 'lamen', comprar: 'sacola' }[l.tipo] || 'flor';
const volta = (n, r1, r2) => Array.from({ length: n }, (_, i) => { const p = (a, r) => `${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`, a = 2 * Math.PI * i / n; return `${i ? '' : `M${p(a, r1)}`}Q${p(a + Math.PI / n, r2)} ${p(a + 2 * Math.PI / n, r1)}`; }).join('') + 'Z';
const MOLDURAS = [['@60,60,57.5', '@60,60,53.5'], [volta(18, 55, 63), '@60,60,53.5'], ['M37 4h46l33 33v46l-33 33H37L4 83V37z', 'M39 8.500h42L111.500 39v42L81 111.500H39L8.500 81V39z'], ['M18 3h84a15 15 0 0 1 15 15v84a15 15 0 0 1-15 15H18a15 15 0 0 1-15-15V18A15 15 0 0 1 18 3z', '@60,60,54'], ['M16 3h88a13 13 0 0 0 13 13v88a13 13 0 0 0-13 13H16a13 13 0 0 0-13-13V16A13 13 0 0 0 16 3z', '@60,60,54']];
const TINTAS = ['#711023', '#2f4a6d', '#5b3a2e'];
const semente = t => { let h = 7; for (const c of t) h = h * 31 + c.codePointAt(0) >>> 0; return (h ^ h >>> 9) >>> 0; };
let numeroCarimbo = 0;
function desenhoCarimbo(l, quando) {
  const s = semente(l.chave), [fora, dentro] = MOLDURAS[s % MOLDURAS.length], id = `arco${++numeroCarimbo}`, f = figuraDe(l), mae = cidadeMae(cidade(l.cid));
  let nome = l.nome.replace(/\s*\(.*\)$/, ''); if (nome.length > 34) nome = `${nome.slice(0, 32).trim()}…`;
  const tam = Math.min(10.500, 146 / (nome.length * .56)), jp = mae?.jp || '', furo = FURO[f] ? `<path class="furo" d="${circulos(FURO[f])}"/>` : '';
  return `<svg class="carimbo" viewBox="0 0 120 120" style="--giro:${s % 13 - 6}deg;--mancha:${s % 90}px;color:${TINTAS[(s >>> 4) % 3]}" aria-hidden="true"><path id="${id}" d="M19 70A42 42 0 1 1 101 70" stroke="none"/><path d="${circulos(fora)}" stroke-width="3"/><path d="${circulos(dentro)}" stroke-width="1.200"/>
    <text style="font-size:${tam.toFixed(2)}px"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(nome)}</textPath></text>
    <g transform="translate(37 27) scale(.96)">${FIGURAS[f].map(d => d[0] === '#' ? `<path class="cheio" d="${d.slice(1)}"/>` : `<path d="${circulos(d)}" stroke-width="2.800"/>`).join('')}${furo}</g>
    <text class="kanji" x="60" y="92" text-anchor="middle" lang="ja" style="font-size:${jp.length > 4 ? 11 : 15}px">${esc(jp || mae?.nome || '')}</text><text class="quando" x="60" y="103.500" text-anchor="middle">${esc((quando?.data || '').replaceAll('-', '.'))}</text></svg>`;
}

// ---------- caderno ----------
const abertas = new Set();   // cidades em que os lugares que faltam estão à mostra
function paginasDoCaderno() {
  const mae = id => cidadeMae(cidade(id))?.id || id, feitos = Object.keys(S.vistos).map(lugarDaChave), porCidade = new Map();
  const pagina = id => porCidade.get(id) || porCidade.set(id, new Map()).get(id);
  for (const id of [atual.id, ...feitos.map(l => l.cid), ...S.dias.map(d => d.cidade)]) if (cidade(id)) pagina(mae(id));
  for (const l of lugaresTodos()) porCidade.get(mae(l.cid))?.set(l.chave, l);
  for (const l of feitos) porCidade.get(mae(l.cid))?.set(l.chave, l);
  return [...porCidade].map(([id, ls]) => ({ id, cidade: cidade(id), feitos: [...ls.values()].filter(l => S.vistos[l.chave]).sort((a, b) => ordemCarimbo(a).localeCompare(ordemCarimbo(b))), faltam: [...ls.values()].filter(l => !S.vistos[l.chave]) }))
    .filter(p => p.feitos.length + p.faltam.length);
}
const ordemCarimbo = l => { const c = carimbadas[l.chave]; return c ? `${c.data} ${c.hora}` : '0'; };
function desenharCarimbos() {
  const ps = paginasDoCaderno(), n = ps.reduce((s, p) => s + p.feitos.length, 0), nc = ps.filter(p => p.feitos.length).length;
  $('#carimbos-conta').textContent = n ? `${n} ${n === 1 ? 'carimbo' : 'carimbos'} em ${nc} ${nc === 1 ? 'cidade' : 'cidades'}` : 'Seu caderno ainda está em branco';
  const vaga = l => `<li><button type="button" data-carimbo="${esc(l.chave)}" class="vaga"><i></i><span>${esc(l.nome)}</span></button></li>`;
  $('#caderno').innerHTML = ps.map(p => {
    const aberta = abertas.has(p.id), resto = aberta ? p.faltam : p.faltam.slice(0, (3 - p.feitos.length % 3) % 3 || (p.feitos.length ? 0 : 3)), sobra = p.faltam.length - resto.length;
    return `<section class="pagina" data-pagina="${esc(p.id)}"><h3><span>${esc(p.cidade.nome)}</span> <span lang="ja">${esc(p.cidade.jp || '')}</span><b>${p.feitos.length} de ${p.feitos.length + p.faltam.length}</b></h3>
      <ul>${p.feitos.map(l => `<li><button type="button" data-carimbo="${esc(l.chave)}">${desenhoCarimbo(l, carimbadas[l.chave])}<span>${esc(l.nome)}</span></button></li>`).join('')}${resto.map(vaga).join('')}</ul>
      ${sobra || aberta ? `<button type="button" data-vagas aria-expanded="${aberta}">${aberta ? 'Mostrar menos' : sobra === 1 ? 'Ver mais 1 lugar' : `Ver mais ${sobra} lugares`}</button>` : ''}</section>`;
  }).join('');
}
$('#caderno').onclick = e => {
  const c = e.target.closest('[data-carimbo]'), v = e.target.closest('[data-vagas]'); if (c) return abrirCarimbo(c.dataset.carimbo); if (!v) return;
  const id = v.closest('[data-pagina]').dataset.pagina; if (!abertas.delete(id)) abertas.add(id);
  desenharCarimbos(); [...document.querySelectorAll('#caderno [data-pagina]')].find(s => s.dataset.pagina === id)?.querySelector('[data-vagas]')?.focus();
};

// ---------- um carimbo de perto ----------
let aberto = null;
function abrirCarimbo(chave) {
  aberto = lugarDaChave(chave); desenharAberto(); if (!$('#carimbo').open) $('#carimbo').showModal(); $('#carimbo').scrollTop = 0;
}
function desenharAberto() {
  const l = aberto, visto = !!S.vistos[l.chave], c = carimbadas[l.chave], mae = cidadeMae(cidade(l.cid));
  $('#k-titulo').textContent = l.nome; $('#k-cidade').innerHTML = [emOriginal(comOriginal(l).jp), esc(mae?.nome || '')].filter(Boolean).join(' · ');
  $('#k-desenho').innerHTML = desenhoCarimbo(l, visto ? c : null); $('#k-desenho').classList.toggle('falta', !visto);
  $('#k-quando').textContent = visto ? [c ? `Carimbado em ${dataBonita(c.data)}${c.hora ? `, às ${c.hora}` : ''}` : 'Visitado. Falta o dia.', c?.por && c.por !== (temFamilia() && familia.nome()) ? `por ${c.por}` : ''].filter(Boolean).join(', ') : 'Você ainda não carimbou este lugar.';
  $('#k-datas').hidden = !visto; $('#k-data').value = c?.data || ''; $('#k-hora').value = c?.hora || ''; $('#k-data').max = hoje();
  $('#btn-carimbar').hidden = visto; $('#btn-tirar-carimbo').hidden = $('#btn-carimbo-diario').hidden = !visto; $('#btn-carimbo-mapa').hidden = !noMapa(l);
  $('#btn-tirar-carimbo').textContent = 'Tirar o carimbo'; delete $('#btn-tirar-carimbo').dataset.certeza;
}
$('#k-datas').onchange = () => { const data = $('#k-data').value, hora = $('#k-hora').value; if (!DATA.test(data)) return; datarCarimbo(aberto.chave, { data, hora }); desenharAberto(); mudouCarimbo(); };
$('#btn-carimbar').onclick = () => { marcarVisita(aberto.chave, true); desenharAberto(); $('#k-desenho .carimbo').classList.add('batendo'); $('#k-titulo').focus(); };
$('#btn-tirar-carimbo').onclick = e => { const b = e.currentTarget; if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = 'Tirar mesmo? Toque de novo'; return; } marcarVisita(aberto.chave, false); $('#carimbo').close(); };
$('#btn-carimbo-mapa').onclick = () => {
  const l = aberto, c = cidade(l.cid); $('#carimbo').close(); irPara('mapa');
  const aqui = lugaresFixos().some(x => x.chave === l.chave) ? atual : [c, ...CIDADES.filter(x => x.base === l.cid)].find(x => x && (x.lugares?.some(y => y[0] === l.nome) || (S.extras[x.id] || []).some(y => y.nome === l.nome)));
  if (aqui && aqui !== atual) trocar(aqui); filtro = 'todos'; escolher(l.chave, true);
};
$('#btn-carimbo-fechar').onclick = () => $('#carimbo').close();
$('#carimbo').onclose = () => { aberto = null; };

// ---------- marcar, datar e dividir ----------
const mudouCarimbo = () => { desenharCarimbos(); document.dispatchEvent(new Event('carimbos-mudaram')); };
function datarCarimbo(chave, c) {
  if (c) carimbadas[chave] = c; else delete carimbadas[chave]; guardarCarimbos();
  if (!temFamilia()) return; publicando = true; familia.guardar('carimbo', chave, c ? { data: c.data, hora: c.hora } : null); publicando = false;
}
document.addEventListener('visita', e => {
  const { chave, sim } = e.detail; datarCarimbo(chave, sim ? { data: hoje(), hora: agora() } : null); mudouCarimbo();
  if (sim && !$('#carimbo').open) festejar(chave); else esconderChegou();
});
// Visitas marcadas em outro celular chegam só em S.vistos; o dia e a hora vêm no registro "carimbo".
function juntarCarimbos() {
  if (publicando) return;
  for (const k of Object.keys(carimbadas)) if (!S.vistos[k]) delete carimbadas[k];
  if (temFamilia()) {
    const la = lerCarimbos(Object.fromEntries(familia.lista('carimbo').map(c => [c.id, c]))), eu = familia.nome();
    for (const [k, c] of Object.entries(la)) if (S.vistos[k]) carimbadas[k] = c;
    publicando = true; for (const [k, c] of Object.entries(carimbadas)) if (!la[k] && (!c.por || c.por === eu)) familia.guardar('carimbo', k, { data: c.data, hora: c.hora }); publicando = false;
  }
  guardarCarimbos(); if (aberto) desenharAberto(); mudouCarimbo();
}
document.addEventListener('familia-mudou', juntarCarimbos);
// Texto de "Cópia dos meus dados". somar: na viagem em família só acrescenta.
function receberCarimbos(v, somar) { const novos = lerCarimbos(v); carimbadas = somar ? { ...novos, ...carimbadas } : novos; guardarCarimbos(); mudouCarimbo(); }

// ---------- aviso ao chegar perto e carimbo novo ----------
const ALCANCE = 200; let sugerido = null, sumir = 0;
let recusados = ler('viagem-agora-nao', { data: '', chaves: [] });
const esconderChegou = () => { clearTimeout(sumir); sugerido = null; $('#chegou').hidden = true; };
function festejar(chave) {
  const l = lugarDaChave(chave), n = Object.keys(S.vistos).length; clearTimeout(sumir); sugerido = null;
  $('#chegou').innerHTML = `${desenhoCarimbo(l, carimbadas[chave])}<p><strong>${esc(l.nome)}</strong> ${n === 1 ? 'Primeiro carimbo do caderno!' : `Carimbo número ${n}.`}</p><button type="button" data-ver-carimbo="${esc(chave)}">Ver</button>`;
  $('#chegou').hidden = false; $('#chegou .carimbo').classList.add('batendo'); sumir = setTimeout(esconderChegou, 7000);
}
function avisarExcluido(l) {   // app.js
  clearTimeout(sumir); sugerido = null;
  $('#chegou').innerHTML = `<p><strong>${esc(l.nome)}</strong> saiu do mapa${S.familia && !eDaLista(l.chave) ? ' da família' : ''}.</p><button type="button" data-desfazer="${esc(l.chave)}">Desfazer</button>`; $('#chegou').hidden = false; sumir = setTimeout(esconderChegou, 7000);
}
document.addEventListener('posicao', () => {
  if (!eu || !$('#chegou').hidden && !sugerido) return;
  if (recusados.data !== hoje()) recusados = { data: hoje(), chaves: [] };
  const l = lugaresTodos().map(x => ({ ...x, m: metros(eu, x) })).filter(x => x.m <= ALCANCE && !S.vistos[x.chave] && !recusados.chaves.includes(x.chave)).sort((a, b) => a.m - b.m)[0];
  if (!l) return sugerido && esconderChegou(); if (sugerido === l.chave) return;
  sugerido = l.chave; $('#chegou').innerHTML = `<p>Você está perto de <strong>${esc(l.nome)}</strong></p><button type="button" data-carimbar="${esc(l.chave)}">Carimbar</button><button type="button" data-agora-nao="${esc(l.chave)}">Agora não</button>`; $('#chegou').hidden = false;
});
$('#chegou').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.carimbar) return marcarVisita(d.carimbar, true);
  if (d.desfazer) { esconderChegou(); return trazerDeVolta(d.desfazer); }
  if (d.agoraNao) { recusados.chaves.push(d.agoraNao); gravar('viagem-agora-nao', recusados); return esconderChegou(); }
  esconderChegou(); irPara('roteiro'); abrirParte('carimbos'); abrirCarimbo(d.verCarimbo);
};

juntarCarimbos();
