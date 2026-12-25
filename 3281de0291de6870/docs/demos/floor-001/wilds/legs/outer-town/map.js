// 外城西半的地圖：內城便門 → 牆根巷 → 工坊街 → 水渠 → 公有草地 → 農地 → 西北門。只有數字。
// right 為正在路的右側（東北側）。整段都在起點之鎮的外城牆裡，地是平的，只有一點起伏。
import { ellipseMask, fbm } from '../../lib/math.js';

// 外城的牆少了這一段：[起, 迄]
export const WALL_GAP = [
  { x: -2179, y: -2501 },
  { x: -2248, y: -2569 },
];

export const MAP = {
  road: [
    [-560, -3060],
    [-650, -2935],
    [-800, -2790],
    [-985, -2690],
    [-1240, -2705],
    [-1470, -2790],
    [-1740, -2806],
    [-1955, -2715],
    [-2052, -2560],
    [-2000, -2425],
    [-1900, -2372],
    [-1822, -2330],
    [-1842, -2272],
  ],
  winding: 57, // 路左右彎多少公尺
  planLength: 2640,
  grasses: [0.6, 0.6, 0.9], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 5, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -2700, y: -3420, width: 2300, height: 1480, cell: 4 },
  roadside: ['hay', 'scarecrow', 'stile', 'hives', 'doorway', 'spring', 'chair', 'cart', 'shrine'], // 空的地方放哪幾種小東西，見 places/roadside.js
  stops: [
    { id: 'postern', plan: 0, name: '內城的便門' },
    { id: 'alley', plan: 120, name: '牆根巷' },
    { id: 'well', plan: 400, name: '巷尾的井' },
    { id: 'workshops', plan: 640, name: '工坊街' },
    { id: 'canal', plan: 905, name: '水渠' },
    { id: 'green', plan: 1190, name: '公有草地' },
    { id: 'bench', plan: 1480, name: '草坡上的長椅' },
    { id: 'farmhouse', plan: 1800, name: '六個人的家' },
    { id: 'plot', plan: 2178, name: '合租的田' },
    { id: 'wall', plan: 2330, name: '沒砌完的牆' },
    { id: 'gate', plan: 2615, name: '西北門' },
  ],
  spots: beside => {
    const gate = { x: -1850, y: -2260, tx: -0.676, ty: 0.737 }; // 門朝西北
    return {
      postern: beside('postern', 0, 0),
      soup: beside('alley', 6, -8.5),
      crates: beside('alley', -34, 3.7),
      well: beside('well', 0, 7.5),
      hopscotch: beside('well', 26, -5.2),
      tailor: beside('workshops', -34, 8.2),
      leather: beside('workshops', 4, -8.2),
      wheelwright: beside('workshops', 42, 8.6),
      canal: beside('canal', 0, 0),
      washing: beside('canal', -5.4, 15),
      green: beside('green', 0, -34),
      'goat-rest': beside('green', 30, 38),
      bench: beside('bench', 0, 9),
      farmhouse: beside('farmhouse', 0, 17),
      field: beside('plot', 0, -52),
      hut: beside('plot', -26, -17),
      oak: beside('plot', 9, -76),
      // 牆的缺口：兩頭是砌好的牆，見 WALL_GAP
      gap: { x: -2213, y: -2535, tx: 0.71, ty: 0.7 },
      'outside-gap': { x: -2300, y: -2440, tx: 0.71, ty: 0.7 },
      mason: { x: -2160, y: -2511, tx: 0.71, ty: 0.7 },
      gate,
    };
  },
  // 水渠：從北邊的高處引來，過橋，往南流進內城
  stream: {
    stop: 'canal',
    path: [
      [420, 60],
      [260, 30],
      [120, 8],
      [40, 0],
      [-40, 0],
      [-130, -6],
      [-280, -40],
      [-420, -90],
    ],
  },
  ridges: [
    { along: 780, height: 2.4, width: 46, reach: 150 },
    { along: 1370, height: 5.2, width: 66, reach: 210 },
    { along: 1960, height: 3.0, width: 50, reach: 150 },
    { along: 2450, height: 3.4, width: 50, reach: 180 },
  ],
  createRelief({ SPOTS }) {
    const { bench } = SPOTS;
    return {
      heightAt: (x, y, city) =>
        city < 1.03
          ? (fbm(x / 210, y / 210, 91) - 0.5) * 5 +
            (fbm(x / 60, y / 60, 92, 2) - 0.5) * 1.1 +
            ellipseMask(x, y, bench.x, bench.y, 70, 60) * 3.2
          : 0,
    };
  },
  clearings: [
    ['postern', 60],
    ['soup', 34],
    ['well', 26],
    ['tailor', 26],
    ['leather', 26],
    ['wheelwright', 26],
    ['washing', 12],
    ['green', 44],
    ['bench', 13],
    ['farmhouse', 26],
    ['field', 62],
    ['oak', 16],
    ['gap', 58],
    ['mason', 24],
    ['gate', 60],
  ],
  copses: [['goat-rest', 15]],
  trees: [{ spot: 'oak', kind: 'oak', scale: 2.05 }], // 一定要在那裡的樹
  quiet: null,
  field: { halfLength: 28, halfWidth: 33 },
  surfaces: {
    mud: [{ spot: 'washing', inner: 1, outer: 6, strength: 0.6 }],
    bare: [
      { spot: 'postern', inner: 14, outer: 30, strength: 0.9 },
      { spot: 'well', inner: 10, outer: 22, strength: 0.9 },
      { spot: 'bench', inner: 1.2, outer: 4, strength: 0.7 },
      { spot: 'farmhouse', inner: 6, outer: 16, strength: 0.9 },
      { spot: 'hut', inner: 2, outer: 6, strength: 0.8 },
      { spot: 'oak', inner: 3, outer: 9, strength: 0.85 },
      { spot: 'mason', inner: 5, outer: 15, strength: 0.85 },
      { spot: 'gap', inner: 5, outer: 18, strength: 0.6 },
      { spot: 'gate', inner: 16, outer: 40, strength: 0.95 },
    ],
  },
  // 內城牆腳到水渠是石板路；城門前也有一小片。過了水渠就是土路：石頭用到這裡剛好用完
  paving: [
    { from: 0, to: 345, half: 9 },
    { from: 345, to: 430, half: 18 },
    { from: 430, to: 868, half: 11.5 },
    { from: 2590, to: 2640, half: 13 },
  ],
  hollows: [],
  flats: [
    ['soup', 60],
    ['well', 40],
    ['leather', 90],
    ['farmhouse', 26],
    ['field', 46],
    ['gate', 46],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,

  safeAreas: [['postern', 5000]], // 白石頭的線外例外，見 line.js
  restStops: ['postern', 'well', 'farmhouse', 'gate'],
  isInsideCity: true,
  hasStreets: true, // 筆電的草少一點，見 view/quality.js
};
