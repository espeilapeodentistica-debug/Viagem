'use strict';
// Data no Japão e lugares cobertos, para os dias de chuva.
// Este arquivo só define funções. Quem chama é app.js, que carrega depois.

const agoraNoJapao = () => { const t = new Date(Date.now() + 9 * 36e5).toISOString(); return { data: t.slice(0, 10), hora: +t.slice(11, 13) }; };
const anoNovo = () => { const { data } = agoraNoJapao(), d = (dia?.data > data ? dia.data : data).slice(5); return d >= '12-26' || d <= '01-04'; };

// ---------- lugares cobertos ----------
// Dos lugares prontos de data.js, os que valem a pena com chuva, e o que fica abrigado em cada um.
const COBERTOS = {
  'Tokyo Skytree': 'Embaixo da torre há um shopping grande, o Solamachi. Com nuvem baixa não se vê muito lá do alto.', 'teamLab Planets': 'Tudo em ambiente fechado. Compre o ingresso antes.', 'teamLab Borderless': 'Tudo em ambiente fechado. Compre o ingresso antes.', 'Museu Ghibli': 'Quase tudo em ambiente fechado. Só com ingresso comprado antes.', 'Sunshine City': 'Shopping grande, com aquário.',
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
    minha.itens = r.map(e => ({ ...nomesOsm(e.t), tipo: 'live', rotulo: e.t.tourism === 'aquarium' ? 'Aquário' : 'Museu', lat: e.lat, lon: e.lon, dica: horarioOsm(e.t.opening_hours), chave: `v|${e.lat},${e.lon}` })).filter(l => !prontos.some(p => metros(p, l) < 150)).sort((a, b) => metros(c, a) - metros(c, b)).slice(0, 12);
    minha.estado = '';
  } catch { minha.estado = 'erro'; }
  if (minha === museus && filtro === 'coberto') desenharLugares();
}
const painelCobertos = () => anoNovo() ? '<p class="nota">Entre 29/12 e 4/1 muitos museus, lojas e atrações fecham em algum dia. Confira o horário antes de ir.</p>' : '';
const vazioCobertos = () => museus.estado === 'buscando' ? 'Buscando museus e aquários…' : museus.estado === 'erro' ? 'Não consegui buscar agora. Confira a internet e toque de novo no filtro.' : 'Não achei museus nem aquários por aqui.';
