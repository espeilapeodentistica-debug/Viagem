// Envio de avisos para os celulares (Web Push), só com o que o Cloudflare já traz.
// A mensagem vai cifrada (RFC 8291): Apple, Google e Mozilla entregam, mas não leem. A assinatura (VAPID, RFC 8292) diz quem mandou.
const bytes = t => new TextEncoder().encode(t), junta = (...ps) => { const r = new Uint8Array(ps.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of ps) { r.set(p, i); i += p.length; } return r; };
export const paraTexto = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const deTexto = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// Só entrega para os serviços de aviso dos navegadores, para ninguém usar o servidor como ponte para outro endereço.
const SERVICOS = /^(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function limparAparelho(a) {
  try {
    const u = new URL(a.endpoint);
    if (u.protocol !== 'https:' || u.port || u.username || !SERVICOS.test(u.hostname) || a.endpoint.length > 1000) return null;
    if (deTexto(a.keys.p256dh).length !== 65 || deTexto(a.keys.auth).length !== 16) return null;
    return { endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth };
  } catch { return null; }
}

const EC = { name: 'ECDH', namedCurve: 'P-256' }, ASSINA = { name: 'ECDSA', namedCurve: 'P-256' };
async function derivar(chave, sal, info, tamanho) {
  const k = await crypto.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, tamanho * 8));
}
// par e sal só vêm de fora no teste, para comparar com o exemplo da norma.
export async function cifrar(texto, { p256dh, auth }, par, sal = crypto.getRandomValues(new Uint8Array(16))) {
  par ||= await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const dele = deTexto(p256dh), meu = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', dele, EC, false, []) }, par.privateKey, 256));
  const base = await derivar(comum, deTexto(auth), junta(bytes('WebPush: info\0'), dele, meu), 32);
  const chave = await crypto.subtle.importKey('raw', await derivar(base, sal, bytes('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await derivar(base, sal, bytes('Content-Encoding: nonce\0'), 12);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, junta(bytes(texto), [2])));
  return junta(sal, [0, 0, 16, 0], [meu.length], meu, cifrado);
}

// O par de chaves da assinatura nasce no servidor de cada viagem e nunca sai dele: não há senha no código nem para cadastrar.
export async function criarChave() {
  const par = await crypto.subtle.generateKey(ASSINA, true, ['sign', 'verify']);
  return { publica: paraTexto(await crypto.subtle.exportKey('raw', par.publicKey)), privada: await crypto.subtle.exportKey('jwk', par.privateKey) };
}
export async function assinar(chave, destino, site, vence) {
  const corpo = [{ typ: 'JWT', alg: 'ES256' }, { aud: destino, exp: Math.floor(vence / 1000), sub: site }].map(x => paraTexto(bytes(JSON.stringify(x)))).join('.');
  const k = await crypto.subtle.importKey('jwk', chave.privada, ASSINA, false, ['sign']);
  return `${corpo}.${paraTexto(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, bytes(corpo)))}`;
}

// Devolve 'ok', 'fim' (o celular desligou os avisos ou tirou o app) ou 'erro'.
export async function enviar(aparelho, texto, { autorizacao, validade, urgente, assunto }) {
  let r; try {
    r = await fetch(aparelho.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), body: await cifrar(texto, aparelho), headers: { Authorization: autorizacao, 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(validade), Urgency: urgente ? 'high' : 'normal', Topic: assunto } });
  } catch { return 'erro'; }
  await r.body?.cancel();
  if (r.ok) return 'ok';
  if (r.status === 404 || r.status === 410) return 'fim';
  console.error('aviso recusado', new URL(aparelho.endpoint).hostname, r.status); return 'erro';
}
export const assuntoDe = async t => paraTexto(await crypto.subtle.digest('SHA-256', bytes(t))).slice(0, 32);
