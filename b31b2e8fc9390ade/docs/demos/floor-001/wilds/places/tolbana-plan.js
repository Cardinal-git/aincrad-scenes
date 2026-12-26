// 托爾巴納：谷裡的風車鎮，兩百公尺寬。廣場、噴水池、半圓會場、風車和房子在哪。只有數字，不引用 three.js。
import { distanceToSegment, hash } from '../lib/math.js';
import { offsetFrom } from '../lib/offset.js';
import { groundHeight } from '../terrain/land.js';
import { registerDeck, registerHouses } from './floors.js';
import { dressHouse } from './house-styles.js';

const LEGS_HERE = ['valley-road', 'tower-road']; // 哪幾段路看得到這裡；要跟引用這個檔的 legs/ 一致，測試會比對
export const CENTRE = { x: 560, y: 3030, tx: 0, ty: 1 };
// [名字, 往東, 往北, 門朝哪（弧度，0 是東）, 大小, 自己的蓋法]
const LIST = [
  // 麵包店：牆邊凸出一座圓窯
  [
    'bakery',
    27,
    -17,
    Math.PI * 0.86,
    { width: 8.2, depth: 8.0, wall: 3.2, rise: 3.0, porch: true },
    { form: 'dormers', trade: 'baker', chimney: 'pair', rise: 3.7 },
  ],
  // 三間旅店，三種樣子：拱廊加老虎窗、四坡頂、樓上挑出來
  [
    'inn-lark',
    -24,
    27,
    -0.5,
    { width: 8.6, depth: 9.0, wall: 5.6, rise: 3.2, storeys: 2, porch: true },
    { form: 'dormers', trade: 'inn', chimney: 'stack' },
  ],
  [
    'inn-well',
    21,
    36,
    -2.4,
    { width: 8.0, depth: 8.6, wall: 5.4, rise: 3.0, storeys: 2, porch: true },
    { form: 'hip', trade: 'inn', chimney: 'hood' },
  ],
  [
    'inn-gate',
    -17,
    66,
    0.0,
    { width: 7.8, depth: 8.6, wall: 5.4, rise: 3.0, storeys: 2 },
    {
      form: 'jetty',
      trade: 'inn',
      chimney: 'pair',
      style: { upper: 'plaster', upperColor: '#f3ead6', frame: 'arrow', gable: 'plaster', gableColor: '#f3ead6' },
    },
  ],
  ['smith', 3, -41, Math.PI, { width: 7.4, depth: 7.6, wall: 3.2, rise: 2.7 }, { form: 'gable', trade: 'smith', chimney: 'stack' }],
  ['store', 24, 62, Math.PI, { width: 7.0, depth: 7.6, wall: 3.1, rise: 2.8, porch: true }, { form: 'crow', trade: 'goods' }],
  // 穀倉：全鎮最大的階梯山牆
  [
    'granary',
    58,
    26,
    -2.5,
    { width: 7.6, depth: 11.5, wall: 4.4, rise: 3.6 },
    { form: 'crow', trade: 'stable', chimney: false, rise: 4.8 },
  ],
];

const FARM = { x: 716, y: 3004 };
const FARM_LIST = [
  [
    'farmhouse',
    0,
    0,
    Math.PI,
    { width: 9.4, depth: 12.4, wall: 5.6, rise: 3.8, storeys: 2, porch: true },
    {
      form: 'half',
      rise: 4.4,
      trade: 'home',
      chimney: 'stack',
      style: { upper: 'plaster', upperColor: '#f3ead6', frame: 'cross', porch: 'balcony' },
    },
  ],
  [
    'stable',
    1,
    19,
    Math.PI,
    { width: 7.6, depth: 10.4, wall: 3.2, rise: 3.0 },
    {
      form: 'gambrel',
      rise: 3.4,
      trade: 'stable',
      chimney: false,
      style: { ground: 'board', groundColor: '#b39a78', gable: 'board', gableColor: '#b39a78', trim: '#8f7356' },
    },
  ],
];
const place =
  ({ x: cx, y: cy }) =>
  ([name, east, north, facing, kind, own], i) => {
    const angle = facing + (hash(i, 871) - 0.5) * 0.12;
    // 門朝 facing：房子自己的 +z 轉過去
    return dressHouse('tolbana', { ...kind, name, x: cx + east, y: cy + north, turn: angle + Math.PI / 2, seed: i + 7 }, i, own);
  };
