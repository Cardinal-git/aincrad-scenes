// 森丘裡東西的位置。只有數字，不引用 three.js。
import { offsetFrom } from '../../lib/offset.js';
import { registerHouses } from '../../places/floors.js';
import { dressHouse } from '../../places/house-styles.js';
import { SPOTS } from '../../terrain/land.js';

const headingOf = ({ tx, ty }) => Math.atan2(ty, tx);
export const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: headingOf(spot) + facing,
});

// 留柴的小屋：門朝路
const { hut } = SPOTS;
export const HUT = dressHouse(
  'horunka',
  { name: 'hut', x: hut.x, y: hut.y, width: 5.2, depth: 5.0, wall: 2.35, rise: 2.4, turn: headingOf(hut), seed: 71 },
  2,
  { form: 'gable', trade: 'home', chimney: 'round', porch: true, style: { ground: 'log', gable: 'board', roof: 'turf' } },
);
registerHouses([HUT]);
// 門前 out 公尺、往旁邊 side 公尺，臉朝外
export function atHut(out, side = 0) {
  const { x, y, turn, depth } = HUT;
  const pz = depth / 2 + out;
  return {
    x: x + side * Math.cos(turn) + pz * Math.sin(turn),
    y: y + side * Math.sin(turn) - pz * Math.cos(turn),
    heading: Math.atan2(-Math.cos(turn), Math.sin(turn)),
  };
}
export const WOODPILE = atHut(1.0, 3.9);
export const CHOPPING = atHut(3.6, 2.6);
export const NOTEBOOK = atHut(0.9, -1.5);

// 有洞的牆：沿著路的方向，中間一塊倒了
export const WALL = { ...SPOTS.wall, length: 24, height: 3.3, holes: 46 };
export const LISTENS_AT = beside(SPOTS.wall, 2.0, 1.4, Math.PI / 2); // 背靠牆前的石頭，臉朝牆

// 沒有屋頂的大廳：地板 15 × 11，四面剩幾截牆
export const HALL = { ...SPOTS.hall, long: 15, wide: 11 };

// 地精的石桌
export const TABLE = SPOTS.table;
export const TABLE_HEIGHT = 0.72;
export const HIDEOUTS = [offsetFrom(TABLE, 8.5, 5), offsetFrom(TABLE, 10.5, -1.5), offsetFrom(TABLE, 7.5, -7)];

// 兩塊瞭望的石頭；上面站得住
export const LOOKOUTS = [SPOTS.lookout, SPOTS.lookout2].map(spot => ({ ...spot, height: 3.5 }));
