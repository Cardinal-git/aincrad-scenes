// 塔前的路上，東西在哪、巡邏的走哪一圈。只有數字，不引用 three.js。
import { distance, lerp } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, TOWER, pointOnRoad } from '../../terrain/land.js';

// 巡邏的一圈：從岩洞出來，橫過路，繞到木片樹後面，再橫過路回去。一圈大約四分鐘
const LOOP = [
  offsetFrom(SPOTS.cave, 0, -4),
  pointOnRoad(STOP_AT.crossing + 14, 40),
  pointOnRoad(STOP_AT.crossing, 0),
  pointOnRoad(STOP_AT.crossing - 12, -30),
  pointOnRoad(STOP_AT.crossing - 80, -44),
  pointOnRoad(STOP_AT.clappers + 26, -26),
  pointOnRoad(STOP_AT.clappers + 8, 0),
  pointOnRoad(STOP_AT.clappers + 22, 34),
  pointOnRoad(STOP_AT.crossing - 60, 52),
];
const LENGTHS = LOOP.map((p, i) => distance(p, LOOP[(i + 1) % LOOP.length]));
export const LOOP_LENGTH = LENGTHS.reduce((sum, length) => sum + length, 0);
export function onLoop(metres) {
  let left = ((metres % LOOP_LENGTH) + LOOP_LENGTH) % LOOP_LENGTH;
  for (let i = 0; i < LOOP.length; i++) {
    if (left <= LENGTHS[i]) {
      const [a, b] = [LOOP[i], LOOP[(i + 1) % LOOP.length]];
      const t = left / LENGTHS[i];
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), heading: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    left -= LENGTHS[i];
  }
  return LOOP[0];
}

export const CLAPPER_TREES = [SPOTS.clapper0, SPOTS.clapper1, SPOTS.clapper2];
export const MAP_SHEET = { ...offsetFrom(SPOTS.camp, 4.6, 2.5), tx: SPOTS.camp.tx, ty: SPOTS.camp.ty };
export const FIRE = offsetFrom(SPOTS.camp, 0, 0);
// 塔門：寬九公尺、高十五公尺，永遠開著。門擋在左邊那一扇底下
export const BASE_RADIUS = TOWER.radius + 12; // 底座比塔身寬一圈，門洞才有深度
export const DOOR = { x: 0, y: TOWER.y - BASE_RADIUS - 1.2, width: 9, height: 15 };
export const WEDGE = { x: -4.4, y: DOOR.y - 1.9 };
