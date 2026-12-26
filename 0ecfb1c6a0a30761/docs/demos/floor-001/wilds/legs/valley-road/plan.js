// 谷道上的東西在哪、驢子走哪條路回村。只有數字，不引用 three.js。
import { distance, hash, lerp } from '../../lib/math.js';
import { FARM_HOUSES, FOUNTAIN, TABLE } from '../../places/tolbana-plan.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';

export const FIRST_MILL = { id: 'first', ...SPOTS['first-mill'], height: 11.5, base: 3.6, sail: 7.0, facing: -0.5 };
export const HITCH = { x: 703, y: 3013, heading: 3.0 }; // 驢子平常站的地方

// 驢子回谷口村的路：繞過鎮的南邊，從南門外接上谷道
const WAY = [
  HITCH,
  { x: 694, y: 2972 },
  { x: 652, y: 2940 },
  { x: 592, y: 2918 },
  { x: 524, y: 2920 },
  ...Array.from({ length: 114 }, (_, i) => pointOnRoad(688 - i * 6, 1.2)),
];
const LENGTHS = WAY.slice(1).map((p, i) => distance(p, WAY[i]));
export const RIDE_LENGTH = LENGTHS.reduce((sum, length) => sum + length, 0);
export function alongRide(metres) {
  let left = Math.min(RIDE_LENGTH, Math.max(0, metres));
  for (let i = 0; i < LENGTHS.length; i++) {
    if (left > LENGTHS[i] && i < LENGTHS.length - 1) {
      left -= LENGTHS[i];
      continue;
    }
    const [a, b] = [WAY[i], WAY[i + 1]];
    const t = left / LENGTHS[i];
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), heading: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return WAY.at(-1);
}
const roadStart = RIDE_LENGTH - 678;
export const rideAt = along => roadStart + (688 - along); // 谷道第幾公尺，換成驢子走了多遠

// 桌子的四個座位；第四個空著
export const SEATS = [
  [-0.5, -0.95, Math.PI / 2],
  [0.5, -0.95, Math.PI / 2],
  [-0.5, 0.95, -Math.PI / 2],
  [0.5, 0.95, -Math.PI / 2],
].map(([right, forward, turn]) => {
  // TABLE 的前方是東邊
  const { x, y, tx, ty } = TABLE;
  return {
    x: x + tx * forward + ty * right,
    y: y + ty * forward - tx * right,
    heading: Math.atan2(ty, tx) + (forward < 0 ? 0 : Math.PI) + 0 * turn,
  };
});
export const RIM = { x: FOUNTAIN.x - FOUNTAIN.radius + 0.28, y: FOUNTAIN.y, heading: Math.PI, lift: 0.62 };

// 岩羊站的石臺：谷口兩邊的坡上，抬頭就看得見
export const LEDGES = [];
for (let i = 0; i < 60 && LEDGES.length < 8; i++) {
  const side = i % 2 ? 1 : -1;
  const at = pointOnRoad(STOP_AT.pass - 46 + 120 * hash(i, 901), side * (15.5 + 15 * hash(i, 902)));
  if (LEDGES.some(other => distance(other, at) < 9) || distance(at, SPOTS.scratch) < 7) continue;
  const road = pointOnRoad(STOP_AT.pass, 0);
  LEDGES.push({ x: at.x, y: at.y, heading: Math.atan2(road.y - at.y, road.x - at.x) });
}
