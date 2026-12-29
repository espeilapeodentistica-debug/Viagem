'use strict';
// Valor, link e foto de cada produto da lista de compras. O valor e o link ficam com o item (S.compras) e a foto, no Cofre deste aparelho (cofre.js).
// Nenhum deles vai para a família: avisos.js manda só o produto e a loja.

// Aceita o endereço com ou sem "https://", ou no meio da mensagem que os apps das lojas copiam. Sem um endereço de site, devolve ''.
function lerLink(t) {
  t = String(t ?? '').trim();
  const u = /^https?:\/\/\S+$/i.test(t) ? t : /^[^\s:/@]+\.[a-z]{2,}([/?#]\S*)?$/i.test(t) ? `https://${t}` : /https?:\/\/[^\s<>"「」『』【】、。]+/i.exec(t)?.[0].replace(/[.,;:!?)\]]+$/, '');
  try { const { protocol, hostname, href } = new URL(u); return /^https?:$/.test(protocol) && /\.[^.]/.test(hostname) && href.length <= 3000 ? href : ''; } catch { return ''; }
}
// O valor é aproximado e fica guardado em ienes. Os reais saem da cotação do conversor (loja.js) e mudam com ela; a partir de R$ 10, sem centavos.
const MAIOR_VALOR = 999999999;
// O valor de um texto colado: 1200, "1200" ou, como o app escreve, "¥1.200".
function lerValor(v) {
  if (typeof v === 'string') v = v.replace(/^\s*¥|[.,\s](?=\d{3}(\D|$))/g, '');
  v = typeof v === 'boolean' ? 0 : Math.round(Number(v)); return v > 0 && v <= MAIOR_VALOR ? v : 0;
}
const realAproximado = ienes => { const v = ienes * cambio.taxa; return v < 10 ? reais(v) : Math.round(v).toLocaleString('pt-BR'); };
const textoValor = ienes => `<b>R$\u00a0${realAproximado(ienes)}</b> · ${iene(ienes)}`;   // iene: saque.js
const fotoDaCompra = c => { const i = c.foto && Cofre.item(c.foto); return i?.tipo === 'compra' ? i.fotos[0] : null; };
// A foto só é apagada do aparelho quando nenhum item da lista usa mais.
const soltarFoto = id => { if (id && !S.compras.some(c => c.foto === id)) Cofre.apagar(id, [id]).catch(() => {}); };

// Os campos do valor, do link e da foto, iguais em "Adicionar item" (ids que começam com c) e em "Editar produto" (com l).
function camposDoProduto(p) {
  const emIene = $(`#${p}-iene`), emReal = $(`#${p}-real`), link = $(`#${p}-link`), arquivo = $(`#${p}-foto`), caixa = $(`#${p}-escolhida`), msg = `#msg-${p}-produto`;
  let valor = 0, foto = null, nova = null, tirada = false, vez = 0, ocupado = false;   // nova: os bytes da foto ainda não gravada
  const mostrarIene = () => { emIene.value = valor ? valor.toLocaleString('pt-BR') : ''; }, mostrarReal = () => { emReal.value = valor ? realAproximado(valor).replace(/\./g, '') : ''; };   // sem o ponto de milhar: "1.225" com um número a menos viraria 1,22
  emIene.oninput = () => {
    // os pontos mudam de lugar enquanto a pessoa escreve; o cursor fica antes dos mesmos algarismos
    let depois = emIene.value.slice(emIene.selectionEnd).replace(/\D/g, '').length, i;
    valor = lerIene(emIene.value); mostrarIene(); mostrarReal();
    for (i = emIene.value.length; i > 0 && depois > 0;) if (emIene.value[--i] !== '.') depois--;
    if (emIene.value[i - 1] === '.') i--;
    emIene.setSelectionRange(i, i);
  };
  emReal.oninput = () => { valor = Math.min(Math.round(lerReal(emReal.value) / cambio.taxa), MAIOR_VALOR); mostrarIene(); };
  const mostrar = f => { foto = f; caixa.hidden = !f; caixa.querySelector('img').src = f ? f.mini : 'data:,'; };
  arquivo.onchange = async () => {
    const f = arquivo.files[0]; arquivo.value = ''; if (!f) return;
    const minha = ++vez; let falha = ''; ocupado = true; avisar(msg, 'Preparando a foto…');
    try { const [pronta, bytes] = await prepararFoto(f); if (minha === vez) { nova = bytes; mostrar(pronta); } }   // diario.js
    catch { falha = 'Não consegui abrir esta foto. Escolha outra ou tire um print dela.'; }
    if (minha === vez) { ocupado = false; avisar(msg, falha); }
  };
  caixa.querySelector('button').onclick = () => { nova = null; tirada = true; mostrar(null); arquivo.focus(); };
  return {
    abrir(c) { vez++; nova = null; tirada = ocupado = false; valor = c?.valor || 0; mostrarIene(); mostrarReal(); link.value = c?.link || ''; mostrar(c ? fotoDaCompra(c) : null); avisar(msg, ''); },
    // Põe no item o que está nos campos. Devolve false, com o motivo na tela, se não der.
    async guardar(c) {
      if (ocupado) { avisar(msg, 'Ainda estou preparando a foto. Toque de novo daqui a pouco.'); return false; }
      const l = lerLink(link.value), f = foto, antes = c.foto, minha = vez;
      if (link.value.trim() && !l) { avisar(msg, 'Esse link não parece completo. No site do produto, copie o endereço e cole aqui.'); link.focus(); return false; }
      if (nova) {   // a foto vai para o Cofre primeiro: o item nunca aponta para uma que não coube no celular
        ocupado = true;
        try { await Cofre.gravar({ id: f.id, tipo: 'compra', fotos: [f] }, [nova]); }
        catch (x) { if (minha === vez) { ocupado = false; avisar(msg, semEspaco(x)); } return false; }
        if (minha !== vez) { soltarFoto(f.id); return false; }   // a tela foi fechada enquanto gravava
      }
      if (valor) c.valor = valor; else delete c.valor;
      if (l) c.link = l; else delete c.link;
      if (f) c.foto = f.id; else if (tirada) delete c.foto;
      if (antes !== c.foto) soltarFoto(antes);
      return true;
    },
  };
}
const produtoNovo = camposDoProduto('c'), produtoDaLista = camposDoProduto('l');

// ---------- na lista ----------
function fotoNaLista(c) { const f = fotoDaCompra(c); return f ? `<button type="button" class="foto-compra" data-ver-foto aria-label="Ampliar a foto de ${esc(c.item)}"><img src="${esc(f.mini)}" alt=""></button>` : ''; };
function linkNaLista(c) { return c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">Abrir link</a>` : ''; }
function valorNaLista(c) { return c.valor ? `<button type="button" class="valor" data-editar>Cerca de ${textoValor(c.valor)}</button>` : c.ok ? '' : '<button type="button" class="valor falta" data-editar>Pôr valor</button>'; }
function botaoOpcoes(c) { return `<button type="button" class="mais" data-opcoes aria-label="Opções de ${esc(c.item)}" aria-expanded="${c.id === itemAberto}" aria-controls="opcoes-${esc(c.id)}"></button>`; }
function botaoLinkFoto() { return ''; }   // com sinal fraco, o app.js guardado de antes do app-v37 pode abrir junto com este arquivo; tirar na próxima versão
// No app completo as opções de um item ficam atrás do "⋯", uma de cada vez. No modo simples elas estão sempre à mostra (style.css).
function mostrarOpcoes(c) {
  itemAberto = itemAberto === c.id ? null : c.id;
  for (const li of document.querySelectorAll('#compras>[data-id]')) { const sim = li.dataset.id === itemAberto; li.classList.toggle('aberto', sim); li.querySelector('.mais').setAttribute('aria-expanded', sim); if (sim) li.scrollIntoView({ block: 'nearest' }); }
}
// Quanto falta gastar com estes itens, só com os que têm valor.
function totalDasCompras(itens) {
  const com = itens.filter(c => c.valor), sem = itens.length - com.length;
  return com.length ? `Falta comprar: cerca de ${textoValor(com.reduce((t, c) => t + c.valor, 0))}${sem ? `<span>${plural(sem)} ainda sem valor</span>` : ''}` : '';
}

// ---------- editar ----------
let emEdicao = null;   // o item aberto em "Editar produto"
function abrirEdicao(c, noValor) {
  emEdicao = c; produtoDaLista.abrir(c); for (const x of ['item', 'loja', 'nota']) $(`#l-${x}`).value = (c[x] || '').replace(/\s+/g, ' ');   // o campo juntaria as palavras de um texto com quebra de linha
  $('#l-oculto-caixa').hidden = !S.familia?.quer; $('#l-oculto').checked = !!c.oculto;
  $('#l-cotacao').textContent = `Preencha um dos dois. O app usa a cotação de "Na loja": 1.000 ienes = R$ ${reais(cambio.taxa * 1000)}.`;
  $('#editar-produto').showModal(); $('#editar-produto').scrollTop = 0; if (noValor) $('#l-iene').focus();
}
$('#form-produto').onsubmit = async e => {
  e.preventDefault(); const c = emEdicao; if (!$('#l-item').value.trim()) return $('#l-item').focus();
  if (!await produtoDaLista.guardar(c)) return;
  // o setor sugerido pelo nome antigo fica: mudar o nome não tira o item da lista em que ela está
  Object.assign(c, { setor: setorDe(c), item: $('#l-item').value.trim(), loja: $('#l-loja').value.trim(), nota: $('#l-nota').value.trim() });
  if (!$('#l-oculto-caixa').hidden) { if ($('#l-oculto').checked) c.oculto = true; else delete c.oculto; }
  salvar(); $('#editar-produto').close(); desenhar(); verificarLojas();
};
$('#btn-editar-fechar').onclick = () => $('#editar-produto').close();
$('#editar-produto').onclose = () => { produtoDaLista.abrir(null); emEdicao = null; };
function desenharValores() { desenharCompras(); }   // loja.js chama quando a cotação muda
desenharCompras();
Cofre.pronto.then(() => { if (setorAberto) desenharCompras(); }, () => {});   // as fotos chegam depois da lista
