// Mapa claro, em tons de maquete, com os dados do OpenFreeMap. Os prédios em 3D entram por cima (mapa3d.js).
const FONTE = 'openmaptiles';
const ESTILO = (() => {
  const larg = (a, b, c) => ['interpolate', ['exponential', 1.6], ['zoom'], 9, a, 14, b, 18, c], de = (...cs) => ['match', ['get', 'class'], cs, true, false];
  const via = (id, filtro, cor, w, extra = {}) => ({ id, type: 'line', source: FONTE, 'source-layer': 'transportation', filter: filtro, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cor, 'line-width': w }, ...extra });
  const GRANDES = ['motorway', 'trunk', 'primary', 'secondary'], MEDIAS = ['tertiary', 'minor'], nome = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
  const texto = (id, camada, filtro, tam, extra = {}) => ({ id, type: 'symbol', source: FONTE, 'source-layer': camada, filter: filtro, layout: { 'text-field': nome, 'text-font': ['Noto Sans Regular'], 'text-size': tam, ...extra }, paint: { 'text-color': '#4a4648', 'text-halo-color': '#f7f5f3', 'text-halo-width': 1.6 } });
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { [FONTE]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': '#ebe8e5' } },
      { id: 'mata', type: 'fill', source: FONTE, 'source-layer': 'landcover', filter: de('wood', 'grass'), paint: { 'fill-color': '#dcddd3' } },
      { id: 'parque', type: 'fill', source: FONTE, 'source-layer': 'park', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': '#dcddd3' } },
      { id: 'agua', type: 'fill', source: FONTE, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': '#bccbd3' } },
      { id: 'rio', type: 'line', source: FONTE, 'source-layer': 'waterway', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'line-color': '#bccbd3', 'line-width': larg(.5, 1.5, 6) } },
      via('caminho', de('path', 'pedestrian', 'service', 'track'), '#cfcac7', larg(0, 1, 7), { minzoom: 14 }),
      via('calcada-media', de(...MEDIAS), '#f8f6f4', larg(0, 4, 26), { minzoom: 12 }),
      via('calcada-grande', de(...GRANDES), '#f8f6f4', larg(1.6, 7, 42)),
      via('rua-media', de(...MEDIAS), '#a9a5a5', larg(0, 2.4, 17), { minzoom: 12 }),
      via('rua-grande', de(...GRANDES), '#8a8687', larg(.9, 4.6, 30)),
      via('faixa', de(...GRANDES), '#f1eeec', larg(0, .3, 1.2), { minzoom: 15.5, layout: {}, paint: { 'line-color': '#f1eeec', 'line-width': larg(0, .3, 1.2), 'line-dasharray': [10, 8] } }),
      via('trilho', de('rail', 'transit'), '#9b9698', larg(.5, 1.2, 3), { layout: {}, paint: { 'line-color': '#9b9698', 'line-width': larg(.5, 1.2, 3), 'line-dasharray': [4, 2] } }),
      { id: 'plantas', type: 'fill', source: FONTE, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#d3cecb' } },
      texto('nome-rua', 'transportation_name', de(...GRANDES, ...MEDIAS), 12, { 'symbol-placement': 'line' }),
      texto('nome-estacao', 'poi', ['all', de('railway'), ['match', ['get', 'subclass'], ['station', 'subway'], true, false]], 13, { 'text-font': ['Noto Sans Bold'] }),
      texto('nome-lugar', 'place', de('city', 'town', 'suburb', 'quarter', 'neighbourhood'), ['interpolate', ['linear'], ['zoom'], 9, 12, 15, 15]),
    ],
  };
})();
