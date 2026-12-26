// 霍倫卡的房子在哪、哪一間是什麼店。只有數字，不引用 three.js，房子和居民都讀這裡。
import { TAU, hash } from '../lib/math.js';
import { registerHouses } from './floors.js';
import { dressHouse } from './house-styles.js';

const LEGS_HERE = ['meadow', 'east-road', 'west-wood', 'hill-trail']; // 哪幾段路看得到這裡；要跟引用這個檔的 legs/ 一致，測試會比對
export const FENCE_RADIUS = 50;
export const HOUSE_COUNT = 13;
export const CENTRE = { x: -3150, y: 250, tx: 0, ty: 1 };
const centre = CENTRE;
export const ENTRANCE_ANGLE = -1.4701; // 從村子看，西北土路從哪個方向來
// 柵欄的四個開口：往城、往東到美黛、往西進西林、往北上森丘
export const EAST_ANGLE = 0.2;
export const WEST_ANGLE = 2.74;
export const NORTH_ANGLE = 1.46;
export const OPENINGS = [ENTRANCE_ANGLE, EAST_ANGLE, WEST_ANGLE, NORTH_ANGLE];
// 從村子中央往某個方向幾公尺的地方，面朝外
export const awayFromCentre = (angle, away) => ({
  x: CENTRE.x + Math.cos(angle) * away,
  y: CENTRE.y + Math.sin(angle) * away,
  tx: Math.cos(angle),
  ty: Math.sin(angle),
});

// 三間店自己的蓋法。旅店兩層樓，樓上一排陽台；武器店的爐子對著街；道具店的屋頂最尖
export const SHOPS = { inn: 6, weapons: 4, goods: 11 };
const OWN = {
  [SHOPS.inn]: {
    form: 'half',
    storeys: 2,
    wall: 5.3,
    porch: true,
    chimney: 'stack',
    trade: 'inn',
    style: {
      ground: 'stone',
      groundColor: '#bdb6a6',
      upper: 'plaster',
      upperColor: '#e0d3b8',
      frame: 'knee',
      gable: 'board',
      gableColor: '#a88a66',
      porch: 'balcony',
    },
  },
  [SHOPS.weapons]: { form: 'gable', trade: 'smith', chimney: 'stack', style: { ground: 'stone', groundColor: '#aaa598' } },
  [SHOPS.goods]: { form: 'gable', porch: true, trade: 'goods', rise: 4.6 },
};
const PORCHES = [1, 3, 8]; // 住家裡也有三間帶門廊的
export const HOUSES = Array.from({ length: HOUSE_COUNT }, (_, i) => {
  const angle = ENTRANCE_ANGLE + 0.42 + ((i + 0.5) / HOUSE_COUNT) * (TAU - 0.84);
  const away = i % 2 ? 35 + 4 * hash(i, 130) : 20.5 + 4 * hash(i, 131);
  const x = centre.x + Math.cos(angle) * away;
  const y = centre.y + Math.sin(angle) * away;
  // 門朝村子中央的鐘，各自偏一點
  const turn = Math.atan2(centre.x - x, y - centre.y) + (hash(i, 133) - 0.5) * 0.7;
  const isShop = Object.values(SHOPS).includes(i);
  const size = { width: (isShop ? 6.8 : 5.6) + 0.9 * hash(i, 132), depth: 6.6 + 0.9 * hash(i, 134), wall: 2.75, rise: 2.5 };
  const porch = PORCHES.includes(i) ? { porch: true, form: ['long', 'half', 'gable'][i % 3] } : {};
  return dressHouse('horunka', { name: '', ...size, x, y, turn, seed: i + 1 }, i, OWN[i] ?? porch);
});

registerHouses(HOUSES, LEGS_HERE);

// 某間房子門前 out 公尺、往旁邊 side 公尺的地方，臉朝外
export function atDoorOf(index, out = 1.4, side = 0) {
  const { x, y, turn, depth } = HOUSES[index];
  const pz = depth / 2 + out;
  return {
    x: x + side * Math.cos(turn) + pz * Math.sin(turn),
    y: y + side * Math.sin(turn) - pz * Math.cos(turn),
    heading: Math.atan2(-Math.cos(turn), Math.sin(turn)),
  };
}

// 村後的水窪：旅店後面，靠著林子
const inn = HOUSES[SHOPS.inn];
const outward = Math.atan2(inn.y - centre.y, inn.x - centre.x);
export const POND = { x: centre.x + Math.cos(outward) * 58, y: centre.y + Math.sin(outward) * 58, radius: 3.4 };
