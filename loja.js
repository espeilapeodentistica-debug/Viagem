'use strict';
// Parte "Na loja" da aba Compras: conversor de ienes para reais e guia rápido. Usa as funções de app.js e o conteúdo de guia.js. Funciona sem internet.

// ---------- conversor ----------
const COTACAO_INICIAL = { taxa: 0.034877, dia: '2026-12-25' };   // reais por 1 iene; só vale até a primeira atualização
const IOF = 0.035;
let cambio = { ...COTACAO_INICIAL, ...ler('viagem-cambio', {}) }, ultimoCampo = 'iene';
const reais = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lerIene = t => Number(t.replace(/\D/g, ''));
// Aceita "1.234,50", "1234,5" e, em teclado com ponto, "12.50".
const lerReal = t => { const s = t.replace(/[^\d.,]/g, ''); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /\.\d{3}(\.|$)/.test(s) ? s.replace(/\./g, '') : s) || 0; };

function converter() {
  const i = $('#v-iene'), r = $('#v-real'); let ienes = lerIene(i.value);
  if (ultimoCampo === 'iene') { i.value = ienes ? ienes.toLocaleString('pt-BR') : ''; r.value = ienes ? reais(ienes * cambio.taxa) : ''; }
  else { const v = lerReal(r.value); ienes = v / cambio.taxa; i.value = v ? Math.round(ienes).toLocaleString('pt-BR') : ''; }
  $('#v-cartao').textContent = ienes ? `No cartão, com IOF de 3,5%: R$ ${reais(ienes * cambio.taxa * (1 + IOF))}. O banco ainda pode cobrar uma taxa própria.` : 'Digite o preço em ienes ou o valor em reais.';
}
function desenharCotacao() {
  const [a, m, d] = cambio.dia.split('-');
  $('#v-cotacao').innerHTML = `${icone('cotacao')}1.000 ienes = R$ ${reais(cambio.taxa * 1000)}. ${cambio.manual ? 'Cotação que você digitou em' : 'Cotação de'} ${d}/${m}/${a}. Mudar`;
  $('#btn-cotacao-auto').hidden = !cambio.manual; converter(); globalThis.desenharValores?.();   // compras.js
}
let buscando = false;
async function atualizarCotacao(forcar) {
  if (buscando || (!forcar && (cambio.manual || Date.now() - (cambio.visto || 0) < 6 * 36e5))) return;
  buscando = true;
  const buscar = async (u, f) => { const r = await fetch(u, { signal: AbortSignal.timeout?.(8000) }); if (!r.ok) throw 0; const [taxa, dia] = f(await r.json()); if (!(taxa > 0.005 && taxa < 0.5) || !/^\d{4}-\d\d-\d\d$/.test(dia)) throw 0; return { taxa, dia, visto: Date.now() }; };
  try {
    let nova;
    try { nova = await buscar('https://open.er-api.com/v6/latest/JPY', j => [j.rates.BRL, new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10)]); }
    catch { nova = await buscar('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=BRL', j => [j.rates.BRL, j.date]); }
    if (forcar || !cambio.manual) { cambio = nova; gravar('viagem-cambio', cambio); desenharCotacao(); }
    avisar('#msg-cotacao', '');
  } catch { if (forcar) avisar('#msg-cotacao', 'Não consegui buscar a cotação agora. Continuo usando a que está acima.'); }
  buscando = false;
}
for (const [id, campo] of [['#v-iene', 'iene'], ['#v-real', 'real']]) {
  $(id).oninput = () => { ultimoCampo = campo; converter(); };
  $(id).onfocus = e => e.target.select();
}
$('#form-cotacao').onsubmit = e => {
  e.preventDefault(); const v = lerReal($('#v-taxa').value) / 1000;
  if (!(v > 0.005 && v < 0.5)) return avisar('#msg-cotacao', 'Confira o valor. Mil ienes custam algumas dezenas de reais.');
  cambio = { taxa: v, dia: hoje(), manual: true }; gravar('viagem-cambio', cambio); avisar('#msg-cotacao', ''); e.target.reset(); desenharCotacao(); $('#mudar-cotacao').open = false;
};
$('#btn-cotacao-auto').onclick = () => atualizarCotacao(true);

