'use strict';
// Filtro "Perto de mim": o banheiro, o konbini, o caixa eletrônico, a farmácia, a bateria para alugar e a água de graça mais próximos dela, agora.
// Este arquivo só define funções. Quem chama é app.js, que carrega depois. O filtro "Sacar dinheiro" (saque.js) usa a mesma busca.

// ---------- os serviços ----------
// ChargeSPOT e mymizu não abrem os pontos deles para outros apps (não achei licença). Por isso os pinos vêm do OpenStreetMap,
// e "oficial" é o mapa de cada um, com todos os pontos. FamilyMart entra como ponto provável: mais de 10 mil lojas têm o ChargeSPOT, não todas.
const FAMILYMART = 'ファミリーマート|family ?mart', CHARGESPOT = 'charge ?spot|チャージスポット';
const PERTO = {
  banheiro: { nome: 'Banheiro', desenho: 'banheiro', busca: ['nwr[amenity=toilets][access!~"^(private|no)$"]'], nota: 'Estações de trem e muitos konbini também têm banheiro.' },
  konbini: { nome: 'Konbini', desenho: 'konbini', busca: ['nwr[shop=convenience]'], nota: 'Loja de conveniência. A maioria abre dia e noite.' },
  caixa: { nome: 'Caixa', rotulo: 'Caixa eletrônico', desenho: 'caixa', busca: ['nwr[amenity~"^(atm|bank|post_office)$"]', 'nwr[shop=convenience]'] },
  farmacia: { nome: 'Farmácia', desenho: 'drogaria', busca: ['nwr[amenity=pharmacy]', 'nwr[shop=chemist]'], nota: 'Drogaria vende remédio sem receita. Farmácia de receita atende pedido médico.' },
  bateria: { nome: 'Bateria', rotulo: 'Bateria para alugar', desenho: 'bateria', busca: [`nwr[amenity][~"^(name|brand|operator|network)(:en)?$"~"${CHARGESPOT}",i]`, `nwr[shop=convenience][~"^(name|brand)(:en)?$"~"${FAMILYMART}",i]`],
    nota: 'Carregador portátil para alugar com o aplicativo do ChargeSPOT e devolver em qualquer ponto. O preço muda por região. <a href="https://prtimes.jp/main/html/rd/p/000000511.000033521.html" target="_blank" rel="noopener">Mais de 10 mil lojas FamilyMart</a> têm, não todas.', oficial: ['Mapa do ChargeSPOT', 'https://chargespot.jp/map/'] },
  agua: { nome: 'Água', rotulo: 'Água de graça', desenho: 'agua', busca: ['nwr[amenity=drinking_water][access!~"^(private|no)$"]', 'nwr["drinking_water:refill"=yes]', 'nwr[drinking_water=yes][~"^(amenity|man_made)$"~"^(fountain|water_point|water_tap)$"]'],
    nota: 'Bebedouros e torneiras para encher a garrafa. O mapa do mymizu mostra também os cafés e as lojas que enchem de graça.', oficial: ['Mapa do mymizu', 'https://map.mymizu.co/'] },
};
const DIAS_OSM = { Mo: 'seg', Tu: 'ter', We: 'qua', Th: 'qui', Fr: 'sex', Sa: 'sáb', Su: 'dom', PH: 'feriados', off: 'fechado', closed: 'fechado' };
function horarioOsm(h) {
  if (!h || h.length > 90) return '';
  return h.trim() === '24/7' ? 'Aberto 24 horas.' : `Horário: ${h.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, d => DIAS_OSM[d])}.`;
}
const osmTem = (t, r) => ['name', 'name:en', 'brand', 'brand:en', 'operator', 'operator:en', 'network'].some(k => r.test(t[k] || ''));

