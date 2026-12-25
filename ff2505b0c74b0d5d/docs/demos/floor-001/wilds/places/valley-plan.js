// 谷口村：兩座山腳中間的養牛村。房子、泉、牛鈴架、蓋了一半的乳酪窖在哪。只有數字，不引用 three.js。
import { hash } from '../lib/math.js';
import { offsetFrom } from '../lib/offset.js';
import { registerHouses } from './floors.js';
import { dressHouse } from './house-styles.js';

const LEGS_HERE = ['marsh', 'valley-road', 'barrens']; // 哪幾段路看得到這裡；要跟引用這個檔的 legs/ 一致，測試會比對
export const CENTRE = { x: 150, y: 2392, tx: 0, ty: 1 };

// [名字, 離中央幾公尺, 方向（弧度，0 是東）, 大小, 自己的蓋法]
const LOW = { width: 6.4, depth: 6.8, wall: 2.45, rise: 2.6 };
const LIST = [
  // 布麗塔的奶油房：一半埋在土裡，涼的
  [
    'dairy',
    20,
    0.35,
    { ...LOW, width: 7.6, depth: 7.6, porch: true },
    {
      form: 'long',
      trade: 'herder',
      chimney: 'round',
      style: { ground: 'stone', groundColor: '#c2bcae', porchRoof: 'turf', porchRoofColor: '#5f7440' },
    },
  ],
  // 旅店：村裡唯一有二樓的
  [
    'inn',
    22,
    2.5,
    { width: 7.8, depth: 8.4, wall: 5.2, rise: 3.0, storeys: 2, porch: true },
    {
      form: 'half',
      wall: 5.2,
      rise: 2.9,
      chimney: 'stack',
      trade: 'inn',
      style: { ground: 'stone', upper: 'board', upperColor: '#a08a68', gable: 'board', gableColor: '#a08a68', porch: 'balcony' },
    },
  ],
  // 牛棚
  [
    'barn',
    27,
    1.35,
    { width: 9.4, depth: 12.5, wall: 3.4, rise: 4.0 },
    {
      form: 'gambrel',
      wall: 3.4,
      rise: 4.0,
      trade: 'stable',
      chimney: false,
      style: { ground: 'stone', gable: 'board', gableColor: '#94805f' },
    },
  ],
  ['', 24, 3.35, LOW],
  ['', 25, -0.45, { ...LOW, porch: true }, { form: 'gable' }],
  ['', 38, 0.05, LOW],
  ['', 38, 2.95, LOW],
  ['', 40, 0.85, LOW],
  ['', 41, 2.1, LOW],
];

export const HOUSES = LIST.map(([name, away, angle, kind, own], i) => {
  const x = CENTRE.x + Math.cos(angle) * away;
  const y = CENTRE.y + Math.sin(angle) * away;
  const turn = Math.atan2(CENTRE.x - x, y - CENTRE.y) + (hash(i, 741) - 0.5) * 0.3; // 門朝泉水
  return dressHouse('valley', { ...kind, name, x, y, turn, seed: i + 5 }, i, own);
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
export const SPRING = offsetFrom(CENTRE, 1.5, 2);
export const BELLS = offsetFrom(CENTRE, -8.5, -7);
export const CELLAR = { ...offsetFrom(CENTRE, 17, -14), tx: 0.55, ty: 0.84 }; // 蓋了一半的乳酪窖，住著貓
