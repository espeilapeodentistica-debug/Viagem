'use strict';
// Filtro "Sacar dinheiro": os caixas que aceitam cartão de fora do Japão, com a taxa que cada operador cobra.
// A busca em volta dela é a de perto.js. Aqui ficam as redes de caixas, as taxas e a tabela para comparar.

// Taxas por saque com cartão emitido fora do Japão, consultadas nesta data. A ordem é a da tabela: baixa, não confirmada, alta.
// valor: [mínimo, máximo] em ienes, só quando se sabe quanto o operador cobra. O que o banco dela cobra não muda de um caixa para outro e fica na explicação.
const TAXAS_EM = '25/12/2026';
const CAIXAS = {
  smbc: { nome: 'SMBC', texto: '三井住友銀行|sumitomo mitsui banking', valor: [110, 220], limite: 50000, nota: '¥110 para sacar ¥10.000 e ¥220 acima disso. Procure no caixa o símbolo da bandeira do seu cartão.', fonte: 'https://www.smbc.co.jp/kojin/tenpo/atm/kaigaicard.html' },
  correios: { nome: 'Correios', caixa: 'Caixa dos Correios', texto: 'ゆうちょ|郵便|japan post|post bank', valor: [0, 220], limite: 50000, dica: 'Fecha à noite e, em agências pequenas, no fim de semana.', fim: 'De 31/12 a 3/1, fecha às 21h ou antes.', nota: 'Cobra ¥220 por saque em alguns cartões. O site dos Correios não diz quais.', fonte: 'https://www.jp-bank.japanpost.jp/en/ias/en_ias_index.html' },
  seven: { nome: 'Seven Bank', onde: '7-Eleven', texto: 'セブン.?イレブン|7.?eleven|seven.?eleven|セブン銀行|seven ?bank', outros: 'outros sites: até ¥220', limite: 100000, dentro: 'Caixa Seven Bank dentro da loja.', nota: 'O Seven Bank só informa que a taxa muda com a bandeira do cartão. Outros sites citam de ¥0 a ¥220. Com Visa e Mastercard funciona 24 horas, todos os dias.', fonte: 'https://www.sevenbank.co.jp/intlcard/card2.html' },
  enet: { nome: 'E-net', onde: 'FamilyMart', texto: 'ファミリーマート|family ?mart|イーネット|e-net', outros: 'outro site: até ¥220', limite: 100000, dentro: 'Caixa E-net dentro da loja. Em algumas, o caixa é dos Correios.', fim: 'De 1/1 às 21h a 2/1 às 7h, os caixas E-net param.', nota: 'A E-net só informa que a taxa depende do banco. Em algumas lojas FamilyMart o caixa é dos Correios, que cobra até ¥220.', fonte: 'https://www.enetcom.co.jp/intl/en/' },
  lawson: { nome: 'Lawson Bank', onde: 'Lawson', texto: 'ローソン|lawson', limite: 50000, dentro: 'Caixa Lawson Bank dentro da loja. Nem toda loja tem.', nota: 'O Lawson Bank só informa que a taxa varia com o cartão e o banco.', fonte: 'https://www.lawsonbank.jp/international/en/' },
  mufg: { nome: 'MUFG', texto: '三菱(東京)?ufj銀行|mufg bank', valor: [660, 660], limite: 50000, dica: 'Só alguns caixas deste banco aceitam cartão de fora.', nota: '¥660 com Visa e Mastercard. Só alguns caixas do banco aceitam cartão de fora.', fonte: 'https://www.bk.mufg.jp/tsukau/atm_con/atm/kaigai_card.html' },
  aeon: { nome: 'Aeon Bank', texto: 'イオン銀行|aeon ?bank', valor: [880, 880], incerto: true, limite: 50000, nota: 'Valor desde 16/12/2026 com Visa, Mastercard e UnionPay, segundo sites que citam o Aeon. Não consegui conferir na página do banco.', fonte: 'https://www.aeonbank.co.jp/atm/card/securities-credit/oversea/' },
};
const iene = v => `¥${v.toLocaleString('pt-BR')}`;
const cara = r => !!r.valor && r.valor[0] > 300;
const nivelTaxa = r => !r.valor ? 'sem' : cara(r) ? 'alta' : 'baixa';
const textoTaxa = r => !r.valor ? 'Não confirmada' : r.valor[0] === r.valor[1] ? iene(r.valor[1]) : r.valor[0] ? `${iene(r.valor[0])} ou ${iene(r.valor[1])}` : `Até ${iene(r.valor[1])}`;
const taxaNoPino = r => !r.valor ? '¥?' : r.valor[0] && r.valor[0] !== r.valor[1] ? `¥${r.valor.join('–')}` : textoTaxa(r).toLowerCase();
const emReais = r => `${r.valor[0] ? '' : 'até '}R$ ${[...new Set(r.valor.filter(Boolean))].map(v => reais(v * cambio.taxa)).join(' ou ')}`;

