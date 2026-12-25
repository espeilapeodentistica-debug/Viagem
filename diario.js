'use strict';
// Diário: fotos e notas de cada dia, junto com os carimbos, e o caminho do dia no mapa.
// Tudo fica no Cofre deste aparelho. Para a família só vai o texto e o nome do lugar das anotações marcadas; as fotos e o caminho, nunca.
const FOTO_MAIOR = 1600, NOTA_MAX = 3000;
const lerLocal = l => l && noMapa(l) ? { nome: texto(l.nome, 200) || 'Ponto no mapa', lat: l.lat, lon: l.lon, ...(l.chave ? { chave: texto(l.chave, 400) } : {}) } : null;
const lerAnotacao = r => ({ id: texto(r.id, 60), tipo: 'diario', data: DATA.test(r.data) ? r.data : hoje(), hora: HORA.test(r.hora) ? r.hora : '', nota: texto(r.nota, NOTA_MAX), local: lerLocal(r.local) });
const anotacoes = () => Cofre.lista('diario');
const notasDaFamilia = () => temFamilia() ? familia.lista('nota').filter(n => !Cofre.item(n.id) && DATA.test(n.data)).map(n => ({ id: n.id, data: n.data, hora: HORA.test(n.hora) ? n.hora : '', nota: texto(n.nota, NOTA_MAX), lugar: texto(n.lugar, 200), por: texto(n.por, 60) || 'família' })) : [];
const naFamilia = id => temFamilia() && familia.lista('nota').some(n => n.id === id);   // vale a família de agora, não uma de que a pessoa já saiu
const porHora = (a, b) => (a.hora || '99').localeCompare(b.hora || '99');
const curto = nome => nome.replace(/\s*\(.*\)$/, '');

// ---------- os dias ----------
// Cada dia junta as anotações, os carimbos e as notas da família, na ordem das horas.
function diasDoDiario() {
  const dias = new Map(), no = d => dias.get(d) || dias.set(d, []).get(d);
  for (const r of anotacoes()) no(r.data).push({ hora: r.hora, r });
  for (const n of notasDaFamilia()) no(n.data).push({ hora: n.hora, n });
  for (const [chave, c] of Object.entries(carimbadas)) if (S.vistos[chave] && !(dias.get(c.data) || []).some(i => i.r?.local?.chave === chave)) no(c.data).push({ hora: c.hora, l: lugarDaChave(chave), c });
  return [...dias].sort((a, b) => b[0].localeCompare(a[0])).map(([data, itens]) => ({ data, itens: itens.sort(porHora) }));
}
const itensDoDia = data => diasDoDiario().find(d => d.data === data)?.itens || [];
// O caminho liga os lugares do dia na ordem das horas. Paradas seguidas no mesmo ponto viram uma só.
function pontosDoDia(itens) {
  const ps = [];
  for (const { r, l, hora } of itens) {
    const p = r?.local || l; if (!noMapa(p)) continue; const antes = ps.at(-1);
    if (antes && metros(antes, p) < 60) { if (!antes.chave && p.chave) Object.assign(antes, { nome: p.nome, chave: p.chave }); continue; }
    ps.push({ nome: p.nome, lat: p.lat, lon: p.lon, chave: p.chave, hora });
  }
  return ps;
}
// Desenho do caminho, sem mapa: guarda as direções e as distâncias entre os pontos e afasta os números que ficariam um em cima do outro.
function desenhoCaminho(ps) {
  const L = 320, A = 150, folga = 26, fx = Math.cos(ps[0].lat * Math.PI / 180), xs = ps.map(p => p.lon * fx), ys = ps.map(p => -p.lat), min = Math.min, max = Math.max;
  const lx = max(...xs) - min(...xs), ly = max(...ys) - min(...ys), f = min((L - 2 * folga) / (lx || 1e-9), (A - 2 * folga) / (ly || 1e-9));
  const q = xs.map((x, i) => [L / 2 + (x - min(...xs) - lx / 2) * f, A / 2 + (ys[i] - min(...ys) - ly / 2) * f]);
  for (let v = 0; v < 40; v++) for (let i = 0; i < q.length; i++) for (let j = 0; j < i; j++) {
    const dx = q[i][0] - q[j][0] || .1, dy = q[i][1] - q[j][1] || .1, d = Math.hypot(dx, dy); if (d >= 27) continue;
    const m = (27 - d) / 2 / d; q[i][0] += dx * m; q[i][1] += dy * m; q[j][0] -= dx * m; q[j][1] -= dy * m;
  }
  for (const p of q) { p[0] = min(L - 14, max(14, p[0])); p[1] = min(A - 14, max(14, p[1])); }
  const n = v => v.toFixed(1);
  return `<svg viewBox="0 0 ${L} ${A}" aria-hidden="true"><path d="M${q.map(p => p.map(n).join(' ')).join('L')}"/>${q.map(([x, y], i) => `<circle cx="${n(x)}" cy="${n(y)}" r="12"/><text x="${n(x)}" y="${n(y + 4.5)}">${i + 1}</text>`).join('')}</svg>`;
}

