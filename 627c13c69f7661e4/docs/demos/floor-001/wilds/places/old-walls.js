// 舊田的界牆：乾砌的矮石牆沿著路走一段，然後轉彎，往原野裡去。有的地方塌了，草從缺口長過去。
// 這一帶以前有人耕過。田沒有了，牆還記得它有多大。每一段路放在哪裡寫在 map.js 的 oldWalls。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { MAP } from '../legs/current.js';
import { createWall } from '../lib/walls.js';
import { hash, lerp } from '../lib/math.js';
import { distanceToRoad, groundHeight } from '../terrain/land.js';
import { pathOf, standsAt } from './old-walls-plan.js';
import { PropBatch } from './prop-batch.js';

const HEIGHT = 0.92;
const HALF_BASE = 0.36;
const HALF_TOP = 0.21;
const STONES = ['#8b897c', '#7a796e', '#989483', '#6d6e63', '#807f5e'];
const PIECE = 42; // 幾公尺併成一個網格

export function createOldWalls(quality, materials) {
  const isFine = quality.name === 'desktop';
  const step = isFine ? 0.62 : quality.name === 'laptop' ? 1.3 : 1.9;
  const courses = isFine ? 3 : 1;
  const within = { desktop: 520, laptop: 190, phone: 110 }[quality.name];
  const meshes = [];
  const walls = [];
  for (const [n, line] of MAP.oldWalls.entries()) {
    const points = pathOf(line, step);
    let batch = new PropBatch();
    let used = 0;
    const flush = () => {
      if (used) for (const mesh of batch.build('old-wall', materials)) meshes.push({ mesh, within, castsShadow: true });
      batch = new PropBatch();
      used = 0;
    };
    let standing = null; // 走不過去的那一段從哪裡開始
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const tall = Math.min(standsAt(a), standsAt(b));
      const isSolid = tall > 0.45;
      if (isSolid) standing ??= a;
      if (standing && (!isSolid || i % 8 === 0 || i === points.length - 1)) {
        if (Math.hypot(a.x - standing.x, a.y - standing.y) > 0.3) walls.push(createWall(standing, a));
        standing = isSolid ? a : null;
      }
      if (tall > 0.08) addPiece(batch, a, b, tall, { seed: n * 1000 + i, courses, isFine });
      else if (isFine && hash(i, n, 145) < 0.5) addRubble(batch, a, n * 1000 + i);
      used += step;
      if (used > PIECE) flush();
    }
    flush();
  }
  return { solids: [], walls, meshes };
}

// 牆的一小段。近看是一層一層的石頭，輕量檔是一塊有斜邊的長條
function addPiece(batch, a, b, tall, { seed, courses, isFine }) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const [tx, ty] = [(b.x - a.x) / length, (b.y - a.y) / length];
  const [low, high] = [groundHeight(a.x, a.y), groundHeight(b.x, b.y)];
  // 輕量檔一塊就是一段：高低、寬窄差多一點，才不會像一條水泥
  const height = HEIGHT * tall * (isFine ? 1 : 0.72 + 0.42 * hash(seed, 154));
  const wide = isFine ? 1 : 0.8 + 0.45 * hash(seed, 155);
  const layers = Math.max(1, Math.round(courses * tall));
  for (let j = 0; j < layers; j++) {
    const [from, to] = [j / layers, (j + 1) / layers];
    // 上下兩層錯開半塊
    const slide = isFine ? (j % 2 ? 0.5 : 0) + 0.24 * (hash(seed, j, 146) - 0.5) : 0;
    const [s, e] = [slide, slide + (isFine ? 0.965 : 1)];
    const half = share => lerp(HALF_BASE, HALF_TOP, share) * (isFine ? 0.94 + 0.16 * hash(seed, j, 147) : wide);
    const at = (along, share, across) => {
      const ground = lerp(low, high, along);
      const rough = isFine ? 0.05 * (hash(Math.round(along * 7) + seed * 3, Math.round(share * 9), across > 0 ? 148 : 149) - 0.5) : 0;
      return [
        a.x + tx * length * along - ty * across,
        ground - (share === 0 ? 0.16 : 0) + height * share + rough,
        -(a.y + ty * length * along + tx * across),
      ];
    };
    const corners = [];
    for (const share of [from, isFine ? to - 0.02 : to])
      for (const [along, sign] of [[s, -1], [e, -1], [e, 1], [s, 1]]) corners.push(at(along, share, sign * half(share)));
    const faces = [[0, 1, 5, 4], [2, 3, 7, 6], [4, 5, 6, 7], [1, 2, 6, 5], [3, 0, 4, 7]];
    const positions = faces.flatMap(([p, q, r, t]) => [p, q, r, p, r, t].flatMap(k => corners[k]));
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    batch.add(geometry, 'rock', STONES[Math.floor(hash(seed, j, 150) * STONES.length)], 0.1);
  }
}

// 塌下來的石頭散在缺口旁邊
function addRubble(batch, { x, y }, seed) {
  if (distanceToRoad(x, y) < 4.4) return;
  const size = 0.13 + 0.17 * hash(seed, 151);
  const [px, py] = [x + 1.3 * (hash(seed, 152) - 0.5), y + 1.3 * (hash(seed, 153) - 0.5)];
  const stone = new THREE.DodecahedronGeometry(size, 0).scale(1.2, 0.7, 1).rotateY(seed);
  batch.add(stone.translate(px, groundHeight(px, py) + size * 0.25, -py), 'rock', STONES[seed % STONES.length], 0.1);
}
