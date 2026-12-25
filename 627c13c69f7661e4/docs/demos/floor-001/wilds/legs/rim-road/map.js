// 外緣環路：出西北門往左，沿著城牆、經過湖邊，走到世界的邊緣，再沿著邊緣往北繞回里程石。
// 窄，人能走，車不能走。right 為正在路的右側（一開始是野外那一側，到了邊緣是天空的反面）。
import { ellipseMask, smoothstep } from '../../lib/math.js';

export const RIM = 5000; // 地到這裡為止
export const PILLAR = { x: -4095, y: -2736, radius: 21 }; // 撐著上一層的柱子，跟 places/horizon.js 同一根

export const MAP = {
  road: [
    [-1893, -2213],
    [-1990, -2270],
    [-2154, -2428],
    [-2368, -2650],
    [-2576, -2950],
    [-2734, -3255],
    [-2860, -3425],
    [-3130, -3500],
    [-3400, -3460],
    [-3637, -3365],
    [-3816, -3160],
    [-3942, -2978],
    [-4000, -2850],
    [-4048, -2712],
    [-4118, -2640],
    [-4205, -2590],
    [-4288, -2450],
    [-4345, -2330],
    [-4240, -2170],
    [-3900, -1960],
    [-3440, -1740],
    [-3060, -1540],
    [-2740, -1425],
  ],
  winding: 7,
  isFootpath: true, // 窄窄的一條，沒有車轍
  planLength: 5000,
  grasses: [1, 0.25, 0.6], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 2, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -4560, y: -4120, width: 2960, height: 2960, cell: 4 },
  lake: 'west-lake',
  roadside: ['stile', 'chair', 'cairn', 'pole', 'camp', 'doorway', 'boat', 'shrine'], // 空的地方放哪幾種小東西，見 places/roadside.js
  stops: [
    { id: 'gate', plan: 0, name: '西北門外的側路' },
    { id: 'swallows', plan: 520, name: '有洞的城牆' },
    { id: 'mason', plan: 860, name: '給燕子的門牌' },
    { id: 'shore', plan: 1330, name: '湖的盡頭' },
    { id: 'lean', plan: 1800, name: '草往回倒的地方' },
    { id: 'cliff', plan: 2210, name: '外環雲崖' },
    { id: 'bolt', plan: 2560, name: '一顆螺絲' },
    { id: 'pillar', plan: 2870, name: '撐著天的柱子' },
    { id: 'hover', plan: 3130, name: '停在半空的鳥' },
    { id: 'sunset', plan: 3340, name: '看太陽下去的地方' },
    { id: 'parade', plan: 3770, name: '排隊的毛蟲' },
    { id: 'field', plan: 4200, name: '西野' },
    { id: 'hares', plan: 4590, name: '草會動的地方' },
    { id: 'milestone', plan: 4950, name: '回到里程石' },
  ],
  spots: beside => ({
    gate: { x: -1850, y: -2260, tx: -0.676, ty: 0.737 },
    swallows: beside('swallows', 0, 0),
    mason: beside('mason', 0, 0),
    shore: beside('shore', 0, 0),
    cliff: beside('cliff', 0, 0),
    hats: beside('cliff', 16, 7),
    vane: beside('cliff', -14, -20),
    bolt: beside('bolt', 0, -24),
    pillar: { ...PILLAR, tx: 0, ty: 1 },
    hover: beside('hover', 0, -26),
    sunset: beside('sunset', 0, -11),
    parade: beside('parade', 0, 0),
    'west-field': beside('field', 0, 0),
    hares: beside('hares', 0, 14),
    milestone: { x: -2700, y: -1415, tx: -0.57, ty: 0.82 },
  }),
  stream: null,
  waterWarning: '湖水在這裡變深了。',
  ridges: [
    { along: 760, height: 5, width: 60 },
    { along: 1500, height: 4, width: 60 },
    { along: 3500, height: 7, width: 70 },
    { along: 3980, height: 5, width: 60 },
  ],
  createRelief: () => ({
    heightAt(x, y) {
      const r = Math.hypot(x, y);
      // 邊緣高起來一道：走上去之前，看不到外面
      const isWestRim = ellipseMask(x, y, -3900, -3000, 1100, 1300);
      const brow = smoothstep(4740, 4850, r) * (1 - 0.35 * smoothstep(4930, 5000, r));
      return isWestRim * (11 * brow);
    },
    // 邊緣風大，不長樹
    keepsClear: (x, y) => Math.hypot(x, y) > 4640,
  }),
  clearings: [
    ['gate', 84],
    ['swallows', 40],
    ['shore', 60],
    ['cliff', 60],
    ['sunset', 60],
    ['milestone', 30],
  ],
  copses: [],
  quiet: null,
  field: null,
  surfaces: {
    mud: [],
    bare: [
      { spot: 'gate', inner: 8, outer: 26, strength: 0.85 },
      { spot: 'cliff', inner: 4, outer: 16, strength: 0.7 },
      { spot: 'hats', inner: 3, outer: 9, strength: 0.75 },
      { spot: 'bolt', inner: 4, outer: 13, strength: 0.8 },
      { spot: 'pillar', inner: 26, outer: 44, strength: 0.85 },
      { spot: 'sunset', inner: 2, outer: 7, strength: 0.7 },
      { spot: 'milestone', inner: 2, outer: 8, strength: 0.6 },
    ],
  },
  hollows: [],
  flats: [
    ['hats', 7],
    ['bolt', 9],
    ['pillar', 42],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['gate', 40],
    ['swallows', 46],
    ['cliff', 60],
    ['pillar', 80],
    ['sunset', 40],
    ['milestone', 30],
  ],
  restStops: ['gate', 'cliff', 'sunset', 'milestone'],
  isInsideCity: false,
};