// Cada leitor diz se um ponto do OpenStreetMap é aquele serviço. "reserva": só serve se não houver outro.
const LEITORES = {
  banheiro: t => t.amenity === 'toilets' && { ...nomesOsm(t, t.access === 'customers' ? 'Banheiro para clientes' : 'Banheiro público'), reserva: t.access === 'customers', dicas: [t.access === 'customers' && 'Só para clientes.', t.fee === 'yes' && 'Pago.', t.wheelchair === 'yes' && 'Acessível.', t.changing_table === 'yes' && 'Tem trocador.', horarioOsm(t.opening_hours)] },
  konbini: t => t.shop === 'convenience' && { ...nomesOsm(t, 'Konbini'), dicas: [horarioOsm(t.opening_hours)] },
  caixa: lerCaixa,
  farmacia: t => {
    if (t.amenity !== 'pharmacy' && t.shop !== 'chemist') return;
    const receita = t.shop !== 'chemist' && !osmTem(t, /ドラッグ|くすり|drug|マツモト|matsumoto|ココカラ|cocokara|スギ|sugi|ツルハ|tsuruha|ウエルシア|welcia|キリン堂|トモズ|tomod/i) && (t.dispensing === 'yes' || osmTem(t, /薬局|調剤/));
    return { ...nomesOsm(t, 'Farmácia'), reserva: receita, dicas: [receita && 'Farmácia de receita.', horarioOsm(t.opening_hours)] };
  },
  bateria: t => {
    const certo = osmTem(t, new RegExp(CHARGESPOT, 'i')); if (!certo && !(t.shop === 'convenience' && osmTem(t, new RegExp(FAMILYMART, 'i')))) return;
    return { ...nomesOsm(t, 'ChargeSPOT'), rotulo: certo ? '' : 'Bateria provável', dicas: [!certo && 'Confira no mapa do ChargeSPOT antes de ir.', horarioOsm(t.opening_hours)] };
  },
  agua: t => {
    const enche = t['drinking_water:refill'] === 'yes', bica = t.amenity === 'drinking_water' ? t.drinking_water !== 'no' : t.drinking_water === 'yes' && (/^(fountain|water_point)$/.test(t.amenity) || t.man_made === 'water_tap');
    if (!(enche || bica) || t.fee === 'yes' || /^(private|no|customers)$/.test(t.access)) return;
    return { ...nomesOsm(t, bica ? 'Água para beber' : 'Enche a garrafa'), dicas: [/mymizu/i.test(t['drinking_water:refill:network']) && 'Ponto do mymizu.', t.bottle === 'no' && 'Só para beber na hora.', horarioOsm(t.opening_hours)] };
  },
};

// ---------- busca em volta dela ----------
const noJapao = p => !!p && p.lat > 24 && p.lat < 46 && p.lon > 122 && p.lon < 146;
const pontoPerto = () => noJapao(eu) ? eu : atual;        // fora do Japão ou sem localização, vale o centro da cidade
const RAIOS = [600, 2500];
const noPerto = () => filtro === 'perto' || filtro === 'saque';
let perto = { tipo: null, de: null, achados: {}, estado: '' }, rodadaPerto = 0;   // de: de onde partiu a última busca
async function buscarPerto() {
  const minha = ++rodadaPerto, o = pontoPerto(), achados = {}, saque = filtro === 'saque', primeira = !perto.de; let faltam = Object.keys(saque ? CAIXAS : PERTO);
  perto.estado = 'buscando'; desenharLugares();
  try {
    for (const raio of RAIOS) {                            // só procura mais longe o que não apareceu perto
      const buscas = [...new Set(saque ? buscaRedes(faltam) : faltam.flatMap(k => PERTO[k].busca))].map(b => `${b}(around:${raio},${o.lat.toFixed(5)},${o.lon.toFixed(5)});`);
      const r = await overpass(`(${buscas.join('')});out center tags;`); if (minha !== rodadaPerto) return;
      for (const k of faltam) {
        const ls = r.flatMap(e => { const l = saque ? lerCaixa(e.t) : LEITORES[k](e.t); return l && (!saque || l.rede === k) ? [{ nome: l.nome, jp: l.jp, reserva: !saque && !!l.reserva, rede: l.rede, dica: l.dicas.filter(Boolean).join(' '), tipo: 'live', rotulo: l.rotulo || PERTO[k]?.rotulo || PERTO[k]?.nome, lat: e.lat, lon: e.lon, chave: `p|${k}|${e.lat},${e.lon}` }] : []; });
        achados[k] = ls.filter((l, i) => !l.rede || !ls.some((x, j) => j < i && x.rede === l.rede && metros(x, l) < 40));   // a loja e o caixa dentro dela são um só
      }
      faltam = faltam.filter(k => !achados[k].some(l => !l.reserva)); if (!faltam.length) break;
      if (!saque && raio !== RAIOS.at(-1)) { perto = { ...perto, de: o, achados: { ...achados } }; desenharLugares(); }   // o que já apareceu não espera pelo que está longe
    }
    perto = { ...perto, de: o, achados, estado: '' };
  } catch { if (minha !== rodadaPerto) return; perto.estado = 'erro'; }
  desenharLugares(); if (filtro === 'saque' && primeira && perto.de) enquadrarSaque();
}
const servicoPerto = k => (perto.achados[k] || []).filter(aMostra).map(l => ({ ...l, m: metros(pontoPerto(), l) })).sort((a, b) => a.m - b.m).slice(0, 15);
const maisPerto = k => { const ls = servicoPerto(k); return ls.find(l => !l.reserva) || ls[0]; };
// Sem escolher um serviço, a lista traz o mais próximo de cada um.
function lugaresPerto() {
  if (perto.tipo) return servicoPerto(perto.tipo);
  const { banheiro, konbini: k, caixa, farmacia, bateria, agua } = Object.fromEntries(Object.keys(PERTO).map(s => [s, maisPerto(s)])), r = CAIXAS[caixa?.rede];
  const c = caixa && { ...caixa, dica: `${caixa.dica} Aceita cartão de fora do Japão. Taxa por saque: ${textoTaxa(r).toLowerCase()}.`.trim() };
  // o konbini, o caixa e a bateria mais próximos na mesma loja: um lugar só na lista
  const naLoja = [[c, 'caixa eletrônico'], [bateria, bateria?.rotulo.toLowerCase()]].filter(([l]) => k && l && metros(k, l) < 40), nela = l => naLoja.some(([x]) => x === l);
  const loja = naLoja.length ? { ...k, rotulo: new Intl.ListFormat('pt-BR').format(['Konbini', ...naLoja.map(([, n]) => n)]), dica: naLoja.reduce((d, [l]) => l.dica.includes(d) ? l.dica : `${d} ${l.dica.replace(k.dica, '').trim()}`, k.dica) } : k;
  return [banheiro, loja, !nela(c) && c, farmacia, !nela(bateria) && bateria, agua].filter(Boolean);
}
function abrirPerto(modo = 'perto') {
  rodadaPerto++; filtro = modo; escolhido = null; lojaVista = null; perto = { tipo: null, de: null, achados: {}, estado: 'buscando' };
  if (eu || !navigator.geolocation) { localizar(); buscarPerto(); }
  else { perto.estado = 'localizando'; desenharLugares(); localizar(); }           // a posição chega em posicao(), que continua a busca
}
// A cada nova posição: começa a busca que esperava por ela, ou repete depois de uma caminhada.
function seguirPerto() {
  if (noPerto() && (perto.estado === 'localizando' || (!perto.estado && metros(perto.de, pontoPerto()) > 250))) buscarPerto();
}
function pertoSemLocal() { if (noPerto() && perto.estado === 'localizando') buscarPerto(); }

