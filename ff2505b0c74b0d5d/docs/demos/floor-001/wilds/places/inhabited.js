import { hangingWork } from './working-eaves.js';
import { yard } from './side-yards.js';
import { rememberDoor } from '../view/approaches.js';
import { hash } from '../lib/math.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
// 只加在巡街看得到的牆上。鍵為聚落及房屋種子，+1 為右側，-1 為左側，二為背牆。
import { sketchHouse as shell } from './house-forms.js';
import { LEG_ID } from '../legs/current.js';

const walls = {
  hor: { 1: 1, 3: -1, 4: 2, 9: -1, 10: 2, 13: 2 },
  tol: { 9: -1, 86: -1, 102: 1, 103: 2, 119: 1, 131: -1, 133: 1, 151: 1 },
  'outer-town': { 44: -1, 52: 1, 120: -1, 164: -1, 196: -1, 215: 1, 246: -1, 259: 1, 397: -1, 405: 1 },
  'river-road': { 531: -1, 567: -1, 579: -1, 654: 1, 719: -1, 737: -1, 747: 1, 755: -1, 759: 1 },
};

export function sketchHouse(h, deep, finest) {
  const s = shell(h, deep, finest);
  const { x, y, width: w, depth: d, seed: i, wall, style } = h;
  const town =
    Math.hypot(x + 3150, y - 250) < 52 ? 'hor' : Math.hypot(x - 560, y - 3030) < 100 ? 'tol' : h.along != null ? LEG_ID : '';
  rememberDoor(h, s.doorX, town);
  work(s, h, town);
  if (town === 'outer-town') hangingWork(s, h);
  yard(s, h, town);
  const side = walls[town]?.[i];
  if (!side || h.isPlain) return s;
  if (town === 'tol' && i === 102) {
    s.opening('door', { x: 0.2, y: 0.15, z: -d / 2 - 0.05, w: 1.27, h: 2, facing: Math.PI, color: '#6e5439' });
    s.pole([-0.41, 0.42, -d / 2 - 0.18], [0.79, 1.88, -d / 2 - 0.18], 0.08, 'timber', '#b28d64');
  }
  const angle = (side * Math.PI) / 2,
    a = Math.sin(angle),
    b = Math.cos(angle);
  const half = (side === 2 ? w : d) / 2;
  const full = finest === 2;
  const stone = ['lime', 'stone'].includes(style.ground);
  const face = (side === 2 ? d : w) / 2 + (full ? (style.ground === 'log' ? 0.14 : 0.084) : 0.025);
  const at = (u, v, z = 0) => [b * u + a * (face + z), v, b * (face + z) - a * u];
  const block = (u, v, width, height, depth, skin, c, z = 0) => {
    if (full) s.box(width, height, depth, skin, c, at(u, v, z), { turn: angle, isFlush: true });
    else {
      const l = u - width / 2,
        r = u + width / 2,
        t = v + height,
        f = z + depth / 2;
      s.face([at(l, v, f), at(r, v, f), at(r, t, f), at(l, t, f)], skin, c, { out: [a, 0, b] });
    }
  };
  const pane = (u, v, size, kind = 'window') => {
    const [x, y, z] = at(u, v, 0.025);
    s.opening(kind, {
      x,
      y,
      z,
      facing: angle,
      w: size,
      h: size * 1.23,
      color: style.shutter,
      frame: style.trim,
      isLit: true,
    });
    if (full) block(u, v - 0.16, size + 0.42, 0.11, 0.24, 'rock', '#aca38c', 0.04);
  };
  // 貼牆薄石腳；排水槽、掛柴和陶盆都收在牆身的邊帶。
  block(0, -deep, 2 * half, deep + 0.21, 0.24, 'rock', '#726955');
  const u = half - 1.04;
  if (i % 3 === 0) {
    block(0, 0.17, 2 * half, 0.05, 0.29, 'iron', '#4f483b');
    block(-u, 0.22, 0.12, wall - 0.28, 0.16, 'timber', '#8d6243', 0.05);
    for (const y of [0.31, 1.58]) block(-u, y, 0.17, 0.065, 0.18, 'iron', '#3f3936', 0.05);
  } else if (i % 3 === 1) {
    for (const x of [0.81, 1.61]) block(x, 0.11, 0.065, 0.53, 0.075, 'timber', '#cea26a', 0.186);
    for (let j = 0; j < 3; j++) {
      const y = 0.29 + j * 0.15;
      if (full) {
        const start = 0.62 + 0.045 * j;
        s.pole(at(start, y, 0.1), at(2.1 - 0.19 * j, y, 0.1), 0.085, 'timber', j % 2 ? '#b18757' : '#896446');
        s.pole(at(start - 0.015, y, 0.1), at(start + 0.03, y, 0.1), 0.078, 'board', '#eac585');
      } else block(1.3, y, 1.34 - 0.19 * j, 0.135, 0.16, 'timber', '#94673e');
    }
  } else {
    block(u, 0.18, 0.84, 0.09, 0.28, 'stone', '#aba187', 0.075);
    for (const x of [u - 0.19, u + 0.16]) {
      s.drum(0.115, 0.082, 0.23, 'clay', '#a7654e', at(x, 0.27, 0.115), { sides: 6, level: 0 });
      s.drum(0.13, 0.13, 0.044, 'clay', '#ca8c69', at(x, 0.46, 0.115), { sides: 6 });
      for (let j = -1; j < 2; j += full ? 1 : 2)
        s.pole(at(x, 0.45, 0.115), at(x + j * 0.145, 0.77 - 0.14 * Math.abs(j), 0.155), 0.044, 'leaf', '#718746', {
          level: 0,
        });
    }
  }
  if (stone) {
    block(0, -deep, half * 2, 0.52 + deep, 0.14, 'stone', '#a29a85');
    // 與牆共用石灰岩或老石；退後的兩圈把亮邊過渡到側面。
    for (const sign of [-1, 1]) {
      const n = full ? Math.ceil(wall / 0.4) : 4;
      const unit = (wall - 0.31) / n;
      const joint = (k) => 0.49 + unit * (k + (k && k < n ? 0.32 * hash(i, k, sign + 4) - 0.16 : 0));
      for (let k = 0; k < n; k++) {
        const rand = (j) => hash(i * 17 + k, j, sign + 4);
        const wide = 0.34 + 0.19 * rand(1) + 0.255 * ((k + i) % 2);
        const bottom = joint(k),
          height = joint(k + 1) - bottom - 0.016;
        const u = sign * (half - wide / 2),
          depth = 0.036 + 0.043 * rand(2);
        const color = new THREE.Color(style.groundColor).multiplyScalar(1.06 + 0.085 * rand(3));
        if (!full) {
          block(u, bottom, wide, height, depth * 2, style.ground, color);
          continue;
        }
        const r = 0.018 + 0.016 * rand(4);
        const ring = (inset, z) => {
          const l = u - wide / 2 + inset,
            t = bottom + height - inset,
            b = bottom + inset,
            h = u + wide / 2 - inset;
          const c = r - inset * 0.54;
          return [
            [l + c, b],
            [h - c, b],
            [h, b + c],
            [h, t - c],
            [h - c, t],
            [l + c, t],
            [l, t - c],
            [l, b + c],
          ].map(([x, y]) => at(x, y, z));
        };
        let prev = ring(r, depth);
        s.face(prev, style.ground, color, { out: [a, 0, b], shade: 0.045 });
        for (const next of [ring(r * 0.23, depth - 0.42 * r), ring(0, depth - r), ring(0, -0.095)]) {
          for (let j = 0; j < 8; j++) {
            const m = (j + 1) % 8;
            // 八邊形為逆時針。截面法線向切線右側，正面和倒角沿原牆投紋。
            const dy = prev[m][1] - prev[j][1];
            const du = (prev[m][0] - prev[j][0]) * b - (prev[m][2] - prev[j][2]) * a;
            s.face([prev[j], next[j], next[m], prev[m]], style.ground, color, { out: [b * dy, -du, -a * dy], shade: 0.045 });
            const p = s.parts.at(-1);
            if (Math.abs(p.normal[0] * a + p.normal[2] * b) > 0.1) {
              for (let q = 0; q < p.positions.length; q += 3) {
                p.uvs[(q / 3) * 2] = b * p.positions[q] - a * p.positions[q + 2];
                p.uvs[(q / 3) * 2 + 1] = p.positions[q + 1];
              }
            }
          }
          prev = next;
        }
      }
    }
  }
  if (town === 'hor' && i === 1) {
    pane(1.34, 1.04, 0.8);
    block(-0.06, 0.84, 4.62, 0.13, 0.22, 'timber', '#bd9260', 0.04);
    block(0, 1.77, 1.01, 0.13, 0.16, 'timber', '#b38b56');
    for (const u of [-0.34, 0, 0.34]) {
      block(u, 1.21, 0.08, 0.59, 0.09, 'timber', '#936c43', 0.09);
      block(u, 1.14, 0.21, 0.19, 0.11, 'iron', '#515052', 0.09);
    }
  } else if (town === 'tol' && i === 9) {
    block(0, 2.8, 2 * half, 0.18, 0.22, 'rock', '#ad9c81');
    pane(-1.75, 3.58, 0.93);
    pane(1.75, 3.58, 0.93);
    pane(1.15, 1.19, 0.86);
    block(-1.8, 1.61, 1.55, 0.68, 0.05, 'iron', '#242323');
    for (const u of [-2.3, -1.8, -1.3]) block(u, 1.64, 0.31, 0.62, 0.085, 'timber', '#8f7350', 0.055);
    for (const v of [1.55, 2.26]) block(-1.8, v, 1.66, 0.11, 0.19, 'rock', '#b19f87');
  } else if (i % 4 === 3) {
    block(-0.4, 0.17, 1.34, 1.95, 0.12, 'timber', '#755839', 0.055);
    for (const v of [0.43, 1.77]) block(-0.4, v, 1.55, 0.13, 0.12, 'timber', '#a78b62', 0.11);
    if (full) s.pole(at(-0.94, 0.56, 0.15), at(0.14, 1.75, 0.15), 0.075, 'timber', '#ad916a');
  } else pane(i % 2 ? 0.65 : -0.55, 1.13, i % 3 ? 0.79 : 0.55, i % 3 ? 'window' : 'slit');
  if (wall > 4.8) pane(0.97, 3.54, 0.73);
  return s;
}

