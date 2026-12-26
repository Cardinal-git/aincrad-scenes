// 美黛：河對岸的漁村。房子、碼頭、廣場在哪。只有數字，不引用 three.js。
import { hash } from '../lib/math.js';
import { registerHouses } from './floors.js';
import { dressHouse } from './house-styles.js';

const LEGS_HERE = ['east-road', 'marsh', 'north-road']; // 哪幾段路看得到這裡；要跟引用這個檔的 legs/ 一致，測試會比對
export const CENTRE = { x: 76, y: -73, tx: 0.975, ty: -0.22 };
const RAISED = 0.55; // 房子架高，漲水才不會進屋

// [名字, 離中央幾公尺, 方向（弧度，0 是東）, 大小, 自己的蓋法]
const HUT = { width: 6.2, depth: 6.8, wall: 2.6, rise: 2.4 };
const LIST = [
  // 洛特的燻魚屋：四面斜的大蘆葦頂，煙從粗煙囪出來
  [
    'smokehouse',
    20.5,
    2.55,
    { ...HUT, width: 6.6, depth: 7.2, porch: true },
    { form: 'hip', rise: 3.6, chimney: 'round', trade: 'home', style: { ground: 'log', groundColor: '#b9ab90' } },
  ],
  // 道具店
  [
    'shop',
    20,
    0.55,
    { ...HUT, width: 7.0, depth: 7.4, wall: 2.9, porch: true },
    {
      form: 'gable',
      rise: 3.7,
      sag: -0.3,
      trade: 'goods',
      style: {
        ground: 'plaster',
        groundColor: '#dcd3bd',
        groundFrame: 'cross',
        gable: 'plaster',
        gableColor: '#dcd3bd',
        frame: 'cross',
      },
    },
  ],
  // 旅店：村裡唯一兩層樓，屋頂開了兩扇窗看河
  [
    'inn',
    21.5,
    -0.75,
    { ...HUT, width: 7.6, depth: 8.2, wall: 5.3, storeys: 2, porch: true },
    {
      form: 'dormers',
      rise: 3.3,
      chimney: 'square',
      trade: 'inn',
      style: { ground: 'log', groundColor: '#bfb196', upper: 'plaster', upperColor: '#d8cfb8', frame: 'knee', porch: 'balcony' },
    },
  ],
  // 諾拉補網的地方：一條翻過來的船
  [
    'nets',
    20,
    1.55,
    { ...HUT, width: 6.0, depth: 6.6, porch: true },
    { form: 'boat', rise: 2.4, trade: 'fisher', chimney: false, style: { ground: 'board', groundColor: '#a9b5ae', roof: 'thatch' } },
  ],
  ['', 21, -1.8, HUT],
  ['', 23, -2.72, HUT],
  ['', 35, -0.12, HUT],
  ['', 34, 1.05, HUT],
  ['', 37, -0.72, HUT],
  ['', 35, -1.33, HUT],
  ['', 36, -2.25, HUT],
  ['', 35, 2.05, HUT],
];

export const HOUSES = LIST.map(([name, away, angle, kind, own], i) => {
  const x = CENTRE.x + Math.cos(angle) * away;
  const y = CENTRE.y + Math.sin(angle) * away;
  // 門朝廣場，各自偏一點
  const turn = Math.atan2(CENTRE.x - x, y - CENTRE.y) + (hash(i, 501) - 0.5) * 0.4;
  return dressHouse('medai', { ...kind, name, x, y, turn, seed: i + 3, raised: RAISED, seenFromBehind: true }, i, own);
});
registerHouses(HOUSES, LEGS_HERE);

export const houseNamed = name => HOUSES.find(house => house.name === name);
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
// 孩子們在沙地上用貝殼灰畫的五格，朝著沼地
export const HOP_SPOT = { x: CENTRE.x + 5.2, y: CENTRE.y + 6.4, tx: 0.28, ty: 0.96 };
// 廣場中央的船鐘
export const BELL = { x: CENTRE.x, y: CENTRE.y };
export const around = (angle, away) => ({
  x: CENTRE.x + Math.cos(angle) * away,
  y: CENTRE.y + Math.sin(angle) * away,
  heading: angle + Math.PI,
});
