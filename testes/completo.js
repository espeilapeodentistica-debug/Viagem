// O app abre no modo simples (testes/facil.js). Os outros testes usam o app completo: esta função faz a escolha antes de abrir a página.
module.exports = contexto => contexto.addInitScript(() => { try { localStorage['viagem-modo'] ||= '"completo"'; } catch { /* página sem endereço, antes de abrir o app */ } });
