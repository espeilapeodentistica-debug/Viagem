'use strict';
// Reservas e ingressos: horários, códigos, prints e PDF. Tudo fica no Cofre deste aparelho; para a família só vai o que a pessoa marcar.
// Ícones em área de 32 x 32, no mesmo formato de icones.js: traço principal e traço de cor. "@x,y,r" é um círculo.
const TIPOS_RESERVA = {
  hotel: ['Hotel', ['M4 7v20M4 22h24v5M28 22v-4a4 4 0 0 0-4-4H14v8', '@9,16.5,2.5'], 'lavanda'],
  voo: ['Voo', ['M16 3c1.500 0 2.500 2 2.500 4v5l10 6v3l-10-3v6l3 2.500V29L16 27.500 10.500 29v-2.500l3-2.500v-6l-10 3v-3l10-6V7c0-2 1-4 2.500-4z', 'M16 8v3M16 15v7'], 'azul'],
  trem: ['Trem ou ônibus', ['M3 9h12c7 0 12.500 6 13.500 11 .4 2-1 3-3 3H3', 'M3 17.500h15M7 13h3M13.500 13h3M3 27.500h26'], 'moca'],
  ingresso: ['Ingresso', ['M4 9h24v4.500a2.500 2.500 0 0 0 0 5V23H4v-4.500a2.500 2.500 0 0 0 0-5z', 'M20.500 9v2.500M20.500 14.700v2.600M20.500 20.500V23M8.500 14h7M8.500 18h5'], 'destaque'],
  restaurante: ['Restaurante', ['M5 22a11 11 0 0 1 22 0zM3 26.500h26', '@16,8.5,2M10 18.500c.5-2.500 2-4 4.500-4.500'], 'cinza'],
  outro: ['Outro', ['M4 7h8l3 3.500h13V26H4z', 'M10 16.500h12M10 21h7'], 'amarelo'],
};
const ATE = { hotel: 'Saída (dia)', trem: 'Vale até o dia (passe)', outro: 'Até o dia' };
const tracar = d => d.replace(/@([\d.]+),([\d.]+),([\d.]+)/g, (_, x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
const iconeReserva = t => `<svg class="ic" viewBox="0 0 32 32" aria-hidden="true">${TIPOS_RESERVA[t][1].map(d => `<path d="${tracar(d)}"/>`).join('')}</svg>`;
const temFamilia = () => typeof familia !== 'undefined' && familia.ativa();

// ---------- partes da aba Roteiro ----------
const PARTES_ROTEIRO = [['dias', 'Dias'], ['reservas', 'Reservas'], ['mala', 'Mala']];
function abrirParte(id) {
  $('#aba-roteiro').dataset.parte = id; gravar('viagem-parte', id);
  $('#partes-roteiro').innerHTML = PARTES_ROTEIRO.map(([k, n]) => `<button type="button" data-parte="${k}" aria-pressed="${k === id}">${n}</button>`).join('');
  document.querySelectorAll('#aba-roteiro>.parte').forEach(p => { p.hidden = p.id !== id; });
}
$('#partes-roteiro').onclick = e => { const b = e.target.closest('[data-parte]'); if (b) { abrirParte(b.dataset.parte); $('#aba-roteiro').scrollTop = 0; $(`#partes-roteiro [data-parte=${b.dataset.parte}]`).focus(); } };

// ---------- lista ----------
const DATA = /^\d{4}-\d\d-\d\d$/, HORA = /^\d\d:\d\d$/;
const texto = (v, max = 500) => String(v ?? '').trim().slice(0, max);
// Lê uma reserva vinda de fora (outro celular ou uma cópia) só com os campos conhecidos.
const lerReserva = r => ({
  id: texto(r.id, 60), tipo: 'reserva', que: TIPOS_RESERVA[r.que] ? r.que : 'outro', titulo: texto(r.titulo, 200) || 'Reserva', data: DATA.test(r.data) ? r.data : '',
  hora: HORA.test(r.hora) ? r.hora : '', ate: DATA.test(r.ate) ? r.ate : '', local: texto(r.local), codigo: texto(r.codigo, 120), nota: texto(r.nota, 1000),
});
const daFamilia = () => temFamilia() ? familia.lista('reserva').filter(r => !Cofre.item(r.id)).map(r => ({ ...lerReserva(r), por: texto(r.por, 60) || 'família', anexos: [] })) : [];
const reservas = () => [...Cofre.lista('reserva'), ...daFamilia()].sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || (a.hora || '99').localeCompare(b.hora || '99') || a.titulo.localeCompare(b.titulo));
const reserva = id => reservas().find(r => r.id === id);
const dataCurta = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }); };
const quandoReserva = r => [r.data && dataBonita(r.data), r.hora].filter(Boolean).join(', ') + (r.ate && r.ate !== r.data ? `${r.data ? ' até' : 'Até'} ${dataBonita(r.ate)}` : '');
function cartaoReserva(r) {
  const [nome, , cor] = TIPOS_RESERVA[r.que], n = r.anexos.length;
  return `<li data-reserva="${esc(r.id)}"><button class="bilhete" type="button" data-abrir-reserva><span class="canhoto ${cor}">${iconeReserva(r.que)}${r.hora ? `<b>${esc(r.hora)}</b>` : ''}</span>
    <span class="corpo"><span class="subtitulo">${esc([nome, r.por && `de ${r.por}`].filter(Boolean).join(', '))}</span><strong>${esc(r.titulo)}</strong>${r.data || r.ate ? `<span class="dist">${esc([r.data && dataCurta(r.data), r.ate && r.ate !== r.data && `até ${dataCurta(r.ate)}`].filter(Boolean).join(' '))}</span>` : ''}${r.codigo ? `<span class="cod"><span class="so-voz">Código </span>${esc(r.codigo)}</span>` : ''}${n ? `<span class="minis">${r.anexos.slice(0, 4).map(a => `<img src="${esc(a.mini)}" alt="">`).join('')}${n > 4 ? `<i>+${n - 4}</i>` : ''}</span>` : ''}</span></button>
    <div class="acoes">${r.local ? `<a href="${esc(rotaAte(r.local))}" target="_blank" rel="noopener">Como chegar</a>` : ''}<button type="button" data-enviar>Enviar</button>${r.por ? '' : '<button type="button" data-editar>Editar</button>'}</div></li>`;
}
const rotaAte = local => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: 1, destination: local })}`;
let semCofre = false;
function desenharReservas() {
  const h = hoje(), rs = reservas(), fim = r => r.ate || r.data, grupo = (t, ls) => ls.length ? `<h3 class="subtitulo">${t}</h3><ul>${ls.map(cartaoReserva).join('')}</ul>` : '';
  const passou = rs.filter(r => fim(r) && fim(r) < h), agora = rs.filter(r => r.data && r.data <= h && fim(r) >= h), depois = rs.filter(r => (r.data || r.ate) && fim(r) >= h && !agora.includes(r)), sem = rs.filter(r => !fim(r));
  const aberto = $('#passadas')?.open;
  $('#lista-reservas').innerHTML = grupo('Hoje', agora) + grupo('Próximas', depois) + grupo('Sem data', sem)
    + (passou.length ? `<details id="passadas"${aberto ? ' open' : ''}><summary>Já passaram (${passou.length})</summary><ul>${passou.reverse().map(cartaoReserva).join('')}</ul></details>` : '')
    || (semCofre ? `<p class="aviso">${semEspaco()}</p>` : '<p class="vazio">Guarde aqui hotéis, passagens e ingressos, com o código e o print. Abre mesmo sem internet.</p>');
}
$('#lista-reservas').onclick = e => {
  const li = e.target.closest('[data-reserva]'); if (!li) return; const r = reserva(li.dataset.reserva); if (!r) return desenharReservas();
  if (e.target.closest('[data-abrir-reserva]')) mostrarReserva(r);
  if (e.target.closest('[data-enviar]')) prepararEnvio(r);
  if (e.target.closest('[data-editar]')) editarReserva(r);
};

// ---------- tela cheia, para mostrar na entrada ----------
let urls = [], tela = null, mostrada = null;
const soltar = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
async function manterAcesa() { try { tela = await navigator.wakeLock?.request('screen'); if (!$('#ingresso').open) tela?.release(); } catch { /* sem suporte: a tela apaga no tempo normal */ } }
async function mostrarReserva(r) {
  mostrada = r; soltar();
  $('#i-titulo').textContent = r.titulo; $('#i-quando').textContent = quandoReserva(r);
  $('#i-codigo').textContent = r.codigo; $('#i-caixa').hidden = !r.codigo; $('#btn-copiar-codigo').textContent = 'Copiar código';
  $('#i-local').textContent = r.local; $('#i-nota').textContent = r.nota; $('#i-prints').innerHTML = '';
  $('#ingresso').showModal(); $('#ingresso').scrollTop = 0; manterAcesa();
  for (const [i, a] of r.anexos.entries()) {
    const arq = await Cofre.arquivo(a.id).catch(() => null); if (mostrada !== r || !$('#ingresso').open) return;
    if (!arq) { $('#i-prints').insertAdjacentHTML('beforeend', '<p class="aviso">Não consegui abrir este print.</p>'); continue; }
    const u = URL.createObjectURL(comoArquivo(arq)); urls.push(u);
    $('#i-prints').insertAdjacentHTML('beforeend', `<div class="print"><button type="button" aria-label="Ampliar print ${i + 1}"><img src="${u}" alt=""></button></div>`);
  }
}
$('#i-prints').onclick = e => {   // um toque amplia no ponto tocado; outro volta
  const p = e.target.closest('.print'); if (!p) return; const c = p.getBoundingClientRect(), parte = (v, t) => Math.min(1, Math.max(0, v / t)), x = parte(e.clientX - c.left, c.width), y = parte(e.clientY - c.top, c.height);
  const grande = p.classList.toggle('grande'); p.scrollLeft = grande ? x * p.scrollWidth - p.clientWidth / 2 : 0; $('#ingresso').scrollTop += y * (p.offsetHeight - c.height);
};
$('#ingresso').onclose = () => { mostrada = null; soltar(); $('#i-prints').innerHTML = ''; tela?.release().catch(() => {}); tela = null; };
$('#btn-ingresso-fechar').onclick = () => $('#ingresso').close();
$('#btn-copiar-codigo').onclick = async () => { try { await navigator.clipboard.writeText(mostrada.codigo); $('#btn-copiar-codigo').textContent = 'Copiado'; } catch { getSelection().selectAllChildren($('#i-codigo')); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) return; desenharReservas(); if ($('#ingresso').open) manterAcesa(); });

// ---------- criar e editar ----------
let rascunho = null;   // { base, anexos, docs, novos: arquivos ainda não gravados }
let lendo = 0;         // prints e PDFs ainda sendo preparados
const mostrarAte = () => { const t = ATE[$('#r-que').value]; $('#r-data-nome').textContent = $('#r-que').value === 'hotel' ? 'Entrada (dia)' : 'Dia'; $('#r-ate-caixa').hidden = !t; $('#r-ate-caixa label').textContent = t || ''; };
function mostrarFamilia() { $('#r-familia-caixa').hidden = !temFamilia(); $('#r-com-codigo-caixa').hidden = !$('#r-familia').checked; }
function editarReserva(r) {
  rascunho = { base: r, anexos: [...r?.anexos || []], docs: [...r?.docs || []], novos: [] };
  $('#form-reserva').reset(); avisar('#msg-reserva', '');
  $('#reserva-titulo').textContent = r ? 'Editar reserva' : 'Nova reserva';
  $('#r-que').value = r?.que || 'ingresso';
  for (const c of ['titulo', 'data', 'hora', 'ate', 'codigo', 'local', 'nota']) $(`#r-${c}`).value = r?.[c] || '';
  $('#r-familia').checked = !!r?.familia; $('#r-com-codigo').checked = !!r?.comCodigo;
  $('#btn-apagar-reserva').hidden = !r; $('#btn-apagar-reserva').textContent = 'Apagar reserva';
  mostrarAte(); mostrarFamilia(); desenharAnexos(); $('#reserva').showModal(); $('#reserva').scrollTop = 0;
}
function desenharAnexos() {
  $('#r-anexos').innerHTML = rascunho.anexos.map((a, i) => `<li><img src="${esc(a.mini)}" alt="${esc(a.nome)}"><button type="button" data-tirar-anexo="${i}" aria-label="Tirar ${esc(a.nome)}">Tirar</button></li>`).join('');
}
const PAGINAS = 12;
async function anexarPdf(f, d) {
  let pdf;
  try { pdf = await import('./vendor/pdf/pdf.min.mjs'); } catch { throw new Error('Para ler o primeiro PDF é preciso internet. Sem ela, use um print.'); }
  const base = new URL('vendor/pdf/', document.baseURI).href; pdf.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
  const bytes = await f.arrayBuffer(), tarefa = pdf.getDocument({ data: bytes.slice(0), cMapUrl: `${base}cmaps/`, cMapPacked: true, wasmUrl: base });
  try {
    const doc = await tarefa.promise, original = { id: novoId(), nome: f.name || 'documento.pdf', mime: 'application/pdf', bytes }, total = Math.min(doc.numPages, PAGINAS), paginas = [];
    for (let n = 1; n <= total; n++) {
      const pg = await doc.getPage(n), v1 = pg.getViewport({ scale: 1 }), viewport = pg.getViewport({ scale: 1500 / Math.max(v1.width, v1.height * .6) }), canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      await pg.render({ canvas, viewport }).promise;
      const a = { id: novoId(), nome: `${original.nome}, página ${n}`, mini: miniatura(canvas), doc: original.id };
      paginas.push([a, { id: a.id, nome: `${original.nome.replace(/\.pdf$/i, '')}-${n}.jpg`, mime: 'image/jpeg', bytes: await emJpeg(canvas) }]); canvas.width = canvas.height = 0;
    }
    d.docs.push({ id: original.id, nome: original.nome }); d.novos.push(original); for (const [a, arq] of paginas) { d.anexos.push(a); d.novos.push(arq); }
    return doc.numPages > PAGINAS ? `O PDF tem ${doc.numPages} páginas. Mostro as ${PAGINAS} primeiras; o arquivo inteiro vai junto quando você enviar.` : '';
  } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'Este PDF tem senha. Abra e tire um print.' : 'Não consegui abrir este PDF. Tire um print e anexe a imagem.'); }
  finally { tarefa.destroy(); }
}
async function anexarImagem(f, d) {
  let img; try { img = await abrirImagem(f); } catch { throw new Error('Não consegui abrir esta imagem. Tire um print dela e tente de novo.'); }
  const leve = f.size < 3e6 && /^image\/(png|jpeg|webp)$/.test(f.type), id = novoId(), nome = f.name || 'print';
  const arq = { id, nome: leve ? nome : `${nome.replace(/\.\w+$/, '')}.jpg`, mime: leve ? f.type : 'image/jpeg', bytes: leve ? await f.arrayBuffer() : await emJpeg(reduzir(img, 3000)) };
  d.anexos.push({ id, nome, mini: miniatura(img) }); d.novos.push(arq);
}
$('#r-arquivos').onchange = async e => {
  const fs = [...e.target.files], d = rascunho, avisos = []; e.target.value = ''; if (!fs.length) return;
  lendo++; avisar('#msg-reserva', 'Preparando…');
  for (const f of fs) {
    try { const a = f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? await anexarPdf(f, d) : await anexarImagem(f, d); if (a) avisos.push(a); }
    catch (x) { avisos.push(x.message); }
    if (rascunho === d) desenharAnexos();
  }
  lendo--; if (rascunho === d) avisar('#msg-reserva', [...new Set(avisos)].join(' '));
};
$('#r-anexos').onclick = e => {
  const b = e.target.closest('[data-tirar-anexo]'); if (!b) return;
  rascunho.anexos.splice(+b.dataset.tirarAnexo, 1); rascunho.docs = rascunho.docs.filter(d => rascunho.anexos.some(a => a.doc === d.id)); desenharAnexos();
};
const arquivosDe = r => [...r?.anexos || [], ...r?.docs || []].map(a => a.id);
// Para a família vão só os dados marcados: nunca os prints, e o código só se a pessoa marcar.
function publicarReserva(r) {
  if (!temFamilia()) return;
  const { que, titulo, data, hora, ate, local, nota } = r;
  familia.guardar('reserva', r.id, r.familia ? { que, titulo, data, hora, ate, local, nota, ...(r.comCodigo ? { codigo: r.codigo } : {}) } : null);
}
const semEspaco = e => e?.name === 'QuotaExceededError' ? 'O celular está sem espaço. Apague algo e tente de novo.' : 'Este navegador não deixou guardar. Abra o app pelo ícone da tela de início, fora do modo privado.';
$('#form-reserva').onsubmit = async e => {
  e.preventDefault(); if (lendo) return avisar('#msg-reserva', 'Ainda estou preparando o arquivo. Toque em Guardar daqui a pouco.');
  const d = rascunho, v = c => $(`#r-${c}`).value, que = v('que');
  const r = { ...d.base, ...lerReserva({ id: d.base?.id || novoId(), que, titulo: v('titulo'), data: v('data'), hora: v('hora'), ate: ATE[que] ? v('ate') : '', local: v('local'), codigo: v('codigo'), nota: v('nota') }), anexos: d.anexos, docs: d.docs, familia: $('#r-familia').checked, comCodigo: $('#r-com-codigo').checked };
  if (r.data && r.ate && r.ate < r.data) return avisar('#msg-reserva', 'O último dia está antes do primeiro. Confira as datas.');
  const usados = new Set(arquivosDe(r));
  try { await Cofre.gravar(r, d.novos.filter(a => usados.has(a.id)), arquivosDe(d.base).filter(id => !usados.has(id))); }
  catch (x) { return avisar('#msg-reserva', semEspaco(x)); }
  if (r.familia || d.base?.familia) publicarReserva(r);
  $('#reserva').close(); desenharReservas();
};
$('#btn-apagar-reserva').onclick = async e => {
  const b = e.currentTarget, r = rascunho.base; if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = 'Apagar mesmo? Toque de novo'; return; }
  try { await Cofre.apagar(r.id, arquivosDe(r)); } catch (x) { return avisar('#msg-reserva', semEspaco(x)); }
  if (r.familia) publicarReserva({ ...r, familia: false });
  $('#reserva').close(); desenharReservas();
};
$('#reserva').onclose = () => { rascunho = null; delete $('#btn-apagar-reserva').dataset.certeza; };
$('#btn-reserva-fechar').onclick = () => $('#reserva').close();
$('#btn-nova-reserva').onclick = () => editarReserva(null);
$('#r-que').innerHTML = Object.entries(TIPOS_RESERVA).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('');
$('#r-que').onchange = mostrarAte; $('#r-familia').onchange = mostrarFamilia;