// ---------- lista ----------
const diasAbertos = new Set(); let primeiroDia = true, htmlDiario = '', cofreAberto = false;
const fotosDe = r => r.fotos.length ? `<div class="fotos n${Math.min(5, r.fotos.length)}">${r.fotos.map((f, i) => `<button type="button" data-foto="${i}" aria-label="Abrir foto ${i + 1} de ${r.fotos.length}"><img src="${esc(f.mini)}" alt=""></button>`).join('')}</div>` : '';
function linhaDoDia({ hora, r, l, n }) {
  const h = hora ? `<time>${esc(hora)}</time>` : '';
  if (l) return `<li class="visita"><button type="button" data-carimbo="${esc(l.chave)}">${desenhoCarimbo(l, carimbadas[l.chave])}<span>${h}<strong>${esc(l.nome)}</strong></span></button></li>`;
  if (n) return `<li>${h}<p class="lugar">${n.lugar ? `<strong>${esc(n.lugar)}</strong> ` : ''}<span class="dist">de ${esc(n.por)}</span></p><p class="nota">${esc(n.nota)}</p></li>`;
  const selo = r.local?.chave && S.vistos[r.local.chave] ? desenhoCarimbo(lugarDaChave(r.local.chave), carimbadas[r.local.chave]) : '';
  return `<li data-anotacao="${esc(r.id)}" class="${selo ? 'com-selo' : ''}">${selo}${h}${r.local ? `<p class="lugar"><strong>${esc(r.local.nome)}</strong></p>` : ''}${fotosDe(r)}${r.nota ? `<p class="nota">${esc(r.nota)}</p>` : ''}<div class="acoes"><button type="button" data-editar-anotacao>Editar</button>${naFamilia(r.id) ? '<span class="dist">A família vê o texto</span>' : ''}</div></li>`;
}
function desenharDiario() {
  if (!cofreAberto) return;
  const dias = diasDoDiario(), plural = (n, um, varios) => n ? `${n} ${n === 1 ? um : varios}` : '';
  if (primeiroDia && dias.length) { diasAbertos.add(dias[0].data); primeiroDia = false; }
  const html = dias.map(({ data, itens }) => {
    const ps = pontosDoDia(itens), fotos = itens.reduce((s, i) => s + (i.r?.fotos.length || 0), 0), aberto = diasAbertos.has(data);
    const cs = [...new Set([...S.dias.filter(d => d.data === data).map(d => cidade(d.cidade)?.nome), ...itens.map(i => i.l && cidadeMae(cidade(i.l.cid))?.nome)].filter(Boolean))];
    return `<details data-dia-diario="${data}"${aberto ? ' open' : ''}><summary><span><b>${esc(dataBonita(data))}</b><small>${esc([cs.slice(0, 2).join(' e '), plural(ps.length, 'lugar', 'lugares'), plural(fotos, 'foto', 'fotos')].filter(Boolean).join(', '))}</small></span></summary>${aberto ? `${ps.length > 1 ? `<button type="button" class="trajeto" data-caminho aria-label="Ver o caminho do dia no mapa">${desenhoCaminho(ps)}<span>${icone('caminho')}Ver no mapa</span></button>` : ''}<ol>${itens.map(linhaDoDia).join('')}</ol>` : ''}</details>`;
  }).join('') || (semCofre ? '' : '<p class="vazio">Escreva algo do dia ou escolha fotos. Os lugares que você carimbar entram aqui sozinhos, com a hora.</p>');
  if (html !== htmlDiario) $('#dias-diario').innerHTML = htmlDiario = html;
}
// O miolo de um dia só é desenhado quando ele abre: são muitas fotos.
$('#dias-diario').addEventListener('toggle', e => {
  const d = e.target.dataset.diaDiario; if (!d || e.target.open === diasAbertos.has(d)) return;
  if (e.target.open) diasAbertos.add(d); else diasAbertos.delete(d);
  desenharDiario(); if (document.activeElement === document.body) document.querySelector(`[data-dia-diario="${d}"] summary`)?.focus({ preventScroll: true });
}, true);
$('#dias-diario').onclick = e => {
  const alvo = s => e.target.closest(s), data = alvo('[data-dia-diario]')?.dataset.diaDiario, r = Cofre.item(alvo('[data-anotacao]')?.dataset.anotacao);
  if (alvo('[data-caminho]')) return verCaminho(data);
  if (alvo('[data-carimbo]')) return abrirCarimbo(alvo('[data-carimbo]').dataset.carimbo);
  if (r && alvo('[data-foto]')) return verFotos(r, +alvo('[data-foto]').dataset.foto);
  if (r && alvo('[data-editar-anotacao]')) editarAnotacao(r);
};

