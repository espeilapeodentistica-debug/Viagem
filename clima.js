'use strict';
// Clima do dia na cidade e lugares cobertos para quando chove. Previsão: Open-Meteo.com (CC BY 4.0), sem chave.
// Este arquivo só define funções. Quem chama é app.js, que carrega depois.

// ---------- previsão ----------
const NEVE = c => (c >= 71 && c <= 77) || c === 85 || c === 86;
const CHUVA = c => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const PERIODOS = [['de manhã', 6, 12], ['à tarde', 12, 18], ['à noite', 18, 23]];
let climas = null, climaErro = null, climaBuscando = null;
const climaGuardado = () => climas ||= ler('viagem-clima', {});
const agoraNoJapao = () => { const t = new Date(Date.now() + 9 * 36e5).toISOString(); return { data: t.slice(0, 10), hora: +t.slice(11, 13) }; };
const diaSeguinte = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

// Pede a previsão do centro da cidade (nunca a posição dela) e guarda por 3 horas; sem internet, vale a última.
async function atualizarClima(forcar) {
  const c = atual, g = climaGuardado()[c.id];
  if (climaBuscando === c.id || (!forcar && g && Date.now() - g.em < 3 * 36e5)) return;
  climaBuscando = c.id;
  try {
    const j = await buscarJson(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: c.lat.toFixed(3), longitude: c.lon.toFixed(3), daily: 'weather_code,temperature_2m_max,temperature_2m_min', hourly: 'precipitation_probability,weather_code', timezone: 'Asia/Tokyo', forecast_days: 16 })}`, {}, 12000);
    const parte = (l, i) => (l || []).slice(i * 24, i * 24 + 24), { time, weather_code: cod, temperature_2m_min: min, temperature_2m_max: max } = j.daily;
    const dias = Object.fromEntries(time.map((d, i) => [d, { codigo: cod[i], min: min[i], max: max[i], chance: parte(j.hourly.precipitation_probability, i), codigos: parte(j.hourly.weather_code, i) }]).filter(([, d]) => [d.codigo, d.min, d.max].every(Number.isFinite)));
    if (!Object.keys(dias).length) throw 0;
    climas[c.id] = { em: Date.now(), dias }; climaErro = null;
    climas = Object.fromEntries(Object.entries(climas).sort((a, b) => b[1].em - a[1].em).slice(0, 8)); gravar('viagem-clima', climas);
  } catch { climaErro = c.id; }
  if (climaBuscando === c.id) climaBuscando = null;
  if (c === atual) desenharPlaca();
}
// Um dia da previsão em poucas palavras. "desde": hora a partir da qual vale (hoje, o que já passou não conta).
function resumirDia(d, desde = 0) {
  const ps = PERIODOS.map(([nome, a, b]) => ({ nome, horas: Array.from({ length: b - a }, (_, i) => a + i).filter(h => h >= desde) })).filter(p => p.horas.length);
  for (const p of ps) p.chance = Math.max(0, ...p.horas.map(h => d.chance[h] ?? 0));
  const codigos = l => l.flatMap(p => p.horas.map(h => d.codigos[h])).filter(Number.isFinite), chance = Math.max(0, ...ps.map(p => p.chance));
  const molhados = ps.filter(p => p.chance >= 50);
  if (molhados.length) {
    const cs = codigos(molhados), neve = cs.some(NEVE), chuva = cs.some(CHUVA) || !neve;
    const quando = molhados.length === 3 ? 'o dia todo' : molhados.map(p => p.nome).join(' e ');
    return { desenho: chuva ? 'chuva' : 'neve', molhado: true, texto: `${neve ? chuva ? 'Chuva ou neve' : 'Neve' : 'Chuva'} ${quando} (${chance}%)` };
  }
  // seco: o tempo que aparece em mais horas
  const cs = codigos(ps), conta = c => cs.filter(x => x === c).length, c = cs.length ? cs.reduce((a, b) => conta(b) > conta(a) ? b : a) : d.codigo, noite = desde >= 17;
  if (c === 0) return { desenho: noite ? 'lua' : 'sol', texto: noite ? 'Céu limpo' : 'Sol' };
  if (c <= 2) return { desenho: noite ? 'lua' : 'sol-nuvem', texto: 'Algumas nuvens' };
  if (c === 45 || c === 48) return { desenho: 'neblina', texto: 'Neblina' };
  return { desenho: 'nublado', texto: chance >= 20 ? `Nublado, ${chance}% de chance de ${NEVE(c) ? 'neve' : 'chuva'}` : 'Nublado' };
}
// O dia do roteiro que está na tela, se já houver previsão; senão hoje, ou amanhã quando o dia já acabou.
function diaDoClima() {
  const { data, hora } = agoraNoJapao(), futuro = dia?.data > data && climaGuardado()[atual.id]?.dias[dia.data];
  const d = futuro ? dia.data : hora >= 21 ? diaSeguinte(data) : data;
  return { data: d, desde: d === data ? hora : 0, nome: d === data ? 'Hoje' : d === diaSeguinte(data) ? 'Amanhã' : new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }).replace(/^./, l => l.toUpperCase()) };
}
function climaPlaca() {
  const g = climaGuardado()[atual.id], q = diaDoClima(), d = g?.dias[q.data];
  if (!d) return climaErro === atual.id ? '<div class="clima"><span>Não consegui ver o clima agora.</span><button type="button" data-clima>Tentar de novo</button></div>' : '';
  const r = resumirDia(d, q.desde), velha = Date.now() - g.em > 864e5 ? ` Previsão de ${new Date(g.em).toLocaleDateString('pt-BR', { day: 'numeric', month: 'numeric' })}.` : '';
  return `<div class="clima">${traco(r.desenho)}<span><b>${q.nome}, ${Math.round(d.min)}° a ${Math.round(d.max)}°</b> ${r.texto}.${velha}</span><a href="https://open-meteo.com/" target="_blank" rel="noopener" aria-label="Previsão do tempo de Open-Meteo.com">Open-Meteo.com</a>${r.molhado ? '<button type="button" data-coberto>Ver lugares cobertos</button>' : ''}</div>`;
}
const anoNovo = () => { const { data } = agoraNoJapao(), d = (dia?.data > data ? dia.data : data).slice(5); return d >= '12-26' || d <= '01-04'; };

// ---------- lugares cobertos ----------
// Dos lugares prontos de data.js, os que valem a pena com chuva, e o que fica abrigado em cada um.
const COBERTOS = {
  'Tokyo Skytree': 'Embaixo da torre há um shopping grande, o Solamachi. Com nuvem baixa não se vê muito lá do alto.', 'teamLab Planets': 'Tudo em ambiente fechado. Compre o ingresso antes.',
  'Parque Ueno': 'Vá pelos museus do parque. O Museu Nacional fecha de 26 a 31/12.', 'Nakano Broadway': 'Shopping fechado, com corredores de lojas de colecionador.', Ginza: 'Lojas de departamento e a papelaria Itoya, uma perto da outra.', Akihabara: 'Lojas de vários andares, como a Yodobashi Camera.',
  'Shibuya Parco': 'Shopping fechado, com andar de jogos e personagens.', 'Shibuya 109': 'Shopping fechado, bem ao lado da estação.',
  'Mercado Nishiki': 'Rua coberta de comidas.', 'Ruas Teramachi e Shinkyogoku': 'Galerias cobertas, ligadas ao Mercado Nishiki.', 'Castelo Nijo': 'O palácio é visitado por dentro, mas fecha de 26/12 a 3/1.', 'Sanjusangen-do': 'Salão comprido, com as mil estátuas de Kannon.',
  'Aquário Kaiyukan': 'Tudo em ambiente fechado.', 'Castelo de Osaka': 'Por dentro é um museu de vários andares.', 'Mercado Kuromon': 'Rua coberta de comidas.', 'Shinsaibashi-suji': 'Galeria coberta comprida, cheia de lojas.',
  'Todai-ji': 'O Grande Buda fica dentro do salão.', 'Rua Higashimuki': 'Galeria coberta, ao lado da estação.',
  'Museu Memorial da Paz': 'Tudo em ambiente fechado.', Okonomimura: 'Prédio com andares de okonomiyaki.', 'Rua Hondori': 'Galeria coberta comprida.', 'Museu Pola': 'Museu de arte no meio da floresta.',
  'Red Brick Warehouse': 'Lojas e cafés dentro dos galpões.', 'Cup Noodles Museum': 'Tudo em ambiente fechado.', 'Landmark Tower': 'Shopping na base da torre.', 'Museu do Ramen de Shin-Yokohama': 'Rua antiga montada dentro do prédio.',
  'Museu de Arte do Século 21': 'Museu de arte moderna.', 'Mercado Omicho': 'Mercado coberto.', 'Myoryu-ji': 'Visita por dentro do templo, com reserva.', 'Takayama Jinya': 'Casa do antigo governo, visitada por dentro.',
  'Museu Toyota da Indústria': 'Tudo em ambiente fechado.', 'SCMaglev e Railway Park': 'Trens de verdade em um galpão enorme.', 'Osu Kannon e galerias de Osu': 'As galerias de lojas são cobertas.', 'Rua Miyuki': 'Galeria coberta.',
  'Canal City Hakata': 'Shopping grande.', Tenjin: 'Há um shopping subterrâneo comprido.', 'Museu da Cerveja Sapporo': 'Tudo em ambiente fechado.', Tanukikoji: 'Galeria coberta de vários quarteirões.',
};
let museus = { cidade: null, itens: [], estado: '' };   // completam a lista onde há poucos lugares prontos
function cobertosProntos() {
  const casa = cidade(atual.base) || atual, onde = casa.jp || casa.nome, vistos = new Set();
  return [...atual.lugares, ...casa.lugares].filter(([nome]) => COBERTOS[nome] && !vistos.has(nome) && vistos.add(nome)).map(([nome, tipo, lat, lon]) => ({ nome, tipo, lat, lon, onde, dica: COBERTOS[nome], chave: `${casa.id}|${nome}` }));
}
const lugaresCobertos = () => [...cobertosProntos(), ...(museus.cidade === atual.id ? museus.itens : [])];
async function abrirCobertos() {
  const c = atual; filtro = 'coberto'; escolhido = null; lojaVista = null;
  if (museus.cidade !== c.id) museus = { cidade: c.id, itens: [], estado: '' };
  const buscar = !museus.itens.length && museus.estado !== 'buscando' && cobertosProntos().length < 3;
  if (buscar) museus.estado = 'buscando';
  desenharLugares(); if (!buscar) return;
  const minha = museus;
  try {
    const r = await overpass(`nwr[tourism~"^(museum|aquarium)$"][name][wikidata](around:${c.raio},${c.lat},${c.lon});out center tags;`), prontos = cobertosProntos();
    minha.itens = r.map(e => ({ nome: nomeOsm(e.t), tipo: 'live', rotulo: e.t.tourism === 'aquarium' ? 'Aquário' : 'Museu', lat: e.lat, lon: e.lon, dica: horarioOsm(e.t.opening_hours), chave: `v|${e.lat},${e.lon}` })).filter(l => !prontos.some(p => metros(p, l) < 150)).sort((a, b) => metros(c, a) - metros(c, b)).slice(0, 12);
    minha.estado = '';
  } catch { minha.estado = 'erro'; }
  if (minha === museus && filtro === 'coberto') desenharLugares();
}
const painelCobertos = () => anoNovo() ? '<p class="nota">Entre 29/12 e 4/1 muitos museus, lojas e atrações fecham em algum dia. Confira o horário antes de ir.</p>' : '';
const vazioCobertos = () => museus.estado === 'buscando' ? 'Buscando museus e aquários…' : museus.estado === 'erro' ? 'Não consegui buscar agora. Confira a internet e toque de novo no filtro.' : 'Não achei museus nem aquários por aqui.';
