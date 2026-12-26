// 腳下的坡朝哪邊。
import { groundHeight } from './land.js';

export { groundHeight };

// 地面法線，three.js 座標
export function onSlope(x, y, reach = 0.55) {
  const nx = groundHeight(x - reach, y) - groundHeight(x + reach, y);
  const nz = groundHeight(x, y + reach) - groundHeight(x, y - reach);
  const ny = 2 * reach;
  const length = Math.hypot(nx, ny, nz);
  return { x: nx / length, y: ny / length, z: nz / length };
}