// ---------- enviar pelo WhatsApp ou outro app ----------
let envio = null;   // { r, arquivos }: os arquivos são lidos antes, porque o iPhone só abre a folha de compartilhar logo após o toque
async function prepararEnvio(r) {
  envio = { r, arquivos: [] }; const meu = envio, docs = r.docs || [], ids = [...docs, ...r.anexos.filter(a => !docs.some(d => d.id === a.doc))].map(a => a.id);
  $('#e-titulo').textContent = r.titulo; $('#e-codigo').checked = $('#e-prints').checked = true; $('#e-codigo-caixa').hidden = !r.codigo; $('#e-prints-caixa').hidden = !ids.length; avisar('#msg-enviar', '');
  $('#enviar').showModal(); $('#btn-enviar').disabled = !!ids.length;
  const as = await Promise.all(ids.map(id => Cofre.arquivo(id).catch(() => null))); if (envio !== meu) return;
  meu.arquivos = as.filter(Boolean).map(comoArquivo); $('#btn-enviar').disabled = false;
  if (ids.length && !navigator.canShare?.({ files: meu.arquivos })) { $('#e-prints-caixa').hidden = true; avisar('#msg-enviar', 'Este navegador não envia prints. O texto vai sem eles.'); }
}
$('#btn-enviar').onclick = async () => {
  const { r, arquivos } = envio, comPrints = !$('#e-prints-caixa').hidden && $('#e-prints').checked;
  const t = [r.titulo, quandoReserva(r), r.local, r.codigo && $('#e-codigo').checked ? `Código: ${r.codigo}` : '', r.nota].filter(Boolean).join('\n');
  try {
    if (navigator.share) await navigator.share({ text: t, ...(comPrints && arquivos.length ? { files: arquivos } : {}) });
    else { await navigator.clipboard.writeText(t); return avisar('#msg-enviar', 'Texto copiado. Cole na conversa.'); }
    $('#enviar').close();
  } catch (x) { if (x.name !== 'AbortError') avisar('#msg-enviar', 'Não consegui enviar agora. Tente de novo.'); }
};
$('#enviar').onclose = () => { envio = null; };
$('#btn-enviar-fechar').onclick = () => $('#enviar').close();

