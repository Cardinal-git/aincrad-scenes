// 居民換地方時怎麼走：直線走得過去就走直線，中間有房子、桌子、欄杆就繞過去。
import { lerp } from '../lib/math.js';

const CLEAR = 0.34; // 身體離東西多遠
const WIDEST = 320; // 格子最多這麼寬；越遠格子越大
const STEPS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.42],
  [1, -1, 1.42],
  [-1, 1, 1.42],
  [-1, -1, 1.42],
];

const crosses = (a, b, wall) => {
  const local = p => [(p.x - wall.x) * wall.tx + (p.y - wall.y) * wall.ty, (p.y - wall.y) * wall.tx - (p.x - wall.x) * wall.ty];
  const [alongA, sideA] = local(a);
  const [alongB, sideB] = local(b);
  if (sideA * sideB > 0) return false;
  const at = alongA + (alongB - alongA) * (sideA / (sideA - sideB || 1));
  return at > -0.2 && at < wall.length + 0.2;
};

const NEAR_END = 1.6; // 起點和終點本來就貼著的東西（椅子、門框），只有在它們旁邊這麼近才不算擋路

// 會擋路的東西分格子放好，問一點擋不擋才快
export function createObstacles({ solids, walls = [], isBlocked = () => false }) {
  const CELL = 8;
  const cells = new Map();
  for (const solid of solids) {
    const reach = solid.radius + CLEAR;
    for (let i = Math.floor((solid.x - reach) / CELL); i <= Math.floor((solid.x + reach) / CELL); i++)
      for (let j = Math.floor((solid.y - reach) / CELL); j <= Math.floor((solid.y + reach) / CELL); j++) {
        const key = `${i},${j}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(solid);
      }
  }
  const touching = ({ x, y }, room = CLEAR) =>
    (cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []).filter(s => Math.hypot(s.x - x, s.y - y) < s.radius + room);
  return {
    touching,
    isOpen: (point, isExcused = () => false) => touching(point).every(isExcused) && !isBlocked(point.x, point.y),
    wallBetween: (a, b) => walls.some(wall => crosses(a, b, wall)),
  };
}

// 一次算完
export function findDetour(from, to, obstacles) {
  const search = searchDetour(from, to, obstacles);
  for (;;) {
    const { done, value } = search.next();
    if (done) return value;
  }
}

const LOOKS_AROUND = 14; // 直線兩旁至少看這麼寬
const LOOKS_WIDER = 3; // 繞不過去（整道田籬擋著），再看寬幾倍
const AROUND_END = 2; // 起點和終點旁邊幾格之內，走得過去就算到
const REST_EVERY = 24; // 找幾格就停下來問一次還有沒有時間

// 要經過的點，最後一個是終點。找不到路就是 null：寧可不走，也不穿牆、不走河底。
// 遠的路要找很久，所以分很多次做：每次 yield 都可以先停，下一格畫面再繼續
export function* searchDetour(from, to, obstacles) {
  const margin = Math.max(LOOKS_AROUND, Math.hypot(to.x - from.x, to.y - from.y) * 0.3);
  return (yield* searchWithin(from, to, obstacles, margin)) ?? (yield* searchWithin(from, to, obstacles, margin * LOOKS_WIDER));
}

function* searchWithin(from, to, obstacles, margin) {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  if (long < 0.8) return [to];
  const [atStart, atEnd] = [from, to].map(end => new Set(obstacles.touching(end)));
  const isNear = (point, end) => Math.hypot(point.x - end.x, point.y - end.y) < NEAR_END;
  const isOpenAt = point =>
    obstacles.isOpen(point, solid => (atStart.has(solid) && isNear(point, from)) || (atEnd.has(solid) && isNear(point, to)));
  const canWalk = (a, b) => {
    if (obstacles.wallBetween(a, b)) return false;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!isOpenAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
    }
    return true;
  };
  if (canWalk(from, to)) return [to];
  const left = Math.min(from.x, to.x) - margin;
  const low = Math.min(from.y, to.y) - margin;
  const [width, height] = [Math.abs(to.x - from.x) + margin * 2, Math.abs(to.y - from.y) + margin * 2];
  const cell = Math.max(0.45, Math.max(width, height) / WIDEST);
  const columns = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;
  const pointAt = index => ({ x: left + (index % columns) * cell, y: low + Math.floor(index / columns) * cell });
  const indexOf = ({ x, y }) => Math.round((y - low) / cell) * columns + Math.round((x - left) / cell);
  const cost = new Float32Array(columns * rows).fill(Infinity);
  const parent = new Int32Array(columns * rows).fill(-1);
  const open = new Uint8Array(columns * rows); // 0 還沒問，1 走得過，2 走不過
  const isOpen = index => (open[index] ||= isOpenAt(pointAt(index)) ? 1 : 2) === 1;
  // 路遠的時候格子大，兩格中間也要看，不然會切過屋角
  const canStep = (a, b, far) => {
    if (obstacles.wallBetween(a, b)) return false;
    const parts = Math.ceil((cell * far) / 0.4);
    for (let i = 1; i < parts; i++) if (!isOpenAt({ x: lerp(a.x, b.x, i / parts), y: lerp(a.y, b.y, i / parts) })) return false;
    return true;
  };
  const guess = index => {
    const p = pointAt(index);
    return Math.hypot(to.x - p.x, to.y - p.y) / cell;
  };
  // 路遠的時候格子有兩公尺寬，起點和終點那一格的中心可能落在水裡或牆裡（碼頭的尾端）：旁邊走得過去的格子都算
  const heap = new Heap();
  const first = indexOf(from);
  for (let dj = -AROUND_END; dj <= AROUND_END; dj++)
    for (let di = -AROUND_END; di <= AROUND_END; di++) {
      const [i, j] = [(first % columns) + di, Math.floor(first / columns) + dj];
      if (i < 0 || j < 0 || i >= columns || j >= rows) continue;
      const index = j * columns + i;
      if (!isOpen(index) || !canWalk(from, pointAt(index))) continue;
      cost[index] = Math.hypot(pointAt(index).x - from.x, pointAt(index).y - from.y) / cell;
      heap.push(index, cost[index] + guess(index));
    }
  let last = -1;
  for (let count = 1; heap.size; count++) {
    if (count % REST_EVERY === 0) yield;
    const here = heap.pop();
    if (guess(here) < AROUND_END + 0.5 && canWalk(pointAt(here), to)) {
      last = here;
      break;
    }
    const [i, j] = [here % columns, Math.floor(here / columns)];
    for (const [di, dj, far] of STEPS) {
      const [ni, nj] = [i + di, j + dj];
      if (ni < 0 || nj < 0 || ni >= columns || nj >= rows) continue;
      const next = nj * columns + ni;
      const total = cost[here] + far;
      if (total >= cost[next] - 1e-4 || !isOpen(next) || !canStep(pointAt(here), pointAt(next), far)) continue;
      cost[next] = total;
      parent[next] = here;
      heap.push(next, total + guess(next));
    }
  }
  if (last < 0) return null;
  const cellsBack = [];
  for (let index = last; index >= 0; index = parent[index]) cellsBack.push(pointAt(index));
  // 拉直：看得到的最遠一點就直接走過去
  const all = [from, ...cellsBack.reverse(), to];
  const path = [];
  for (let i = 0; i < all.length - 1;) {
    let far = Math.min(all.length - 1, i + 60);
    while (far > i + 1 && !canWalk(all[i], all[far])) {
      far--;
      yield; // 試一段就停一下，不然這一格畫面會頓
    }
    path.push(all[far]);
    i = far;
    yield;
  }
  return path;
}

class Heap {
  items = [];
  get size() {
    return this.items.length;
  }
  push(value, rank) {
    const { items } = this;
    let i = items.push([rank, value]) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up][0] <= items[i][0]) break;
      [items[up], items[i]] = [items[i], items[up]];
      i = up;
    }
  }
  pop() {
    const { items } = this;
    const top = items[0][1];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      for (let i = 0; ;) {
        const [a, b] = [2 * i + 1, 2 * i + 2];
        let least = i;
        if (a < items.length && items[a][0] < items[least][0]) least = a;
        if (b < items.length && items[b][0] < items[least][0]) least = b;
        if (least === i) break;
        [items[least], items[i]] = [items[i], items[least]];
        i = least;
      }
    }
    return top;
  }
}
