'use strict';
// Filtro "Perto de mim": o banheiro, o konbini, o caixa eletrônico e a farmácia mais próximos dela, agora.
// Este arquivo só define funções. Quem chama é app.js, que carrega depois.

// ---------- ícones em duas cores: [traço principal, traço de cor, cor]. "@x,y,r" é um círculo ----------
const DESENHOS = {
  banheiro: ['@9,6,2.5M6.500 28v-8H5l1-9h6l1 9h-1.500v8', '@23,6,2.5M20.500 28v-7H18l3-10h4l3 10h-2.500v7'],
  konbini: ['M5 13h18v7a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7zM23 15h2a3.500 3.500 0 0 1 0 7h-2.500', 'M11 9c-1.500-2 1-3 0-5M17 9c-1.500-2 1-3 0-5'],
  caixa: ['M10 17H4V5h24v12h-6M8 11h16', 'M10 11v16h12V11@16,19.5,2.5'],
  drogaria: ['M11 4h10v5H11zM9 9h14a3 3 0 0 1 3 3v16H6V12a3 3 0 0 1 3-3z', 'M16 14v9M11.500 18.500h9'],
  sol: ['@16,16,5.5', 'M16 3.500V7M16 25v3.500M3.500 16H7M25 16h3.500M7.200 7.200l2.400 2.400M22.400 22.400l2.400 2.400M24.800 7.200l-2.400 2.400M9.600 22.400l-2.400 2.400'],
  lua: ['M20 4.500a11.500 11.500 0 1 0 7.500 15.500A10 10 0 0 1 20 4.500z', 'M26 5v5M23.500 7.500h5'],
  'sol-nuvem': ['M11 27h12a5 5 0 0 0 .5-10 7.500 7.500 0 0 0-14.300 1.500A4.300 4.300 0 0 0 11 27z', 'M8.500 14a5.500 5.500 0 0 1 8-6.500M12 2.500V4M3 12.500l1.700.3M5 5l1.300 1.300M19 4l-1 1.200'],
  nublado: ['M9 27h14a5.500 5.500 0 0 0 .6-11A8 8 0 0 0 8.300 18 4.600 4.600 0 0 0 9 27z', 'M7 13a6 6 0 0 1 11-5M21.500 9.500A5.500 5.500 0 0 1 28 14', 'a'],
  neblina: ['M7 16a8 8 0 0 1 15.500-3A5 5 0 0 1 27 16', 'M4 20.500h24M7 25h18M11 29.500h10', 'a'],
  chuva: ['M9 19h14a5.500 5.500 0 0 0 .6-11A8 8 0 0 0 8.300 10 4.600 4.600 0 0 0 9 19z', 'M11 23l-1.500 5M17 23l-1.500 5M23 23l-1.500 5', 'a'],
  neve: ['M9 18h14a5.500 5.500 0 0 0 .6-11A8 8 0 0 0 8.300 9 4.600 4.600 0 0 0 9 18z', '@10,23,1@16,23,1@22,23,1@13,28,1@19,28,1', 'a'],
};
function traco(nome) {
  const [a, b, cor] = DESENHOS[nome], arco = d => d.replace(/@([\d.]+),([\d.]+),([\d.]+)/g, (_, x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
  return `<svg class="ic${cor ? ` ic-${cor}` : ''}" data-ic="${nome}" viewBox="0 0 32 32" aria-hidden="true"><path d="${arco(a)}"/><path d="${arco(b)}"/></svg>`;
}

// ---------- os quatro serviços ----------
const PERTO = {
  banheiro: { nome: 'Banheiro', desenho: 'banheiro', busca: ['nwr[amenity=toilets][access!~"^(private|no)$"]'], nota: 'Estações de trem e muitos konbini também têm banheiro.' },
  konbini: { nome: 'Konbini', desenho: 'konbini', busca: ['nwr[shop=convenience]'], nota: 'Loja de conveniência. A maioria abre dia e noite.' },
  caixa: { nome: 'Caixa', rotulo: 'Caixa eletrônico', desenho: 'caixa', busca: ['nwr[amenity~"^(atm|post_office)$"]', 'nwr[shop=convenience]'], nota: 'Mostro só os caixas que costumam aceitar cartão de fora do Japão.' },
  farmacia: { nome: 'Farmácia', desenho: 'drogaria', busca: ['nwr[amenity=pharmacy]', 'nwr[shop=chemist]'], nota: 'Drogaria vende remédio sem receita. Farmácia de receita atende pedido médico.' },
};
const DIAS_OSM = { Mo: 'seg', Tu: 'ter', We: 'qua', Th: 'qui', Fr: 'sex', Sa: 'sáb', Su: 'dom', PH: 'feriados', off: 'fechado', closed: 'fechado' };
function horarioOsm(h) {
  if (!h || h.length > 90) return '';
  return h.trim() === '24/7' ? 'Aberto 24 horas.' : `Horário: ${h.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, d => DIAS_OSM[d])}.`;
}
const osmTem = (t, r) => ['name', 'name:en', 'brand', 'brand:en', 'operator', 'operator:en', 'network'].some(k => r.test(t[k] || ''));

// Cada leitor diz se um ponto do OpenStreetMap é aquele serviço. "reserva": só serve se não houver outro.
const LEITORES = {
  banheiro: t => t.amenity === 'toilets' && { nome: nomeOsm(t) || (t.access === 'customers' ? 'Banheiro para clientes' : 'Banheiro público'), reserva: t.access === 'customers', dicas: [t.access === 'customers' && 'Só para clientes.', t.fee === 'yes' && 'Pago.', t.wheelchair === 'yes' && 'Acessível.', t.changing_table === 'yes' && 'Tem trocador.', horarioOsm(t.opening_hours)] },
  konbini: t => t.shop === 'convenience' && { nome: nomeOsm(t) || 'Konbini', dicas: [horarioOsm(t.opening_hours)] },
  caixa: t => {
    if (t.shop === 'convenience') return osmTem(t, /セブン-?イレブン|7-?eleven|seven-?eleven/i) && { nome: nomeOsm(t), rede: 'seven', dicas: ['Caixa Seven Bank dentro da loja.', horarioOsm(t.opening_hours)] };
    if (t.amenity === 'atm' && osmTem(t, /セブン銀行|seven ?bank/i)) return { nome: 'Caixa Seven Bank', rede: 'seven', dicas: [horarioOsm(t.opening_hours)] };
    if (t.amenity === 'atm' && osmTem(t, /イオン銀行|aeon ?bank/i)) return { nome: 'Caixa Aeon Bank', rede: 'aeon', dicas: [horarioOsm(t.opening_hours)] };
    if (t.amenity === 'post_office' || (t.amenity === 'atm' && osmTem(t, /ゆうちょ|郵便|japan post|post bank/i))) return { nome: t.amenity === 'atm' ? 'Caixa dos Correios' : nomeOsm(t) || 'Correios', rede: 'correios', dicas: ['Caixa dos Correios. Fecha à noite e, em agências pequenas, no fim de semana.', anoNovo() && 'No Ano Novo o horário muda, então prefira o Seven Bank.'] };
  },
  farmacia: t => {
    if (t.amenity !== 'pharmacy' && t.shop !== 'chemist') return;
    const receita = t.shop !== 'chemist' && !osmTem(t, /ドラッグ|くすり|drug|マツモト|matsumoto|ココカラ|cocokara|スギ|sugi|ツルハ|tsuruha|ウエルシア|welcia|キリン堂|トモズ|tomod/i) && (t.dispensing === 'yes' || osmTem(t, /薬局|調剤/));
    return { nome: nomeOsm(t) || 'Farmácia', reserva: receita, dicas: [receita && 'Farmácia de receita.', horarioOsm(t.opening_hours)] };
  },
};

// ---------- busca em volta dela ----------
const noJapao = p => !!p && p.lat > 24 && p.lat < 46 && p.lon > 122 && p.lon < 146;
const pontoPerto = () => noJapao(eu) ? eu : atual;        // fora do Japão ou sem localização, vale o centro da cidade
const RAIOS = [600, 2500];
let perto = { tipo: null, de: null, achados: {}, estado: '' }, rodadaPerto = 0;   // de: de onde partiu a última busca
async function buscarPerto() {
  const minha = ++rodadaPerto, o = pontoPerto(), achados = {}; let faltam = Object.keys(PERTO);
  perto.estado = 'buscando'; desenharLugares();
  try {
    for (const raio of RAIOS) {                            // só procura mais longe o que não apareceu perto
      const buscas = [...new Set(faltam.flatMap(k => PERTO[k].busca))].map(b => `${b}(around:${raio},${o.lat.toFixed(5)},${o.lon.toFixed(5)});`);
      const r = await overpass(`(${buscas.join('')});out center tags;`); if (minha !== rodadaPerto) return;
      for (const k of faltam) {
        const ls = r.flatMap(e => { const l = LEITORES[k](e.t); return l ? [{ nome: l.nome, reserva: !!l.reserva, rede: l.rede, dica: l.dicas.filter(Boolean).join(' '), tipo: 'live', rotulo: PERTO[k].rotulo || PERTO[k].nome, lat: e.lat, lon: e.lon, chave: `p|${k}|${e.lat},${e.lon}` }] : []; });
        achados[k] = ls.filter((l, i) => !l.rede || !ls.some((x, j) => j < i && x.rede === l.rede && metros(x, l) < 40));   // a loja e o caixa dentro dela são um só
      }
      faltam = faltam.filter(k => !achados[k].some(l => !l.reserva)); if (!faltam.length) break;
    }
    perto = { ...perto, de: o, achados, estado: '' };
  } catch { if (minha !== rodadaPerto) return; perto.estado = 'erro'; }
  desenharLugares();
}
const servicoPerto = k => (perto.achados[k] || []).map(l => ({ ...l, m: metros(pontoPerto(), l) })).sort((a, b) => a.m - b.m).slice(0, 15);
const maisPerto = k => { const ls = servicoPerto(k); return ls.find(l => !l.reserva) || ls[0]; };
// Sem escolher um serviço, a lista traz o mais próximo de cada um.
function lugaresPerto() {
  if (perto.tipo) return servicoPerto(perto.tipo);
  return Object.keys(PERTO).map(maisPerto).filter(Boolean).map(l => l.rede ? { ...l, dica: `${l.dica} Costuma aceitar cartão de fora do Japão.` } : l);
}
function abrirPerto() {
  filtro = 'perto'; escolhido = null; lojaVista = null; perto = { tipo: null, de: null, achados: {}, estado: 'buscando' };
  if (eu || !navigator.geolocation) { localizar(); buscarPerto(); }
  else { perto.estado = 'localizando'; desenharLugares(); localizar(); }           // a posição chega em posicao(), que continua a busca
}
// A cada nova posição: começa a busca que esperava por ela, ou repete depois de uma caminhada.
function seguirPerto() {
  if (filtro === 'perto' && (perto.estado === 'localizando' || (!perto.estado && metros(perto.de, pontoPerto()) > 250))) buscarPerto();
}
function pertoSemLocal() { if (filtro === 'perto' && perto.estado === 'localizando') buscarPerto(); }

// ---------- desenho ----------
const pertoEspera = () => ['buscando', 'localizando'].includes(perto.estado);
function painelPerto() {
  const longe = l => l ? textoDist(l.m) : pertoEspera() ? '…' : perto.estado === 'erro' ? '–' : 'Longe';
  const notas = [!eu && !pertoEspera() && `Sem a sua localização, mostro o que há em volta do centro de ${esc(atual.nome)}.`, perto.tipo && PERTO[perto.tipo].nota,
    perto.tipo && servicoPerto(perto.tipo)[0]?.chave !== maisPerto(perto.tipo)?.chave && 'O botão conta só os que atendem a todos.',
    perto.estado === 'erro' && 'Não consegui buscar agora. Confira a internet. <button type="button" data-perto-de-novo>Tentar de novo</button>'].filter(Boolean);
  return `<div id="servicos" role="group" aria-label="Serviços perto de mim">${Object.entries(PERTO).map(([k, s]) => `<button type="button" data-servico="${k}" aria-pressed="${perto.tipo === k}">${traco(s.desenho)}<b>${s.nome}</b><span>${longe(maisPerto(k))}</span></button>`).join('')}</div>${notas.map(n => `<p class="nota">${n}</p>`).join('')}`;
}
const vazioPerto = () => perto.estado === 'localizando' ? 'Procurando você no mapa…' : perto.estado === 'buscando' ? 'Buscando em volta de você…' : perto.estado === 'erro' ? '' : `Não achei ${perto.tipo ? 'este serviço' : 'nenhum destes serviços'} a menos de ${textoDist(RAIOS.at(-1))}.`;
function tocarPerto(e) {
  if (e.target.closest('[data-perto-de-novo]')) return buscarPerto();
  const b = e.target.closest('[data-servico]'); if (!b) return;
  perto.tipo = perto.tipo === b.dataset.servico ? null : b.dataset.servico; escolhido = null; desenharLugares();
}
