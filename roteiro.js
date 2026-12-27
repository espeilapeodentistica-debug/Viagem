'use strict';
// Carrega de um arquivo o roteiro inteiro, dias e reservas, para não digitar um por um. Só acrescenta: nunca apaga nem troca o que já está no app.
// O arquivo é de quem viaja e nunca fica no código. Formato: { "tipo": "roteiro", "dias": [{ id, data, cidade, nota }], "reservas": [{ id, que, titulo, data, hora, ate, local, codigo, nota }] }.
// Com ids fixos, carregar de novo (ou em outro celular da família) não repete nada.
let roteiroLido = null;   // { dias, reservas }, à espera da escolha
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const contaRoteiro = (d, r) => [d && quantos(d, 'dia', 'dias'), r && quantos(r, 'reserva', 'reservas')].filter(Boolean).join(' e ');

// Devolve null quando o texto não é um roteiro.
function lerRoteiro(n) {
  if (n?.tipo !== 'roteiro') return null;
  const comId = x => idValido(String(x?.id ?? ''));
  const dias = listaDe(n.dias).filter(d => comId(d) && limparDia(d) && cidade(d.cidade)).map(d => ({ id: String(d.id), ...limparDia(d) }));
  const rs = listaDe(n.reservas).filter(r => comId(r) && r.titulo).map(lerReserva), fora = listaDe(n.dias).length + listaDe(n.reservas).length - dias.length - rs.length;
  return dias.length || rs.length ? { dias, reservas: rs, fora } : null;
}
// Mostra o que há no arquivo e as escolhas. Nada muda no app antes do toque.
function oferecerRoteiro(n) {
  const r = lerRoteiro(n); if (!r) return false;
  roteiroLido = r; $('#carregar').open = true; avisar('#msg-carregar', '');
  const fam = temFamilia(), temR = r.reservas.length > 0;
  $('#carregar-escolha').innerHTML = `<p>O arquivo tem ${contaRoteiro(r.dias.length, r.reservas.length)}.${r.fora ? ` ${quantos(r.fora, 'item ficou de fora, porque não deu', 'itens ficaram de fora, porque não deu')} para ler.` : ''}</p>`
    + (fam ? `<p>Os dias aparecem no celular de todos.${temR ? ' Os códigos das reservas ficam só no seu.' : ''}</p>` : '<p>Para a família também ver, crie ou entre na viagem em família e carregue o arquivo depois.</p>')
    + `<div class="acoes">${!fam ? '<button type="button" data-carregar="so">Adicionar ao app</button>' : temR ? '<button type="button" data-carregar="familia">Adicionar e mostrar as reservas à família</button><button type="button" data-carregar="so">Adicionar e deixar as reservas só comigo</button>' : '<button type="button" data-carregar="familia">Adicionar</button>'}</div>`;
  $('#carregar-escolha').scrollIntoView({ block: 'center' }); $('#carregar-escolha button').focus({ preventScroll: true });
  return true;
}
function somarDias(dias) {
  let novos = 0;
  for (const d of dias) {
    if (S.dias.some(x => x.id === d.id)) continue;   // já carregado: vale o que está no app
    const igual = S.dias.find(x => x.data === d.data && x.cidade === d.cidade && (!x.nota || x.nota === d.nota));
    if (igual && (igual.nota || '') === d.nota) continue;
    if (igual) igual.nota = d.nota; else S.dias.push(d);
    delete S.fora[chaveDaCidade(cidade(d.cidade))]; novos++;   // cidade excluída volta para a escolha
  }
  return novos;
}
async function somarReservas(rs, mostrar) {
  let novas = 0, mostradas = 0;
  for (const r of rs) {
    const tem = Cofre.item(r.id); if (tem && (!mostrar || tem.familia)) continue;
    const item = tem ? { ...tem, familia: true } : { ...r, anexos: [], docs: [], familia: mostrar, comCodigo: false };
    await Cofre.gravar(item); if (mostrar) publicarReserva(item);
    if (tem) mostradas++; else novas++;
  }
  return [novas, mostradas];
}
$('#carregar-escolha').onclick = async e => {
  const b = e.target.closest('[data-carregar]'), r = roteiroLido; if (!b || !r) return;
  const mostrar = b.dataset.carregar === 'familia' && temFamilia(); roteiroLido = null; $('#carregar-escolha').innerHTML = '';
  const dias = somarDias(r.dias); if (dias) salvar();
  let novas = 0, mostradas = 0, erro = '';
  try { await Cofre.pronto; [novas, mostradas] = await somarReservas(r.reservas, mostrar); } catch (x) { erro = ` Não consegui guardar todas as reservas. ${semEspaco(x)}`; }
  desenhar(); desenharReservas(); globalThis.desenharHoje?.();
  const partes = [dias + novas && `Pronto: ${contaRoteiro(dias, novas)} no app.`, mostradas && `${quantos(mostradas, 'reserva agora aparece', 'reservas agora aparecem')} para a família.`].filter(Boolean).join(' ');
  avisar('#msg-carregar', (partes || (erro ? '' : 'Tudo isso já estava no app. Nada mudou.')) + erro);
  $('#msg-carregar').scrollIntoView({ block: 'center' });
};
$('#carregar-arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  roteiroLido = null; $('#carregar-escolha').innerHTML = ''; avisar('#msg-carregar', '');
  let ok = false; try { ok = oferecerRoteiro(JSON.parse(await f.text())); } catch { /* não é um arquivo do app */ }
  if (!ok) avisar('#msg-carregar', 'Este arquivo não parece ser um roteiro do app. Nada foi alterado.');
};