// ---------- guia ----------
const PARTES = { frases: 'Frases', rotulos: 'Rótulos', produtos: 'Produtos', regras: 'Tax free e volta' };
let parte = 'frases';
const cartao = {
  frases: ([pt, jp, som]) => `<button type="button" class="cartao" data-jp="${esc(jp)}" data-pt="${esc(pt)}" data-som="${esc(som)}"><b>${esc(pt)}</b><span lang="ja">${esc(jp)}</span></button>`,
  rotulos: ([jp, pt, alerta]) => `<div class="cartao"><b lang="ja">${esc(jp)}</b><span>${esc(pt)}</span>${alerta ? `<em>${esc(alerta)}</em>` : ''}</div>`,
  produtos: ([nome, jp, uso, preco]) => `<button type="button" class="cartao" data-jp="${esc(jp)}" data-pt="${esc(nome)}" data-pergunta><b>${esc(nome)}</b><span lang="ja">${esc(jp)}</span><span>${esc(uso)}${preco ? `, ${esc(preco)} ienes` : ''}</span></button>`,
  regras: ([titulo, texto]) => `<div class="cartao com-ic">${icone(titulo)}<b>${esc(titulo)}</b><span>${esc(texto)}</span></div>`,
};
const DICAS = { frases: 'Toque na frase para mostrar em letras grandes.', rotulos: 'Compare com o que está escrito na embalagem ou na placa.', produtos: 'Toque no produto para perguntar se a loja tem.', regras: GUIA.conferido };
function desenharGuia() {
  const q = simples($('#q-guia').value);
  $('#partes').innerHTML = Object.entries(PARTES).map(([k, n]) => `<button type="button" data-parte="${k}" aria-pressed="${!q && parte === k}">${icone(k)}${n}</button>`).join('');
  $('#guia').innerHTML = (q ? Object.keys(PARTES) : [parte]).map(p => {
    const grupos = Object.entries(GUIA[p]).map(([g, itens]) => [g, q && !simples(g).includes(q) ? itens.filter(i => simples(i.join(' ')).includes(q)) : itens]).filter(([, i]) => i.length);
    return grupos.length ? `${q ? '' : `<p class="explica">${esc(DICAS[p])}</p>`}${grupos.map(([g, itens]) => `<h2>${icone(`${p}: ${g}`)}${esc(q ? `${PARTES[p]}: ${g}` : g)}</h2>${itens.map(cartao[p]).join('')}`).join('')}` : '';
  }).join('') || '<p class="vazio">Não achei no guia. Tente outra palavra, como "refil" ou "tamanho".</p>';
}
$('#q-guia').oninput = desenharGuia;
$('#form-guia').onsubmit = e => { e.preventDefault(); $('#q-guia').blur(); };
$('#partes').onclick = e => { const b = e.target.closest('[data-parte]'); if (!b) return; parte = b.dataset.parte; $('#q-guia').value = ''; desenharGuia(); $('#guia').scrollIntoView({ block: 'start' }); };
$('#guia').onclick = e => {
  const b = e.target.closest('[data-jp]'); if (!b) return; const { jp, pt, som, pergunta } = b.dataset;
  if (pergunta === undefined) mostrarGrande(jp, som, pt); else mostrarGrande(`${jp}はありますか？`, som, `Vocês têm ${pt}?`);
};
// Letras grandes, para outra pessoa ler. ir: é um lugar, então vai junto o pedido para chegar lá.
function mostrarGrande(jp, som, pt, ir = false) {
  $('#mostrar-jp').textContent = jp; $('#mostrar-som').textContent = som || ''; $('#mostrar-pt').textContent = pt || '';
  $('#mostrar-ir').hidden = !ir; $('#mostrar').showModal();
}
$('#mostrar').onclick = () => $('#mostrar').close();
$('#fontes').innerHTML = GUIA.fontes.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' ') + ' <a href="https://world.openbeautyfacts.org/data" target="_blank" rel="noopener">Produtos: Open Food Facts e Open Beauty Facts (ODbL)</a> <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>';

desenharGuia(); desenharCotacao(); atualizarCotacao();
addEventListener('online', () => atualizarCotacao());
document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizarCotacao(); });
