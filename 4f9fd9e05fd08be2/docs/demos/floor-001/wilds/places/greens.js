// 近看會停下來看的植物：小樹的樹冠、牆上的藤、盆栽、吊著的草藥、攤子上的菜。
// 桌機用透空的葉片；輕的裝置不用這裡的，還是原本一塊塊的形狀。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { CROP_CELLS } from '../view/textures.js';

const plus = (a, b, k = 1) => a.map((value, i) => value + b[i] * k);
const toUnit = v => {
  const length = Math.hypot(...v) || 1;
  return v.map(value => value / length);
};
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 一片葉子：中心、朝哪一面、往哪邊長、半寬、半高
function leafCard(s, cell, color, { at, faces, grows, wide, tall, normal = faces, shade = 0.25 }) {
  const up = toUnit(plus(grows, faces, -(grows[0] * faces[0] + grows[1] * faces[1] + grows[2] * faces[2])));
  const side = crossed(up, faces);
  const corner = (i, j) => plus(plus(at, side, i * wide), up, j * tall);
  s.card([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], cell, color, { normal, shade });
}

// 一圈均勻的方向
const around = (i, count, squash = 1) => {
  const up = 1 - (2 * (i + 0.5)) / count;
  const flat = Math.sqrt(1 - up * up);
  return [Math.cos(i * 2.4) * flat, up * squash, Math.sin(i * 2.4) * flat];
};

const LEAF_GREENS = ['#5b7c38', '#6f8f42', '#4c6a30', '#7d9a4a'];

// 小樹或灌木的樹冠
export function leafyCrown(s, core, radius, seed, { cards = 34, colors = LEAF_GREENS } = {}) {
  for (let i = 0; i < cards; i++) {
    const out = around(i, cards, 0.86);
    const away = radius * (0.42 + 0.42 * hash(i, seed, 712));
    const twist = [hash(i, seed, 713) - 0.5, hash(i, seed, 714) - 0.5, hash(i, seed, 715) - 0.5];
    const size = radius * (0.52 + 0.2 * hash(i, seed, 716));
    leafCard(s, CROP_CELLS.spray, colors[i % colors.length], {
      at: plus(core, out, away),
      faces: toUnit(plus(out, twist, 1.5)),
      grows: [twist[1], 1, twist[0]],
      wide: size,
      tall: size,
      normal: toUnit(plus(out, [0, 0.35, 0])),
      shade: 0.3,
    });
  }
}

// 爬在牆上的藤：下面密、上面疏，一簇一簇往上。spread(t) 是那個高度爬到多寬
export function climbingVine(s, { side, inward, z, top, seed }) {
  const many = 58;
  for (let i = 0; i < many; i++) {
    const t = i / many;
    const reach = hash(i, seed, 93);
    const x = side + inward * (0.12 + (0.25 + 1.35 * t ** 0.7) * reach);
    const y = 0.15 + (top - 0.35) * Math.min(1, t * 0.85 + 0.25 * hash(i, seed, 94) * (1 - reach));
    const lean = (hash(i, seed, 96) - 0.5) * 0.9;
    const size = 0.2 + 0.09 * hash(i, seed, 95);
    leafCard(s, CROP_CELLS.vine, LEAF_GREENS[i % 4], {
      at: [x, y, z + 0.07 + 0.09 * hash(i, seed, 97)],
      faces: toUnit([lean * 0.4, 0.25, 1]),
      grows: [lean, 1, 0],
      wide: size,
      tall: size,
    });
  }
}

// 盆裡或花箱裡的一叢；blooms 是花的顏色
export function pottedPlant(s, [x, y, z], radius, seed, blooms) {
  for (let i = 0; i < 9; i++) {
    const turn = (i / 9) * TAU + hash(seed, i, 721);
    const lean = 0.35 + 0.5 * hash(seed, i, 722);
    const grows = toUnit([Math.cos(turn) * lean, 1, Math.sin(turn) * lean]);
    const tall = radius * (0.7 + 0.3 * hash(seed, i, 723));
    leafCard(s, CROP_CELLS.spray, LEAF_GREENS[i % 4], {
      at: plus([x, y, z], grows, tall * 0.7),
      faces: [Math.cos(turn), 0.2, Math.sin(turn)],
      grows,
      wide: radius * 0.75,
      tall,
      normal: toUnit([Math.cos(turn) * 0.5, 1, Math.sin(turn) * 0.5]),
    });
  }
  blooms.forEach((color, i) => {
    const turn = i * 2.4 + seed;
    const away = radius * (0.25 + 0.6 * hash(seed, i, 724));
    leafCard(s, CROP_CELLS.bloom, color, {
      at: [x + Math.cos(turn) * away, y + radius * (1.0 + 0.45 * hash(seed, i, 725)), z + Math.sin(turn) * away],
      faces: toUnit([Math.cos(turn) * 0.6, 0.8, Math.sin(turn) * 0.6 + 0.4]),
      grows: [0, 1, -0.5],
      wide: 0.055,
      tall: 0.055,
      shade: 0,
    });
  });
}

