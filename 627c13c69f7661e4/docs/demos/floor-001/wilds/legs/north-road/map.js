// 北門到美黛：一條直直的大路，趕路的人和貨車走的。right 為正在路的右側（東側）。
import { IS_AFTER } from '../../play/era.js';

export const MAP = {
  road: [
    [60, -1674],
    [96, -1560],
    [170, -1400],
    [240, -1200],
    [226, -990],
    [150, -790],
    [140, -600],
    [196, -420],
    [150, -240],
    [104, -136],
  ],
  winding: 14,
  planLength: 1640,
  grasses: [1, 0.35, 0.9], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 6, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -340, y: -1920, width: 1040, height: 2040, cell: 4 },
  roadside: ['stile', 'cart', 'hay', 'pole', 'cairn', 'doorway'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 120, to: 215, side: -1, off: 8, away: 200 },
    { from: 420, to: 520, side: 1, off: 7.5, away: 180 },
    { from: 740, to: 850, side: -1, off: 8, away: 190 },
    { from: 1130, to: 1200, side: 1, off: 7.5, away: 180 },
    { from: 1400, to: 1500, side: -1, off: 7.5, away: 170 },
  ],
  roadOaks: [[1113, 11.7, 1.63, 3.1]],
  stops: [
    { id: 'gate', plan: 0, name: '北門' },
    { id: 'party', plan: 62, name: '湊隊伍的地方' },
    { id: 'signs', plan: 330, name: '很矮的牌子' },
    { id: 'hill', plan: 660, name: '斷輪坡' },
    { id: 'wide', plan: 1000, name: '被踩寬的路' },
    { id: 'watched', plan: 1290, name: '有誰在看的地方' },
    { id: 'medai', plan: 1610, name: '美黛南口' },
  ],
  spots: beside => ({
    gate: beside('gate', 0, 0),
    board: IS_AFTER ? beside('medai', -36, 5.2) : beside('party', 4, 5.2), // 頭目倒下以後，三浦把木板搬到美黛南口
    cairn: beside('hill', 6, -7),
    flower: beside('signs', 292, 3.1),
    pack: beside('watched', -60, 40),
    copse: beside('watched', -40, 88),
    medai: { x: 76, y: -73, tx: 0.975, ty: -0.22 },
  }),
  // 河在路的西邊，往南流進城裡
  stream: {
    extra: 7,
    startLevel: 7.4,
    flow: 0.9,
    points: [
      [63, 77],
      [8, 30],
      [-26, -32],
      [-30, -104],
      [-41, -211],
      [-59, -317],
      [-64, -461],
      [-39, -566],
      [-7, -669],
      [-20, -800],
      [-72, -960],
      [-122, -1150],
      [-150, -1350],
      [-172, -1560],
      [-190, -1720],
      [-196, -1770],
    ],
  },
  waterWarning: '河在這裡變深了。橋在美黛那邊。',
  ridges: [
    { along: 200, height: 6, width: 56 },
    { along: 480, height: 5, width: 54 },
    { along: 690, height: 15, width: 74 }, // 斷輪坡
    { along: 880, height: 4, width: 50 },
    { along: 1140, height: 7, width: 60 },
    { along: 1440, height: 6, width: 56 },
  ],
  createRelief: () => ({ heightAt: () => 0 }),
  clearings: [
    ['gate', 80],
    ['board', 14],
    ['cairn', 14],
    ['pack', 12],
    ['medai', 74],
  ],
  copses: [['copse', 24]],
  quiet: null,
  field: null,
  surfaces: {
    mud: [],
    bare: [
      { spot: 'gate', inner: 8, outer: 24, strength: 0.85 },
      { spot: 'board', inner: 3, outer: 8, strength: 0.9 },
      { spot: 'cairn', inner: 2, outer: 7, strength: 0.6 },
      { spot: 'medai', inner: 13, outer: 40, strength: 0.8 },
    ],
  },
  // 「被踩寬的路」：中間是跑的人，把路肩也踩禿了；走的人讓到兩邊，各踩出一條窄窄的
  treads: [
    { from: 880, to: 1230, right: 2.6, half: 1.35, amount: 0.62 },
    { from: 870, to: 1220, right: -2.5, half: 1.3, amount: 0.6 },
    { from: 890, to: 1111, right: 5.5, half: 0.58, amount: 1 }, // 到石座為止：走的人在那裡坐一下
    { from: 1142, to: 1270, right: 5.2, half: 0.54, amount: 1 },
    { from: 890, to: 1200, right: -5.2, half: 0.56, amount: 1 }, // 從乾草堆後面岔出去
  ],
  hollows: [],
  flats: [
    ['medai', 56],
    ['cairn', 8],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['gate', 34],
    ['board', 22],
    ['medai', 92],
  ],
  restStops: ['gate', 'party', 'hill', 'medai'],
  isInsideCity: false,
};
