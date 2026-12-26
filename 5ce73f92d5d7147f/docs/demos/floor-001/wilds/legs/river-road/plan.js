// 外城的河：橋、碼頭、望臺的木板多高，房子在哪，哪一攤賣什麼。只有數字，不引用 three.js。
import { hash, lerp } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { registerDeck, registerHouses } from '../../places/floors.js';
import { LOW, StreetBuilder, doorsOf } from '../../places/street-rows.js';
import { SPOTS, STOP_AT, STREAM, distanceToStream, groundHeight, land, pointOnRoad } from '../../terrain/land.js';
import { PLAZA, RIM, WALL_RADIUS } from './map.js';

export { PLAZA, RIM, WALL_RADIUS };
const at = (stop, forward) => STOP_AT[stop] + forward;

// 路邊的一點，臉朝著路：forward 往路走，right 是面對路時的右手邊
export function besideRoad(along, right) {
  const p = pointOnRoad(along, right);
  const side = right > 0 ? 1 : -1;
  return { x: p.x, y: p.y, tx: -side * p.ty, ty: side * p.tx };
}
export const from = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});

// ---- 河：離哪一節最近、那裡的水多高、往哪流
export function riverAt(x, y) {
  let best = 0;
  let least = Infinity;
  STREAM.forEach(([sx, sy], i) => {
    const away = Math.hypot(sx - x, sy - y);
    if (away < least) [least, best] = [away, i];
  });
  return riverStep(best);
}
export function riverStep(i) {
  const k = Math.max(0, Math.min(STREAM.length - 1, i));
  const low = Math.max(0, Math.min(STREAM.length - 2, Math.floor(k)));
  const share = k - low;
  const [a, b] = [STREAM[low], STREAM[low + 1]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return {
    step: k,
    x: lerp(a[0], b[0], share),
    y: lerp(a[1], b[1], share),
    tx: (b[0] - a[0]) / long,
    ty: (b[1] - a[1]) / long,
    water: land().waterLevel[low],
  };
}

// ---- 橋：中間高、兩頭接著路。擺攤的人站在橋上，所以寬
const middle = pointOnRoad(STOP_AT.bridge);
export const BRIDGE = { x: middle.x, y: middle.y, tx: middle.tx, ty: middle.ty, reach: 22, half: 5.4, hump: 1.0 };
const bridgeEnds = [-1, 1].map(side => {
  const p = offsetFrom(BRIDGE, 0, side * BRIDGE.reach);
  return groundHeight(p.x, p.y);
});
export const bridgeHeight = along => {
  const share = along / BRIDGE.reach;
  return lerp(bridgeEnds[0], bridgeEnds[1], (share + 1) / 2) + BRIDGE.hump * (1 - share * share) + 0.04;
};
export function onBridge(x, y) {
  const [dx, dy] = [x - BRIDGE.x, y - BRIDGE.y];
  const along = dx * BRIDGE.tx + dy * BRIDGE.ty;
  const right = dx * BRIDGE.ty - dy * BRIDGE.tx;
  return Math.abs(along) <= BRIDGE.reach && Math.abs(right) < BRIDGE.half ? along : null;
}
registerDeck((x, y) => {
  const along = onBridge(x, y);
  return along === null ? null : bridgeHeight(along);
}, 'wood', [[[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]].map(([side, end]) => offsetFrom(BRIDGE, side * (BRIDGE.half + 0.06), end * (BRIDGE.reach + 0.06)))]);

// ---- 河港：伸進河裡的木碼頭、吊貨的架子、記帳的桌子
const { port } = SPOTS;
const river = riverAt(port.x, port.y);
export const WATER = river.water;
const across = Math.hypot(river.x - port.x, river.y - port.y);
export const PIER = {
  x: port.x,
  y: port.y,
  tx: (river.x - port.x) / across,
  ty: (river.y - port.y) / across,
  from: across - 15,
  to: across - 2.5, // 伸到河心前面一點
  half: 1.7,
  top: WATER + 1.15,
};
export const inPier = (x, y) => {
  const [dx, dy] = [x - PIER.x, y - PIER.y];
  return { along: dx * PIER.tx + dy * PIER.ty, right: dx * PIER.ty - dy * PIER.tx };
};
const pierStart = offsetFrom(PIER, 0, PIER.from - 3);
registerDeck((x, y) => {
  const { along, right } = inPier(x, y);
  if (Math.abs(right) > PIER.half || along < PIER.from - 3 || along > PIER.to) return null;
  const share = Math.min(1, (along - PIER.from + 3) / 3);
  return lerp(groundHeight(pierStart.x, pierStart.y), PIER.top, share);
}, 'wood', [[[-1, PIER.from - 3], [-1, PIER.to + 0.1], [1, PIER.to + 0.1], [1, PIER.from - 3]].map(([side, along]) => offsetFrom(PIER, side * (PIER.half + 0.1), along))]);
export const CRANE = { ...offsetFrom(PIER, 7.5, PIER.from - 1.5), tx: PIER.tx, ty: PIER.ty };
export const DESK = { ...offsetFrom(PIER, -7, PIER.from - 6), tx: -PIER.tx, ty: -PIER.ty }; // 臉朝著路
export const PORT_BELL = offsetFrom(PIER, -PIER.half + 0.1, PIER.from + 0.4);
export const DRIFTING = offsetFrom(PIER, 3.1, PIER.to - 3.4); // 有一只箱子一直在碼頭邊打轉

// ---- 繩子走的路：一條一百多公尺的長棚，沿著路
export const ROPEWALK = { from: at('ropewalk', -58), to: at('ropewalk', 58), right: 9.5, every: 10.5 };

// ---- 河邊幾個小小的下水處：兩三片木板、一艘划子。forward 是往下游，right 是路這一邊的岸
export const LANDINGS = [at('ropewalk', 190), at('quiet', 330), at('reeds', 60), at('bend', 190)].map(along => {
  const p = pointOnRoad(along);
  return riverAt(p.x, p.y);
});

// ---- 最後一條繩子：橫過河，攔住漂下來的東西
const last = riverAt(SPOTS.bend.x, SPOTS.bend.y);
export const CATCH = { ...last, half: 12.5 }; // forward 是往下游
export const CATCH_POST = { ...offsetFrom(CATCH, 13.4, 0), tx: CATCH.tx, ty: CATCH.ty }; // 靠路這一邊的樁
export const STARTS_AT = riverAt(BRIDGE.x, BRIDGE.y).step; // 紙船從橋下出發

// ---- 河流到這裡就沒有了
export const MOUTH = riverStep(STREAM.length - 1);

// ---- 望臺：一座石頭的半圓，伸出世界的邊
const terraceAngle = Math.atan2(SPOTS.terrace.y, SPOTS.terrace.x);
export const TERRACE = {
  x: Math.cos(terraceAngle) * (RIM - 13),
  y: Math.sin(terraceAngle) * (RIM - 13),
  tx: Math.cos(terraceAngle),
  ty: Math.sin(terraceAngle),
  radius: 24,
};
export const TERRACE_TOP = groundHeight(SPOTS.terrace.x, SPOTS.terrace.y) + 0.14;
export const onTerrace = (x, y, margin = 0) => Math.hypot(x - TERRACE.x, y - TERRACE.y) < TERRACE.radius - margin;
// 靠陸地的這一邊有一圈石裙，緩緩斜下去接到地面。wide：從正前方往兩邊幾弧度以後才有
const aroundTerrace = (angle, away) => offsetFrom(TERRACE, Math.sin(angle) * away, Math.cos(angle) * away);
function terraceEdge() {
  const { radius } = TERRACE;
  const front = Array.from({ length: 25 }, (_, i) => aroundTerrace(APRON.wide * (i / 12 - 1), radius + 0.1));
  return [aroundTerrace(-APRON.wide, radius + APRON.reach), ...front, aroundTerrace(APRON.wide, radius + APRON.reach)];
}
function apronEdge() {
  const sweep = Math.PI * 2 - APRON.wide * 2;
  return Array.from({ length: 21 }, (_, i) => aroundTerrace(APRON.wide + (sweep * i) / 20, TERRACE.radius + APRON.reach + 0.05));
}
export const APRON = { slope: 0.18, reach: 5, wide: 1.6 };
registerDeck((x, y) => {
  const [dx, dy] = [x - TERRACE.x, y - TERRACE.y];
  const out = Math.hypot(dx, dy) - TERRACE.radius;
  if (out <= 0) return TERRACE_TOP;
  const angle = Math.atan2(Math.abs(dx * TERRACE.ty - dy * TERRACE.tx), dx * TERRACE.tx + dy * TERRACE.ty);
  const height = TERRACE_TOP - APRON.slope * out;
  return out < APRON.reach && angle > APRON.wide && height > groundHeight(x, y) ? height : null;
}, 'road', [terraceEdge(), apronEdge()]);

// ---- 還沒有人的地：打了樁、拉了線
export const LOTS = [-34, -11, 12, 35].map((forward, i) => ({ ...besideRoad(at('lots', forward), 15), index: i, wide: 17, deep: 13 }));

// ---- 房子
const NAMED = [
  // 老先生的家：只有一扇窗亮著，門口兩把椅子
  {
    name: 'old-man',
    along: at('egg', 0),
    side: 1,
    setback: 6.4,
    ...LOW,
    porch: true,
    own: {
      form: 'half',
      chimney: 'crooked',
      style: { ground: 'plaster', groundColor: '#d8cbb0', groundFrame: 'plain', roof: 'thatch', roofColor: '#a8996c', cap: '#7f7049' },
    },
  },
  // 記帳人的家：窗子很大，因為要寫字
  {
    name: 'scribe-home',
    along: at('board', -30),
    side: 1,
    setback: 11,
    ...LOW,
    own: { form: 'dormers', style: { ground: 'stone', groundColor: '#c2b8a2', trim: '#8c9a92' } },
  },
  // 河港的三間倉庫
  ...[-29, -3, 23].map((forward, i) => ({
    name: `store-${i + 1}`,
    along: at('port', forward),
    side: 1,
    setback: 13,
    width: 9.2,
    depth: 10.2,
    wall: 4.4,
    rise: 3.4,
    own: {
      form: ['long', 'gambrel', 'gable'][i],
      chimney: false,
      trade: 'stable',
      sag: 0.2,
      style: {
        ground: 'board',
        groundColor: ['#8f7f6a', '#7d8a86', '#a38a6a'][i],
        roof: 'shingle',
        roofColor: ['#7a6d5e', '#8a7a68', '#6f7560'][i],
      },
    },
  })),
];
const isClear = one =>
  distanceToStream(one.x, one.y) > one.depth / 2 + 9 &&
  Math.hypot(one.x - PLAZA.x, one.y - PLAZA.y) > WALL_RADIUS + 26 &&
  onBridge(one.x, one.y) === null;
const builder = new StreetBuilder({ place: 'outer', first: 520, isClear });
builder.addNamed(NAMED);
for (const row of [
  { from: 27, to: at('bridge', -48), setback: 4.6, tall: 0.7, gap: [0.3, 6.4], sides: [1] },
  { from: 46, to: at('bridge', -48), setback: 4.8, tall: 0.65, gap: [0.3, 6.4], sides: [-1] },
  { from: at('bridge', 46), to: at('board', -30), setback: 5.4, tall: 0.45, gap: [0.3, 1.4] },
  { from: at('board', -30), to: at('board', 32), setback: 13.5, tall: 0.55, gap: [0.3, 1.2] },
  { from: at('board', 34), to: at('egg', 40), setback: 5, tall: 0.4, gap: [0.5, 2.6] },
  { from: at('egg', 42), to: at('lots', -62), setback: 7, tall: 0.12, gap: [3, 12] },
  { from: at('port', -120), to: at('port', -44), setback: 9, tall: 0.1, gap: [9, 22], sides: [1] },
  { from: at('port', 44), to: at('ropewalk', -74), setback: 10, tall: 0.1, gap: [16, 40], sides: [1] },
  { from: at('ropewalk', 90), to: at('quiet', -90), setback: 14, tall: 0, gap: [55, 95], sides: [1] },
  { from: at('quiet', 110), to: at('bend', -60), setback: 13, tall: 0, gap: [70, 130], sides: [1] },
])
  builder.addRow(row);
builder.addBackRow({ from: 58, to: at('egg', 30), setback: 22, every: 24 });
export const { houses: HOUSES } = builder;
registerHouses(HOUSES);
export const { houseNamed, atDoorOf } = doorsOf(HOUSES);

// ---- 橋上和廣場的攤位：[第幾公尺, 右邊幾公尺, 賣什麼]
const ON_BRIDGE = [
  [-15.5, 'basket-stall'],
  [-9.8, 'stall'],
  [-4.1, 'pot-stall'],
  [7.2, 'stall'],
  [13.2, 'cloth-stall'],
];
export const STREET_THINGS = [
  [9, 9.6, 'basket-stall'],
  [15, -9.2, 'handcart'],
  [24, 5.4, 'tree'],
  [27, -5.6, 'stall'],
  [37, -5.4, 'cloth-stall'],
  [118, -4.7, 'trough'],
  [244, 4.9, 'timber'],
  ...ON_BRIDGE.map(([forward, kind]) => [at('bridge', forward), 3.45, kind]),
  ...['cloth-stall', 'basket-stall', 'cloth-stall', 'stall', 'basket-stall'].map((kind, i) => [
    at('bridge', -[...ON_BRIDGE].reverse()[i][0] + (i % 2) * 0.6),
    -3.45,
    kind,
  ]),
  [at('bridge', -31), 4.6, 'handcart'],
  [at('bridge', 33), -4.8, 'trough'],
  [at('board', -18), -8.6, 'tree'],
  [at('board', 18), 8.8, 'tree'],
  [at('board', -3), -9.4, 'stall'],
  [at('board', 24), -7.6, 'handcart'],
  [at('board', 62), 4.4, 'handcart'],
  [at('egg', 22), -4.8, 'trough'],
];
export const behindStall = (forward, right = 1.75) => from(besideRoad(at('bridge', forward), 3.45), right, 0.35);
export const POTS = besideRoad(at('bridge', -4.1), 3.45);
export const EGG_STALL = besideRoad(at('board', -3), -9.4);
export const LINES_ACROSS = [90, 170, 262, 340, at('board', 70), at('board', 128)];
export const OVERPASSES = [{ along: 214, half: 3.9 }];

// 街燈：[停點, 往前幾公尺, 右邊幾公尺]
export const STREET_LAMPS = [
  ['gate', 52, 3.8],
  ['gate', 128, -3.8],
  ['gate', 196, 3.8],
  ['gate', 290, -3.8],
  ['gate', 372, 3.8],
  ['bridge', -24.5, -5],
  ['bridge', 24.5, 5],
  ['board', -14, 6.5],
  ['board', 12, -6.6],
  ['board', 54, 4.4],
  ['board', 130, -4.4],
  ['egg', 12, -4.4],
  ['port', -18, 7],
  ['port', 16, 7],
  ['bend', 5, -5],
];

export const jitter = (i, k) => hash(i, k, 1101) - 0.5;