// De qual rede é o caixa neste ponto do OpenStreetMap, se for de uma que aceita cartão de fora.
function redeDoCaixa(t) {
  if (t.amenity === 'post_office') return t.atm === 'no' ? undefined : 'correios';
  const podem = t.shop === 'convenience' ? ['seven', 'enet', 'lawson'] : t.amenity === 'atm' ? Object.keys(CAIXAS) : t.amenity === 'bank' && t.atm !== 'no' ? ['smbc', 'mufg', 'aeon'] : [];
  return podem.find(k => osmTem(t, new RegExp(CAIXAS[k].texto, 'i')));
}
function lerCaixa(t) {
  const rede = redeDoCaixa(t), r = CAIXAS[rede]; if (!r) return;
  return { ...(t.amenity === 'atm' ? { nome: r.caixa || `Caixa ${r.nome}` } : nomesOsm(t, r.onde || r.nome)), rede, reserva: cara(r), dicas: [t.shop && r.dentro, r.dica, horarioOsm(t.opening_hours), anoNovo() && r.fim] };
}
// Pede só os nomes das redes que faltam: em Tóquio, trazer todo caixa e toda loja em volta seria pesado demais.
const buscaRedes = ks => ['amenity~"^(atm|bank|post_office)$"', 'shop=convenience'].map(o => `nwr[${o}][~"^(name|brand|operator|network)(:en)?$"~"${ks.map(k => CAIXAS[k].texto).join('|')}",i]`);
// Os 3 mais próximos de cada rede, para a comparação não virar uma lista de 7-Eleven.
const lugaresSaque = () => Object.entries(CAIXAS).filter(([k]) => !perto.tipo || k === perto.tipo).flatMap(([k, r]) => servicoPerto(k).slice(0, perto.tipo ? 15 : 3)
  .map(l => ({ ...l, taxa: taxaNoPino(r), nivel: nivelTaxa(r), rotulo: `Taxa: ${textoTaxa(r).toLowerCase()}`, dica: [l.dica, `Saque de até ${iene(r.limite)} por vez.`].filter(Boolean).join(' ') })));
// Mostra ela e os caixas mais próximos de uma vez, para comparar as taxas no mapa.
function enquadrarSaque() {
  const ls = [pontoPerto(), ...lugaresVisiveis().slice(0, 6)], [x, y] = ['lon', 'lat'].map(e => ls.map(l => l[e])); if (!mapa || ls.length < 2) return;
  const c = mapa.cameraForBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: 34, bearing: mapa.getBearing() }); if (!c) return;
  mapa.easeTo({ ...c, zoom: Math.min(16.8, c.zoom + (mapa.getPitch() > 30 ? .8 : 0)) });   // inclinado, sobra espaço em cima e embaixo: chega mais perto, para os pinos não se cobrirem
}

// ---------- desenho ----------
let explicaTaxa = false;
const tabelaTaxas = longe => `<p class="nota">Taxa que cada caixa cobra por saque com cartão de fora do Japão. Toque em um para ver só ele no mapa.</p>
  <div id="taxas" role="group" aria-label="Taxa de cada caixa">${Object.entries(CAIXAS).map(([k, r]) => `<button type="button" data-servico="${k}" aria-pressed="${perto.tipo === k}"><i class="${nivelTaxa(r)}"></i><b>${r.nome}</b> <span>${r.onde ? `${r.onde}, ` : ''}${longe(maisPerto(k)).toLowerCase()}</span> <strong>${textoTaxa(r)}</strong> <small>${r.valor ? emReais(r) + (r.incerto ? ', a conferir' : '') : r.outros || ''}</small></button>`).join('')}</div>`;
const notaRede = k => `${CAIXAS[k].nota} <a href="${CAIXAS[k].fonte}" target="_blank" rel="noopener">Página oficial</a>`;
const explicacaoTaxas = () => `<button type="button" id="btn-taxas" data-explica aria-expanded="${explicaTaxa}">E a taxa do meu banco?</button>${explicaTaxa ? `<ul id="explica-taxas">
  <li>É outra cobrança, igual em todos os caixas. A tabela mostra só o que o dono do caixa cobra.</li>
  <li><b>IOF de 3,5%:</b> imposto do Brasil no saque com cartão de crédito ou débito. Em cartão pré-pago ou conta global, ele é cobrado quando você põe o dinheiro.</li>
  <li><b>Taxa do seu banco:</b> antes de viajar, pergunte quanto ele cobra por saque no exterior e se o seu cartão está liberado para isso.</li>
  <li><b>Menos saques:</b> a taxa do caixa é cobrada a cada saque. Um saque maior paga uma taxa só.</li>
  <li><b>Escolha ienes:</b> se o caixa oferecer a cobrança em reais, recuse. Em reais, quem define o câmbio é o caixa.</li>
  <li>Taxas consultadas em ${TAXAS_EM}. Confira o valor na tela do caixa antes de confirmar.</li></ul>` : ''}`;
