'use strict';
// Cofre: o que é particular (reservas, códigos, prints) fica só neste aparelho, em um banco separado do roteiro e das compras.
// itens: { id, tipo, ... }. arquivos: { id, nome, mime, bytes }. Guarda bytes, e não Blob, porque o Safari já falhou com Blob.
const prontas = new Map();   // cópias já preparadas, à espera do toque que as entrega
const Cofre = (() => {
  const itens = new Map(); let conexao = null;
  const banco = () => conexao ||= new Promise((ok, erro) => {
    const p = indexedDB.open('viagem-cofre', 1);
    p.onupgradeneeded = () => { for (const n of ['itens', 'arquivos']) p.result.createObjectStore(n, { keyPath: 'id' }); };
    p.onsuccess = () => { p.result.onclose = p.result.onversionchange = () => { p.result.close(); conexao = null; }; ok(p.result); };
    p.onerror = () => erro(p.error);
  });
  // O iPhone às vezes derruba a conexão com o app em segundo plano; por isso tenta de novo uma vez.
  async function usar(modo, fn, denovo = true) {
    try {
      const t = (await banco()).transaction(['itens', 'arquivos'], modo), r = fn(t.objectStore('itens'), t.objectStore('arquivos'));
      return await new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onabort = () => erro(t.error || new Error('interrompido')); });
    } catch (e) {
      conexao = null; if (!denovo || e?.name === 'QuotaExceededError') throw e;
      return usar(modo, fn, false);
    }
  }
  const pronto = (async () => { for (const i of await usar('readonly', a => a.getAll())) itens.set(i.id, i); })();
  pronto.catch(() => {});
  return {
    pronto,
    lista: tipo => [...itens.values()].filter(i => i.tipo === tipo),
    item: id => itens.get(id),
    arquivo: id => usar('readonly', (_, b) => b.get(id)),
    async gravar(item, novos = [], fora = []) {
      navigator.storage?.persist?.().catch(() => {});   // pede ao navegador para não limpar estes dados sozinho
      await usar('readwrite', (a, b) => { for (const n of novos) b.put(n); for (const id of fora) b.delete(id); a.put(item); });
      itens.set(item.id, item); prontas.clear();
    },
    async apagar(id, fora = []) { await usar('readwrite', (a, b) => { a.delete(id); for (const f of fora) b.delete(f); }); itens.delete(id); prontas.clear(); },
  };
})();

// ---------- imagens ----------
const comoArquivo = a => new File([a.bytes], a.nome, { type: a.mime });
async function abrirImagem(blob) {
  const u = URL.createObjectURL(blob), i = new Image(); i.src = u;
  try { await i.decode(); return i; } finally { URL.revokeObjectURL(u); }
}
function reduzir(img, maior, largura = img.naturalWidth || img.width, altura = img.naturalHeight || img.height) {
  const f = Math.min(1, maior / Math.max(largura, altura)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(largura * f)); c.height = Math.max(1, Math.round(altura * f));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const emJpeg = async (c, q = .92) => { const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); if (!b) throw new Error('imagem'); return b.arrayBuffer(); };
const miniatura = img => reduzir(img, 240).toDataURL('image/jpeg', .7);

