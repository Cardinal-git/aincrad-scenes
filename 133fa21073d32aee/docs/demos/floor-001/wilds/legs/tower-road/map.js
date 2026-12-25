// 托爾巴納北門到塔門：樹蓋住整條路，走到一半鳥就不叫了。right 為正在路的右側（東側）。
import { fbm, lerp, smoothstep } from '../../lib/math.js';

const FLOOR_WIDTH = [
  [0, 70],
  [120, 34],
  [300, 60],
  [420, 200],
];
function widthAt(along) {
  const next = FLOOR_WIDTH.findIndex(([at]) => at > along);
  if (next <= 0) return FLOOR_WIDTH.at(next < 0 ? -1 : 0)[1];
  const [[a, from], [b, to]] = [FLOOR_WIDTH[next - 1], FLOOR_WIDTH[next]];
  return lerp(from, to, (along - a) / (b - a));
}

export const MAP = {
  road: [
    [576, 3138],
    [600, 3215],
    [700, 3300],
    [850, 3420],
    [905, 3570],
    [810, 3780],
    [560, 3890],
    [340, 4030],
    [390, 4210],
    [330, 4400],
    [120, 4500],
    [0, 4580],
    [0, 4655],
  ],
  winding: 16,
  isThickWood: true, // 畫質見 view/quality.js
  planLength: 2120,
  grasses: [0.5, 0.9, 0.5], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 3, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -460, y: 2880, width: 1640, height: 2100, cell: 4 },
  roadside: ['stile', 'camp', 'trunk', 'cairn', 'game', 'doorway', 'pole', 'shrine'], // 空的地方放哪幾種小東西，見 places/roadside.js
  // 舊田的界牆：沿路走一段，再往原野裡轉。side 1 是右邊，見 places/old-walls.js
  oldWalls: [
    { from: 130, to: 230, side: 1, off: 8, away: 180 },
    { from: 330, to: 420, side: -1, off: 8, away: 190 },
  ],
  roadOaks: [[85, 5.2, 1.31, 1.65], [124, -5.45, 1.31, 1.12]],
  stops: [
    { id: 'north', plan: 0, name: '托爾巴納北門' },
    { id: 'canopy', plan: 560, name: '林道入口' },
    { id: 'clappers', plan: 770, name: '掛木片的樹' },
    { id: 'crossing', plan: 980, name: '有誰走過的路口' },
    { id: 'mender', plan: 1240, name: '補過的路' },
    { id: 'shade', plan: 1620, name: '塔影線' },
    { id: 'camp', plan: 1830, name: '塔前的營地' },
    { id: 'gate', plan: 2098, name: '塔門' },
  ],
  spots: beside => ({
    town: { x: 560, y: 3030, tx: 0, ty: 1 },
    north: beside('north', 0, 0),
    clappers: beside('clappers', 0, -5.5),
    crossing: beside('crossing', 0, 0),
    cave: beside('crossing', 30, 92),
    mender: beside('mender', 0, -3.6),
    camp: beside('camp', 4, 15),
    moss: beside('camp', 118, -30),
    gate: { x: 0, y: 4649, tx: 0, ty: 1 },
    yard: { x: 0, y: 4627, tx: 0, ty: 1 },
    clapper0: beside('clappers', 0, -5.2),
    clapper1: beside('clappers', 9, -6.6),
    clapper2: beside('clappers', 17, -5.0),
  }),
  stream: null,
  waterWarning: '',
  ridges: [
    { along: 520, height: 7, width: 60 },
    { along: 860, height: 9, width: 66 },
    { along: 1120, height: 6, width: 56 },
    { along: 1430, height: 10, width: 74 },
    { along: 1740, height: 5, width: 54 },
  ],
  createRelief({ nearestOnRoad }) {
    return {
      heightAt(x, y) {
        // 鎮北邊的山腳，和谷道那一段看到的一樣；進了林子就平下來
        if (y > 3560) return 0;
        const { along, distance } = nearestOnRoad(x, y);
        const basin = Math.hypot((x - 640) / 262, (y - 3022) / 186);
        const width = widthAt(along);
        const wall = smoothstep(width, width + 180, distance) * smoothstep(0.92, 1.55, basin) * (1 - smoothstep(3330, 3560, y));
        return wall * 92 * (0.72 + 0.56 * fbm(x / 120, y / 120, 141, 3));
      },
    };
  },
  clearings: [
    ['town', 112],
    ['clappers', 3],
    ['cave', 13],
    ['mender', 7],
    ['camp', 21],
    ['moss', 9],
    ['yard', 46],
  ],
  copses: [],
  trees: [
    { spot: 'clapper0', kind: 'oak', scale: 1.35 },
    { spot: 'clapper1', kind: 'oak', scale: 1.5 },
    { spot: 'clapper2', kind: 'oak', scale: 1.3 },
    { spot: 'moss', kind: 'oak', scale: 2.5 }, // 長金色苔的老樹
  ],
  avenues: [{ from: 'canopy', to: 'shade', every: 10.5, right: 5.4, scale: 1.55 }],
  quiet: null,
  field: null,
  surfaces: {
    mud: [{ spot: 'mender', inner: 3, outer: 9, strength: 0.7 }],
    bare: [
      { spot: 'town', inner: 18, outer: 66, strength: 0.6 },
      { spot: 'crossing', inner: 2, outer: 8, strength: 0.7 },
      { spot: 'cave', inner: 3, outer: 10, strength: 0.8 },
      { spot: 'camp', inner: 7, outer: 17, strength: 0.85 },
      { spot: 'yard', inner: 16, outer: 40, strength: 0.8 },
    ],
  },
  hollows: [],
  flats: [
    ['town', 104],
    ['camp', 18],
    ['moss', 8],
    ['yard', 44],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['town', 118],
    ['clappers', 16],
    ['mender', 26],
    ['camp', 44],
    ['moss', 14],
    ['yard', 46],
  ],
  restStops: ['north', 'mender', 'camp', 'gate'],
  isInsideCity: false,
  // 塔就在眼前：不再是一片剪影
  isTowerNear: true,
};