// ---------- data, hora e lugar que a câmera gravou na foto ----------
async function lerExif(f) {
  try {
    const v = new DataView(await f.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xffd8) return {};
    let p = 2; while (v.getUint16(p) !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) { if (v.getUint8(p) !== 0xff || v.getUint16(p) === 0xffda) return {}; p += 2 + v.getUint16(p + 2); }
    const z = p + 10, le = v.getUint16(z) === 0x4949, u16 = o => v.getUint16(z + o, le), u32 = o => v.getUint32(z + o, le);
    const campos = o => { const m = new Map(); if (o) for (let i = 0, n = u16(o); i < n; i++) m.set(u16(o + 2 + i * 12), o + 2 + i * 12); return m; };
    const letras = (o, n) => String.fromCharCode(...new Uint8Array(v.buffer, z + o, n)), raiz = campos(u32(4)), sub = campos(raiz.has(0x8769) && u32(raiz.get(0x8769) + 8)), gps = campos(raiz.has(0x8825) && u32(raiz.get(0x8825) + 8)), r = {};
    const t = sub.has(0x9003) && /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/.exec(letras(u32(sub.get(0x9003) + 8), 19)); if (t) { r.data = `${t[1]}-${t[2]}-${t[3]}`; r.hora = t[4]; }
    const grau = (k, ref, negativo) => { const o = u32(gps.get(k) + 8), x = i => u32(o + i * 8) / u32(o + i * 8 + 4), g = x(0) + x(1) / 60 + x(2) / 3600; return letras(gps.get(ref) + 8, 1) === negativo ? -g : g; };
    if ([1, 2, 3, 4].every(k => gps.has(k))) { const l = { lat: grau(2, 1, 'S'), lon: grau(4, 3, 'W') }; if (noMapa(l) && (l.lat || l.lon)) r.local = l; }
    return r;
  } catch { return {}; }
}
async function prepararFoto(f) {
  let img; try { img = await abrirImagem(f); } catch { throw new Error('Não consegui abrir uma das fotos. Tente escolher de novo.'); }
  const id = novoId(), nome = `${(f.name || 'foto').replace(/\.\w+$/, '').slice(0, 80)}.jpg`;
  return [{ id, nome, mini: reduzir(img, 480).toDataURL('image/jpeg', .7) }, { id, nome, mime: 'image/jpeg', bytes: await emJpeg(reduzir(img, FOTO_MAIOR), .85) }];
}

