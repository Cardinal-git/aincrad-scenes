// 外城西半的房子在哪、哪一間是什麼。只有數字，不引用 three.js：房子、居民、碰撞都讀這裡。
import { hash } from '../../lib/math.js';
import { registerHouses } from '../../places/floors.js';
import { LOW, StreetBuilder, TALL, doorsOf } from '../../places/street-rows.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';

const at = (stop, forward) => STOP_AT[stop] + forward;
// 有名字的房子：先放好，別間再補進空位。own 是這一戶自己的蓋法
const NAMED = [
  // 皮普刷箱子的棚子：半間石屋，屋頂一路往後斜
  {
    name: 'crate-shed',
    along: at('alley', -34),
    side: 1,
    setback: 6.8,
    ...LOW,
    width: 7.4,
    own: { form: 'mono', style: { ground: 'stone', groundColor: '#b3ada0' } },
  },
  // 湯店：樓上一排陽台，牆邊一座大煙囪從早冒到晚
  {
    name: 'soup',
    along: at('alley', 6),
    side: -1,
    setback: 6.6,
    ...TALL,
    porch: true,
    own: {
      form: 'half',
      chimney: 'stack',
      style: { ground: 'stone', groundColor: '#c9bda4', upper: 'plaster', upperColor: '#e0b98c', frame: 'cross', porch: 'balcony' },
    },
  },
  // 裁縫：老虎窗下面光最好
  {
    name: 'tailor',
    along: at('workshops', -34),
    side: 1,
    setback: 8,
    ...LOW,
    porch: true,
    own: { form: 'dormers', style: { ground: 'plaster', groundColor: '#b4c0c4', groundFrame: 'knee', trim: '#c4ab8c' } },
  },
  // 皮匠：石屋，皮要陰乾
  {
    name: 'leather',
    along: at('workshops', 4),
    side: -1,
    setback: 8,
    ...LOW,
    porch: true,
    own: {
      form: 'gable',
      rise: 3.9,
      chimney: 'round',
      style: { ground: 'stone', groundColor: '#aaa294', gable: 'board', gableColor: '#94785a', roof: 'shingle', roofColor: '#7d6f62' },
    },
  },
  // 修輪子的：屋頂折一次，閣樓放木料
  {
    name: 'wheelwright',
    along: at('workshops', 42),
    side: 1,
    setback: 8,
    ...LOW,
    porch: true,
    width: 7.6,
    own: { form: 'gambrel', style: { ground: 'board', groundColor: '#a38a6a', roof: 'shingle', roofColor: '#8a7a68' } },
  },
  // 屋頂是草皮，草裡混了麥子，羊每天上去吃
  {
    name: 'goat-roof',
    along: at('workshops', 40),
    side: -1,
    setback: 6.4,
    ...LOW,
    own: {
      form: 'gable',
      sag: 0,
      tilt: [0, 0],
      chimney: false,
      rise: 2.7,
      style: { ground: 'stone', groundColor: '#c2b8a2', roof: 'turf', roofColor: '#6a7a45', thick: 0.14 },
    },
  },
  {
    name: 'farmhouse',
    along: at('farmhouse', 0),
    side: 1,
    setback: 13,
    ...LOW,
    porch: true,
    width: 8.6,
    depth: 8.4,
    own: {
      form: 'long',
      hip: [0.4, 0.4],
      sag: 0.3,
      chimney: 'stack',
      rise: 3.8,
      trade: 'home',
      style: {
        ground: 'plaster',
        groundColor: '#e2d3b4',
        groundFrame: 'plain',
        roof: 'thatch',
        roofColor: '#a8996c',
        thick: 0.32,
        cap: '#7f7049',
        porchRoof: 'shingle',
        porchRoofColor: '#8a7a68',
      },
    },
  },
  // 靠近城門的兩間空屋：還沒有人租
  {
    name: 'empty-1',
    along: at('gate', -150),
    side: -1,
    setback: 9,
    ...LOW,
    own: { form: 'patched', chimney: 'crooked', trade: 'home' },
  },
  {
    name: 'empty-2',
    along: at('gate', -118),
    side: 1,
    setback: 9,
    ...LOW,
    own: {
      form: 'lean',
      chimney: false,
      trade: 'home',
      tilt: [0.06, 0.02],
      style: { ground: 'board', groundColor: '#8f8474', roof: 'moss', roofColor: '#7f7f5c' },
    },
  },
];
// 一整排的街屋：從 from 到 to；tall 兩層樓的有幾成；gap 房子之間空多少
const ROWS = [
  { from: 27, to: at('well', -34), setback: 3.9, tall: 0.75, gap: [0.3, 1.6] },
  { from: at('well', -34), to: at('well', 36), setback: 13, tall: 0.8, gap: [0.3, 1.2], sides: [1] },
  { from: at('well', -30), to: at('well', 40), setback: 8.2, tall: 0.5, gap: [0.4, 1.4], sides: [-1] },
  { from: at('well', 42), to: at('canal', -34), setback: 5.2, tall: 0.35, gap: [0.6, 3.6] },
  { from: at('canal', 26), to: at('canal', 92), setback: 8.5, tall: 0.1, gap: [5, 15] },
];
const BACK_ROW = { from: 34, to: at('canal', -60), setback: 21, every: 15.5 };

