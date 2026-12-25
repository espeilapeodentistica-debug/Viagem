# Viagem Japão

App para usar no celular durante a viagem: mapa da cidade escolhida com a sua localização, lugares próximos e lista de compras que mostra se a loja existe na cidade.

- **Mapa**: toque no nome da cidade para escolher outra, no Japão em relevo, na lista ou de qualquer lugar do Japão. Alguns bairros, como Arashiyama e Shibuya, têm mapa próprio. O app abre na última escolhida, com os lugares em ordem de distância. A vista 3D destaca em vinho os prédios das lojas da lista de compras; o botão "Ver em 2D" mostra o mapa plano. O número de cada pino é o mesmo da lista. O filtro "Perto de mim" mostra o banheiro, o konbini, o caixa eletrônico e a farmácia mais próximos, com a distância.
- **Clima**: embaixo do nome da cidade, a previsão de hoje (ou de amanhã, depois das 21h no Japão, ou do dia do roteiro que estiver na tela). Se for chover, o botão "Ver lugares cobertos" lista passeios abrigados. Sem internet, vale a última previsão guardada.
- **Compras**: dividida em setores (Skincare, Maquiagem, Cabelo, Farmácia, Papelaria, Eletrônicos, Roupa e Itens diferentes). Cada setor tem a sua lista e as lojas dele na cidade escolhida, com a mais próxima primeiro. O app sugere o setor de cada item, e dá para mudar. Os setores, as lojas de cada um e as palavras da sugestão estão em `data.js`.
- **Na loja**: conversor de ienes para reais, frases em japonês para mostrar ao vendedor, rótulos, produtos conhecidos e regras do tax free. Isso funciona sem internet, com a última cotação guardada. "Ler código de barras" usa a câmera e, com internet, mostra a ficha do produto quando existe e abre as avaliações no @cosme ou no Rakuten.
- **Roteiro**: opcional, para anotar dias e cidades.

São arquivos estáticos, sem compilação. Para testar no computador: `python3 -m http.server` e abra `http://localhost:8000`. No celular, a localização só funciona em um endereço `https`.

O roteiro e as compras ficam guardados só no aparelho. Em Roteiro, "Cópia dos meus dados" recupera uma cópia completa (substitui tudo) ou soma uma lista de compras à atual, se o texto tiver só `{"compras":[{"item":"...","loja":"...","nota":"...","setor":"Skincare"}]}` (o setor é opcional). As cidades e lojas conhecidas estão em `data.js`; os pinos são aproximados.

Teste: `node testes/teste.js` (precisa do Playwright; as respostas da internet são simuladas).

Fontes: Playfair Display nos títulos, Quicksand nos textos, Roboto Mono nos subtítulos e números, Nothing You Could Do (letra de mão) no resumo das compras (licença OFL), em `vendor`. O japonês e os nomes dentro do mapa usam outras fontes, porque essas não têm letras japonesas.

Relevo do Japão: `japao.webp`, feito por `testes/japao.js` com o contorno do Natural Earth (domínio público). As montanhas são ilustrativas, não medidas.

Mapa: MapLibre, three.js, OpenFreeMap e OpenStreetMap. Os prédios em 3D ficam em `mapa3d.js`: brancos e simples, menos os das lojas da lista, desenhados com andares, janelas e gente na calçada por `detalhes.js`. Esses detalhes, os carros e as pessoas são ilustrativos. Quando o mapa não informa a altura, ela é estimada, e os prédios em destaque aparecem mais altos que o real. `vendor/three.js` é um recorte do three.js 0.188.0, só com as partes importadas nesses dois arquivos. Buscas: Overpass e Nominatim. "Perto de mim" (`perto.js`) usa o OpenStreetMap e, nos caixas, mostra só os que costumam aceitar cartão de fora do Japão: Seven Bank, Correios e Aeon Bank. Previsão (`clima.js`): [Open-Meteo.com](https://open-meteo.com/), com licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), com as temperaturas arredondadas e a chuva resumida por período; só o centro da cidade é enviado, nunca a posição de quem usa. A lista de lugares cobertos fica em `clima.js` e, onde há menos de três, é completada com museus e aquários do OpenStreetMap. Cotação: Exchange Rate API, com Frankfurter de reserva. O conteúdo do guia fica em `guia.js`. Código de barras: zxing-wasm 3.1.9, em `vendor`, e fichas do Open Food Facts e Open Beauty Facts, em `codigo.js`.