// ---------- escrever e editar ----------
let pagina = null;   // { base, inicial: primeiro lugar sugerido, daFoto, fotos, novas: arquivos ainda não gravados, locais, mexeuHora, mexeuLocal }
let preparando = 0;  // fotos ainda sendo reduzidas
// Nome para um ponto do mapa: o lugar conhecido mais perto ou a cidade.
function nomearPonto(p) {
  const l = lugarPerto(p, 1500); if (l) return l.m <= ALCANCE ? lerLocal(l) : { nome: `Perto de ${curto(l.nome)}`, lat: p.lat, lon: p.lon };
  const c = cidades().map(x => ({ nome: x.nome, m: metros(p, x) })).sort((a, b) => a.m - b.m)[0]; return { nome: c.m < 45000 ? c.nome : 'Ponto no mapa', lat: p.lat, lon: p.lon };
}
function listarLocais(escolha) {
  const d = pagina, data = $('#g-data').value, grupos = [], vistos = new Set(); d.locais = [null];
  const opcao = (l, rotulo) => { const k = l.chave || `${l.lat},${l.lon}`; if (vistos.has(k)) return ''; vistos.add(k); d.locais.push(l); return `<option value="${d.locais.length - 1}">${esc(rotulo || l.nome)}</option>`; };
  const grupo = (nome, os) => { const t = os.join(''); if (t) grupos.push(nome ? `<optgroup label="${esc(nome)}">${t}</optgroup>` : t); };
  if (d.inicial) grupo('', [opcao(d.inicial)]);
  if (d.daFoto) grupo('', [opcao(d.daFoto, `Onde a foto foi tirada: ${d.daFoto.nome}`)]);
  if (eu) { const l = nomearPonto(eu); grupo('', [opcao(l, `Onde estou agora: ${l.nome}`)]); }
  const conhecido = l => noMapa(l) ? [lerLocal(l)] : [];
  grupo('Carimbados neste dia', Object.entries(carimbadas).filter(([k, c]) => c.data === data && S.vistos[k]).sort((a, b) => porHora(a[1], b[1])).flatMap(([k]) => conhecido(lugarDaChave(k))).map(l => opcao(l)));
  grupo(atual.nome, lugaresFixos().flatMap(conhecido).map(l => opcao(l)));
  $('#g-local').innerHTML = `<option value="0">Sem lugar</option>${grupos.join('')}`;
  const i = escolha ? d.locais.findIndex(l => l && (escolha.chave ? l.chave === escolha.chave : l.lat === escolha.lat && l.lon === escolha.lon)) : 0; $('#g-local').value = Math.max(0, i);
}
// Nova anotação começa no lugar onde a pessoa está ou, se não houver, no último carimbo das duas horas anteriores.
function palpite() {
  const aqui = eu && lugarPerto(eu, ALCANCE); if (aqui) return lerLocal(aqui);
  const min = h => h.split(':').reduce((s, x) => s * 60 + +x, 0), u = Object.entries(carimbadas).filter(([k, c]) => c.data === hoje() && c.hora && S.vistos[k]).sort((a, b) => porHora(b[1], a[1]))[0];
  return u && min(agora()) - min(u[1].hora) <= 120 ? lerLocal(lugarDaChave(u[0])) : null;
}
function editarAnotacao(r, comeco = {}) {
  pagina = { base: r, inicial: r ? r.local : comeco.local || palpite(), fotos: [...r?.fotos || []], novas: [], locais: [null], mexeuHora: !!r || !!comeco.data, mexeuLocal: !!r || !!comeco.local };
  $('#form-registro').reset(); avisar('#msg-registro', '');
  $('#registro-titulo').textContent = r ? 'Editar anotação' : 'Nova anotação';
  $('#g-nota').value = r?.nota || ''; $('#g-data').value = r?.data || comeco.data || hoje(); $('#g-data').max = hoje(); $('#g-hora').value = r ? r.hora : comeco.data ? comeco.hora : agora();
  listarLocais(pagina.inicial);
  $('#g-familia-caixa').hidden = !temFamilia(); $('#g-familia').checked = !!r && naFamilia(r.id);
  $('#btn-apagar-registro').hidden = !r; $('#btn-apagar-registro').textContent = 'Apagar anotação';
  desenharFotos(); $('#registro').showModal(); $('#registro').scrollTop = 0;
}
const localEscolhido = () => pagina.locais[+$('#g-local').value] || null;
function desenharFotos() { $('#g-fotos').innerHTML = pagina.fotos.map((f, i) => `<li><img src="${esc(f.mini)}" alt="Foto ${i + 1}"><button type="button" data-tirar-foto="${i}" aria-label="Tirar a foto ${i + 1}">Tirar</button></li>`).join(''); }
$('#g-arquivos').onchange = async e => {
  const fs = [...e.target.files], d = pagina; e.target.value = ''; if (!fs.length) return;
  preparando++; let falha = '', i = 0;
  for (const f of fs) {
    if (pagina !== d) break; avisar('#msg-registro', fs.length > 1 ? `Preparando foto ${++i} de ${fs.length}…` : 'Preparando a foto…');
    const x = await lerExif(f);
    try { const [foto, arq] = await prepararFoto(f); d.fotos.push(foto); d.novas.push(arq); } catch (erro) { falha = erro.message; continue; }
    if (pagina !== d) break; desenharFotos();
    // A primeira foto com data ou lugar preenche o que a pessoa ainda não mudou.
    if (x.data && x.data <= hoje() && !d.mexeuHora) { d.mexeuHora = true; $('#g-data').value = x.data; $('#g-hora').value = x.hora; if (!d.mexeuLocal && x.data !== hoje()) d.inicial = null; listarLocais(d.mexeuLocal ? localEscolhido() : d.inicial); }
    if (x.local && !d.daFoto) { d.daFoto = nomearPonto(x.local); listarLocais(d.mexeuLocal ? localEscolhido() : d.daFoto); }
  }
  preparando--; if (pagina === d) avisar('#msg-registro', falha);
};
$('#g-fotos').onclick = e => { const b = e.target.closest('[data-tirar-foto]'); if (b) { pagina.fotos.splice(+b.dataset.tirarFoto, 1); desenharFotos(); } };
$('#g-data').onchange = () => { pagina.mexeuHora = true; listarLocais(localEscolhido()); };
$('#g-hora').onchange = () => { pagina.mexeuHora = true; };
$('#g-local').onchange = () => { pagina.mexeuLocal = true; };
function publicarAnotacao(r) {
  if (temFamilia()) familia.guardar('nota', r.id, r.familia && r.nota ? { data: r.data, hora: r.hora, nota: r.nota, lugar: r.local?.nome || '' } : null);
}
const idsDasFotos = r => (r?.fotos || []).map(f => f.id);
$('#form-registro').onsubmit = async e => {
  e.preventDefault(); if (preparando) return avisar('#msg-registro', 'Ainda estou preparando as fotos. Toque em Guardar daqui a pouco.');
  const d = pagina, r = { ...lerAnotacao({ id: d.base?.id || novoId(), data: $('#g-data').value, hora: $('#g-hora').value, nota: $('#g-nota').value, local: localEscolhido() }), fotos: d.fotos, familia: temFamilia() ? $('#g-familia').checked : !!d.base?.familia };
  if (!r.nota && !r.fotos.length) return avisar('#msg-registro', 'Escreva algo ou escolha uma foto.');
  const usadas = new Set(idsDasFotos(r));
  try { await Cofre.gravar(r, d.novas.filter(a => usadas.has(a.id)), idsDasFotos(d.base).filter(id => !usadas.has(id))); }
  catch (x) { return avisar('#msg-registro', semEspaco(x)); }
  if (r.familia || d.base?.familia) publicarAnotacao(r);
  diasAbertos.add(r.data); primeiroDia = false; $('#registro').close(); desenharDiario();
};
$('#btn-apagar-registro').onclick = async e => {
  const b = e.currentTarget, r = pagina.base; if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = 'Apagar mesmo? Toque de novo'; return; }
  try { await Cofre.apagar(r.id, idsDasFotos(r)); } catch (x) { return avisar('#msg-registro', semEspaco(x)); }
  if (r.familia) publicarAnotacao({ ...r, familia: false });
  $('#registro').close(); desenharDiario();
};
$('#registro').onclose = () => { pagina = null; delete $('#btn-apagar-registro').dataset.certeza; };
$('#btn-registro-fechar').onclick = () => $('#registro').close();
$('#btn-novo-registro').onclick = () => editarAnotacao(null);
$('#btn-carimbo-diario').onclick = () => { const l = aberto, c = carimbadas[l.chave]; $('#carimbo').close(); irPara('roteiro'); abrirParte('diario'); editarAnotacao(null, { ...(c || {}), local: lerLocal(l) }); };

