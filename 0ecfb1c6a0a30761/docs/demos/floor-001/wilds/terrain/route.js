// 路、停點、地點、溪的位置，由 legs/<哪一段>/map.js 的資料算出來。
// 座標：圓盤中心為原點，x 向東、y 向北，公尺。改位置改那一段的 map.js。
import { MAP, onLeg } from '../legs/current.js';
import { distanceToSegment, lerp, clamp } from '../lib/math.js';
import { cumulativeLength, resample, smooth, sway } from '../lib/polyline.js';

export const ROAD_STEP = 6;

function buildRoad() {
  const rounded = smooth(smooth(resample(MAP.road, 6), 12), 12);
  return resample(sway(rounded, MAP.winding ?? 33, 330), ROAD_STEP);
}
export let ROAD;
export let ROAD_LENGTH;
onLeg(() => {
  ROAD = buildRoad();
  ROAD_LENGTH = cumulativeLength(ROAD).at(-1);
});

// 路上第 along 公尺、往右偏 right 公尺的點；tx、ty 是前進方向
export function pointOnRoad(along, right = 0) {
  const position = clamp((along / ROAD_LENGTH) * (ROAD.length - 1), 0, ROAD.length - 1.0001);
  const i = Math.floor(position);
  const [ax, ay] = ROAD[i];
  const [bx, by] = ROAD[i + 1];
  const length = Math.hypot(bx - ax, by - ay);
  const tx = (bx - ax) / length;
  const ty = (by - ay) / length;
  const t = position - i;
  return { x: lerp(ax, bx, t) + ty * right, y: lerp(ay, by, t) - tx * right, tx, ty };
}

// 離路最近的地方：第幾公尺、離多遠
export function nearestOnRoad(x, y) {
  const last = ROAD.length - 1;
  let nearest = 0;
  let nearestSquared = Infinity;
  for (let i = 0; i <= last; i += 3) {
    const squared = (ROAD[i][0] - x) ** 2 + (ROAD[i][1] - y) ** 2;
    if (squared < nearestSquared) {
      nearestSquared = squared;
      nearest = i;
    }
  }
  let along = 0;
  let distance = Infinity;
  for (let i = Math.max(0, nearest - 3); i < Math.min(last, nearest + 3); i++) {
    const hit = distanceToSegment(x, y, ROAD[i], ROAD[i + 1]);
    if (hit.distance < distance) {
      distance = hit.distance;
      along = ((i + hit.t) / last) * ROAD_LENGTH;
    }
  }
  return { along, distance };
}

export const TOWER = { x: 0, y: 4820, height: 420, radius: 150 };
export const FLOOR_RADIUS = 5000;

const beside = (stopId, forward, right) => pointOnRoad(STOP_AT[stopId] + forward, right);

export let PLAN_SCALE; // 藍圖上的公尺數，換成這條曲線上的公尺數
export let STOPS;
export let STOP_AT;
export let SPOTS; // 有名字的地點。作息表的 at 就是這裡的名字
export let WORM_PATCHES; // 踩上去會出事的軟土
onLeg(() => {
  PLAN_SCALE = ROAD_LENGTH / MAP.planLength;
  STOPS = MAP.stops.map(stop => ({ ...stop, along: stop.plan * PLAN_SCALE }));
  STOP_AT = Object.fromEntries(STOPS.map(stop => [stop.id, stop.along]));
  SPOTS = MAP.spots(beside);
  WORM_PATCHES = (MAP.wormPatches ?? []).map(({ stop, forward, right, radius }) => ({ ...beside(stop, forward, right), radius }));
});

// 會繞回主路的假路；side 是它在主路的哪一側
function plotFalseTrail({ stop, from, to, bulge }) {
  const points = [];
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    const p = pointOnRoad(STOP_AT[stop] + lerp(from, to, t), bulge * Math.sin(t * Math.PI) ** 0.7);
    points.push([p.x, p.y]);
  }
  return { points: resample(points, ROAD_STEP), side: Math.sign(bulge) };
}
// 不繞回來的小路，直接給座標
const plotSideTrail = points => ({ points: resample(smooth(resample(points, 6), 3), ROAD_STEP), side: 1 });
export let FALSE_TRAILS;
onLeg(() => {
  FALSE_TRAILS = [...(MAP.falseTrails ?? []).map(plotFalseTrail), ...(MAP.sideTrails ?? []).map(plotSideTrail)];
});

// 溪（或水渠）在某個停點橫過路。path 是一串 [往右幾公尺, 往前幾公尺]，由上游到下游
function buildStream() {
  if (!MAP.stream) return null;
  // points：不橫過路的河，直接給座標
  if (MAP.stream.points) return resample(smooth(resample(MAP.stream.points, 6), 5), ROAD_STEP);
  const crossing = pointOnRoad(STOP_AT[MAP.stream.stop]);
  const nodes = MAP.stream.path.map(([right, forward = 0]) => [
    crossing.x + crossing.ty * right + crossing.tx * forward,
    crossing.y - crossing.tx * right + crossing.ty * forward,
  ]);
  return resample(smooth(resample(nodes, 6), 5), ROAD_STEP);
}
export let STREAM;
onLeg(() => {
  STREAM = buildStream();
});
