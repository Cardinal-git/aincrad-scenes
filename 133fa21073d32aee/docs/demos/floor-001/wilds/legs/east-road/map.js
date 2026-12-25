// 霍倫卡到美黛的地圖：林子裡一公里半，忽然走出來，看見湖；再走一片高地，下到河邊，拉繩子過河。
// right 為正在路的右側（南側）。
import { ellipseMask } from '../../lib/math.js';
import { createLongHill } from '../../terrain/long-hill.js';

const LAKE_VIEW = { x: -400, y: 900 };

export const MAP = {
  road: [
    [-3099, 260],
    [-2960, 296],
    [-2770, 372],
    [-2550, 430],
    [-2240, 372],
    [-1980, 170],
    [-1720, 160],
    [-1470, 340],
    [-1220, 395],
    [-940, 268],
    [-600, 110],
    [-300, 26],
    [-26, -52],
  ],
  winding: 30, // 路左右彎多少公尺
  planLength: 3240,
  grasses: [0.9, 0.5, 0.6], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 5, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -3420, y: -860, width: 4080, height: 1760, cell: 4 },
  roadside: ['trunk', 'game', 'camp', 'shrine', 'pole', 'cairn', 'stile', 'chair', 'hay'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 1690, to: 1790, side: 1, off: 8, away: 200 },
    { from: 1900, to: 1965, side: -1, off: 7, away: 170 },
    { from: 2110, to: 2220, side: 1, off: 7.5, away: 180 },
    { from: 2480, to: 2580, side: -1, off: 8, away: 210 },
    { from: 2885, to: 2970, side: 1, off: 7.5, away: 160 },
  ],
  roadOaks: [[3448, -5.3, 1.28, 1.78], [3516, 5.35, 1.3, 4.17]],
  stops: [
    { id: 'horunka', plan: 0, name: '霍倫卡東口' },
    { id: 'rack', plan: 345, name: '採藥人的晾架' },
    { id: 'salt', plan: 740, name: '鹿的舔鹽石' },
    { id: 'log', plan: 1120, name: '空心的倒木' },
    { id: 'view', plan: 1500, name: '林盡' },
    { id: 'ring', plan: 1850, name: '牧人的石圈' },
    { id: 'blank', plan: 2210, name: '第二根里程石' },
    { id: 'hollow', plan: 2560, name: '無風的窪地' },
    { id: 'peat', plan: 2900, name: '泥炭田' },
    { id: 'ferry', plan: 3215, name: '渡口' },
  ],
  spots: beside => ({
    horunka: { x: -3150, y: 250, tx: 0, ty: 1 },
    rack: beside('rack', 0, -9),
    salt: beside('salt', 0, 28),
    stump: beside('salt', -20, 8), // 可以把劍靠著的樹樁
    log: beside('log', 0, 0),
    ravine: beside('log', 40, 26),
    glade: beside('salt', 190, -34),
    thicket: beside('log', -150, 30),
    edge: beside('view', -60, -26),
    view: beside('view', 0, 0),
    'view-rock': beside('view', 6, -7),
    ring: beside('ring', 0, -11),
    blank: beside('blank', 0, 6),
    hollow: beside('hollow', 0, 0),
    peat: beside('peat', 0, 26),
    'peat-hut': beside('peat', -26, 9),
    landing: beside('ferry', 0, 0),
    medai: { x: 76, y: -73, tx: 0.975, ty: -0.22 }, // 對岸
    shore: { x: -8, y: -56, tx: 0.975, ty: -0.22 },
    lane: { x: 22, y: -62, tx: 0.975, ty: -0.22 },
  }),
  // 河從湖流出來，繞過美黛，往南流進起點之鎮。寬二十幾公尺
  stream: {
    stop: 'ferry',
    extra: 9,
    flow: 0.7,
    startLevel: 9.5,
    path: [
      [-300, 392],
      [-215, 268],
      [-130, 140],
      [-62, 48],
      [-14, 24],
      [40, 21],
      [130, 10],
      [260, -24],
      [430, -40],
      [640, 10],
    ],
  },
  waterWarning: '水太深了。要過河，在渡口拉繩子。',
  lake: 'marsh-lake',

  ridges: [
    { along: 180, height: 5, width: 52, reach: 200 },
    { along: 560, height: 7, width: 58, reach: 240 },
    { along: 930, height: 9, width: 60, reach: 240 },
    { along: 1490, height: 31, width: 120, reach: 220 }, // 林盡是一道高起來的坎：站上去才看得到湖
    { along: 1700, height: 6, width: 52 },
    { along: 2030, height: 7, width: 60 },
    { along: 2390, height: 5.5, width: 56 },
    { along: 2740, height: 4.5, width: 56 },
    { along: 3070, height: 2.5, width: 50, reach: 220 },
  ],
  // 林盡到石圈是一片往下的開闊坡，湖和塔都在左前方；過了石圈，左邊起一道長崗把它們收起來，直到河邊才再看見水
  createRelief({ pointOnRoad, STOP_AT, SPOTS, TOWER, PLAN_SCALE }) {
    const from = pointOnRoad(STOP_AT.view + 12);
    const hill = createLongHill({
      line: [2060, 2200, 2400, 2700, 2950, 3150].map(plan => {
        const p = pointOnRoad(plan * PLAN_SCALE, -255);
        return [p.x, p.y];
      }),
      height: 47,
      gaps: [{ from, toward: LAKE_VIEW, width: 160 }],
    });
    const { hollow, ravine } = SPOTS;
    return {
      heightAt: (x, y) =>
        hill.heightAt(x, y) - ellipseMask(x, y, hollow.x, hollow.y, 120, 95) * 7 - ellipseMask(x, y, ravine.x, ravine.y, 46, 60) * 5,
      keepsClear: (x, y) => hill.isInSight(x, y, 2200),
    };
  },
  clearings: [
    ['horunka', 57],
    ['rack', 13],
    ['salt', 15],
    ['stump', 5],
    ['log', 11],
    ['glade', 19],
    ['view', 30],
    ['ring', 26],
    ['blank', 12],
    ['hollow', 60],
    ['peat', 46],
    ['peat-hut', 12],
    ['landing', 34],
    ['shore', 19],
    ['lane', 14],
    ['medai', 74],
  ],
  copses: [],
  quiet: null,
  calm: { stop: 'hollow', radius: 95 }, // 這裡沒有風
  field: null,
  surfaces: {
    mud: [{ spot: 'salt', inner: 2, outer: 6, strength: 0.7 }],
    bare: [
      { spot: 'horunka', inner: 9, outer: 30, strength: 0.8 },
      { spot: 'rack', inner: 4, outer: 9, strength: 0.75 },
      { spot: 'salt', inner: 2, outer: 6, strength: 0.7 },
      { spot: 'ring', inner: 5, outer: 13, strength: 0.8 },
      { spot: 'view', inner: 3, outer: 9, strength: 0.6 },
      { spot: 'peat', inner: 10, outer: 21, strength: 0.95 },
      { spot: 'landing', inner: 4, outer: 12, strength: 0.8 },
      { spot: 'peat-hut', inner: 3, outer: 9, strength: 0.8 },
      { spot: 'shore', inner: 3, outer: 9, strength: 0.7 },
      { spot: 'lane', inner: 3, outer: 17, strength: 0.5 },
      { spot: 'medai', inner: 13, outer: 40, strength: 0.8 },
    ],
  },
  hollows: [],
  flats: [
    ['horunka', 60],
    ['rack', 11],
    ['ring', 11],
    ['peat', 34],
    ['medai', 56],
    ['landing', 9],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['horunka', 56],
    ['rack', 14],
    ['view', 26],
    ['ring', 14],
    ['hollow', 60],
    ['landing', 40],
    ['medai', 110],
  ],
  restStops: ['horunka', 'rack', 'view', 'ring', 'ferry'],
  isInsideCity: false,
};
