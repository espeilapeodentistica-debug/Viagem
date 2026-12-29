'use strict';
// Link e foto de cada produto da lista de compras. O link fica com o item (S.compras) e a foto, no Cofre deste aparelho (cofre.js).
// Nenhum dos dois vai para a família: avisos.js manda só o produto e a loja.

// Aceita o endereço com ou sem "https://", ou no meio da mensagem que os apps das lojas copiam. Sem um endereço de site, devolve ''.
function lerLink(t) {
  t = String(t ?? '').trim();
  const u = /^https?:\/\/\S+$/i.test(t) ? t : /^[^\s:/@]+\.[a-z]{2,}([/?#]\S*)?$/i.test(t) ? `https://${t}` : /https?:\/\/[^\s<>"「」『』【】、。]+/i.exec(t)?.[0].replace(/[.,;:!?)\]]+$/, '');
  try { const { protocol, hostname, href } = new URL(u); return /^https?:$/.test(protocol) && /\.[^.]/.test(hostname) && href.length <= 3000 ? href : ''; } catch { return ''; }
}
const fotoDaCompra = c => { const i = c.foto && Cofre.item(c.foto); return i?.tipo === 'compra' ? i.fotos[0] : null; };
// A foto só é apagada do aparelho quando nenhum item da lista usa mais.
const soltarFoto = id => { if (id && !S.compras.some(c => c.foto === id)) Cofre.apagar(id, [id]).catch(() => {}); };

// O campo do link e o da foto, iguais em "Adicionar item" (ids que começam com c) e em "Link e foto" (com l).
function camposDoProduto(p) {
  const link = $(`#${p}-link`), arquivo = $(`#${p}-foto`), caixa = $(`#${p}-escolhida`), msg = `#msg-${p}-produto`;
  let foto = null, nova = null, tirada = false, vez = 0, ocupado = false;   // nova: os bytes da foto ainda não gravada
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
    abrir(c) { vez++; nova = null; tirada = ocupado = false; link.value = c?.link || ''; mostrar(c ? fotoDaCompra(c) : null); avisar(msg, ''); },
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
      if (l) c.link = l; else delete c.link;
      if (f) c.foto = f.id; else if (tirada) delete c.foto;
      if (antes !== c.foto) soltarFoto(antes);
      return true;
    },
  };
}
const produtoNovo = camposDoProduto('c'), produtoDaLista = camposDoProduto('l');

// ---------- na lista ----------
const fotoNaLista = c => { const f = fotoDaCompra(c); return f ? `<button type="button" class="foto-compra" data-ver-foto aria-label="Ampliar a foto de ${esc(c.item)}"><img src="${esc(f.mini)}" alt=""></button>` : ''; };
const linkNaLista = c => c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">Abrir link</a>` : '';
const botaoLinkFoto = c => `<button type="button" data-link-foto>${c.link || fotoDaCompra(c) ? 'Mudar link e foto' : 'Pôr link e foto'}</button>`;
let comLinkFoto = null;   // o item aberto em "Link e foto"
function abrirLinkFoto(c) {
  comLinkFoto = c; $('#link-foto-item').textContent = c.item; produtoDaLista.abrir(c);
  $('#link-foto').showModal(); $('#link-foto').scrollTop = 0;
}
$('#form-link-foto').onsubmit = async e => {
  e.preventDefault(); if (!await produtoDaLista.guardar(comLinkFoto)) return;
  salvar(); $('#link-foto').close(); desenharCompras();
};
$('#btn-link-foto-fechar').onclick = () => $('#link-foto').close();
$('#link-foto').onclose = () => { produtoDaLista.abrir(null); comLinkFoto = null; };
Cofre.pronto.then(() => { if (setorAberto) desenharCompras(); }, () => {});   // as fotos chegam depois da lista
