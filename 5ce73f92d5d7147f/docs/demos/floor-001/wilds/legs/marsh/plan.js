// 沼地裡幾樣東西的位置。只有數字，不引用 three.js，居民、狗頭人和畫面都讀這裡。
import { MAP } from '../current.js';
import { offsetFrom } from '../../lib/offset.js';
import { registerDeck } from '../../places/floors.js';
import { rampedDeck } from '../../places/ramps.js';
export { HOP_ORDER } from '../../places/hopscotch-plan.js';
import { SPOTS, groundHeight, pointOnRoad, STOP_AT } from '../../terrain/land.js';

export const LEVEL = MAP.marsh.level;
const { nest, pool, snare } = SPOTS;

// ---- 水閘橋：平的橋面，兩頭各一段緩下去的石引道，跟路接在一起。
export const SLUICE = rampedDeck({ at: SPOTS.sluice, half: 13.2, halfWidth: 2.25, rampHalf: 2.7, top: LEVEL + 1.75, slope: 0.1 });
registerDeck(SLUICE.surface, 'road', SLUICE.edges);

// ---- 踏石：照跳格子的樣子排，一格在前、兩格並排、再兩格並排。石頭上刻著點數。
// 正確的順序是一、三、二、五，再回四；第一塊和第四塊刻著半圈加一點。從北邊回來就倒過來踩。
export const STONES = [
  { number: 1, forward: -3.0, side: 0 },
  { number: 2, forward: -0.5, side: -1.3 },
  { number: 3, forward: -0.5, side: 1.3 },
  { number: 4, forward: 2.1, side: -1.3 },
  { number: 5, forward: 2.1, side: 1.3 },
].map(stone => ({ ...stone, ...offsetFrom(pool, stone.side, stone.forward), radius: 0.62, sink: 0 }));
export const STONE_TOP = 0.2; // 石面高出水面多少
export const BANKS = { south: offsetFrom(pool, 0, -5.9), north: offsetFrom(pool, -0.6, 5.7) };
registerDeck((x, y) => {
  const stone = STONES.find(one => Math.hypot(one.x - x, one.y - y) < one.radius);
  return stone ? LEVEL + STONE_TOP - stone.sink : null;
});

// ---- 沉下去的村子：只剩屋頂。古德倫的那一間離近路最近
export const ROOFS = [
  { x: 228, y: 664, turn: 0.18, width: 7.0, depth: 9.0, up: 1.55, isKept: true },
  { x: 205, y: 648, turn: 0.9, width: 6.2, depth: 7.4, up: 1.7 },
  { x: 196, y: 686, turn: -0.35, width: 6.6, depth: 8.2, up: 2.1, chimney: true },
  { x: 170, y: 664, turn: 1.3, width: 5.8, depth: 7.0, up: 1.15 },
  { x: 176, y: 706, turn: 0.5, width: 8.0, depth: 11, up: 3.2, vane: true }, // 從前的集會所，頂上的風標還會轉
];
export const HATCH = 3.75; // 古德倫家屋脊上的小門，離中間幾公尺
export const RIDGE = { ...ROOFS[0], height: LEVEL + ROOFS[0].up };
export const TILE = offsetFrom({ x: 241, y: 636, tx: -0.3, ty: 0.95 }, 0.9, 0); // 漂到路邊的一片瓦

// ---- 狗頭人的窩和丟鉤繩的地方
export const HOARD = offsetFrom(nest, -2.6, 0.4); // 那一排擦亮的東西
export const BUTTON = offsetFrom(snare, 0.8, -4); // 掉在路邊的扣子
export const hidingPlaces = [
  { right: -8.5, forward: 7.5 }, // 手上是空的那一隻
  { right: 7.5, forward: 6 },
  { right: 5.5, forward: -8 },
].map(({ right, forward }) => offsetFrom(snare, right, forward));

export const SPARE_SWORD = SPOTS.sword;
export const EARTH_HEAP = pointOnRoad(STOP_AT.patch - 17, 3.0);
export const DAMP_SPOT = pointOnRoad(STOP_AT.patch, -2.6);
