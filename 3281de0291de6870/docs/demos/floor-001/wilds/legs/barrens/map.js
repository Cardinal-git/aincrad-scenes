// 荒野：從最後一棵樹走過乾掉的湖，到谷口村西口。right 為正在路的右側（南側）。
import { ellipseMask, fbm, smoothstep } from '../../lib/math.js';

// 湖原本在這裡。岸是一階一階的：水退的時候，每一階停過一陣子
export const LAKE = { x: -900, y: 2590, rx: 560, ry: 360, depth: 9, steps: 5 };
const shore = (x, y) => Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry) + 0.16 * (fbm(x / 150, y / 150, 171, 2) - 0.5);
// 0 在岸上，1 在湖底；中間分成一階一階
export function sunken(x, y) {
  const deep = 1 - smoothstep(0.62, 1.02, shore(x, y));
  const step = deep * LAKE.steps;
  const whole = Math.floor(step);
  return (whole + smoothstep(0.55, 1, step - whole)) / LAKE.steps;
}

export const MAP = {
  road: [
    [-1650, 2330],
    [-1500, 2440],
    [-1330, 2540],
    [-1120, 2610],
    [-900, 2580],
    [-740, 2430],
    [-690, 2230],
    [-650, 2060],
    [-500, 1965],
    [-340, 1985],
    [-220, 2110],
    [-90, 2290],
    [82, 2374],
  ],
  winding: 14,
  planLength: 2200,
  grasses: [1, 0.2, 0.3], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 1, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -1900, y: 1760, width: 2280, height: 1280, cell: 4 },
  roadside: ['cairn', 'doorway', 'pole'], // 空的地方放哪幾種小東西，見 places/roadside.js
  roadsideSkips: ['furrows', 'listen'], // 中間那一段真的什麼都沒有
  stops: [
    { id: 'edge', plan: 0, name: '樹停下來的地方' },
    { id: 'terraces', plan: 285, name: '一階一階的地' },
    { id: 'jetty', plan: 520, name: '沒有水的碼頭' },
    { id: 'furrows', plan: 860, name: '滾出來的路' },
    { id: 'nothing', plan: 1210, name: '什麼都沒有的地方' },
    { id: 'listen', plan: 1590, name: '聽得見水的地方' },
    { id: 'sticks', plan: 1990, name: '滿出來的木桶' },
    { id: 'valley', plan: 2184, name: '谷口村西口' },
  ],
  spots: beside => ({
    last: beside('edge', 4, 7),
    jetty: beside('jetty', 0, 25),
    pool: beside('jetty', 22, 29), // 湖原本最深的地方，船就停在這裡
    furrows: beside('furrows', 0, 0),
    stuck: beside('furrows', 20, 13),
    wolf: beside('nothing', 60, 92),
    listen: beside('listen', 0, 4.5),
    sticks: beside('sticks', 0, 3.6),
    valley: { x: 150, y: 2392, tx: 0, ty: 1 },
  }),
  trees: [{ spot: 'last', kind: 'oak', scale: 1.5 }],
  stream: null,
  waterWarning: '',
  ridges: [{ along: 1800, height: 6, width: 60 }],
  createRelief({ SPOTS }) {
    const { valley } = SPOTS;
    const hill = (x, y, dx, dy, rx, ry, height) => ellipseMask(x, y, valley.x + dx, valley.y + dy, rx, ry) * height;
    return {
      // 谷口村邊的兩座山腳和沼堤那一段一樣（legs/marsh/map.js）；湖底一階一階往下
      heightAt: (x, y) =>
        hill(x, y, -330, 210, 290, 330, 74) +
        hill(x, y, 350, 230, 300, 340, 82) +
        hill(x, y, -560, -120, 260, 300, 30) -
        LAKE.depth * sunken(x, y),
    };
  },
  clearings: [
    ['last', 26],
    ['sticks', 12],
    ['valley', 62],
  ],
  copses: [],
  quiet: null,
  field: null,
  dryland: { x: -800, y: 2400, rx: 800, ry: 640 }, // 荒野：草幾乎不長，地是裂的
  surfaces: {
    mud: [],
    bare: [
      { spot: 'jetty', inner: 3, outer: 12, strength: 0.6 },
      { spot: 'sticks', inner: 2, outer: 7, strength: 0.8 },
      { spot: 'valley', inner: 12, outer: 40, strength: 0.75 },
    ],
  },
  hollows: [{ spot: 'pool', depth: 3.3, inner: 9, outer: 23 }],
  flats: [['valley', 58]],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['jetty', 30],
    ['sticks', 16],
    ['valley', 64],
  ],
  restStops: ['edge', 'jetty', 'valley'],
  isInsideCity: false,
};