// 倒吊著的一束草藥
export function hangingBunch(s, [x, y, z], color, seed) {
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * Math.PI + hash(seed, i, 731);
    leafCard(s, CROP_CELLS.vine, color, {
      at: [x, y, z],
      faces: [Math.cos(turn), 0, Math.sin(turn)],
      grows: [0.12 * (hash(seed, i, 732) - 0.5), 1, 0],
      wide: 0.14,
      tall: 0.29,
      normal: toUnit([Math.cos(turn), 0.3, Math.sin(turn)]),
    });
  }
  s.drum(0.025, 0.04, 0.12, 'rope', '#b59b6d', [x, y + 0.2, z], { sides: 6, level: 2 });
}

// ---- 菜。每一種都坐在 [x, y, z] 上，r 是半徑

const smooth = { level: 2, isSmooth: true, shade: 0.08 };
const orb = (r, flat = 1) => new THREE.SphereGeometry(r, 11, 7).scale(1, flat, 1);

const VEG = {
  // 番茄：稍微扁，頂上一小片蒂
  tomato(s, [x, y, z], r, seed) {
    s.solid(orb(r, 0.86), 'fruit', ['#b3402c', '#c04a2e', '#a83a2a'][seed % 3], [x, y + r * 0.84, z], smooth);
    const turn = hash(seed, 741) * TAU;
    const tilt = 0.25 * (hash(seed, 742) - 0.5);
    s.solid(new THREE.ConeGeometry(r * 0.42, r * 0.16, 5).rotateY(turn).rotateX(tilt), 'leaf', '#4f7030', [x, y + r * 1.66, z], {
      level: 2,
    });
  },
  // 洋蔥：上面收成一個尖
  onion(s, [x, y, z], r, seed) {
    const profile = [
      [0, 0],
      [0.55, 0.08],
      [0.95, 0.45],
      [0.98, 0.85],
      [0.6, 1.3],
      [0.18, 1.62],
      [0.1, 2.0],
      [0, 2.05],
    ].map(([out, up]) => new THREE.Vector2(out * r, up * r));
    const bulb = new THREE.LatheGeometry(profile, 10).rotateX(0.5 * (hash(seed, 743) - 0.5));
    s.solid(bulb, 'fruit', ['#c9973f', '#b98436', '#d0a552'][seed % 3], [x, y, z], smooth);
  },
  // 高麗菜：一顆球，外面幾片張開的葉子
  cabbage(s, [x, y, z], r, seed) {
    s.solid(orb(r * 0.82, 0.92), 'leaf', '#9db36a', [x, y + r * 0.8, z], smooth);
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * TAU + hash(seed, 744);
      const out = [Math.cos(turn), 0, Math.sin(turn)];
      const opens = i % 2 ? 0.75 : 0.35;
      leafCard(s, CROP_CELLS.greens, ['#7f9f4c', '#8fae5a', '#6f9040'][i % 3], {
        at: [x + out[0] * r * (0.72 + opens * 0.25), y + r * 0.8, z + out[2] * r * (0.72 + opens * 0.25)],
        faces: toUnit([out[0], -opens, out[2]]),
        grows: [out[0] * opens, 1, out[2] * opens],
        wide: r * 0.85,
        tall: r * 0.85,
        normal: toUnit([out[0], 0.7, out[2]]),
      });
    }
  },
  // 蕪菁：白的，頭上一點紫，帶兩片葉子
  turnip(s, [x, y, z], r, seed) {
    s.solid(orb(r, 0.9), 'fruit', '#e2dac8', [x, y + r * 0.88, z], smooth);
    s.solid(orb(r * 0.62, 0.5), 'fruit', '#a77a98', [x, y + r * 1.42, z], smooth);
    for (let i = 0; i < 2; i++) {
      const turn = hash(seed, 745) * TAU + i * 2.2;
      leafCard(s, CROP_CELLS.greens, '#6f9440', {
        at: [x + Math.cos(turn) * r * 0.5, y + r * 2.1, z + Math.sin(turn) * r * 0.5],
        faces: toUnit([Math.cos(turn), -0.5, Math.sin(turn)]),
        grows: [Math.cos(turn) * 0.6, 1, Math.sin(turn) * 0.6],
        wide: r * 0.5,
        tall: r * 0.85,
        normal: [0, 1, 0],
      });
    }
  },
};
export const vegetable = (s, kind, at, r, seed) => VEG[kind](s, at, r, seed);

// 一箱菜：九個位置，有大有小，不排成一條線。back、front 是箱子的前後緣
export function crateOfVegetables(s, kind, { x, y, z, wide, deep, seed }) {
  const isLarge = kind === 'cabbage';
  const [across, rows] = isLarge ? [2, 3] : [3, 4];
  const r = isLarge ? 0.115 : 0.078;
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < across; i++) {
      const n = seed * 31 + row * 7 + i;
      const [dx, dz] = [hash(n, 751) - 0.5, hash(n, 752) - 0.5];
      const at = [
        x + ((i + 0.5) / across - 0.5) * wide + dx * 0.035,
        y + 0.02 * hash(n, 753) + (rows - 1 - row) * 0.012,
        z + ((row + 0.5) / rows - 0.5) * deep + dz * 0.035,
      ];
      vegetable(s, kind, at, r * (0.88 + 0.26 * hash(n, 754)), n);
    }
}
