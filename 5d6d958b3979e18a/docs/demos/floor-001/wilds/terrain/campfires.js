// 路邊的火堆在哪：沿路第幾公尺、離路中間幾公尺（負的是左邊）。只有數字，不引用 three.js。
// 挑的是平的、離路邊小東西四公尺以上、不擋路的地方；改了要重看一次。畫在 places/campfires.js，坐下會怎樣在 play/life-table.js。
import { LEG_ID, onLeg } from '../legs/current.js';
import { distance } from '../lib/math.js';
import { SPOTS, pointOnRoad } from './route.js';

const AT = {
  meadow: [[1288, 9.5]], // 里程石再過去一點，從路上走來不會被石頭擋住。炭車停在路的左邊
  'north-road': [[864, -8.5]],
  'east-road': [[898, 8.5], [2846, 8.5]],
  'west-wood': [[610, 8.5]],
  marsh: [[834, -12], [1558, 8.5], [2374, 8.5]],
  'hill-trail': [[894, 8.5], [1884, -7.5]],
  barrens: [[748, -7.5]], // 只有一堆：空，就是那裡的樣子
  'rim-road': [[694, -7.5], [1562, -8.5], [2658, 6.5], [3698, -7.5], [4526, -8.5]],
  'tower-road': [[640, 8.5]],
};
// 本來就有火的地方，畫在那一段自己的檔裡：塔前的營地；牧人的石圈，四十年沒有熄過的那一堆。wide：椅子離火比較遠，多算幾公尺
const ALREADY = { 'tower-road': { spot: 'camp' }, 'east-road': { spot: 'ring', wide: 1 } };

export let FIRES;
onLeg(() => {
  const built = ALREADY[LEG_ID];
  FIRES = [
    ...(AT[LEG_ID] ?? []).map(([along, right]) => ({ ...pointOnRoad(along, right), along, right })),
    ...(built ? [{ ...SPOTS[built.spot], wide: built.wide, isBuilt: true }] : []),
  ];
});

// 最近的一堆，要在 within 公尺內；沒有是 null
export function fireNear(at, within = Infinity) {
  let best = null;
  for (const fire of FIRES) if (distance(fire, at) < within + (fire.wide ?? 0) && !(best && distance(best, at) <= distance(fire, at))) best = fire;
  return best;
}
