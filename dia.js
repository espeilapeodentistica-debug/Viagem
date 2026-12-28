'use strict';
// Janela para anotar ou mudar um dia do roteiro. Abre pela tela do dia (hoje.js) e pela lista em Viagem, Roteiro.
// Mudar mantém o mesmo id: na viagem em família, o dia muda no celular de todos e entra no aviso do roteiro.
let diaAberto = null;   // { id, base }. base: o dia como estava na tela, para não passar por cima do que outra pessoa mudou nesse meio tempo
const diaDoId = id => S.dias.find(x => x.id === id);
const retratoDoDia = d => d ? JSON.stringify(limparDia(d)) : '';

// Para um dia novo: a cidade do dia anotado antes dele. Antes do primeiro, é dia de viagem. Sem roteiro, a cidade aberta.
function cidadeProvavel(data) {
  const ds = diasEmOrdem(), antes = ds.filter(d => d.data <= data).at(-1);
  return antes?.cidade || (ds.length ? SEM_CIDADE : atual.id);
}
function editarDia(d, data = hoje()) {
  const cid = d?.cidade || cidadeProvavel(data), cs = cidadesNaEscolha(), c = cidade(cid);
  diaAberto = { id: d?.id, base: retratoDoDia(d) };
  $('#form-editar-dia').reset(); avisar('#msg-editar-dia', '');
  $('#editar-dia-titulo').textContent = d ? 'Mudar este dia' : 'Anotar este dia';
  $('#ed-data').value = d?.data || data;
  $('#ed-cidade').innerHTML = opcoesDeCidade(c && !cs.includes(c) ? [c, ...cs] : cs); $('#ed-cidade').value = cid;   // a cidade do dia aparece mesmo se foi excluída
  $('#ed-outra-caixa').hidden = true; $('#ed-nota').value = d?.nota || '';
  $('#btn-apagar-dia').hidden = !d; $('#btn-apagar-dia').textContent = 'Apagar este dia';
  $('#editar-dia').showModal(); $('#editar-dia').scrollTop = 0;
}
// Devolve true quando outra pessoa mudou ou apagou o dia com a janela aberta: explica, e o próximo toque vale.
function mudouPorFora() {
  const agora = diaDoId(diaAberto.id), novo = retratoDoDia(agora); if (novo === diaAberto.base) return false;
  diaAberto.base = novo;
  avisar('#msg-editar-dia', agora ? `Outra pessoa mudou este dia agora há pouco. Ficou assim: ${dataBonita(agora.data)}, ${nomeDoDia(agora)}${agora.nota ? `, “${agora.nota}”` : ''}. Para trocar pelo que está nesta tela, toque em Guardar de novo.` : 'Outra pessoa apagou este dia. Para anotar outra vez, toque em Guardar de novo.');
  $('#btn-apagar-dia').hidden = !agora; $('#msg-editar-dia').scrollIntoView({ block: 'center' }); return true;
}
$('#ed-cidade').onchange = () => { $('#ed-outra-caixa').hidden = $('#ed-cidade').value !== 'outra'; };
$('#form-editar-dia').onsubmit = async e => {
  e.preventDefault(); const meu = diaAberto, b = $('#form-editar-dia [type=submit]'); if (!meu || b.disabled) return;
  avisar('#msg-editar-dia', ''); b.disabled = true;
  const cid = await cidadeDoFormulario('#ed-cidade', '#ed-outra', '#msg-editar-dia').finally(() => { b.disabled = false; });
  if (!cid || diaAberto !== meu || mudouPorFora()) return;   // muda se ela fechou a janela durante a busca
  const novo = { data: $('#ed-data').value, cidade: cid, nota: $('#ed-nota').value.trim() }, d = diaDoId(meu.id), trocou = d?.cidade !== cid;
  if (d) Object.assign(d, novo); else S.dias.push({ id: novoId(), ...novo });
  if (d && dia === d && trocou) dia = undefined;
  salvar(); $('#editar-dia').close(); desenhar();
  if (mapaDeFundo()) depoisDeEditar(novo.data, trocou);
};
$('#btn-apagar-dia').onclick = e => {
  const b = e.currentTarget; if (mudouPorFora()) return;
  if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = 'Apagar mesmo? Toque de novo'; return; }
  const d = diaDoId(diaAberto.id); S.dias = S.dias.filter(x => x !== d); if (dia === d) dia = undefined;
  salvar(); $('#editar-dia').close(); desenhar();
};
$('#editar-dia').onclose = () => { diaAberto = null; delete $('#btn-apagar-dia').dataset.certeza; };
$('#btn-editar-dia-fechar').onclick = () => $('#editar-dia').close();
