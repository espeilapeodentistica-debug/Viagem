# Viagem Japão

App para usar no celular durante a viagem: mapa da cidade escolhida com a sua localização, lugares próximos e lista de compras que mostra se a loja existe na cidade.

- **Mapa**: toque no nome da cidade para escolher outra, no Japão em relevo, na lista ou de qualquer lugar do Japão. Alguns bairros, como Arashiyama e Shibuya, têm mapa próprio. O app abre na última escolhida, com os lugares em ordem de distância. A vista 3D destaca em vinho os prédios das lojas da lista de compras; o botão "Ver em 2D" mostra o mapa plano. O número de cada pino é o mesmo da lista. O filtro "Perto de mim" mostra o banheiro, o konbini, o caixa eletrônico e a farmácia mais próximos, com a distância.
- **Clima**: embaixo do nome da cidade, a previsão de hoje (ou de amanhã, depois das 21h no Japão, ou do dia do roteiro que estiver na tela). Se for chover, o botão "Ver lugares cobertos" lista passeios abrigados. Sem internet, vale a última previsão guardada.
- **Ícones**: desenhos próprios em traço de duas cores, na paleta do app, em `icones.js`. Cada um tem um só significado e não se repete.
- **Compras**: dividida em setores (Skincare, Maquiagem, Cabelo, Farmácia, Papelaria, Eletrônicos, Roupa e Itens diferentes). Cada setor tem a sua lista e as lojas dele na cidade escolhida, com a mais próxima primeiro. O app sugere o setor de cada item, e dá para mudar. Os setores, as lojas de cada um e as palavras da sugestão estão em `data.js`.
- **Na loja**: conversor de ienes para reais, frases em japonês para mostrar ao vendedor, rótulos, produtos conhecidos e regras do tax free. Isso funciona sem internet, com a última cotação guardada. "Ler código de barras" usa a câmera e, com internet, mostra a ficha do produto quando existe e abre as avaliações no @cosme ou no Rakuten.
- **Roteiro**: opcional, para anotar dias e cidades.
- **Viagem em família** (dentro de Roteiro): uma pessoa cria e as outras entram com um código ou pelo convite. O mapa e o roteiro ficam iguais no celular de todos, e a lista de compras continua só de cada um.
- **Usar sem internet** (dentro de Roteiro): o botão "Guardar mapa" baixa o mapa de uma cidade para o celular, com ruas, prédios e nomes, e as lojas da sua lista naquela cidade. O espaço usado aparece ao lado de cada cidade. O resto do app (roteiro, listas, frases, reservas) já abre sem sinal.
- **Reservas** (dentro de Roteiro): hotéis, passagens e ingressos com horário, código, print ou PDF. O toque no bilhete abre a tela para mostrar na entrada, com o código grande e o print. Abre sem internet.
- **Mala** (dentro de Roteiro): lista do que levar no inverno, em grupos, para marcar, acrescentar e tirar itens. Fica só no aparelho de cada pessoa.

São arquivos estáticos, sem compilação. Para testar no computador: `python3 -m http.server` e abra `http://localhost:8000`, ou `npx wrangler dev`, que inclui a viagem em família. No celular, a localização só funciona em um endereço `https`.

Sem viagem em família, o roteiro e as compras ficam guardados só no aparelho. Com ela, os dias, as cidades, os lugares adicionados, as visitas e os nomes também ficam no servidor (`servidor/viagem.js`), um Worker do Cloudflare com um banco para cada código. A lista de compras nunca é enviada. Quem tem o código vê e muda a viagem, então ele não deve ser publicado. O celular envia as mudanças e busca as dos outros a cada 30 segundos, com o app aberto; sem internet, elas esperam no aparelho. A parte do aparelho fica em `familia.js`.

O banco do servidor é criado na primeira publicação com `wrangler deploy`, pela linha `migrations` de `wrangler.jsonc`.

Em Roteiro, "Cópia dos meus dados" recupera uma cópia completa (substitui tudo; em uma viagem em família, só soma) ou soma uma lista de compras à atual, se o texto tiver só `{"compras":[{"item":"...","loja":"...","nota":"...","setor":"Skincare"}]}` (o setor é opcional). As cidades e lojas conhecidas estão em `data.js`; os pinos são aproximados.

As reservas ficam em um banco separado (`viagem-cofre`, no IndexedDB, em `cofre.js`), que não entra em "Cópia dos meus dados". A cópia delas é um arquivo .zip. Quando a viagem é compartilhada com a família, cada reserva só aparece para os outros se a pessoa marcar, o código só vai se ela marcar também, e os prints não vão. Páginas de PDF viram imagem no próprio celular, com o pdf.js 6.5.438 (`vendor/pdf`), baixado no primeiro uso.

Teste: `node testes/teste.js`, `node testes/reservas.js`, `node testes/mala.js`, `node testes/offline.js` e `node testes/familia.js` (o último usa o servidor de verdade com o SQLite do Node 22 ou mais novo; precisa do Playwright; as respostas da internet são simuladas).

Fontes: Playfair Display nos títulos, Quicksand nos textos, Roboto Mono nos subtítulos e números, Nothing You Could Do (letra de mão) no resumo das compras (licença OFL), em `vendor`. O japonês e os nomes dentro do mapa usam outras fontes, porque essas não têm letras japonesas.

Relevo do Japão: `japao.webp`, feito por `testes/japao.js` com o contorno do Natural Earth (domínio público). As montanhas são ilustrativas, não medidas.

Mapas guardados: `mapas.js` fica entre o MapLibre e a internet e usa primeiro o que está guardado. Ele respeita os limites do OpenFreeMap por download (3.000 blocos, 50 MB, 4 pedidos por vez, sempre começado pela pessoa); uma cidade usa de 50 a 361 blocos.

Mapa: MapLibre, three.js, OpenFreeMap e OpenStreetMap. Os prédios em 3D ficam em `mapa3d.js`: brancos e simples, menos os das lojas da lista, desenhados com andares, janelas e gente na calçada por `detalhes.js`. Esses detalhes, os carros e as pessoas são ilustrativos. Quando o mapa não informa a altura, ela é estimada, e os prédios em destaque aparecem mais altos que o real. `vendor/three.js` é um recorte do three.js 0.188.0, só com as partes importadas nesses dois arquivos. Buscas: Overpass e Nominatim. "Perto de mim" (`perto.js`) usa o OpenStreetMap e, nos caixas, mostra só os que costumam aceitar cartão de fora do Japão: Seven Bank, Correios e Aeon Bank. Previsão (`clima.js`): [Open-Meteo.com](https://open-meteo.com/), com licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), com as temperaturas arredondadas e a chuva resumida por período; só o centro da cidade é enviado, nunca a posição de quem usa. A lista de lugares cobertos fica em `clima.js` e, onde há menos de três, é completada com museus e aquários do OpenStreetMap. Cotação: Exchange Rate API, com Frankfurter de reserva. O conteúdo do guia fica em `guia.js`. Código de barras: zxing-wasm 3.1.9, em `vendor`, e fichas do Open Food Facts e Open Beauty Facts, em `codigo.js`.