// ---------- cópia das reservas ----------
$('#btn-guardar-copia').onclick = async () => {
  const rs = Cofre.lista('reserva'); if (!rs.length) return avisar('#msg-copia', 'Ainda não há reservas para copiar.');
  avisar('#msg-copia', 'Preparando a cópia…');
  try {
    const partes = [], arquivos = {};
    for (const id of rs.flatMap(arquivosDe)) { const a = await Cofre.arquivo(id); if (a) { arquivos[id] = { nome: a.nome, mime: a.mime }; partes.push([`arquivos/${id}-${a.nome.replace(/[^\w.-]+/g, '_')}`, new Uint8Array(a.bytes)]); } }
    const dados = JSON.stringify({ app: 'viagem', versao: 1, itens: rs, arquivos });
    const ok = await entregar(new File([criarZip([['dados.json', new TextEncoder().encode(dados)], ...partes])], `reservas-${hoje()}.zip`, { type: 'application/zip' }));
    avisar('#msg-copia', ok ? 'Cópia pronta. Ela tem os códigos e os prints: guarde em um lugar só seu.' : '');
  } catch { avisar('#msg-copia', 'Não consegui fazer a cópia agora. Tente de novo.'); }
};
const ANEXO_OK = a => a && /^\w{1,60}$/.test(a.id), MINI = /^data:image\/(jpeg|png);base64,[\w+/=]+$/;
$('#copia-arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; avisar('#msg-copia', 'Lendo a cópia…');
  try {
    const z = lerZip(await f.arrayBuffer()), dados = JSON.parse(new TextDecoder().decode(z.get('dados.json')));
    if (dados.app !== 'viagem' || !Array.isArray(dados.itens)) throw 0;
    const porId = new Map([...z].filter(([n]) => n.startsWith('arquivos/')).map(([n, b]) => [n.slice(9).split('-')[0], b])); let n = 0;
    for (const i of dados.itens.filter(x => x?.tipo === 'reserva' && /^\w{1,60}$/.test(x.id))) {
      const lista = v => (Array.isArray(v) ? v : []).filter(a => ANEXO_OK(a) && porId.has(a.id) && dados.arquivos?.[a.id]);
      const anexos = lista(i.anexos).map(a => ({ id: a.id, nome: texto(a.nome, 200), mini: MINI.test(a.mini) ? a.mini : '', ...(ANEXO_OK({ id: a.doc }) ? { doc: a.doc } : {}) })), docs = lista(i.docs).map(a => ({ id: a.id, nome: texto(a.nome, 200) }));
      const mime = id => { const m = dados.arquivos[id].mime; return /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(m) ? m : 'image/jpeg'; };
      await Cofre.gravar({ ...lerReserva(i), anexos, docs, familia: false, comCodigo: false }, [...anexos, ...docs].map(a => ({ id: a.id, nome: texto(dados.arquivos[a.id].nome, 200) || 'arquivo', mime: mime(a.id), bytes: porId.get(a.id).slice().buffer }))); n++;
    }
    if (!n) throw 0; desenharReservas(); avisar('#msg-copia', `Pronto, ${n === 1 ? '1 reserva recuperada' : `${n} reservas recuperadas`}.`);
  } catch (x) { avisar('#msg-copia', x?.name === 'QuotaExceededError' ? semEspaco(x) : 'Este arquivo não parece ser uma cópia das reservas. Nada foi apagado.'); }
};

document.addEventListener('familia-mudou', () => { desenharReservas(); if (rascunho) mostrarFamilia(); });
abrirParte(PARTES_ROTEIRO.some(([k]) => k === ler('viagem-parte', 'dias')) ? ler('viagem-parte', 'dias') : 'dias');
Cofre.pronto.catch(() => { semCofre = true; $('#btn-nova-reserva').hidden = $('#copia-reservas').hidden = true; }).then(desenharReservas);