export const FARM_HOUSES = FARM_LIST.map(place(FARM));

const at = (east, north) => offsetFrom(CENTRE, east, north);
export const FOUNTAIN = { ...at(9, 4), tx: 0, ty: 1, radius: 3.6 };
// 四個座位，三個有人
export const TABLE = { ...at(9, -5.2), tx: 1, ty: 0 };
// 風車：{ 東, 北, 塔高, 底半徑, 葉片多長（0 是沒有葉片的那一座）, 朝哪 }。最大的那座在廣場邊，敲鐘的就是它
export const MILLS = [
  { id: 'great', ...at(36, 10), height: 21, base: 5.4, sail: 11.5, facing: -2.5 },
  { id: 'bare', ...at(-58, 26), height: 13, base: 4.2, sail: 0, facing: -0.4 },
  { id: 'west', ...at(-66, -22), height: 12.5, base: 3.8, sail: 7.4, facing: -0.9 },
  { id: 'south', ...at(74, -46), height: 12, base: 3.7, sail: 7.0, facing: -2.2 },
  { id: 'north', ...at(-40, 84), height: 12.5, base: 3.8, sail: 7.4, facing: -1.2 },
  { id: 'east', ...at(86, 44), height: 11.5, base: 3.6, sail: 6.8, facing: -2.6 },
];
export const GREAT_MILL = MILLS[0];
export const BARE_MILL = MILLS[1];
// 半圓會場：六層石階，開口朝廣場。越往外越高
export const THEATRE = { ...at(-39, -4), facing: 0, inner: 5.2, tiers: 6, run: 1.35, rise: 0.42 };
export const SPRINGS = [at(-13, -48), at(-9, 46), at(42, 40)]; // 到處有泉，隨便裝

// 主街從南門斜斜穿過廣場到北門。兩段路都看得到這個鎮，所以街在哪也寫在這裡
const STREET = [
  [501, 2932],
  [516, 2952],
  [533, 2983],
  [549, 3019],
  [562, 3057],
  [569, 3087],
  [572, 3116],
  [576, 3136],
];
const toStreet = (x, y) => Math.min(...STREET.slice(1).map((b, i) => distanceToSegment(x, y, STREET[i], b).distance));

// 其餘的房子一圈一圈圍著廣場蓋，讓開街、會場、風車和已經有名字的那幾間；越外圈越疏
const named = LIST.map(place(CENTRE));
const reachOf = ({ width, depth }) => Math.hypot(width, depth) / 2;
function fillTown() {
  const houses = [...named];
  let i = 40;
  for (const [away, step, keep] of [
    [31, 11, 1],
    [44, 11.5, 0.95],
    [58, 12.5, 0.86],
    [73, 14, 0.72],
    [89, 17, 0.55],
  ]) {
    const count = Math.floor((2 * Math.PI * away) / step);
    for (let k = 0; k < count; k++) {
      i++;
      const angle = ((k + 0.5 * hash(i, 872)) / count) * Math.PI * 2;
      const [x, y] = [CENTRE.x + Math.cos(angle) * (away + 3 * hash(i, 873)), CENTRE.y + Math.sin(angle) * (away + 3 * hash(i, 873))];
      const isTall = hash(i, 874) < 0.3;
      const kind = {
        width: 6.2 + 1.4 * hash(i, 876),
        depth: 6.8 + 1.6 * hash(i, 877),
        wall: isTall ? 5.3 : 2.9 + 0.3 * hash(i, 878),
        rise: 2.5 + 0.6 * hash(i, 879),
        storeys: isTall ? 2 : 1,
      };
      const house = { ...kind, name: '', x, y, turn: angle + Math.PI + Math.PI / 2 + 0.3 * (hash(i, 882) - 0.5), seed: i };
      const reach = reachOf(house);
      const isFree =
        hash(i, 883) < keep &&
        toStreet(x, y) > reach + 4.2 &&
        Math.hypot(x - FOUNTAIN.x, y - FOUNTAIN.y) > 19 + reach &&
        Math.hypot(x - THEATRE.x, y - THEATRE.y) > 15 + reach &&
        MILLS.every(mill => Math.hypot(x - mill.x, y - mill.y) > mill.base + reach + 2.5) &&
        SPRINGS.every(spring => Math.hypot(x - spring.x, y - spring.y) > reach + 2) &&
        houses.every(other => Math.hypot(x - other.x, y - other.y) > (reach + reachOf(other)) * 0.86 + 0.8);
      if (isFree) houses.push(dressHouse('tolbana', house, houses.length));
    }
  }
  return houses;
}
export const HOUSES = fillTown();
registerHouses(HOUSES, LEGS_HERE);
registerHouses(FARM_HOUSES, LEGS_HERE);

