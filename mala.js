'use strict';
// Checklist da mala. Cada pessoa tem a sua, guardada só neste aparelho ("viagem-mala"); não entra na viagem em família, só em "Cópia dos meus dados".
// Guarda só as mudanças (marcados, tirados, acrescentados), para a lista sugerida poder melhorar sem perder nada.
// Grupo: [id, nome, ícone de 32 x 32 (traço principal e traço de cor), itens]. Item: [id, texto, dica, [nome do link, endereço]].
const MALA = [
  ['documentos', 'Documentos e dinheiro', ['M8 3.500h16a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-21a2 2 0 0 1 2-2z', '@16,13,4.500M11.500 13h9M11 23.500h10'], [
    ['passaporte', 'Passaporte', 'Confira a validade e o chip: a entrada sem visto, por até 90 dias, vale para o passaporte brasileiro com chip.'],
    ['passagens', 'Passagens de ida e volta'],
    ['hoteis', 'Endereço do primeiro hotel', 'Pedem na chegada ao Japão.'],
    ['vjw', 'Formulário de chegada ao Japão', 'Preencher antes, pela internet, é opcional, mas agiliza a imigração e a alfândega.', ['Visit Japan Web', 'https://services.digital.go.jp/en/visit-japan-web/']],
    ['seguro', 'Seguro viagem', 'Apólice e telefone de emergência.'],
    ['cartoes', 'Cartões liberados para uso no exterior'],
    ['ienes', 'Ienes em dinheiro para os primeiros dias'],
    ['copia', 'Cópia do passaporte, separada do original'],
    ['menores', 'Menores de idade: documentos e autorização', 'A autorização é para quem não viaja com os dois responsáveis.'],
  ]],
  ['roupas', 'Roupas de inverno', ['M6 20v-2a10 10 0 0 1 20 0v2M4.500 20h23v6.500h-23z', '@16,5.500,2.500M11 20v6.500M16 20v6.500M21 20v6.500'], [
    ['casaco', 'Casaco quente que corte o vento'],
    ['termicas', 'Blusas e calças térmicas', 'A primeira camada, junto do corpo.'],
    ['malhas', 'Malhas ou moletons', 'Em camadas fica fácil tirar: lojas e trens são aquecidos.'],
    ['camisetas', 'Camisetas e blusas'],
    ['calcas', 'Calças'],
    ['intimas', 'Roupa íntima'],
    ['meias', 'Meias quentes e sem furos', 'Em templos e em alguns restaurantes se tira o sapato.'],
    ['tenis', 'Tênis confortável e já usado', 'Se anda muito. Melhor se for fácil de tirar.'],
    ['sapato', 'Outro par de sapatos'],
    ['frio', 'Gorro, luvas e cachecol'],
    ['pijama', 'Pijama'],
    ['guarda-chuva', 'Guarda-chuva pequeno'],
  ]],
  ['higiene', 'Higiene e saúde', ['M3 18.500h26a2.500 2.500 0 0 1 0 5H3z', 'M5 18.500v-7M9 18.500v-7M13 18.500v-7'], [
    ['remedios', 'Remédios de uso pessoal', 'Na embalagem original, com a receita. Alguns remédios comuns no Brasil são proibidos no Japão ou precisam de autorização antes da viagem: confira cada um.', ['Regras oficiais (em inglês)', 'https://www.ncd.mhlw.go.jp/en/application2.html']],
    ['dentes', 'Escova, pasta e fio dental'],
    ['desodorante', 'Desodorante'],
    ['cabelo', 'Escova ou pente, shampoo e condicionador'],
    ['hidratante', 'Hidratante e protetor labial', 'O ar do inverno é seco.'],
    ['solar', 'Protetor solar'],
    ['oculos', 'Óculos e lentes de contato'],
    ['absorventes', 'Absorventes'],
    ['curativos', 'Curativos para os pés'],
    ['lencos', 'Lenços de papel e álcool em gel'],
    ['toalhinha', 'Toalhinha de mão', 'Muitos banheiros não têm papel para secar as mãos.'],
  ]],
  ['eletronicos', 'Eletrônicos', ['M9.500 12h13v5.500a6.500 6.500 0 0 1-13 0zM16 24v5', 'M13 12V4.500M19 12V4.500'], [
    ['adaptador', 'Adaptador de tomada tipo A', 'Dois pinos chatos. O plugue brasileiro não encaixa.'],
    ['voltagem', 'Aparelhos que funcionem em 100 V', 'Procure "100-240V" no carregador. Secador e chapinha muitas vezes não servem.'],
    ['celular', 'Celular e carregador'],
    ['cabos', 'Cabos extras'],
    ['internet', 'Internet no Japão', 'eSIM, chip ou aparelho de wi-fi.'],
    ['fones', 'Fones de ouvido'],
    ['camera', 'Câmera, bateria e cartão de memória'],
  ]],
  ['mao', 'Bagagem de mão', ['M8 14a8 8 0 0 1 16 0v13a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2zM13 6.500V5a3 3 0 0 1 6 0v1.500', 'M12 13.500h8M12 19h8v5h-8z'], [
    ['mao-documentos', 'Passaporte, dinheiro e reservas'],
    ['bateria', 'Bateria externa', 'Só na mão, até 2 por pessoa, de até 100 Wh cada (uns 27.000 mAh). Não use no voo nem guarde no compartimento de cima. Confira a regra da companhia aérea.'],
    ['mao-remedios', 'Remédios que vai usar no caminho'],
    ['liquidos', 'Líquidos de até 100 ml', 'Todos em um saco transparente.'],
    ['troca', 'Uma troca de roupa', 'Ajuda se a mala atrasar.'],
    ['mao-casaco', 'Casaco à mão para a chegada'],
    ['pescoco', 'Travesseiro de pescoço e máscara de dormir'],
    ['garrafa', 'Garrafa vazia para encher depois do raio X'],
    ['caneta', 'Caneta'],
  ]],
  ['antes', 'Antes de sair de casa', ['@9.500,16,5.500M15 16h14v5', 'M23 16v4M9 16h1'], [
    ['checkin', 'Fazer o check-in do voo'],
    ['peso', 'Pesar a mala', 'O limite está na passagem.'],
    ['espaco', 'Deixar espaço para as compras', 'Ou levar uma mala dobrável.'],
    ['etiqueta', 'Pôr nome e telefone na mala'],
    ['alimentos', 'Tirar carnes, embutidos, frutas e verduras', 'O Japão não deixa entrar sem certificado, nem em lanches.'],
    ['tradutor', 'Baixar o japonês no tradutor', 'Para usar sem internet.'],
  ]],
];