// ---------- fotos em tela cheia ----------
let galeria = null;   // { fotos, urls, arquivos }
async function verFotos(r, qual) {
  const g = galeria = { fotos: r.fotos, urls: [], arquivos: [] }, t = $('#fotos-tira');
  t.innerHTML = r.fotos.map(f => `<li><img src="${esc(f.mini)}" alt=""></li>`).join(''); $('#fotos').showModal(); t.scrollLeft = qual * t.clientWidth; contarFotos();
  for (const i of [qual, ...r.fotos.keys()].filter((x, k, v) => v.indexOf(x) === k)) {
    const a = await Cofre.arquivo(r.fotos[i].id).catch(() => null); if (galeria !== g) return; if (!a) continue;
    g.arquivos[i] = comoArquivo(a); const u = URL.createObjectURL(g.arquivos[i]); g.urls.push(u); t.children[i].firstChild.src = u; contarFotos();
  }
}
const fotoNaTela = () => Math.round($('#fotos-tira').scrollLeft / ($('#fotos-tira').clientWidth || 1));
function contarFotos() { const n = galeria.fotos.length; $('#fotos-conta').textContent = n > 1 ? `Foto ${fotoNaTela() + 1} de ${n}` : 'Foto'; $('#btn-foto-enviar').disabled = !galeria.arquivos[fotoNaTela()]; }
$('#fotos-tira').onscroll = () => { if (galeria) contarFotos(); };
$('#btn-foto-enviar').onclick = () => entregar(galeria.arquivos[fotoNaTela()]);
$('#btn-fotos-fechar').onclick = () => $('#fotos').close();
$('#fotos').onclose = () => { galeria?.urls.forEach(u => URL.revokeObjectURL(u)); galeria = null; $('#fotos-tira').innerHTML = ''; };

