// 動物在兩個地點之間怎麼走：沿著路的左邊，過溪一定走橋。
import { MAP, perLeg } from '../legs/current.js';
import { lerp, smoothstep } from '../lib/math.js';
import { cumulativeLength } from '../lib/polyline.js';
import { SPOTS, STOP_AT, nearestOnRoad, pointOnRoad } from '../terrain/land.js';

const OFF_ROAD = 20;
const trails = perLeg(() => new Map());

function plotTrail(fromId, toId) {
  const from = SPOTS[fromId];
  const to = SPOTS[toId];
  const start = nearestOnRoad(from.x, from.y).along;
  const end = nearestOnRoad(to.x, to.y).along;
  const steps = Math.max(1, Math.round(Math.abs(end - start) / 8));
  const points = [[from.x, from.y]];
  for (let k = 1; k < steps; k++) {
    const along = lerp(start, end, k / steps);
    const toBridge = MAP.animalsKeepToRoadAt ? Math.abs(along - STOP_AT[MAP.animalsKeepToRoadAt]) : Infinity;
    const p = pointOnRoad(along, -(OFF_ROAD + 5 * Math.sin(along / 37)) * smoothstep(9, 44, toBridge));
    points.push([p.x, p.y]);
  }
  points.push([to.x, to.y]);
  const lengths = cumulativeLength(points);
  return { points, lengths, length: lengths.at(-1) };
}

export function trailBetween(fromId, toId) {
  const key = `${fromId}>${toId}`;
  const known = trails();
  if (!known.has(key)) known.set(key, plotTrail(fromId, toId));
  return known.get(key);
}

export function pointOnTrail(trail, along) {
  const target = Math.max(0, Math.min(trail.length, along));
  const i = Math.max(1, trail.lengths.findIndex(length => length >= target));
  const [ax, ay] = trail.points[i - 1];
  const [bx, by] = trail.points[i];
  const t = (target - trail.lengths[i - 1]) / (trail.lengths[i] - trail.lengths[i - 1] || 1);
  return { x: lerp(ax, bx, t), y: lerp(ay, by, t), heading: Math.atan2(by - ay, bx - ax) };
}

// 一群動物此刻的中心
export function groupCentre(group) {
  if (group.doing !== 'travel') return SPOTS[group.at];
  const trail = trailBetween(group.from, group.at);
  return pointOnTrail(trail, group.progress * trail.length);
}