// Lê a mala guardada, ou a de um texto colado, só com o que é conhecido.
function lerMala(m) {
  const ids = o => Object.fromEntries(Object.keys(o && typeof o === 'object' ? o : {}).filter(idValido).map(k => [k, 1]));
  return { ok: ids(m?.ok), fora: ids(m?.fora), meus: listaDe(m?.meus).filter(i => i?.id && idValido(String(i.id)) && texto(i.texto) && MALA.some(([g]) => g === i.grupo)).map(i => ({ id: String(i.id), grupo: i.grupo, texto: texto(i.texto, 120) })) };
}
let mala = lerMala(ler('viagem-mala', {}));
const guardarMala = () => gravar('viagem-mala', mala);
const itensDaMala = g => [...MALA.find(([id]) => id === g)[3].map(([id, texto, dica, link]) => ({ id, texto, dica, link })).filter(i => !mala.fora[i.id]), ...mala.meus.filter(i => i.grupo === g)];
const itemDaMala = i => `<li data-item="${esc(i.id)}"><label class="marca"><input type="checkbox"${mala.ok[i.id] ? ' checked' : ''}><span>${esc(i.texto)}${i.dica ? `<small>${esc(i.dica)}</small>` : ''}</span></label>
  <button type="button" data-tirar-item aria-label="Tirar da lista: ${esc(i.texto)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>${i.link ? `<a href="${esc(i.link[1])}" target="_blank" rel="noopener">${esc(i.link[0])}</a>` : ''}</li>`;

