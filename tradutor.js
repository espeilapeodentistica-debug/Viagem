'use strict';
// Traduzir com a câmera: cardápio, placa e etiqueta. Quem lê e traduz é o Google Tradutor, que ela instala no celular:
// funciona ao vivo e, com os idiomas baixados, sem internet. O app só abre a porta: não vê, não guarda e não envia imagem.
const APARELHO = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(navigator.userAgent) ? 'android' : 'computador';
const LOJA_ANDROID = 'https://play.google.com/store/apps/details?id=com.google.android.apps.translate';
const TRADUTOR = {
  iphone: {
    abrir: 'googletranslate://?sl=ja&tl=pt', loja: 'https://apps.apple.com/app/id414706506',
    passos: ['Toque no botão acima. O Google Tradutor abre de japonês para português.', 'Nele, toque em <b>Câmera</b>.', 'Aponte para o texto. A tradução aparece por cima.'],
    reserva: 'Tire uma foto do texto e abra em Fotos. Toque no botão de texto, no canto da imagem, e depois em <b>Traduzir</b>. Funciona do iPhone XS em diante.',
  },
  // O endereço da câmera não é documentado pelo Google: se o Tradutor não o aceitar, abre a página dele na loja, que tem o botão Abrir.
  android: {
    abrir: `intent:///open/camera?sl=ja&tl=pt#Intent;scheme=googletranslate;package=com.google.android.apps.translate;S.browser_fallback_url=${encodeURIComponent(LOJA_ANDROID)};end`, loja: LOJA_ANDROID,
    passos: ['Toque no botão acima. O Google Tradutor abre na câmera.', 'Se ele abrir na tela inicial, toque em <b>Câmera</b>.', 'Aponte para o texto. A tradução aparece por cima.'],
  },
  computador: { abrir: 'https://translate.google.com/?sl=ja&tl=pt&op=images', passos: ['No computador, o site do Google Tradutor traduz uma foto que você escolher.', 'No celular, este botão abre a câmera do Google Tradutor.'] },
}[APARELHO];

function desenharTradutor() {
  const t = TRADUTOR, itens = ls => `<ol>${ls.map(x => `<li>${x}</li>`).join('')}</ol>`;
  $('#tradutor-corpo').innerHTML = `<p>Para ler em português um cardápio, uma placa ou uma etiqueta.</p>
    <a id="tradutor-abrir" href="${esc(t.abrir)}"${APARELHO === 'computador' ? ' target="_blank" rel="noopener"' : ''}>${icone('traduzir')}Abrir o Google Tradutor</a>
    ${itens(t.passos)}
    ${t.loja ? `<p>Não abriu? <a href="${esc(t.loja)}" target="_blank" rel="noopener">Instalar o Google Tradutor</a></p>
    <label id="tradutor-direto"><input type="checkbox"${ler('viagem-tradutor', 0) ? ' checked' : ''}><span>Na próxima vez, abrir o Google Tradutor assim que eu tocar em Traduzir</span></label>
    <section><h3>Antes de viajar, no Wi-Fi</h3>${itens([`<a href="${esc(t.loja)}" target="_blank" rel="noopener">Instale o Google Tradutor</a>. É grátis.`, 'Nele, baixe <b>Japonês</b> e <b>Português</b> para traduzir sem internet.', 'Ligue o modo avião e teste a câmera em um texto japonês.'])}</section>` : ''}
    ${t.reserva ? `<section><h3>Sem o Google Tradutor</h3><p>${t.reserva}</p></section>` : ''}
    <section><h3>Para onde vai a imagem</h3><p>Este app não vê nem guarda a imagem. Quem recebe é o Google Tradutor. Com internet, a imagem pode ser enviada ao Google para traduzir. Com os dois idiomas baixados e sem internet, a tradução é feita no próprio celular.</p></section>`;
}
$('#btn-traduzir').onclick = () => {
  desenharTradutor(); $('#tradutor').showModal(); $('#tradutor').scrollTop = 0;
  if (ler('viagem-tradutor', 0) && TRADUTOR.loja) $('#tradutor-abrir').click();   // no mesmo toque, senão o celular bloqueia
};
$('#tradutor').onclick = e => { if (e.target.closest('[data-fechar]')) $('#tradutor').close(); };
$('#tradutor').onchange = e => { if (e.target.closest('#tradutor-direto')) gravar('viagem-tradutor', e.target.checked ? 1 : 0); };
