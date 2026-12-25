// 谷口村到托爾巴納：兩座山夾出來的一條谷，風一直往北吹。鎮在谷裡最寬的地方，路從南門進、北門出。
// right 為正在路的右側（東側）。
import { ellipseMask, fbm, lerp, smoothstep } from '../../lib/math.js';

const TOWN = { x: 560, y: 3030 };
// 沿路每一段，谷底離路多遠才開始往上：[第幾公尺, 公尺]
const FLOOR_WIDTH = [
  [0, 60],
  [130, 40],
  [215, 9.5],
  [390, 9],
  [455, 20],
  [560, 22],
  [680, 70],
  [1000, 90],
];
// 從谷底到山頂要多寬：越小越陡
const STEEPNESS = [
  [0, 150],
  [130, 90],
  [215, 34],
  [390, 34],
  [455, 62],
  [570, 62],
  [700, 180],
];
function valueAlong(table, along) {
  const next = table.findIndex(([at]) => at > along);
  if (next <= 0) return table.at(next < 0 ? -1 : 0)[1];
  const [[a, from], [b, to]] = [table[next - 1], table[next]];
  return lerp(from, to, (along - a) / (b - a));
}

export const MAP = {
  road: [
    [150, 2452],
    [165, 2540],
    [95, 2660],
    [215, 2790],
    [390, 2850],
    [520, 2925],
    [556, 3000],
    [560, 3060],
    [576, 3136],
  ],
  winding: 5,
  planLength: 960,
  grasses: [0.4, 0.8, 0.7], // 乾草帶、濕草、花，各有多少（0～1）
  passers: 2, // 路上同時最多幾個走過去的人，見 people/passers.js
  box: { x: -380, y: 2160, width: 1680, height: 1280, cell: 4 },
  roadside: ['cairn', 'spring', 'pole', 'shrine'], // 空的地方放哪幾種小東西，見 places/roadside.js
  stops: [
    { id: 'village', plan: 0, name: '谷口村北口' },
    { id: 'pass', plan: 300, name: '最窄的谷口' },
    { id: 'echo', plan: 505, name: '回音壁' },
    { id: 'first-mill', plan: 700, name: '第一座風車' },
    { id: 'plaza', plan: 862, name: '托爾巴納' },
    { id: 'north', plan: 950, name: '托爾巴納北門' },
  ],
  spots: beside => ({
    village: { x: 150, y: 2392, tx: 0, ty: 1 },
    scratch: beside('pass', 0, 11),
    echo: beside('echo', 0, 9),
    'first-mill': beside('first-mill', 0, -24),
    town: { ...TOWN, tx: 0, ty: 1 },
    farm: { x: 716, y: 3004, tx: -1, ty: 0 },
    pasture: { x: 684, y: 3052, tx: 0, ty: 1 },
    north: beside('north', 0, 0),
    ledge: beside('pass', 10, 46),
  }),
  // 農家旁邊的小溪，從北邊的山腳下來
  stream: {
    extra: -1,
    flow: 1.5,
    points: [
      [838, 3270],
      [792, 3190],
      [752, 3110],
      [738, 3040],
      [742, 2980],
      [770, 2900],
      [838, 2830],
      [940, 2770],
    ],
  },
  waterWarning: '溪邊的石頭很滑。繞過去吧。',
  ridges: [],
  createRelief({ SPOTS, nearestOnRoad }) {
    const { village } = SPOTS;
    const hill = (x, y, dx, dy, rx, ry, height) => ellipseMask(x, y, village.x + dx, village.y + dy, rx, ry) * height;
    return {
      heightAt(x, y) {
        // 村子這一頭，和沼堤那一段看到的是同樣的山
        const gate = hill(x, y, -330, 210, 290, 330, 74) + hill(x, y, 350, 230, 300, 340, 82) + hill(x, y, -560, -120, 260, 300, 30);
        const { along, distance } = nearestOnRoad(x, y);
        const basin = Math.hypot((x - 640) / 262, (y - 3022) / 186); // 鎮和牧草地
        const width = valueAlong(FLOOR_WIDTH, along);
        const steep = valueAlong(STEEPNESS, along);
        const wall =
          smoothstep(width, width + steep, distance) * smoothstep(0.92, 1.55, basin) * smoothstep(2430, 2560, y + 0.12 * distance);
        const crags = 0.72 + 0.56 * fbm(x / 120, y / 120, 141, 3);
        const steps = (fbm(x / 26, y / 26, 143, 2) - 0.5) * 13 * wall; // 岩壁不是平的
        return Math.max(gate * (1 - smoothstep(2560, 2700, y)), wall * 92 * crags + steps);
      },
    };
  },
  clearings: [
    ['village', 62],
    ['scratch', 16],
    ['echo', 14],
    ['first-mill', 26],
    ['town', 112],
    ['farm', 44],
    ['pasture', 30],
  ],
  copses: [],
  quiet: null,
  field: null,
  surfaces: {
    mud: [{ spot: 'farm', inner: 2, outer: 9, strength: 0.5 }],
    bare: [
      { spot: 'village', inner: 9, outer: 34, strength: 0.75 },
      { spot: 'scratch', inner: 2, outer: 9, strength: 0.7 },
      { spot: 'echo', inner: 2, outer: 8, strength: 0.8 },
      { spot: 'first-mill', inner: 5, outer: 13, strength: 0.7 },
      { spot: 'town', inner: 18, outer: 66, strength: 0.6 },
      { spot: 'farm', inner: 6, outer: 20, strength: 0.6 },
    ],
  },
  // 鎮裡的主街鋪石板
  paving: [
    { from: 762, to: 946, half: 4.2 },
    { from: 842, to: 880, half: 15 },
  ],
  hollows: [],
  flats: [
    ['village', 48],
    ['first-mill', 14],
    ['town', 104],
    ['farm', 26],
  ],
  animalPaths: [],
  animalsKeepToRoadAt: null,
  safeAreas: [
    ['village', 80],
    ['first-mill', 40],
    ['town', 118],
    ['farm', 60],
    ['pasture', 40],
  ],
  restStops: ['village', 'first-mill', 'plaza'],
  isInsideCity: false,
  hasStreets: true, // 筆電的草少一點，見 view/quality.js
};