function desenharMala() {
  const abertos = [...document.querySelectorAll('#grupos-mala details[open]')].map(d => d.dataset.grupo);
  $('#grupos-mala').innerHTML = MALA.map(([g, nome, [forma, cor]]) => `<details data-grupo="${g}"${abertos.includes(g) ? ' open' : ''}>
    <summary><svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><path d="${tracar(forma)}"/><path d="${tracar(cor)}"/></svg><span>${nome}</span><b></b></summary>
    <ul>${itensDaMala(g).map(itemDaMala).join('')}</ul>
    <form><input aria-label="Novo item em ${nome}" placeholder="Outro item" maxlength="120" autocomplete="off" required><button type="submit">Adicionar</button></form></details>`).join('');
  marcarFeitos(); contarMala();
}
// Com "Só o que falta" ligado, o item marcado agora continua à vista até a próxima vez, para dar tempo de desfazer um toque errado.
const marcarFeitos = () => document.querySelectorAll('#grupos-mala li').forEach(li => li.classList.toggle('feito', !!mala.ok[li.dataset.item]));
function contarMala() {
  let feitos = 0, total = 0;
  for (const [g] of MALA) {
    const itens = itensDaMala(g), n = itens.filter(i => mala.ok[i.id]).length, d = $(`#grupos-mala [data-grupo=${g}]`); feitos += n; total += itens.length;
    d.querySelector('summary b').textContent = `${n}/${itens.length}`; d.classList.toggle('pronto', n > 0 && n === itens.length);
  }
  const falta = total - feitos;
  $('#mala-conta').textContent = !total ? 'A lista está vazia' : !falta ? 'Tudo pronto. Boa viagem!' : !feitos ? `${total} itens para conferir` : falta === 1 ? 'Falta 1 item' : `Faltam ${falta} de ${total} itens`;
  $('#mala-barra').max = total || 1; $('#mala-barra').value = feitos;
  $('#btn-repor').hidden = !Object.keys(mala.fora).length; $('#btn-desmarcar').hidden = !feitos; $('#btn-desmarcar').textContent = 'Desmarcar tudo';
}

$('#grupos-mala').onchange = e => {
  const li = e.target.closest('[data-item]'); if (!li) return;
  if (e.target.checked) mala.ok[li.dataset.item] = 1; else { delete mala.ok[li.dataset.item]; li.classList.remove('feito'); }
  guardarMala(); contarMala();
};
let tirado = null;   // o último item tirado, para "Desfazer"
$('#grupos-mala').onclick = e => {
  const li = e.target.closest('[data-item]'); if (!li) return; const id = li.dataset.item;
  if (e.target.closest('[data-tirar-item]')) {
    $('#grupos-mala .tirado')?.remove();
    const i = itensDaMala(li.closest('details').dataset.grupo).find(x => x.id === id), onde = mala.meus.indexOf(i); tirado = { i, onde, ok: mala.ok[id] };
    if (onde < 0) mala.fora[id] = 1; else mala.meus.splice(onde, 1);
    delete mala.ok[id]; guardarMala(); contarMala();
    li.className = 'tirado'; li.innerHTML = `<span role="status">Tirado: ${esc(i.texto)}</span><button type="button" data-desfazer>Desfazer</button>`; li.querySelector('button').focus();
  } else if (e.target.closest('[data-desfazer]')) {
    const { i, onde, ok } = tirado;
    if (onde < 0) delete mala.fora[id]; else mala.meus.splice(onde, 0, i);
    if (ok) mala.ok[id] = 1;
    guardarMala(); li.outerHTML = itemDaMala(i); contarMala(); $(`#grupos-mala [data-item="${id}"] input`).focus();
  }
};
$('#grupos-mala').onsubmit = e => {
  e.preventDefault(); const campo = e.target.querySelector('input'), nome = texto(campo.value, 120); if (!nome) return;
  const d = e.target.closest('details'), i = { id: novoId(), grupo: d.dataset.grupo, texto: nome };
  mala.meus.push(i); guardarMala(); d.querySelector('ul').insertAdjacentHTML('beforeend', itemDaMala(i)); campo.value = ''; contarMala();
};
$('#btn-falta').onclick = e => {
  const liga = $('#mala').classList.toggle('so-falta'); e.currentTarget.setAttribute('aria-pressed', liga); marcarFeitos();
  if (liga) document.querySelectorAll('#grupos-mala details').forEach(d => { d.open = !!d.querySelector('li:not(.feito,.tirado)'); });
};
$('#btn-desmarcar').onclick = e => {
  if (e.currentTarget.textContent === 'Desmarcar tudo') { e.currentTarget.textContent = 'Desmarcar mesmo? Toque de novo'; return; }
  mala.ok = {}; guardarMala(); desenharMala(); $('#mala-conta').focus();
};
$('#btn-repor').onclick = () => { mala.fora = {}; guardarMala(); desenharMala(); $('#mala-conta').focus(); };
// "Cópia dos meus dados" (app.js): a mala do texto substitui a deste celular ou, na viagem em família, é somada a ela.
function receberMala(m, somar) {
  const nova = lerMala(m);
  mala = somar ? { ok: { ...mala.ok, ...nova.ok }, fora: mala.fora, meus: [...mala.meus, ...nova.meus.filter(i => !mala.meus.some(x => x.id === i.id))] } : nova;
  guardarMala(); desenharMala();
}
desenharMala();
