// O que vira aviso, quando e com que palavras. Só contas e textos: quem guarda e envia é o viagem.js.
export const MINUTO = 6e4, HORAS = 36e5, UM_DIA = 24 * HORAS;
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const lerJson = t => { try { return JSON.parse(t); } catch { return null; } };
const curto = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const frase = ps => ps.filter(Boolean).map(p => p.replace(/[.\s]+$/, '')).join('. ') + '.';
export const mesmoNome = (a, b) => curto(a, 200).toLowerCase() === curto(b, 200).toLowerCase();

// ---------- datas: o roteiro e os encontros estão sempre no horário do Japão ----------
export const dataNoJapao = t => new Date(t + 9 * HORAS).toISOString().slice(0, 10);
const instante = (data, hora) => /^\d{4}-\d\d-\d\d$/.test(data) && /^\d\d:\d\d$/.test(hora) ? Date.parse(`${data}T${hora}:00+09:00`) : NaN;
const porExtenso = data => { const d = new Date(`${data}T00:00:00Z`); return `${SEMANA[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; };
// Para quem ainda não chegou ao Japão, "hoje" confunde: vai a data inteira.
function quando(p, agora, noJapao) {
  if (!noJapao) return `${porExtenso(p.data)}, às ${p.hora} no Japão`;
  return `${p.data === dataNoJapao(agora) ? 'hoje' : p.data === dataNoJapao(agora + UM_DIA) ? 'amanhã' : porExtenso(p.data)}, às ${p.hora}`;
}
const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

// ---------- o que cada registro traz ----------
export function lerPonto(valor) {
  const v = lerJson(valor), p = v && { nome: curto(v.nome, 80), nota: curto(v.nota, 120), data: curto(v.data, 10), hora: curto(v.hora, 5), lat: v.lat, lon: v.lon };
  return p?.nome && instante(p.data, p.hora) ? { ...p, t: instante(p.data, p.hora) } : null;
}
export const mesmoPonto = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function lerDia(valor) { const v = lerJson(valor); return /^\d{4}-\d\d-\d\d$/.test(v?.data) ? { data: v.data, cidade: curto(v.cidade, 61), nota: curto(v.nota, 120) } : null; }
export function lerDesejo(valor) { const v = lerJson(valor), item = curto(v?.item, 80), loja = curto(v?.loja, 80); return item && loja ? { item, loja } : null; }

// Meia hora antes; se o encontro foi marcado em cima da hora, dez minutos antes; mais perto que isso, não precisa.
export const horaDoLembrete = (t, agora) => [30, 10].map(m => t - m * MINUTO).find(q => q > agora + 5 * MINUTO) || null;

// ---------- textos ----------
// a: o que está na fila. alvo: { pessoa, noJapao } de quem recebe. Devolve null quando não há o que dizer a essa pessoa.
// grupo: um aviso novo do mesmo grupo toma o lugar do anterior na tela. vale: por quanto tempo ainda serve, se o celular estiver desligado.
export function compor(a, alvo, agora) {
  if (a.tipo === 'ligou') return { titulo: 'Avisos ligados', corpo: 'Este celular recebe o ponto de encontro, o lembrete e as mudanças do dia.', grupo: 'ligou', abre: '#roteiro', vale: UM_DIA, urgente: true };
  if (a.tipo === 'ponto') {
    if (a.autor && a.autor === alvo.pessoa) return null;
    const q = quando(a.p, agora, alvo.noJapao), por = a.nome && `${{ novo: 'Marcado', mudou: 'Mudado', cancelado: 'Cancelado' }[a.como]} por ${a.nome}`;
    return { titulo: `${{ novo: 'Ponto de encontro', mudou: 'O encontro mudou', cancelado: 'Encontro cancelado' }[a.como]}: ${a.p.nome}`, corpo: a.como === 'cancelado' ? frase([`Era ${q}`, por]) : frase([maiuscula(q), a.p.nota, por]), grupo: a.grupo, abre: '#encontros', vale: a.p.t + 10 * MINUTO - agora, urgente: true };
  }
  if (a.tipo === 'lembrete') {
    const falta = Math.round((a.p.t - agora) / MINUTO); if (falta < -5) return null;
    return { titulo: falta > 1 ? `Encontro em ${falta} minutos` : 'O encontro é agora', corpo: frase([a.p.nome, `Às ${a.p.hora}${alvo.noJapao ? '' : ' no Japão'}`, a.p.nota]), grupo: a.grupo, abre: '#encontros', vale: a.p.t + 10 * MINUTO - agora, urgente: true };
  }
  if (a.tipo === 'roteiro') {
    if (a.autores.length === 1 && a.autores[0] === alvo.pessoa) return null;
    const datas = [...new Set(a.dias.flatMap(d => [d.antes?.data, d.depois?.data]))].filter(d => d === dataNoJapao(agora) || d === dataNoJapao(agora + UM_DIA)).sort(); if (!datas.length) return null;
    const nome = d => alvo.noJapao ? (d === dataNoJapao(agora) ? 'hoje' : 'amanhã') : `${+d.slice(8)}/${+d.slice(5, 7)}`;
    const linhas = a.dias.flatMap(({ antes, depois, lugar, lugarAntes }) => [
      depois && datas.includes(depois.data) && `${datas.length > 1 ? `${maiuscula(nome(depois.data))}, ` : ''}${[lugar, depois.nota].filter(Boolean).join(': ')}`,
      antes && datas.includes(antes.data) && depois?.data !== antes.data && `Saiu de ${nome(antes.data)}: ${[lugarAntes, antes.nota].filter(Boolean).join(', ')}`]);
    return { titulo: `O roteiro de ${datas.map(nome).join(' e de ')} mudou`, corpo: frase(linhas).slice(0, 220), grupo: 'roteiro', abre: '#roteiro', vale: 12 * HORAS, urgente: false };
  }
  if (a.tipo === 'loja') {
    const meus = a.itens.filter(i => i.de === alvo.pessoa).map(i => i.item); if (!meus.length || a.autor === alvo.pessoa) return null;
    return { titulo: `${a.loja} por perto`, corpo: frase([`${a.nome || 'Alguém da família'} está a ${a.m} m da loja`, `Na sua lista: ${meus.join(', ')}`]).slice(0, 220), grupo: a.grupo, abre: `#loja=${encodeURIComponent(a.loja)}`, vale: 20 * MINUTO, urgente: true };
  }
  return null;
}
