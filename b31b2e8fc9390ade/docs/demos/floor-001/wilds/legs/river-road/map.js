// 外城的河：北門 → 橋上的市集 → 河港 → 繩子走的路 → 河掉進天空的地方 → 南端的望臺。
// 全程在城牆裡，路一直在河的西邊（過橋以後）。right 為正在路的右側，過橋以後是內城那一側，左邊是河。
import { fbm, smoothstep } from '../../lib/math.js';

export const RIM = 5000; // 地到這裡為止
export const PLAZA = { x: 0, y: -3500 }; // 內城以這裡為圓心，見 legs/outer-town/inner-city.js
export const WALL_RADIUS = 712;

export const MAP = {
  road: [
    [55, -1690],
    [62, -1800],
    [92, -1930],
    [120, -2060],
    [150, -2190],
    [230, -2320],
    [430, -2420],
    [680, -2520],
    [900, -2690],
    [1030, -2890],
    [1070, -3130],
    [1030, -3420],
    [950, -3700],
    [860, -3960],
    [720, -4190],
    [560, -4400],
    [450, -4590],
    [425, -4735],
    [410, -4860],
    [402, -4930],
    [366, -4962],
    [240, -4962],
    [110, -4942],
    [10, -4912],
    [-42, -4936],
    [-45, -4984],
  ],
  winding: 16,
  planLength: 4440,
  grasses: [0.45, 0.95, 0.9], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 6, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -760, y: -5240, width: 2360, height: 3760, cell: 4 },
  roadside: ['stile', 'doorway', 'chair', 'boat', 'hives', 'spring', 'pole', 'hay'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 960, to: 1060, side: 1, off: 8, away: 160 },
    { from: 1290, to: 1400, side: 1, off: 8, away: 200 },
    { from: 1730, to: 1840, side: 1, off: 8, away: 190 },
    { from: 2160, to: 2270, side: 1, off: 8, away: 210 },
    { from: 2600, to: 2680, side: 1, off: 8, away: 170 },
  ],
  stops: [
    { id: 'gate', plan: 0, name: '北門裡面' },
    { id: 'bridge', plan: 489, name: '橋上的市集' },
    { id: 'board', plan: 620, name: '今天的價錢' },
    { id: 'egg', plan: 860, name: '一次買一顆蛋的人' },
    { id: 'lots', plan: 1180, name: '還沒有人的地' },
    { id: 'port', plan: 1560, name: '河港' },
    { id: 'ropewalk', plan: 1980, name: '繩子走的路' },
    { id: 'quiet', plan: 2420, name: '聽不見鐘的地方' },
    { id: 'reeds', plan: 2860, name: '水變快的地方' },
    { id: 'bend', plan: 3280, name: '最後一條繩子' },
    { id: 'fall', plan: 3960, name: '河沒有了' },
    { id: 'terrace', plan: 4395, name: '南端的望臺' },
  ],
  spots: beside => ({
    gate: { x: 60, y: -1674, tx: 0.301, ty: 0.954 }, // 門朝北，跟 legs/north-road 同一座
    bridge: beside('bridge', 0, 0),
    board: beside('board', 0, 6),
    scribe: beside('board', -9, 5.4),
    scale: beside('board', 9, -6.5),
    egg: beside('egg', 0, 0),
    lots: beside('lots', 0, 14),
    port: beside('port', 0, -8),
    ropewalk: beside('ropewalk', 0, 9),
    quiet: beside('quiet', 0, -14),
    bend: beside('bend', 0, 0),
    fall: { x: 400, y: -4968, tx: 0.72, ty: -0.69 }, // 長椅，面對河口
    terrace: beside('terrace', 0, 0),
  }),
  // 從北大路旁邊那條河接過來，進城以後橫過一次路，最後流出世界的邊
  stream: {
    extra: 5,
    startLevel: 9.9,
    drop: 0.0016,
    flow: 1.0,
    points: [
      [-190, -1700],
      [-198, -1800],
      [-160, -1920],
      [-60, -2040],
      [60, -2110],
      [170, -2160],
      [260, -2212],
      [358, -2269],
      [461, -2375],
      [580, -2408],
      [737, -2505],
      [833, -2585],
      [939, -2680],
      [970, -2761],
      [1025, -2839],
      [1100, -2984],
      [1083, -3132],
      [1095, -3285],
      [1044, -3434],
      [1042, -3550],
      [1000, -3683],
      [929, -3802],
      [900, -3956],
      [806, -4075],
      [751, -4209],
      [629, -4326],
      [583, -4419],
      [525, -4535],
      [461, -4624],
      [464, -4729],
      [452, -4854],
      [440, -4905],
      [424, -4982],
    ],
  },
  waterWarning: '水比看起來深。',
  ridges: [
    { along: 1180, height: 1.6, width: 60, reach: 120 },
    { along: 2420, height: 2.6, width: 70, reach: 150 },
    { along: 3560, height: 2.2, width: 70, reach: 120 },
  ],
  createRelief: () => ({
    // 城裡是平的，出了街才有一點起伏；快到邊緣的地方往外低下去，遠遠就看得到天空
    heightAt(x, y, city) {
      if (city > 1.03) return 0;
      const toEdge = RIM - Math.hypot(x, y);
      return (fbm(x / 210, y / 210, 91) - 0.5) * 4 + (fbm(x / 60, y / 60, 92, 2) - 0.5) * 0.9 - 2.4 * (1 - smoothstep(5, 120, toEdge));
    },
    keepsClear: (x, y) => Math.hypot(x, y) > 4800,
  }),
  clearings: [
    ['gate', 60],
    ['bridge', 60],
    ['board', 50],
    ['scale', 30],
    ['egg', 40],
    ['lots', 60],
    ['port', 80],
    ['bend', 34],
    ['fall', 70],
    ['terrace', 90],
  ],
  copses: [],
  trees: [{ spot: 'quiet', kind: 'oak', scale: 1.7 }], // 掛鞦韆的那一棵
  quiet: null,
  field: null,
  surfaces: {
    mud: [{ spot: 'bend', inner: 2, outer: 9, strength: 0.5 }],
    bare: [
      { spot: 'gate', inner: 12, outer: 26, strength: 0.9 },
      { spot: 'port', inner: 26, outer: 48, strength: 0.95 },
      { spot: 'lots', inner: 14, outer: 34, strength: 0.75 },
      { spot: 'quiet', inner: 2, outer: 8, strength: 0.6 },
      { spot: 'fall', inner: 4, outer: 13, strength: 0.8 },
      { spot: 'terrace', inner: 12, outer: 26, strength: 0.9 },
    ],
  },
  // 石板鋪到老先生家門口。再過去的房子蓋得比石板快
  paving: [
    { from: 0, to: 560, half: 8.5 },
    { from: 560, to: 700, half: 17 },
    { from: 700, to: 905, half: 8 },
    { from: 1500, to: 1630, half: 9 },
    { from: 4340, to: 4440, half: 12 },
  ],
  // 車越來越少：聽不見鐘的地方開始，車轍慢慢變淡；過了最後一條繩子，只剩一條人走的小徑（數字是地圖的 y）
  narrows: [-3560, -4500],
  hollows: [],
  flats: [
    ['board', 34],
    ['terrace', 16],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,

  safeAreas: [['gate', 6000]],
  restStops: ['gate', 'board', 'port', 'quiet', 'terrace'],
  isInsideCity: true,
};