const builder = new StreetBuilder({ place: 'outer', first: 20 });
builder.addNamed(NAMED);
ROWS.forEach(row => builder.addRow(row));
// 走出便門第一眼要看到街，不是一間房子的背面：擋在正前方的不蓋，留一小片空地
const OPENING = pointOnRoad(9);
const AHEAD = pointOnRoad(70);
const looksAt = Math.atan2(AHEAD.y - OPENING.y, AHEAD.x - OPENING.x);
const isInTheWay = ({ x, y, name }) => {
  const turn = Math.atan2(y - OPENING.y, x - OPENING.x) - looksAt;
  return !name && Math.hypot(x - OPENING.x, y - OPENING.y) < 40 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.16;
};
for (let i = builder.houses.length - 1; i >= 0; i--) if (isInTheWay(builder.houses[i])) builder.houses.splice(i, 1);
builder.addBackRow(BACK_ROW);
// 過了水渠，草地和農地中間零星幾戶：一間住人，旁邊多半跟著一間放工具的
const FARMS = { from: at('canal', 112), to: at('gate', -190), every: 104 };
const isClearOfPlaces = (one, away) => Object.entries(SPOTS).every(([, spot]) => Math.hypot(spot.x - one.x, spot.y - one.y) > away);
for (let along = FARMS.from, n = 0; along < FARMS.to; along += FARMS.every, n++) {
  const i = builder.next++;
  const side = n % 2 ? 1 : -1;
  const setback = 12 + 20 * hash(i, 144);
  const home = builder.add(hash(i, 145) < 0.3 ? TALL : LOW, along + 22 * (hash(i, 146) - 0.5), side, setback, i, {
    yard: 2.6,
    isFarm: true,
  });
  if (home && !isClearOfPlaces(home, 38)) {
    builder.houses.pop();
    continue;
  }
  if (!home || hash(i, 147) < 0.35) continue;
  const shed = builder.add(
    { width: 5.0, depth: 5.4, wall: 2.5, rise: 2.0 },
    home.along + 10.5,
    side,
    setback + 3 + 3 * hash(i, 148),
    builder.next++,
    { isFarm: true },
    {
      form: ['mono', 'gambrel', 'lean'][n % 3],
      trade: ['stable', 'home', 'woodcutter'][n % 3],
      chimney: false,
      style: { ground: 'board', groundColor: ['#a38a6a', '#8f7f6a', '#b0956f'][n % 3], roof: 'shingle', roofColor: '#8a7a68' },
    },
  );
  if (shed && !isClearOfPlaces(shed, 38)) builder.houses.pop();
}
export const { houses: HOUSES } = builder;
registerHouses(HOUSES);
export const { houseNamed, atDoorOf, onRidge } = doorsOf(HOUSES);

// 跨過街的兩間房子：樓上有人住，底下走人。{ 第幾公尺, 橋洞半寬 }
export const OVERPASSES = [
  { along: at('alley', 64), half: 3.7 },
  { along: at('workshops', -78), half: 4.6 },
];
// 橫過街的曬衣繩
export const LINES_ACROSS = [at('alley', -58), at('alley', 34), at('alley', 96), at('workshops', -118), at('workshops', -20)];

// 街上比較寬的地方，靠邊擺的東西：[第幾公尺, 右邊幾公尺, 哪一種]
export const STREET_THINGS = [
  [31, -10.4, 'tree'],
  [38, -7.8, 'handcart'],
  [at('well', -22), 6.2, 'tree'],
  [at('well', 14), 7.4, 'stall'],
  [at('workshops', -108), 4.4, 'trough'],
  [at('workshops', -64), -4.6, 'handcart'],
  [at('workshops', -14), 4.7, 'tree'],
  [at('workshops', 21), -4.6, 'stall'],
  [at('workshops', 64), 4.6, 'timber'],
  [at('workshops', 92), -4.8, 'tree'],
  [at('workshops', 124), 4.8, 'handcart'],
];

// 街燈：[停點, 往前幾公尺, 右邊幾公尺]
export const STREET_LAMPS = [
  ['alley', -62, -3.2],
  ['alley', -14, 3.3],
  ['alley', 34, -3.2],
  ['alley', 92, 3.3],
  ['well', -50, -3.3],
  ['well', 22, 4.2],
  ['workshops', -96, -4.4],
  ['workshops', -14, 4.8],
  ['workshops', 26, -4.8],
  ['workshops', 78, 4.8],
  ['workshops', 140, -4.4],
];
