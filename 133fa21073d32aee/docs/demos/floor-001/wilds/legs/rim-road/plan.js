// 外緣環路上東西的位置。只有數字，不引用 three.js。
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { PILLAR, RIM } from './map.js';

export { PILLAR, RIM };
const CITY = { x: 450, y: -3450, halfWidth: 3100, halfHeight: 1790 }; // 跟 places/city.js 同一圈

// 城牆外面那一面，離某個地方最近的點；n 是牆朝外的方向
export function onWall(near, along = 0) {
  const angle = Math.atan2((near.y - CITY.y) / CITY.halfHeight, (near.x - CITY.x) / CITY.halfWidth) + along / 2600;
  const x = CITY.x + CITY.halfWidth * Math.cos(angle);
  const y = CITY.y + CITY.halfHeight * Math.sin(angle);
  const n = [Math.cos(angle) / CITY.halfWidth, Math.sin(angle) / CITY.halfHeight];
  const long = Math.hypot(...n);
  const [nx, ny] = [n[0] / long, n[1] / long];
  return { x: x + nx * 1.62, y: y + ny * 1.62, nx, ny, tx: nx, ty: ny, heading: Math.atan2(ny, nx) };
}

// 世界的邊：從圓心看過去的那個方向，離邊緣 back 公尺
export function atEdge(near, back = 0, aside = 0) {
  const angle = Math.atan2(near.y, near.x) + aside / RIM;
  const reach = RIM - back;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, tx: Math.cos(angle), ty: Math.sin(angle), heading: angle };
}

export const CLIFF = atEdge(SPOTS.cliff, 0);
export const HAT_FENCE = atEdge(SPOTS.cliff, 27, 12); // 掛帽子的欄杆，離邊緣還有二十幾步
export const NET = atEdge(SPOTS.cliff, 0, -9); // 接東西的網，伸在外面
export const TREE = atEdge(SPOTS.cliff, 34, -9); // 綁繩子的木樁
export const VANE = atEdge(SPOTS.cliff, 7, -28);
export const BOLT = atEdge(SPOTS.bolt, 13);
export const HOVER = atEdge(SPOTS.hover, 4);
export const SUNSET = atEdge(SPOTS.sunset, 40);

// 燕子的洞：牆上兩公尺到九公尺高
export const NEST_WALL = onWall(SPOTS.swallows);
export const MASON_WALL = onWall(SPOTS.mason);
export const NESTS = Array.from({ length: 16 }, (_, i) => ({
  along: (i % 8) * 1.5 - 5.2 + 0.6 * Math.sin(i * 2.3),
  up: 3.2 + 1.6 * Math.floor(i / 8) * 1.6 + 0.9 * Math.sin(i * 1.7),
}));
export const wallHeight = groundHeight(NEST_WALL.x, NEST_WALL.y);
export const beside = (spot, right, forward, facing = 0) => ({
  ...offsetFrom(spot, right, forward),
  heading: Math.atan2(spot.ty, spot.tx) + facing,
});
export const BRINK = 7; // 走到離邊緣這麼近就不再往前
export const FAR_END = pointOnRoad(STOP_AT.milestone);
