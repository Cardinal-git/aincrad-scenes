// 只記畫面上的磨耗。不回寫地圖、通行、樓板或腳步聲。
// 分批建房會先後來兩次，同一間只取一次原草圖給的門位。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { LEG_ID, MAP, perLeg } from '../legs/current.js';
import { nearestOnRoad, pointOnRoad, ROAD_LENGTH, SPOTS } from '../terrain/land.js';
import { hash, lerp, smoothstep } from '../lib/math.js';

const doorsHere = perLeg(() => new Map());
const gatheringHere = perLeg(() => new Set());
export function rememberDoor(h, doorX, town) {
  if (!town || h.isPlain || !Number.isFinite(doorX) || doorsHere().has(h)) return;
  const { x, y, turn, depth, porch } = h;
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const at = (r) => ({ x: x + c * doorX + s * r, y: y + s * doorX - c * r });
  const lip = depth / 2 + (porch ? 2.04 : 0);
  doorsHere().set(h, { h, town, c, s, from: at(lip - 0.18), to: at(lip + 1.34) });
}
export const rememberStop = (p) => gatheringHere().add(p);

// 村鎮第二排以後的房子不能逕直連到大路。只在建場時，從主路向外漫過空地，
// 反查門到路的連線；把階梯狀折線用鄰近五點的平均位置磨順。
function throughTown(cx, cy, buildings) {
  const size = 229,
    left = cx - 114,
    low = cy - 114;
  const index = ({ x, y }) => Math.round(x - left) + Math.round(y - low) * size;
  const point = (i) => ({ x: left + (i % size), y: low + Math.floor(i / size) });
  const back = new Int32Array(size * size).fill(-1);
  for (const { h, c, s } of buildings) {
    const { x, y, width, depth } = h;
    for (let u = -11; u <= 11; u++)
      for (let v = -11; v <= 11; v++) {
        const k = index(h) + u + v * size,
          p = point(k);
        const dx = p.x - x,
          dy = p.y - y;
        if (Math.abs(dx * c + dy * s) < width / 2 + 0.65 && Math.abs(dx * s - dy * c) < depth / 2 + 0.65) back[k] = -2;
      }
  }
  const queue = [],
    cost = new Int32Array(size * size).fill(100000);
  for (let a = 0; a < ROAD_LENGTH; a += 0.75) {
    const p = pointOnRoad(a);
    if (Math.abs(p.x - cx) > 111 || Math.abs(p.y - cy) > 111) continue;
    const k = index(p);
    if (back[k] === -1) {
      cost[k] = 0;
      queue.push((back[k] = k));
    }
  }
  const moves = [1, -1, size, -size, size + 1, size - 1, 1 - size, -1 - size];
  // 直走十、斜走十四。後來的腳步偏好早已有人踩出的地方。
  const spread = () => {
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      if (k % size === 0 || k % size === size - 1) continue;
      for (let j = 0; j < moves.length; j++) {
        const q = k + moves[j],
          next = cost[k] + (j < 4 ? 10 : 14);
        if (back[q] !== -2 && next < cost[q]) {
          back[q] = k;
          cost[q] = next;
          queue.push(q);
        }
      }
    }
    queue.length = 0;
  };
  spread();
  return (p) => {
    let k = index(p);
    if (back[k] === -2) k = moves.map((d) => k + d).find((j) => back[j] >= 0);
    if (!(back[k] >= 0)) return [p];
    const path = [p],
      track = [];
    while (back[k] !== k) {
      k = back[k];
      path.push(point(k));
      track.push(k);
    }
    let discount = 0;
    for (const j of track.reverse()) {
      discount += 3;
      if (back[j] !== j && cost[j] > discount) {
        cost[j] = discount;
        queue.push(j);
      }
    }
    spread();
    return path.map((v, i) => {
      if (i === 0 || i === path.length - 1) return v;
      const span = path.slice(Math.max(0, i - 2), i + 3);
      return span.reduce((a, b) => ({ x: a.x + b.x / span.length, y: a.y + b.y / span.length }), { x: 0, y: 0 });
    });
  };
}

// 只鋪有足跡的 64 m 方格，邊緣多取一列供雙線性內插。
// 同一張 R8 圖的第零格放頁號；找不到頁即沒有磨耗。
const CELL = 64,
  SCALE = 3,
  PAGE = CELL * SCALE + 2;
