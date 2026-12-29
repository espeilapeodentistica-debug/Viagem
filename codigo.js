'use strict';
// Leitor de código de barras, na parte "Na loja" da aba Compras. A leitura acontece no aparelho; a imagem da câmera não sai dele.
// Só o número do código vai para o Open Food Facts (que inclui o Open Beauty Facts) e para o site que ela abrir.

const SITES = [
  ['@cosme', 'Cosméticos. Nota até 7', c => `https://www.cosme.com/products/list.php?name=${c}`],
  ['Rakuten', 'Qualquer produto. Nota até 5 em cada loja', c => `https://search.rakuten.co.jp/search/mall/${c}/`],
  ['Google', 'Se os outros não acharem', c => `https://www.google.com/search?q=${c}`],
];
// Confere o último dígito, que serve para pegar erro de leitura ou de digitação.
const codigoValido = t => /^(\d{8}|\d{12,13})$/.test(t) && [...t].reverse().reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;

let camera = null, sessao = 0, leitorPronto, produto = null;
function carregarLeitor() {
  return leitorPronto ||= new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = 'vendor/zxing.js'; s.onerror = erro;
    s.onload = () => ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => `vendor/${f}` }, fireImmediately: true }).then(ok, erro);
    document.head.append(s);
  }).catch(e => { leitorPronto = null; throw e; });
}
// Livros têm um segundo código, de preço, que começa com 191 ou 192 e não identifica o produto.
async function lerImagem(imagem) {
  const rs = await ZXingWASM.readBarcodes(imagem, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true });
  return rs.map(r => r.text).find(t => codigoValido(t) && !/^19[12]/.test(t));
}

function pararCamera() { sessao++; camera?.getTracks().forEach(t => t.stop()); camera = null; $('#video').srcObject = null; }
function mostrarParte(p) { for (const x of ['leitor', 'produto']) $(`#${x}`).hidden = x !== p; }

async function abrirLeitor() {
  pararCamera(); const minha = sessao; mostrarParte('leitor'); avisar('#msg-codigo', ''); $('#c-codigo').value = '';
  $('#visor').hidden = false; if (!$('#codigo').open) $('#codigo').showModal();
  let fluxo;
  try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
  catch { if (minha === sessao) { $('#visor').hidden = true; avisar('#msg-codigo', 'Não consegui abrir a câmera. Permita o uso dela, use uma foto do código ou digite os números.'); } return; }
  if (minha !== sessao) return fluxo.getTracks().forEach(t => t.stop());
  camera = fluxo; const v = $('#video'); v.srcObject = fluxo; v.play().catch(() => {});
  try { await carregarLeitor(); } catch { if (minha === sessao) avisar('#msg-codigo', 'O leitor não carregou. Confira a internet ou digite os números.'); return; }
  const tela = document.createElement('canvas'), x = tela.getContext('2d', { willReadFrequently: true }); let anterior;
  while (minha === sessao) {
    if (v.videoWidth) {
      // Lê a faixa do meio da imagem, que é onde fica a moldura.
      const l = v.videoWidth, a = Math.round(v.videoHeight * .6), k = Math.min(1, 1280 / l);
      tela.width = l * k; tela.height = a * k; x.drawImage(v, 0, (v.videoHeight - a) / 2, l, a, 0, 0, tela.width, tela.height);
      const c = await lerImagem(x.getImageData(0, 0, tela.width, tela.height)).catch(() => null);
      if (minha !== sessao) return;
      if (c && c === anterior) return abrirProduto(c); // duas leituras iguais seguidas
      anterior = c;
    }
    await new Promise(r => setTimeout(r, 120));
  }
}

async function abrirProduto(codigo) {
  pararCamera(); const minha = sessao; if (codigo.length === 12) codigo = `0${codigo}`;
  produto = { codigo, nome: '' }; mostrarParte('produto'); navigator.vibrate?.(60);
  $('#p-codigo').textContent = `Código ${codigo}`; $('#p-foto').hidden = true; $('#p-marca').textContent = '';
  const interno = codigo.length === 13 && codigo[0] === '2';
  $('#p-sites').innerHTML = interno ? '' : SITES.map(([n, d, u]) => `<a class="cartao com-ic" href="${u(codigo)}" target="_blank" rel="noopener noreferrer">${icone(n)}<b>Ver no ${n}</b><span>${d}</span></a>`).join('');
  $('#p-traduzir').hidden = interno;
  if (interno) { $('#p-nome').textContent = 'Código próprio da loja'; $('#p-marca').textContent = 'Os sites não conhecem este número. Procure outro código na embalagem.'; return; }
  $('#p-nome').textContent = 'Procurando o produto…';
  let p;
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}?product_type=all&fields=product_name,product_name_pt,product_name_en,product_name_ja,brands,quantity,image_front_small_url`, { signal: AbortSignal.timeout?.(8000), referrerPolicy: 'no-referrer' });
    p = (await r.json()).product;
  } catch { /* sem ficha: os sites abaixo resolvem */ }
  if (minha !== sessao) return;
  produto.nome = p?.product_name_pt || p?.product_name_en || p?.product_name || p?.product_name_ja || '';
  $('#p-nome').textContent = produto.nome || 'Veja o produto nos sites abaixo';
  $('#p-marca').textContent = [p?.brands, p?.quantity].filter(Boolean).join(', ');
  if (/^https:/.test(p?.image_front_small_url)) { $('#p-foto').src = p.image_front_small_url; $('#p-foto').hidden = false; }
}

$('#btn-codigo').onclick = abrirLeitor;
$('#btn-outro').onclick = abrirLeitor;
$('#btn-codigo-fechar').onclick = () => $('#codigo').close();
$('#codigo').onclose = pararCamera;
$('#p-foto').onerror = () => { $('#p-foto').hidden = true; };
$('#form-codigo').onsubmit = e => {
  e.preventDefault(); const c = $('#c-codigo').value.replace(/\D/g, '');
  codigoValido(c) ? abrirProduto(c) : avisar('#msg-codigo', 'Confira os números. São os que ficam embaixo das barras, quase sempre 13.');
};
$('#foto-codigo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  avisar('#msg-codigo', 'Lendo a foto…'); const minha = sessao;
  let c; try { await carregarLeitor(); c = await lerImagem(f); } catch { /* cai no aviso */ }
  e.target.value = ''; if (minha !== sessao) return;
  c ? abrirProduto(c) : avisar('#msg-codigo', 'Não achei o código na foto. Chegue mais perto, com as barras inteiras e sem brilho.');
};
$('#btn-na-lista').onclick = () => {
  $('#codigo').close(); irPara('compras'); abrirSetor(sugerirSetor(`${produto.nome} ${$('#p-marca').textContent}`)); $('#novo-item').open = true; produtoNovo.abrir(null); $('#c-item').value = produto.nome; $('#c-nota').value = `Código ${produto.codigo}`; $('#c-item').focus();
};
// Ao sair do app, a câmera desliga; na volta, liga de novo.
document.addEventListener('visibilitychange', () => {
  if (!$('#codigo').open || $('#leitor').hidden) return;
  if (document.hidden) pararCamera(); else if (!camera) abrirLeitor();
});