export const houseNamed = name => [...HOUSES, ...FARM_HOUSES].find(house => house.name === name);
export function atDoorOf(name, out = 1.4, side = 0, facesIn = false) {
  const { x, y, turn, depth } = houseNamed(name);
  const pz = depth / 2 + out;
  return {
    x: x + side * Math.cos(turn) + pz * Math.sin(turn),
    y: y + side * Math.sin(turn) - pz * Math.cos(turn),
    turn,
    heading: Math.atan2(-Math.cos(turn), Math.sin(turn)) + (facesIn ? Math.PI : 0),
  };
}

export const SPAN = 1.42; // 半圓，兩邊各收一點
export function seatAt(tier, share) {
  const { x, y, facing, inner, run, rise } = THEATRE;
  const angle = facing + Math.PI + (share - 0.5) * 2 * SPAN;
  const away = inner + (tier + 0.45) * run;
  return { x: x + Math.cos(angle) * away, y: y + Math.sin(angle) * away, heading: angle + Math.PI, height: (tier + 1) * rise };
}
// 階梯踩得上去
registerDeck((x, y) => {
  const { inner, run, rise, tiers, facing } = THEATRE;
  const dx = x - THEATRE.x;
  const dy = y - THEATRE.y;
  const away = Math.hypot(dx, dy);
  if (Math.hypot(dx - 1.4 * Math.cos(facing), dy - 1.4 * Math.sin(facing)) < 1.0) return groundHeight(THEATRE.x, THEATRE.y) + 0.2; // 站著講話的石板
  if (away < inner - 0.2) return groundHeight(THEATRE.x, THEATRE.y) + 0.1;
  if (away < inner || away > inner + tiers * run) return null;
  const turn = Math.atan2(dy, dx) - facing - Math.PI;
  if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > SPAN) return null;
  return groundHeight(THEATRE.x, THEATRE.y) + (Math.floor((away - inner) / run) + 1) * rise;
}, 'wood', [theatreEdge()], LEGS_HERE);

// 看台的背面和兩頭：從前面一階一階上去，不從後面爬
function theatreEdge() {
  const { x, y, inner, run, tiers, facing } = THEATRE;
  const outer = inner + tiers * run + 0.1;
  const at = (turn, away) => ({ x: x + Math.cos(facing + Math.PI + turn) * away, y: y + Math.sin(facing + Math.PI + turn) * away });
  const wide = SPAN + 0.1 / inner;
  return [at(-wide, inner), ...Array.from({ length: 17 }, (_, i) => at(wide * (i / 8 - 1), outer)), at(wide, inner)];
}

export const LAMP_RACK = { ...at(8.6, 92), tx: 0, ty: 1 }; // 北門邊的提燈架
export const SOUTH_GATE = { x: 516, y: 2952, tx: 0.54, ty: 0.842 };
export const NORTH_GATE = { x: 574.1, y: 3126.1, tx: 0.17, ty: 0.985 };