// ---------- o caminho no mapa ----------
let trajeto = null, passos = [];
function verCaminho(data) {
  const ps = pontosDoDia(itensDoDia(data)); if (!ps.length) return; irPara('mapa'); trajeto = ps;
  if ($('#aba-mapa').classList.contains('cheio')) alternarTamanho();
  $('#caminho-titulo').textContent = dataBonita(data); $('#caminho-passos').innerHTML = ps.map((p, i) => `<li><button type="button" data-passo="${i}"><b>${i + 1}</b><span>${esc(p.nome)}</span>${p.hora ? `<time>${esc(p.hora)}</time>` : ''}</button></li>`).join('');
  $('#aba-mapa').classList.add('caminho'); $('#caminho').hidden = false; $('#lista-caixa').scrollTop = 0; medir(); if (!mapa) return;
  predios?.ligar(false); mexeu = true; tracarCaminho();
  passos = ps.map((p, i) => { const e = document.createElement('div'); e.className = 'pino passo'; e.innerHTML = `${i + 1}<span>${esc(curto(p.nome))}</span>`; return new maplibregl.Marker({ element: e }).setLngLat([p.lon, p.lat]).addTo(mapa); });
  const lons = ps.map(p => p.lon), lats = ps.map(p => p.lat);
  mapa.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 62, bottom: 28, left: 44, right: 44 }, maxZoom: 15.5, ...PLANO, duration: 0 });
}
// O estilo do mapa pode chegar depois, ou ser trocado se a internet falhar; por isso a linha também é posta de novo quando ele muda.
function tracarCaminho() {
  if (!trajeto || trajeto.length < 2 || !mapa) return;
  try {
    if (!mapa.getSource('caminho')) mapa.addSource('caminho', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: trajeto.map(p => [p.lon, p.lat]) } } });
    if (!mapa.getLayer('caminho')) mapa.addLayer({ id: 'caminho', type: 'line', source: 'caminho', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#711023', 'line-width': 4, 'line-dasharray': [.2, 2] } });
  } catch { /* o estilo ainda não abriu: "styledata" chama de novo */ }
}
mapa?.on('styledata', tracarCaminho);
function fecharCaminho() {
  if (!trajeto) return; trajeto = null; passos.forEach(p => p.remove()); passos = [];
  try { if (mapa?.getLayer('caminho')) mapa.removeLayer('caminho'); if (mapa?.getSource('caminho')) mapa.removeSource('caminho'); } catch { /* o estilo já foi trocado */ }
  $('#aba-mapa').classList.remove('caminho'); $('#caminho').hidden = true; predios?.ligar(em3d); medir(); centralizar();
}
document.addEventListener('aba', fecharCaminho);   // ir para outra aba, ou tocar em Mapa, volta ao mapa normal
$('#btn-caminho-fechar').onclick = () => irPara('roteiro');
$('#caminho-passos').onclick = e => { const b = e.target.closest('[data-passo]'), p = b && trajeto[b.dataset.passo]; if (!p) return; passos.forEach((m, i) => m.getElement().classList.toggle('ativo', i === +b.dataset.passo)); mapa?.easeTo({ center: [p.lon, p.lat], zoom: Math.max(15.5, mapa.getZoom()) }); };