// 門外的工具按住戶選，不改門窗、座位和居民。
function work(s, h, town) {
  const id = town === 'hor' ? h.seed : h.name;
  const x = {
    1: 0,
    3: 0.04,
    5: -1.12,
    bakery: 1.05,
    smith: -0.98,
    granary: -1.52,
    tailor: -0.99,
    leather: -0.38,
    wheelwright: 0,
    'scribe-home': 0,
    'store-1': -1.9,
    'store-3': -2.04,
  }[id];
  if (!Number.isFinite(x) || !town) return;
  const z = h.depth / 2 + (h.style.ground === 'log' ? 0.187 : 0.145);
  const wood = '#ad7842',
    iron = '#4b4140',
    gold = '#dcb260';
  const at = (u, y, d = 0) => [x + u, y, z + d];
  const plank = (u, y, w, t, c, skin = 'timber', d = 0) => s.box(w, t, 0.09, skin, c, at(u, y, d), { level: 0 });
  const rod = (u, y, v, t, c, r = 0.033) => s.pole(at(u, y), at(v, t), r, 'timber', c, { sides: 5, level: 0 });
  const ring = (u, y, r, c, skin = 'iron', arc = 2 * Math.PI) =>
    s.solid(
      s.finest === 2
        ? new THREE.TorusGeometry(r, 0.036, 5, 18, arc)
        : new THREE.RingGeometry(r - 0.035, r + 0.035, 10, 1, 0, arc),
      skin,
      c,
      at(u, y, 0.05),
      { level: 0 },
    );
  plank(0, id === 'smith' ? 2.31 : 1.86, id === 'smith' ? 0.6 : 0.72, 0.09, wood, 'timber', -0.06);
  if (id === 1 || id === 5) {
    for (const u of [-0.19, 0.15]) {
      rod(u, 0.85, u + 0.07, 2.08, id === 5 ? '#663426' : wood, 0.054);
      if (id === 5) plank(u, 1.72, 0.31, 0.052, gold, 'iron', 0.05);
      else {
        plank(u, 1.74, 0.155, 0.142, iron, 'iron', 0.05);
        const edge = (a, b, c) =>
          s.face(
            [
              at(u + a, 1.8 - a, 0.1),
              at(u + b, 1.8 - b, 0.1),
              at(u + b, 1.85 + b * 0.46, 0.1),
              at(u + a, 1.85 + a * 0.46, 0.1),
            ],
            'iron',
            c,
            { out: [0, 0, 1] },
          );
        edge(0.04, 0.194, '#817d73');
        edge(0.194, 0.24, '#ded7bd');
      }
      plank(u, 0.84, 0.11, 0.09, gold, 'iron');
    }
  } else if (id === 3) {
    // 切口在上，花穗朝下；麻線束著三到五枝，枝尾長短不齊。
    for (let k = -1; k <= 1; k++) {
      const cx = k * 0.318,
        tie = 1.78 + 0.066 * k - 0.058 * (k === 0);
      const n = s.finest === 2 ? 5 : 3;
      for (let j = 0; j < n; j++) {
        const t = j / (n - 1) - 0.5,
          tip = cx + 0.18 * t - 0.039 * k;
        const y = tie - 0.255 - 0.13 * hash(j, k + 3, 14),
          z = 0.038 + 0.04 * hash(j, k + 4, 18);
        const strip = (a, b, c, d, w, e, color) =>
          s.face([at(a - w, b, z), at(a + w, b, z), at(c + e, d, z), at(c - e, d, z)], 'leaf', color, { out: [0, 0, 1] });
        strip(cx + t * 0.054, 1.96 + 0.045 * hash(j, k + 1, 4), tip, y, 0.008, 0.009, j % 2 ? '#b9a272' : '#868257');
        if (j % 2 === 0) strip(tip - 0.02 * t, y + 0.17, tip + 0.091 * t, y + 0.025, 0.008, 0.02, '#82805a');
        const col = ['#766d74', '#928477', '#74765c'][(j + k + 1) % 3];
        strip(tip, y + 0.055, tip + 0.026 * t, y - 0.135, 0.031, 0.009, col);
        if (s.finest === 2)
          for (let v = 0; v < 5; v++) {
            const side = v % 2 ? 1 : -1,
              yy = y + 0.064 - 0.034 * v;
            strip(tip, yy, tip + side * 0.04, yy - 0.063, 0.018, 0.006, v % 2 ? '#897981' : col);
          }
      }
      plank(cx - 0.014 * k, tie, 0.105, 0.04, '#c19b65', 'rope', 0.081);
    }
  } else if (id === 'granary') {
    for (let j = -2; j <= 2; j++) {
      rod(j * 0.04, 1.19, j * 0.1, 1.9, gold);
      plank(j * 0.1, 1.72 - 0.03 * j * j, 0.095, 0.29, gold, 'thatch');
    }
    plank(0, 1.34, 0.43, 0.086, '#994635', 'rope', 0.06);
  } else if (id === 'tailor' || id === 'scribe-home') {
    for (let j = 0; j < 4; j++) {
      const c = id === 'tailor' ? ['#57778a', '#cf975a', '#913c43', '#829577'][j] : '#e2c492';
      if (id === 'tailor') plank(0, 1.22 + 0.15 * j, 0.65 - j * 0.043, 0.14, c, 'linen');
      else s.pole(at(-0.38, 1.29 + 0.15 * j), at(0.32 + 0.035 * j, 1.29 + 0.15 * j), 0.076, 'linen', c, { level: 0 });
      if (id !== 'tailor') plank(-0.17, 1.22 + 0.15 * j, 0.06, 0.14, '#913e28', 'rope', 0.06);
    }
    plank(0, 1.14, id === 'tailor' ? 0.72 : 0.91, 0.08, wood);
  } else if (id === 'bakery') {
    rod(0, 0.67, 0, 2.1, wood, 0.05);
    plank(0, 1.45, 0.44, 0.47, '#dfb980');
    for (const u of [-0.2, 0.2]) rod(0, 1.28, u, 1.47, '#dfb980', 0.042);
    plank(0, 1.24, 0.14, 0.075, '#9c392d', 'rope', 0.05);
  } else if (id === 'leather' || id === 'store-3') {
    for (const u of [-0.22, 0, 0.22]) {
      plank(u, 0.93 + u, 0.081, 1 - u, '#7d4b2d', id === 'leather' ? 'leather' : 'rope');
      ring(u, 0.92 + u, 0.088, gold);
    }
  } else if (id === 'wheelwright') {
    ring(0, 1.46, 0.56, wood, 'timber');
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI) / 5,
        u = 0.55 * Math.cos(a),
        v = 0.55 * Math.sin(a);
      rod(-u, 1.46 - v, u, 1.46 + v, wood);
    }
    ring(0, 1.46, 0.077, iron);
  } else if (id === 'smith') {
    for (const u of [-0.146, 0.146]) ring(u, 2.23, 0.116, '#9e907b', 'iron', Math.PI * 1.55);
  } else for (let j = 0; j < 4; j++) ring(0, 1.46, 0.21 + 0.055 * j, '#c7a675', 'rope');
}