// ---------- desenho ----------
const pertoEspera = () => ['buscando', 'localizando'].includes(perto.estado);
function painelPerto() {
  const saque = filtro === 'saque', longe = l => l ? textoDist(l.m) : pertoEspera() ? '…' : perto.estado === 'erro' ? '–' : 'Longe';
  const notas = [!eu && !pertoEspera() && `Sem a sua localização, mostro o que há em volta do centro de ${esc(atual.nome)}.`, perto.tipo && (saque ? notaRede(perto.tipo) : PERTO[perto.tipo].nota),
    perto.tipo && servicoPerto(perto.tipo)[0]?.chave !== maisPerto(perto.tipo)?.chave && 'O botão conta só os que atendem a todos.',
    perto.estado === 'erro' && 'Não consegui buscar agora. Confira a internet. <button type="button" data-perto-de-novo>Tentar de novo</button>'].filter(Boolean);
  const tabela = saque ? tabelaTaxas(longe) : `<div id="servicos" role="group" aria-label="Serviços perto de mim">${Object.entries(PERTO).map(([k, s]) => `<button type="button" data-servico="${k}" aria-pressed="${perto.tipo === k}">${icone(s.desenho)}<b>${s.nome}</b><span>${longe(maisPerto(k))}</span></button>`).join('')}</div>`;
  const oficial = !saque && PERTO[perto.tipo]?.oficial;
  return tabela + (oficial ? `<a id="mapa-oficial" href="${oficial[1]}" target="_blank" rel="noopener">${oficial[0]}</a>` : '') + notas.map(n => `<p class="nota">${n}</p>`).join('') + (saque ? explicacaoTaxas() : '');
}
const vazioPerto = () => perto.estado === 'localizando' ? 'Procurando você no mapa…' : perto.estado === 'buscando' ? 'Buscando em volta de você…' : perto.estado === 'erro' ? '' : `Não achei ${filtro === 'saque' ? (perto.tipo ? 'este caixa' : 'nenhum destes caixas') : perto.tipo ? 'este serviço' : 'nenhum destes serviços'} a menos de ${textoDist(RAIOS.at(-1))}.`;
function tocarPerto(e) {
  if (e.target.closest('[data-perto-de-novo]')) return buscarPerto();
  if (e.target.closest('[data-explica]')) { explicaTaxa = !explicaTaxa; desenharLugares(); return $('#btn-taxas').focus(); }
  const k = e.target.closest('[data-servico]')?.dataset.servico; if (!k) return;
  if (k === 'caixa') { abrirPerto('saque'); return $('[data-filtro=saque]').scrollIntoView({ block: 'nearest', inline: 'center' }); }   // lá dá para comparar as taxas
  perto.tipo = perto.tipo === k ? null : k; escolhido = null; desenharLugares(); if (filtro === 'saque') enquadrarSaque();
}
