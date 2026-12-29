'use strict';
// Link e foto de cada produto da lista de compras. O link fica com o item (S.compras) e a foto, no Cofre deste aparelho (cofre.js).
// Nenhum dos dois vai para a família: avisos.js manda só o produto e a loja.

// Aceita o endereço sozinho, com ou sem "https://", ou no meio da mensagem que os apps das lojas copiam. Sem um endereço de site, devolve ''.
function lerLink(t) {
  t = String(t ?? '').trim();
  const noTexto = /\s/.test(t) && /https?:\/\/[^\s<>"「」『』【】、。]+/i.exec(t)?.[0].replace(/[.,;:!?)\]]+$/, '');
  const u = noTexto || (/^https?:\/\//i.test(t) ? t : /^[^\s:/@]+\.[a-z]{2,}([/?#]|$)/i.test(t) ? `https://${t}` : '');
  try { const { protocol, hostname, href } = new URL(u); return /^https?:$/.test(protocol) && /\.[^.]/.test(hostname) && href.length <= 3000 ? href : ''; } catch { return ''; }
}
const fotoDaCompra = c => { const i = c.foto && Cofre.item(c.foto); return i?.tipo === 'compra' ? i.fotos[0] : null; };
// A foto só é apagada do aparelho quando nenhum item da lista usa mais.
const soltarFoto = id => { if (id && !S.compras.some(c => c.foto === id)) Cofre.apagar(id, [id]).catch(() => {}); };

// O campo do link e o da foto, iguais em "Adicionar item" (começo c) e em "Link e foto" (começo l).
function camposDoProduto(p) {
  const link = $(`#${p}-link`), arquivo = $(`#${p}-foto`), caixa = $(`#${p}-escolhida`), msg = `#msg-${p}-produto`;
  let foto = null, nova = null, vez = 0, lendo = false;   // nova: os bytes de uma foto ainda não gravada
  const mostrar = f => { foto = f; caixa.hidden = !f; if (f) caixa.querySelector('img').src = f.mini; else caixa.querySelector('img').removeAttribute('src'); };
  const abrir = c => { vez++; lendo = false; nova = null; link.value = c?.link || ''; mostrar(c ? fotoDaCompra(c) : null); avisar(msg, ''); };
  arquivo.onchange = async () => {
    const f = arquivo.files[0]; arquivo.value = ''; if (!f) return;
    const minha = ++vez; let falha = ''; lendo = true; avisar(msg, 'Preparando a foto…');
    try { const [mini, bytes] = await prepararFoto(f); if (minha !== vez) return; nova = bytes; mostrar(mini); }
    catch { falha = 'Não consegui abrir esta foto. Escolha outra ou tire um print dela.'; }
    if (minha === vez) { lendo = false; avisar(msg, falha); }
  };
  caixa.querySelector('button').onclick = () => { nova = null; mostrar(null); arquivo.focus(); };
  return {
    abrir,
    // Põe no item o que está nos campos. Devolve false, com o motivo na tela, se faltar algo.
    async guardar(c) {
      if (lendo) { avisar(msg, 'Ainda estou preparando a foto. Toque de novo daqui a pouco.'); return false; }
      const l = lerLink(link.value), antes = c.foto;
      if (link.value.trim() && !l) { avisar(msg, 'Esse link não parece completo. No site do produto, copie o endereço e cole aqui.'); link.focus(); return false; }
      // A foto vai para o Cofre primeiro: o item nunca aponta para uma que não coube no celular.
      if (nova) try { await Cofre.gravar({ id: foto.id, tipo: 'compra', fotos: [foto] }, [nova]); } catch (x) { avisar(msg, semEspaco(x)); return false; }
      if (l) c.link = l; else delete c.link;
      if (foto) c.foto = foto.id; else delete c.foto;
      return () => { if (antes !== c.foto) soltarFoto(antes); };
    },
  };
}
