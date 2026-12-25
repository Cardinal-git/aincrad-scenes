// 問這塊地問題的唯一入口：多高、離路多遠、腳下是什麼、看不看得到。
import { lerp } from '../lib/math.js';
import { MAP, onLeg } from '../legs/current.js';
import { marshShare, rawHeight, woodDensity } from './heights.js';
import { STREAM, pointOnRoad } from './route.js';
import { BOX, COLUMNS, SURFACE, insideBox, sampleGrid, surveyLand } from './survey.js';

export * from './route.js';
export { LAKES, dryness, isInLake, marshShare, rawHeight, woodDensity, cityEdge } from './heights.js';
export { BOX, COLUMNS, ROWS, SURFACE, insideBox, fieldCoordinates } from './survey.js';

let survey = null;
onLeg(() => {
  survey = null; // 用到才量
});
export function land() {
  survey ??= surveyLand();
  return survey;
}

export const groundHeight = (x, y) => (insideBox(x, y) ? sampleGrid(land().heights, x, y) : rawHeight(x, y));
export const woodAt = (x, y) => (insideBox(x, y) ? sampleGrid(land().wood, x, y) : woodDensity(x, y));
export const distanceToRoad = (x, y) => (insideBox(x, y) ? Math.abs(sampleGrid(land().roadDistance, x, y)) : Infinity);
export const distanceToStream = (x, y) => (STREAM && insideBox(x, y) ? Math.abs(sampleGrid(land().streamDistance, x, y)) : Infinity);

// 腳下某種地表有多少，0～1。kind 是 SURFACE 的鍵
export function surfaceAt(x, y, kind) {
  if (!insideBox(x, y)) return 0;
  const i = Math.round((x - BOX.x) / BOX.cell);
  const j = Math.round((y - BOX.y) / BOX.cell);
  return land().surface[(j * COLUMNS + i) * 4 + SURFACE[kind]] / 255;
}

// 沼地裡，腳下的水有多深（公尺）；不在水裡是 0
export function waterDepth(x, y) {
  if (!MAP.marsh || marshShare(x, y) < 0.02) return 0;
  return Math.max(0, MAP.marsh.level - groundHeight(x, y));
}
export const WADES_TO = 0.62; // 水到大腿就走不過去

const EYE_HEIGHT = 2.2;

// 沿視線一路檢查，被地面或樹冠擋住就是看不到
export function canSee(from, to, { throughTrees = false } = {}) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  for (let d = 4; d < length - 6; d += d < 1500 ? 6 : 40) {
    const t = d / length;
    const x = lerp(from.x, to.x, t);
    const y = lerp(from.y, to.y, t);
    let blocker = groundHeight(x, y);
    const inForest = !throughTrees && d > 30 && woodAt(x, y) > 0.45 && distanceToRoad(x, y) > 9;
    if (inForest) blocker += 9;
    if (blocker > lerp(from.z, to.z, t)) return false;
  }
  return true;
}

export function eyeOnRoad(along) {
  const p = pointOnRoad(along);
  return { x: p.x, y: p.y, z: groundHeight(p.x, p.y) + EYE_HEIGHT };
}

// 從路上某處往左 leftAngle 看，天際線在哪。站在那裡的東西會襯著天空
export function skylinePoint(along, leftAngle, reach = 80) {
  const eye = eyeOnRoad(along);
  const road = pointOnRoad(along);
  const angle = Math.atan2(road.ty, road.tx) + leftAngle;
  let best = null;
  for (let d = 14; d <= reach; d++) {
    const x = eye.x + Math.cos(angle) * d;
    const y = eye.y + Math.sin(angle) * d;
    const rise = (groundHeight(x, y) - eye.z) / d;
    if (!best || rise > best.rise) best = { x, y, distance: d, rise };
  }
  return best;
}
