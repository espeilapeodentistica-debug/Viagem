// Mapa em tons de maquete branca, com os dados do OpenFreeMap. Os prédios em 3D entram por cima (mapa3d.js).
const FONTE = 'openmaptiles';
const ESTILO = (() => {
  const larg = (a, b, c) => ['interpolate', ['exponential', 1.6], ['zoom'], 9, a, 14, b, 18, c], de = (...cs) => ['match', ['get', 'class'], cs, true, false];
  const via = (id, filtro, cor, w, extra = {}) => ({ id, type: 'line', source: FONTE, 'source-layer': 'transportation', filter: filtro, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cor, 'line-width': w }, ...extra });
  const GRANDES = ['motorway', 'trunk', 'primary', 'secondary'], MEDIAS = ['tertiary', 'minor'], nome = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
  const texto = (id, camada, filtro, tam, extra = {}) => ({ id, type: 'symbol', source: FONTE, 'source-layer': camada, filter: filtro, layout: { 'text-field': nome, 'text-font': ['Noto Sans Regular'], 'text-size': tam, ...extra }, paint: { 'text-color': '#4b5462', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } });
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { [FONTE]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': '#eceff3' } },
      { id: 'mata', type: 'fill', source: FONTE, 'source-layer': 'landcover', filter: de('wood', 'grass'), paint: { 'fill-color': '#d8e6cd' } },
      { id: 'parque', type: 'fill', source: FONTE, 'source-layer': 'park', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': '#d8e6cd' } },
      { id: 'agua', type: 'fill', source: FONTE, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': '#93cfe2' } },
      { id: 'rio', type: 'line', source: FONTE, 'source-layer': 'waterway', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'line-color': '#93cfe2', 'line-width': larg(.5, 1.5, 6) } },
      via('caminho', de('path', 'pedestrian', 'service', 'track'), '#dde2e8', larg(0, 1, 7), { minzoom: 14 }),
      via('calcada-media', de(...MEDIAS), '#dbe0e7', larg(0, 4, 26), { minzoom: 12 }),
      via('calcada-grande', de(...GRANDES), '#dbe0e7', larg(1.6, 7, 42)),
      via('rua-media', de(...MEDIAS), '#ffffff', larg(0, 2.4, 17), { minzoom: 12 }),
      via('rua-grande', de(...GRANDES), '#ffffff', larg(.9, 4.6, 30)),
      via('faixa', de(...GRANDES), '#c9d0d9', larg(0, .3, 1.2), { minzoom: 15.5, layout: {}, paint: { 'line-color': '#c9d0d9', 'line-width': larg(0, .3, 1.2), 'line-dasharray': [10, 8] } }),
      via('trilho', de('rail', 'transit'), '#b3bbc6', larg(.5, 1.2, 3), { layout: {}, paint: { 'line-color': '#b3bbc6', 'line-width': larg(.5, 1.2, 3), 'line-dasharray': [4, 2] } }),
      { id: 'plantas', type: 'fill', source: FONTE, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#dfe3e9' } },
      texto('nome-rua', 'transportation_name', de(...GRANDES, ...MEDIAS), 12, { 'symbol-placement': 'line' }),
      texto('nome-estacao', 'poi', ['all', de('railway'), ['match', ['get', 'subclass'], ['station', 'subway'], true, false]], 13, { 'text-font': ['Noto Sans Bold'] }),
      texto('nome-lugar', 'place', de('city', 'town', 'suburb', 'quarter', 'neighbourhood'), ['interpolate', ['linear'], ['zoom'], 9, 12, 15, 15]),
    ],
  };
})();
