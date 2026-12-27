'use strict';
// Ensina a pôr o ícone do app na Tela de Início do iPhone. Só aparece no iPhone, e nunca para quem já abriu pelo ícone.
// O botão Compartilhar muda de lugar entre as versões do iOS: os passos dizem como ele é e onde mais procurar, sem apontar um canto da tela.
const ICONE_POSTO = 'viagem-icone';   // 'visto': os passos já abriram sozinhos uma vez. 'pronto': não avisar mais neste aparelho
const podePorIcone = () => eIphone() && !peloIcone();
const noSafari = /Version\/.*Safari\//.test(navigator.userAgent) && !/EdgiOS|DuckDuckGo|OPT\//.test(navigator.userAgent);   // os outros navegadores e as conversas do iPhone se identificam de outro jeito

function abrirPassosIcone() {
  const c = S.familia?.codigo || ''; if (!ler(ICONE_POSTO, '')) gravar(ICONE_POSTO, 'visto');
  $('#icone-passos').hidden = !noSafari; $('#icone-outro').hidden = noSafari;
  $('#icone-nome').textContent = c ? `Escreva o mesmo nome de antes: ${S.familia.nome}.` : 'Ele começa vazio, porque o iPhone separa o ícone do Safari.';
  $('#icone-codigo').hidden = !c || !noSafari; $('#icone-codigo strong').textContent = c && mostrarCodigo(c); $('[data-icone=codigo]').textContent = 'Copiar o código'; $('[data-icone=endereco]').textContent = 'Copiar o endereço';
  // O manifest não tem start_url: o iPhone guarda no ícone o endereço da página. Com o convite nele, o ícone já abre sabendo o código, e falta só o nome.
  // Se algum iPhone não guardar, o ícone pede o código, que está no último passo.
  if (c && noSafari) history.replaceState(history.state, '', `${location.pathname}#entrar=${c}`);
  if (!$('#por-icone').open) $('#por-icone').showModal(); $('#por-icone').scrollTop = 0;
}
$('#por-icone').addEventListener('close', () => { if (location.hash.startsWith('#entrar=')) history.replaceState(history.state, '', location.pathname); });

// O aviso: uma linha no início do modo simples, um cartão em Hoje no app completo. Some quando a pessoa diz que já colocou.
function avisarIcone() {
  const sim = podePorIcone() && !!S.familia && ler(ICONE_POSTO, '') !== 'pronto';
  $('#inicio-icone').hidden = !sim; $('#hoje-icone').hidden = !sim;
}
document.addEventListener('familia-mudou', avisarIcone); avisarIcone();
// Logo depois de entrar na viagem, os passos abrem sozinhos, uma vez só.
const oferecerIcone = () => { if (podePorIcone() && !ler(ICONE_POSTO, '')) abrirPassosIcone(); };

async function copiarDoIcone(botao, texto) {
  try { await navigator.clipboard.writeText(texto); botao.textContent = 'Copiado'; } catch { botao.textContent = 'Não deu para copiar'; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-icone]'), o = b?.dataset.icone, c = S.familia?.codigo; if (!o) return;
  if (o === 'ver') return abrirPassosIcone();
  if (o === 'codigo') return copiarDoIcone(b, mostrarCodigo(c));
  if (o === 'endereco') return copiarDoIcone(b, `${location.origin}${location.pathname}${c ? `#entrar=${c}` : ''}`);
  if (o === 'pronto') { gravar(ICONE_POSTO, 'pronto'); avisarIcone(); }
  if ($('#por-icone').open) $('#por-icone').close();
});
