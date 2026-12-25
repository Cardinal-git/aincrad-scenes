// 美黛到谷口村：出村北，過水閘，一條堤繞著沼地走。沼裡有一條近路。
// right 為正在路的右側（東側）。
import { ellipseMask } from '../../lib/math.js';

const LEVEL = 9.4; // 沼的水面

// 近路：從插著劍的岔口進去，經過沉下去的村子、舊河道上的踏石、蘆葦窩，回到堤上
const SHORTCUT = [
  [318, 474],
  [286, 560],
  [240, 640],
  [226, 700],
  [230, 762],
  [231, 778],
  [240, 850],
  [286, 950],
  [330, 1060],
  [352, 1170],
  [398, 1326],
];

export const MAP = {
  road: [
    [120, -18],
    [150, 60],
    [176, 158],
    [222, 270],
    [306, 440],
    [420, 690],
    [545, 810],
    [668, 900],
    [735, 1030],
    [690, 1170],
    [545, 1272],
    [400, 1332],
    [300, 1440],
    [180, 1600],
    [120, 1790],
    [185, 1970],
    [130, 2150],
    [150, 2318],
  ],
  winding: 9,
  planLength: 2840,
  grasses: [0.55, 1, 0.5], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 5, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -360, y: -220, width: 1360, height: 2860, cell: 4 },
  roadside: ['reeds', 'pole', 'boat', 'chair', 'shrine', 'hay', 'stile', 'cart'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 20, to: 95, side: -1, off: 8, away: 150 },
    { from: 1770, to: 1860, side: 1, off: 8, away: 200 },
    { from: 2120, to: 2230, side: -1, off: 7.5, away: 190 },
    { from: 2500, to: 2600, side: 1, off: 8, away: 180 },
  ],
  stops: [
    { id: 'medai', plan: 0, name: '美黛北口' },
    { id: 'sluice', plan: 182, name: '水閘' },
    { id: 'fork', plan: 540, name: '插著劍的岔口' },
    { id: 'well', plan: 845, name: '枯井' },
    { id: 'wind', plan: 1125, name: '兩邊都是水的地方' },
    { id: 'patch', plan: 1385, name: '每天補的那一段' },
    { id: 'rejoin', plan: 1735, name: '近路回來的地方' },
    { id: 'half', plan: 2080, name: '第三根里程石' },
    { id: 'cows', plan: 2440, name: '牛先走' },
    { id: 'valley', plan: 2800, name: '谷口村' },
  ],
  spots: beside => ({
    medai: { x: 76, y: -73, tx: 0.975, ty: -0.22 },
    sluice: beside('sluice', 0, 0),
    sword: beside('fork', 0, -3.4), // 路邊插著的劍
    well: beside('well', 0, 6.2),
    wind: beside('wind', 0, 0),
    patch: beside('patch', 0, 0),
    half: beside('half', 0, 4.6),
    pasture: beside('cows', -10, 34),
    corral: beside('valley', -70, 30),
    valley: { x: 150, y: 2392, tx: 0, ty: 1 },
    drowned: { x: 190, y: 690, tx: 0, ty: 1 }, // 沉下去的村子
    pool: { x: 230.4, y: 770, tx: 0.06, ty: 0.998 }, // 踏石
    nest: { x: 352, y: 968, tx: 0.5, ty: 0.86 }, // 牠們睡覺的地方
    snare: { x: 262, y: 898, tx: 0.42, ty: 0.9 }, // 丟鉤繩的地方
    heronry: { x: 118, y: 860, tx: 0, ty: 1 },
  }),
  stream: {
    stop: 'sluice',
    extra: 5,
    startLevel: 9.1,
    flow: 0.9,
    path: [[190, 60], [110, 48], [40, 14], [0], [-60, -30], [-130, -90], [-190, -150], [-240, -230], [-262, -330], [-270, -420]],
  },
  waterWarning: '再過去水太深了。',
  lake: 'marsh-lake',

  marsh: {
    level: LEVEL,
    x: 396,
    y: 822,
    rx: 420,
    ry: 505,
    // 舊河道：從亮水一直到堤腳，走不過去，只有踏石那裡過得去
    channel: {
      points: [
        [40, 806],
        [130, 782],
        [231, 770],
        [320, 746],
        [396, 722],
        [440, 706],
      ],
      half: 3.4,
      depth: 2.4,
    },
    trail: SHORTCUT,
    open: [
      [206, 684, 27],
      [228, 664, 11],
      [352, 968, 6.6],
      [230, 770, 12],
      [262, 898, 7],
      [688, 1141, 8],
    ], // 不長蘆葦的地方：[x, y, 半徑]
  },
  sideTrails: [SHORTCUT],
  embankment: { from: 'sluice', to: 'rejoin', height: 1.9 },

  ridges: [
    { along: 1910, height: 5, width: 52, reach: 260 },
    { along: 2260, height: 7, width: 60, reach: 280 },
    { along: 2620, height: 5, width: 54, reach: 240 },
  ],
  createRelief({ SPOTS }) {
    const { valley } = SPOTS;
    const hill = (x, y, dx, dy, rx, ry, height) => ellipseMask(x, y, valley.x + dx, valley.y + dy, rx, ry) * height;
    // 谷口：村子北邊兩座山腳靠過來，中間留一道口
    return {
      heightAt: (x, y) =>
        hill(x, y, -330, 210, 290, 330, 74) + hill(x, y, 350, 230, 300, 340, 82) + hill(x, y, -560, -120, 260, 300, 30),
    };
  },
  clearings: [
    ['medai', 66],
    ['sluice', 16],
    ['sword', 12],
    ['well', 12],
    ['wind', 16],
    ['patch', 14],
    ['half', 12],
    ['pasture', 44],
    ['corral', 24],
    ['valley', 62],
  ],
  copses: [],
  quiet: null,
  field: null,
  surfaces: {
    mud: [{ spot: 'corral', inner: 4, outer: 10, strength: 0.8 }],
    bare: [
      { spot: 'medai', inner: 13, outer: 40, strength: 0.8 },
      { spot: 'sluice', inner: 3, outer: 9, strength: 0.7 },
      { spot: 'sword', inner: 1, outer: 4, strength: 0.7 },
      { spot: 'well', inner: 2, outer: 5, strength: 0.6 },
      { spot: 'patch', inner: 3, outer: 8, strength: 0.9 },
      { spot: 'nest', inner: 3, outer: 8, strength: 0.8 },
      { spot: 'corral', inner: 7, outer: 16, strength: 0.7 },
      { spot: 'valley', inner: 9, outer: 34, strength: 0.75 },
    ],
  },
  hollows: [],
  flats: [
    ['medai', 56],
    ['corral', 14],
    ['valley', 48],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['medai', 90],
    ['sluice', 26],
    ['well', 14],
    ['wind', 24],
    ['patch', 20],
    ['half', 16],
    ['corral', 30],
    ['valley', 70],
  ],
  restStops: ['medai', 'sluice', 'well', 'patch', 'half', 'valley'],
  isInsideCity: false,
};