// ---------- cópia em um arquivo .zip (sem compressão, abre em qualquer aparelho) ----------
const TABELA_CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = TABELA_CRC[(c ^ u[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
function criarZip(partes) {   // partes: [[nome, Uint8Array]]
  const corpo = [], indice = []; let pos = 0, tamIndice = 0;
  const campos = lista => { const b = new DataView(new ArrayBuffer(lista.reduce((s, [t]) => s + t, 0))); let p = 0; for (const [t, v] of lista) { t === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += t; } return b; };
  for (const [nome, dados] of partes) {
    const n = new TextEncoder().encode(nome), comum = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc32(dados)], [4, dados.length], [4, dados.length], [2, n.length], [2, 0]];
    corpo.push(campos([[4, 0x04034b50], ...comum]), n, dados);
    indice.push(campos([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
    pos += 30 + n.length + dados.length; tamIndice += 46 + n.length;
  }
  return new Blob([...corpo, ...indice, campos([[4, 0x06054b50], [2, 0], [2, 0], [2, partes.length], [2, partes.length], [4, tamIndice], [4, pos], [2, 0]])], { type: 'application/zip' });
}
function lerZip(buffer) {   // só lê as cópias feitas por criarZip
  const v = new DataView(buffer), r = new Map(); let p = 0;
  while (p + 30 <= v.byteLength && v.getUint32(p, true) === 0x04034b50) {
    const metodo = v.getUint16(p + 8, true), crc = v.getUint32(p + 14, true), tam = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), ini = p + 30 + n + v.getUint16(p + 28, true);
    if (metodo || ini + tam > v.byteLength) throw new Error('zip');
    const dados = new Uint8Array(buffer, ini, tam); if (crc32(dados) !== crc) throw new Error('zip');
    r.set(new TextDecoder().decode(new Uint8Array(buffer, p + 30, n)), dados); p = ini + tam;
  }
  return r;
}
// Entrega um arquivo: folha de compartilhar no celular; onde ela não aceita esse tipo, baixa o arquivo.
async function entregar(arquivo) {
  if (navigator.canShare?.({ files: [arquivo] })) { try { await navigator.share({ files: [arquivo] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(arquivo); a.download = arquivo.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const ANEXO_OK = a => a && /^\w{1,60}$/.test(a.id), MINI = /^data:image\/(jpeg|png);base64,[\w+/=]+$/;
// Junta os itens e os arquivos deles em um .zip. Se a preparação demorar, o celular só abre a folha de compartilhar com outro toque.
async function fazerCopia(botao, sel, itens, idsDe, nome, [vazio, pronta]) {
  if (!itens.length) return avisar(sel, vazio);
  botao.disabled = true;
  try {
    let f = prontas.get(botao.id);
    if (!f) {
      avisar(sel, 'Preparando a cópia…'); const partes = [], arquivos = {};
      for (const id of itens.flatMap(idsDe)) { const a = await Cofre.arquivo(id); if (a) { arquivos[id] = { nome: a.nome, mime: a.mime }; partes.push([`arquivos/${id}-${a.nome.replace(/[^\w.-]+/g, '_')}`, new Uint8Array(a.bytes)]); } }
      const dados = new TextEncoder().encode(JSON.stringify({ app: 'viagem', versao: 1, itens, arquivos }));
      f = new File([criarZip([['dados.json', dados], ...partes])], nome, { type: 'application/zip' });
      if (navigator.userActivation?.isActive === false) { prontas.set(botao.id, f); return avisar(sel, 'A cópia está pronta. Toque de novo no botão para guardar.'); }
    }
    prontas.delete(botao.id); avisar(sel, await entregar(f) ? pronta : '');
  } catch { avisar(sel, 'Não consegui fazer a cópia agora. Tente de novo.'); } finally { botao.disabled = false; }
}
// Lê uma cópia e devolve só o que é do tipo pedido e tem um formato conhecido.
function abrirCopia(buffer, tipo) {
  const z = lerZip(buffer), d = JSON.parse(new TextDecoder().decode(z.get('dados.json'))); if (d.app !== 'viagem' || !Array.isArray(d.itens)) throw new Error('cópia');
  const bytes = new Map([...z].filter(([n]) => n.startsWith('arquivos/')).map(([n, b]) => [n.slice(9).split('-')[0], b]));
  return {
    itens: d.itens.filter(i => i?.tipo === tipo && ANEXO_OK(i)),
    lista: v => (Array.isArray(v) ? v : []).filter(a => ANEXO_OK(a) && bytes.has(a.id) && d.arquivos?.[a.id]),
    arquivo: id => { const { nome, mime } = d.arquivos[id]; return { id, nome: texto(nome, 200) || 'arquivo', mime: /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(mime) ? mime : 'image/jpeg', bytes: bytes.get(id).slice().buffer }; },
  };
}
