// 大地形：任何座標都直接算得出高度，不必先建格點。
import { distanceToSegment, ellipseMask, fbm, lerp, smoothstep } from '../lib/math.js';
import { MAP, onLeg } from '../legs/current.js';
import { PLAN_SCALE, SPOTS, STOP_AT, TOWER, nearestOnRoad, pointOnRoad } from './route.js';

// 橫過路的緩坡
const plotRidge = ({ along, height, width, reach = 330 }) => {
  const p = pointOnRoad(along * PLAN_SCALE);
  return {
    a: [p.x + p.ty * reach, p.y - p.tx * reach],
    b: [p.x - p.ty * reach, p.y + p.tx * reach],
    height,
    width,
  };
};
let RIDGES;
export let relief; // 這一段路自己的山丘，見 legs/<哪一段>/map.js
let MARSH; // 沼地：一片高低剛好在水面上下的地
let DRYLAND; // 荒野
onLeg(() => {
  RIDGES = MAP.ridges.map(plotRidge);
  relief = MAP.createRelief({ pointOnRoad, nearestOnRoad, STOP_AT, SPOTS, TOWER, PLAN_SCALE });
  MARSH = MAP.marsh;
  DRYLAND = MAP.dryland;
});

// 1 以內是起點之鎮
export const cityEdge = (x, y) => Math.hypot((x - 450) / 3100, (y + 3450) / 1790);

// 整層的湖。r 是離湖心多遠，1 是岸邊
export const LAKES = [
  { id: 'bright-water', x: -400, y: 900, rx: 600, ry: 280, level: 9.6, depth: 4 }, // 從林盡望出去的那片水
  { id: 'marsh-lake', x: 1050, y: 380, rx: 620, ry: 520, level: 9.6, depth: 4.5 }, // 湖沼地南邊的大湖
  { id: 'west-lake', x: -2905, y: -3735, rx: 235, ry: 250, level: 11.2, depth: 4 }, // 城西南邊的湖，再過去就是天空
];
const shoreOf = ({ x: cx, y: cy, rx, ry }, x, y) =>
  Math.hypot((x - cx) / rx, (y - cy) / ry) +
  0.09 * Math.sin(Math.atan2(y - cy, x - cx) * 5 + 1.3) +
  0.04 * Math.sin(Math.atan2(y - cy, x - cx) * 11);
function digLakes(height, x, y) {
  let result = height;
  for (const lake of LAKES) {
    if (Math.abs(x - lake.x) > lake.rx * 1.7 || Math.abs(y - lake.y) > lake.ry * 1.7) continue;
    const r = shoreOf(lake, x, y);
    if (r < 1) result = lerp(lake.level - lake.depth, lake.level - 0.15, smoothstep(0.6, 1, r));
    else if (r < 1.5) result = lerp(lake.level - 0.15, height, smoothstep(1, 1.5, r));
  }
  return result;
}
// 腳下是湖水就是 true
export const isInLake = (x, y) => LAKES.some(lake => shoreOf(lake, x, y) < 0.985);

// 1 在沼裡、0 在外面
export const marshShare = (x, y) => {
  if (!MARSH) return 0;
  const r = Math.hypot((x - MARSH.x) / MARSH.rx, (y - MARSH.y) / MARSH.ry) + 0.24 * (fbm(x / 95, y / 95, 133, 2) - 0.5);
  return 1 - smoothstep(0.84, 1.04, r);
};
function sinkMarsh(height, x, y) {
  const share = marshShare(x, y);
  if (share <= 0) return height;
  const hummocks = (fbm(x / 24, y / 24, 131, 3) - 0.5) * 3.1 + (fbm(x / 74, y / 74, 137, 2) - 0.5) * 1.5;
  return lerp(height, MARSH.level - 0.02 + hummocks, share);
}

// 荒野：1 在中間、0 在外面。草、樹、野花都不長；畫面上同一條公式在 view/land-shader.js
export const dryness = (x, y) => {
  if (!DRYLAND) return 0;
  const r = Math.hypot((x - DRYLAND.x) / DRYLAND.rx, (y - DRYLAND.y) / DRYLAND.ry) + 0.05 * Math.sin(x / 61 + Math.sin(y / 83) * 2);
  return 1 - smoothstep(0.78, 1.02, r);
};

// 樹林濃度 0～1。邊緣用雜訊打散，林線才不會是一條弧
export function woodDensity(x, y) {
  const horunkaForest = 1 - Math.hypot((x + 3350) / 1350, (y - 470) / 930);
  const eastWood = 1 - Math.hypot((x + 2420) / 760, (y - 400) / 430); // 往美黛的路，前一公里半都在林子裡
  const ragged = (fbm(x / 130, y / 130, 31) - 0.5) * 0.22 + (fbm(x / 34, y / 34, 35, 2) - 0.5) * 0.1;
  return Math.max(
    smoothstep(0, 0.32, horunkaForest + ragged),
    smoothstep(0, 0.32, eastWood + ragged),
    ellipseMask(x, y, 100, 4150, 1300, 700),
    ellipseMask(x, y, 3500, 500, 1000, 1600) * 0.8,
    ellipseMask(x, y, -2250, 1650, 950, 900) * 0.8,
    ellipseMask(x, y, -1960, 2080, 620, 520) * 0.85 * (1 - dryness(x, y)), // 林子一直長到荒野邊
  );
}

export function rawHeight(x, y) {
  let height = 16;
  height += (fbm(x / 520, y / 520, 1) - 0.5) * 17;
  height += (fbm(x / 95, y / 95, 5, 2) - 0.5) * 2.6;
  height -= smoothstep(-3300, -4700, x) * 14; // 往西低下去，看得到世界的邊

  const city = cityEdge(x, y);
  height = lerp(height, 12, 1 - smoothstep(1, 1.05, city));

  for (const ridge of RIDGES) {
    if (Math.abs(x - ridge.a[0]) > 900 || Math.abs(y - ridge.a[1]) > 900) continue;
    const { distance, t } = distanceToSegment(x, y, ridge.a, ridge.b);
    height += ridge.height * Math.exp(-((distance / ridge.width) ** 2)) * smoothstep(0, 0.2, t) * smoothstep(0, 0.2, 1 - t);
  }
  height += relief.heightAt(x, y, city);

  // 遠處的山
  height += ellipseMask(x, y, -2250, 1650, 1100, 1000) * 70 * fbm(x / 330, y / 330, 9);
  height += ellipseMask(x, y, -3300, 3000, 1500) * 210 * fbm(x / 700, y / 700, 15);
  height += ellipseMask(x, y, 2650, 3000, 1500, 1400) * 160 * fbm(x / 600, y / 600, 17);
  return digLakes(sinkMarsh(height, x, y), x, y);
}
