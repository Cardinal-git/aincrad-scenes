// 舊田的界牆經過哪裡、哪裡塌了。畫在 old-walls.js。
import { fbm, hash, smoothstep } from '../lib/math.js';
import { distanceToRoad, distanceToStream, isInLake, pointOnRoad, surfaceAt, waterDepth } from '../terrain/land.js';
import { trunksNear } from '../terrain/planting.js';
import { isBuiltOn } from './floors.js';

// 一道牆經過的點。離路 off 公尺，走到 to 之後轉彎，離開路 away 公尺
export function pathOf({ from, to, side, off = 7, away = 90, start = 0 }, step) {
  const points = [];
  const corner = pointOnRoad(to, side * off);
  const out = [corner.ty * side, -corner.tx * side];
  // 頭一段也可以從原野裡走過來
  if (start) {
    const first = pointOnRoad(from, side * off);
    for (let d = start; d > 0; d -= step) points.push({ x: first.x + first.ty * side * d + 5 * Math.sin(d / 23), y: first.y - first.tx * side * d });
  }
  for (let along = from; along < to; along += step) {
    const { x, y } = pointOnRoad(along, side * (off + 0.7 * Math.sin(along / 17)));
    points.push({ x, y });
  }
  for (let d = 0; d <= away; d += step) {
    const drift = 0.12 * d * Math.sin(d / 41 + from); // 沒有一道牆是直的
    points.push({ x: corner.x + out[0] * d + corner.tx * drift, y: corner.y + out[1] * d + corner.ty * drift });
  }
  return points;
}

// 這裡牆還剩幾成高。0 是缺口：塌了、有路穿過、有樹、有水、有房子
export function standsAt({ x, y }) {
  if (distanceToRoad(x, y) < 5 || distanceToStream(x, y) < 6 || isInLake(x, y) || waterDepth(x, y) > 0 || isBuiltOn(x, y)) return 0;
  if (['field', 'mud', 'softSoil', 'bare'].some(kind => surfaceAt(x, y, kind) > 0.2)) return 0;
  if (trunksNear(x, y).some(tree => Math.hypot(tree.x - x, tree.y - y) < tree.radius + 0.7)) return 0;
  const kept = smoothstep(0.24, 0.37, fbm(x / 15, y / 15, 143, 2));
  return kept * (0.74 + 0.26 * hash(Math.round(x), Math.round(y), 144));
}