export function bakeApproaches() {
  const pages = new Map();
  function stamp(x, y, r, amount) {
    if (LEG_ID === 'outer-town' && Math.hypot(x - SPOTS.postern.x, y - SPOTS.postern.y) < 24 + r + 0.35) return;
    const x0 = Math.floor((x - r) / CELL),
      x1 = Math.floor((x + r) / CELL);
    const y0 = Math.floor((y - r) / CELL),
      y1 = Math.floor((y + r) / CELL);
    for (let tx = x0; tx <= x1; tx++)
      for (let ty = y0; ty <= y1; ty++) {
        const key = tx + 80 + (ty + 80) * 160;
        if (!pages.has(key)) pages.set(key, new Uint8Array(PAGE * PAGE));
        const data = pages.get(key);
        const u = (x - tx * CELL) * SCALE + 1,
          v = (y - ty * CELL) * SCALE + 1,
          R = r * SCALE;
        for (let j = Math.max(0, Math.floor(v - R)); j <= Math.min(PAGE - 1, v + R); j++)
          for (let i = Math.max(0, Math.floor(u - R)); i <= Math.min(PAGE - 1, u + R); i++) {
            const d = ((i - u) ** 2 + (j - v) ** 2) / (R * R);
            const a = amount * (1 - smoothstep(0.04, 1, d));
            data[i + j * PAGE] = Math.max(data[i + j * PAGE], Math.round(255 * a));
          }
      }
  }
  const list = [...doorsHere().values()];
  const towns = {};
  for (const [town, x, y] of [
    ['hor', -3150, 250],
    ['tol', 560, 3030],
  ]) {
    const houses = list.filter((d) => d.town === town);
    if (houses.length) towns[town] = throughTown(x, y, houses);
  }
  function wear(start, p, town, seed, wide) {
    const road = nearestOnRoad(p.x, p.y);

    const path = towns[town]?.(p) ?? [p, pointOnRoad(road.along)];
    if (path.length === 1) path.push(pointOnRoad(road.along));
    path.unshift(start);
    let length = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        dx = b.x - a.x,
        dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (!d) continue;
      const steps = Math.ceil(d / 0.29);
      for (let j = 0; j < steps; j++) {
        const t = j / steps,
          s = length + t * d;
        const shoulder = 1 - smoothstep(0, wide ? 4.5 : 3.8, s);
        const wiggle = 0.19 * Math.sin(s * 0.93 + seed) * Math.min(1, s * 0.44);
        const x = a.x + t * dx - (wiggle * dy) / d,
          y = a.y + t * dy + (wiggle * dx) / d;
        const radius = 0.71 + hash(seed, Math.floor(s * 1.3), 31) * 0.31 + shoulder * (wide ? 1.85 : 0.62);
        stamp(x, y, radius, 0.66 + 0.34 * shoulder);
        const spot = hash(seed, Math.floor(s * 3), 47);
        const side = radius * (spot > 0.5 ? 0.68 : -0.68);
        if (spot < 0.22 || spot > 0.78)
          stamp(x - (side * dy) / d, y + (side * dx) / d, 0.32 + 0.39 * spot, 0.34 + 0.24 * shoulder);
      }
      length += d;
    }
  }
  // 路旁邊人自己踩出來的小徑：從路邊岔出去，走一段，再併回來。見各段 map.js 的 treads
  function walkBeside({ from, to, right, half, amount }) {
    const joins = Math.sign(right) * 1.5;
    for (let along = from; along < to; along += 0.4) {
      const apart = smoothstep(from, from + 34, along) * (1 - smoothstep(to - 34, to, along));
      const drift = apart * (0.42 * Math.sin(along / 11 + right) + 0.16 * Math.sin(along / 3.7 + right * 2));
      const p = pointOnRoad(along, lerp(joins, right, apart) + drift);
      const worn = hash(Math.floor(along / 2.2), Math.round(right * 10), 53);
      stamp(p.x, p.y, half * (0.86 + 0.3 * worn), amount * (0.8 + 0.2 * worn));
    }
  }
  if (towns.hor || towns.tol) {
    for (const d of list) d.away = nearestOnRoad(d.from.x, d.from.y).distance;
    list.sort((a, b) => b.away - a.away);
  }
  list.forEach(({ from, to, town, h }) => wear(from, to, town, h.seed, false));
  const stops = [...gatheringHere()];
  if (SPOTS.well && LEG_ID === 'outer-town') stops.push(SPOTS.well);
  stops.forEach((p, i) => wear(p, p, towns.tol ? 'tol' : '', i + 400, true));
  if (towns.hor) stamp(-3150, 250, 3.1, 0.98);
  for (const tread of MAP.treads ?? []) walkBeside(tread);
  const n = Math.ceil(Math.sqrt(pages.size + 1)),
    span = PAGE * n;
  const data = new Uint8Array(span * span);
  let page = 0;
  for (const [key, arr] of pages) {
    if (page === 255) break;
    data[(key % 160) + Math.floor(key / 160) * span] = ++page;
    const at = (page % n) * PAGE + Math.floor(page / n) * PAGE * span;
    for (let j = 0; j < PAGE; j++) data.set(arr.subarray(j * PAGE, (j + 1) * PAGE), at + j * span);
  }
  gatheringHere().clear(); // 下次回到這一段，蓋房子的時候會再登記
  const map = new THREE.DataTexture(data, span, span, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const WEAR_GLSL = /* glsl */ `
uniform sampler2D treadMap;
float thresholdWear(vec2 p) {
  ivec2 tileId=ivec2(floor(p/64.))+80;
  if(any(lessThan(tileId,ivec2(0)))||any(greaterThanEqual(tileId,ivec2(160))))return 0.;
  int page=int(texelFetch(treadMap,tileId,0).r*255.+.5);
  if(page==0)return 0.;
  int size=textureSize(treadMap,0).x;
  int n=size/194;
  vec2 xy=vec2(page%n,page/n)*194.+mod(p,64.)*3.+1.5;
  return texture2D(treadMap,xy/float(size)).r;
}`;