// ---------- cópia do diário ----------
$('#btn-copia-diario').onclick = e => fazerCopia(e.currentTarget, '#msg-copia-diario', anotacoes(), idsDasFotos, `diario-${hoje()}.zip`, ['Ainda não há anotações para copiar.', 'Cópia pronta. Ela tem as fotos e os textos: guarde em um lugar só seu.']);
$('#copia-diario-arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; avisar('#msg-copia-diario', 'Lendo a cópia…');
  try {
    const c = abrirCopia(await f.arrayBuffer(), 'diario'); let n = 0;
    for (const i of c.itens) {
      const fotos = c.lista(i.fotos).map(a => ({ id: a.id, nome: texto(a.nome, 200) || 'foto.jpg', mini: MINI.test(a.mini) ? a.mini : '' }));
      await Cofre.gravar({ ...lerAnotacao(i), fotos, familia: false }, fotos.map(a => c.arquivo(a.id))); n++;
    }
    if (!n) throw 0; desenharDiario(); avisar('#msg-copia-diario', `Pronto, ${n === 1 ? '1 anotação recuperada' : `${n} anotações recuperadas`}.`);
  } catch (x) { avisar('#msg-copia-diario', x?.name === 'QuotaExceededError' ? semEspaco(x) : 'Este arquivo não parece ser uma cópia do diário. Nada foi apagado.'); }
};

document.addEventListener('carimbos-mudaram', desenharDiario);
Cofre.pronto.catch(() => { avisar('#msg-diario', semEspaco()); $('#btn-novo-registro').hidden = $('#copia-diario').hidden = true; }).then(() => { cofreAberto = true; desenharDiario(); });
