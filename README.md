# Viagem Japão

App para usar no celular durante a viagem: mapa da cidade escolhida com a sua localização, lugares próximos e lista de compras que mostra se a loja existe na cidade.

- **Mapa**: toque no nome da cidade para escolher outra, da lista ou de qualquer lugar do Japão. Alguns bairros, como Arashiyama e Shibuya, têm mapa próprio. O app abre na última escolhida, com os lugares em ordem de distância.
- **Compras**: para cada item com loja, procura a loja na cidade escolhida e mostra a mais próxima.
- **Roteiro**: opcional, para anotar dias e cidades.

São arquivos estáticos, sem compilação. Para testar no computador: `python3 -m http.server` e abra `http://localhost:8000`. No celular, a localização só funciona em um endereço `https`.

O roteiro e as compras ficam guardados só no aparelho. As cidades e lojas conhecidas estão em `data.js`; os pinos são aproximados.

Teste: `node testes/teste.js` (precisa do Playwright; as respostas da internet são simuladas).

Mapa: MapLibre, OpenFreeMap e OpenStreetMap. Buscas: Overpass e Nominatim.
