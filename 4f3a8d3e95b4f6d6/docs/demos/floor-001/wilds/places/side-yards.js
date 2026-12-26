// 從路上看進去的六個空隙。相對的兩面沿用同一套木料和布色，
// 每一件只佔用牆腳窄帶，僅高掛的晾布跨過屋隙，不加碰撞。旅店那一側留空。
import { housesNear, footingOf } from './floors.js';
import { hash } from '../lib/math.js';

const sides = {
  hor: { 11: [1, 'wood', 0], 9: [-1, 'greens', 0] },
  tol: { 126: [-1, 'greens', 1], 127: [1, 'linen', 1], 168: [-1, 'wood', 2], 169: [1, 'greens', 2] },
  'outer-town': { 279: [1, 'greens', 3], 280: [-1, 'wood', 3], 261: [-1, 'linen', 4], 262: [1, 'linen', 4] },
  'river-road': { 2: [1, 'wood', 5], 742: [-1, 'greens', 5] },
};

export function yard(s, h, town) {
  const item = sides[town]?.[h.seed];
  if (!item || h.isPlain) return;
  const [side, kind, index] = item;
  const colours = ['#788587', '#b29766', '#81906a', '#87543e', '#6f8799', '#937746'];
  const stain = colours[index];
  line(s, h, side, index, stain);
  const full = s.finest === 2;
  const front = h.depth / 2 - 0.26,
    x = h.width / 2 + (h.style.ground === 'log' ? 0.15 : 0.076);
  const turn = (side * Math.PI) / 2;
  const at = (u, y, z = 0) => [side * (x + z), y, front - u];
  const board = (u, y, w, t, d, color, skin = 'timber', z = 0) => {
    if (full) s.box(w, t, d, skin, color, at(u, y, z), { turn });
    else {
      const l = u - w / 2,
        r = u + w / 2,
        f = z + d * 0.5;
      s.face([at(l, y, f), at(r, y, f), at(r, y + t, f), at(l, y + t, f)], skin, color, { out: [side, 0, 0] });
    }
  };
  const oak = '#9a714b',
    pale = '#c59a67';
  const span = kind === 'wood' ? 2.25 : 1.85;
  for (const u of [0.1, span]) {
    board(u, 0.03, 0.104, kind === 'linen' ? 1.98 : 0.86, 0.14, oak, 'timber', 0.102);
    board(u, 0.73, 0.115, 0.064, 0.16, '#564438', 'iron', 0.11);
  }
  board(span / 2, 0.16, span + 0.31, 0.11, 0.28, oak, 'timber', 0.065);
  if (kind === 'wood') {
    for (let i = 0; i < 4; i++) {
      const w = span - 0.11 * hash(h.seed, i),
        y = 0.27 + i * 0.163;
      if (full) {
        s.pole(at(0.02, y + 0.08, 0.056), at(w, y + 0.08, 0.056), 0.09, 'timber', i % 2 ? oak : pale, { sides: 7 });
        s.pole(at(0, y + 0.08, 0.056), at(0.039, y + 0.08, 0.056), 0.078, 'board', '#deb57b', { sides: 7 });
      } else board(w / 2, y, w, 0.148, 0.14, i % 2 ? oak : pale, 'timber', 0.045);
    }
    board(span / 2, 0.95, span + 0.31, 0.05, 0.34, stain, 'board', 0.066);
  } else if (kind === 'linen') {
    board(span / 2, 1.9, span + 0.35, 0.083, 0.16, pale, 'timber', 0.102);
    for (let i = 0; i < 3; i++) {
      const u = 0.4 + i * 0.56,
        hem = 0.65 + hash(i, h.seed) * 0.53;
      const panels = full ? 6 : 2;
      const point = (j, bottom) => {
        const t = j / panels;
        return at(
          u + 0.51 * (t - 0.5),
          bottom ? hem + 0.05 * Math.cos(t * 5 + i) : 1.97,
          0.196 + (bottom ? 0.04 : 0) * Math.sin(j * 2 + i),
        );
      };
      for (let j = 0; j < panels; j++) {
        s.face(
          [point(j, true), point(j + 1, true), point(j + 1, false), point(j, false)],
          'linen',
          i === 1 ? '#d3c3a1' : stain,
          { out: [side, 0, 0] },
        );
      }
      if (full) for (const d of [-0.16, 0.16]) board(u + d, 1.87, 0.041, 0.14, 0.068, oak, 'timber', 0.2);
    }
  } else {
    board(1, 0.25, 1.88, 0.32, 0.29, oak, 'board', 0.08);
    board(1, 0.53, 1.97, 0.062, 0.31, pale, 'timber', 0.08);
    for (let i = 0; i < 8; i++) {
      const u = 0.24 + i * 0.217;
      for (let j = 0; j < (full ? 5 : 2); j++) {
        const a = hash(i, j, index) * 6.28;
        const high = 0.69 + hash(i, j, 8) * 0.33;
        const tip = u + Math.cos(a) * 0.21,
          z = 0.094 + Math.sin(a) * 0.14;
        s.face(
          [at(u, 0.56, 0.1), at(tip - 0.08, high - 0.13, z), at(tip, high, z), at(tip + 0.08, high - 0.13, z)],
          'leaf',
          ['#4a7135', '#7c9041', '#637938'][(i + j) % 3],
          { out: [side, 0.6, 0] },
        );
      }
      if (full && i % 3 === 0) s.drum(0.05, 0.037, 0.094, 'clay', '#b96136', at(u, 0.68, 0.18), { sides: 6 });
    }
  }
}
// 兩端各一支貼牆高樁。布只晾在繩的兩側，中央留給遠景。
const spans = [[11, 9], [126, 127], null, null, [261, 262], null];
function line(s, h, side, index, stain) {
  const pair = spans[index];
  if (!pair) return;
  const hook = (h, side) => [side * (h.width / 2 + 0.29), 3.32, h.depth / 2 - 1.25];
  const a = hook(h, side);
  s.pole([a[0], 0.08, a[2]], a, 0.054, 'timber', '#8c6541', { level: 0, sides: 4 });
  for (const y of [0.52, 2.03, 3.17]) s.box(0.115, 0.057, 0.115, 'iron', '#735640', [a[0], y, a[2]]);
  if (h.seed !== pair[0]) return;
  const other = housesNear(h, 18).find((q) => q.seed === pair[1]);
  if (!other) return;
  const [x, y, z] = hook(other, -side);
  const dx = other.x - h.x + other.cos * x + other.sin * z,
    dy = other.y - h.y + other.sin * x - other.cos * z;
  const c = Math.cos(h.turn),
    d = Math.sin(h.turn);
  const b = [dx * c + dy * d, y + footingOf(other).high - footingOf(h).high, dx * d - dy * c];
  const width = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const at = (t, drop = 0, kick = 0) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t - 0.87 * t * (1 - t) - drop,
    a[2] + (b[2] - a[2]) * t + kick,
  ];
  const n = s.finest === 2 ? 18 : 7;
  for (let j = 0; j < n; j++) s.pole(at(j / n), at((j + 1) / n), 0.018, 'rope', '#846443', { sides: 3, level: 0 });
  const normal = [a[2] - b[2], 0, b[0] - a[0]];
  if (normal[2] < 0) for (let q = 0; q < 3; q++) normal[q] *= -1;
  for (const [j, t] of [0.13, 0.23, 0.34, 0.67, 0.76].entries()) {
    const w = Math.min(0.038, (0.245 + 0.105 * hash(j, 5, index)) / width),
      drop = 0.29 + 0.414 * hash(index, j, 1);
    if (s.finest === 2)
      for (const edge of [-0.77, 0.77]) {
        const pin = at(t + w * edge, 0.062, 0.012);
        s.box(0.044, 0.115, 0.056, 'timber', '#795034', pin);
      }
    const color = [stain, '#d1bb90', '#856957', '#aaa985'][j % 4];
    const panels = s.finest === 2 ? 6 : 2;
    for (let k = 0; k < panels; k++) {
      const row = (i, v) =>
        at(
          t + w * ((2 * i) / panels - 1),
          v * drop + 0.028 * Math.cos(i * 1.6) * v,
          v * (0.084 * Math.sin(i * 1.4 + j) + 0.056),
        );
      const panel = (u, v, c) => s.face([row(k, u), row(k + 1, u), row(k + 1, v), row(k, v)], 'linen', c, { out: normal });
      if (s.finest === 2 && j % 2 === 0) {
        panel(0, 0.82, color);
        panel(0.82, 0.9, '#c6ac85');
        panel(0.9, 1, color);
      } else panel(0, 1, color);
    }
  }
}
