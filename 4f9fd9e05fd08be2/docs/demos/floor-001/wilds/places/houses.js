// 把房子的草圖蓋到世界裡。桌機用貼圖和立體的門窗；輕的裝置用 facades.js 畫的。
// 蓋什麼形狀在 house-forms.js，一樓做什麼在 house-trades.js，哪個村子用什麼材料在 house-styles.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { STUFFS } from '../view/stuffs.js';
import { hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { footingOf } from './floors.js';
import { sketchHouse } from './inhabited.js';
import { Sketch } from './house-sketch.js';

const FLOOR = 0.12; // 地板比最高的地面再高一點
// 材料 → [用哪種材質, 顏色要乘多少, 一張貼圖蓋幾公尺（寬、高）]
const SKINS = {
  stone: ['stone', [1, 1, 1], [5.2, 5.2]],
  lime: ['stone', [1.85, 2.15, 2.85], [6.4, 6.4]],
  plaster: ['plaster', [1.5, 1.72, 1.98], [3, 3]],
  tile: ['tile', [0.82, 0.82, 0.82], [2.6, 2.6]],
  slate: ['tile', [1, 1, 1], [1.7, 2.1]],
  shingle: ['tile', [1, 1, 1], [3.4, 1.7]],
  moss: ['tile', [0.9, 0.9, 0.9], [2.6, 2.6]],
  thatch: ['tile', [1.05, 1.05, 1.05], [0.75, 2.4]],
  turf: ['plain', [0.8, 0.8, 0.8], [1, 1]],
  board: ['driftwood', [0.95, 0.95, 0.95], [1.6, 1.6]],
  log: ['driftwood', [0.85, 0.85, 0.85], [1.6, 1.6]],
  timber: ['driftwood', [0.72, 0.72, 0.72], [1.6, 1.6]],
  under: ['plain', [0.75, 0.75, 0.75], [1, 1]],
  rim: ['plain', [0.72, 0.72, 0.72], [1, 1]],
  ember: ['ember', [1, 1, 1], [1, 1]],
  leaves: ['leaves', [1, 1, 1], [1, 1]],
};
const PLAIN = ['plain', [1, 1, 1], [1, 1]]; // 玻璃、布、鐵、葉子
// 草圖裡直接寫材料名字的（'linen'、'iron'……）就照那個名字
const MADE_OF = { ...Object.fromEntries(Object.keys(STUFFS).map(name => [name, name])), turf: 'soil', under: 'paint', rim: 'paint' };

// 屋頂上長的草：只有草皮屋頂有
function growTufts(batch, part, place) {
  const { positions, normal } = part;
  if (normal[1] < 0.4) return;
  const [a, b, c] = [0, 1, 2].map(k => positions.slice(k * 3, k * 3 + 3));
  const area = Math.hypot(...[0, 1, 2].map(k => b[k] - a[k])) * Math.hypot(...[0, 1, 2].map(k => c[k] - b[k]));
  const blades = Math.min(260, Math.round(area * 5));
  const kinds = [[], [], []]; // 兩種綠、一點花
  for (let i = 0; i < blades; i++) {
    const [p, q] = [((i * 0.618) % 1) ** 0.5, (i * 0.7549) % 1];
    const at = [0, 1, 2].map(k => a[k] * (1 - p) + (b[k] * (1 - q) + c[k] * q) * p);
    const [lean, tall] = [0.14 * Math.sin(i * 2.4), 0.12 + 0.2 * ((i * 0.37) % 1)];
    const [dx, dz] = [0.07 * Math.cos(i), 0.07 * Math.sin(i)];
    const out = kinds[i % 23 === 0 ? 2 : i % 2];
    out.push(
      ...place(at[0] - dx, at[1], at[2] - dz),
      ...place(at[0] + dx, at[1], at[2] + dz),
      ...place(at[0] + lean, at[1] + tall, at[2] + lean),
    );
    out.push(
      ...place(at[0] + dx, at[1], at[2] + dz),
      ...place(at[0] - dx, at[1], at[2] - dz),
      ...place(at[0] + lean, at[1] + tall, at[2] + lean),
    );
  }
  kinds.forEach((out, k) => {
    const up = out.map((_, n) => (n % 3 === 1 ? 1 : 0));
    if (out.length) batch.addRaw('plain', out, up, null, [part.color, '#8d9a55', '#d9cf9a'][k], 0.35);
  });
}

// 每個頂點離地多高、離這面牆的頂端多遠。只有整面的牆才有屋簷下的雨漬
function wearOf(part, from) {
  let top = -Infinity;
  for (let i = 1; i < from.length; i += 3) top = Math.max(top, from[i]);
  const isWall = part.isFace && Math.abs(part.normal[1]) < 0.3 && top > 1.8;
  const wear = [];
  for (let i = 1; i < from.length; i += 3) wear.push(Math.max(0.002, from[i] + 0.15), isWall ? Math.max(0.002, top - from[i]) : 9);
  return wear;
}

// batch 放房子，glow 放入夜才亮的窗。house 的欄位見 house-forms.js。回傳煙囪口的位置
export function buildHouse(batch, glow, house) {
  const { low, high } = footingOf(house);
  const floor = high + FLOOR + (house.raised ?? 0);
  if (!house.raised) growWeeds(batch, house);
  return raise(batch, glow, sketchHouse(house, floor - low, 2), house, floor);
}

// 牆腳長的草：房子和地面的交界才不會是一條直線。門口有人走，不長
function growWeeds(batch, { x, y, turn, width, depth, seed, porch }) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [w, d] = [width / 2 + 0.2, depth / 2 + 0.2];
  const blades = [[], []];
  const sides = [
    [
      [-w, -d],
      [w, -d],
    ],
    [
      [-w, -d],
      [-w, d],
    ],
    [
      [w, -d],
      [w, d],
    ],
    ...(porch
      ? []
      : [
          [
            [-w, d],
            [w, d],
          ],
        ]),
  ];
  sides.forEach(([[ax, az], [bx, bz]], side) => {
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 0.7);
    for (let i = 0; i < count; i++) {
      const roll = hash(seed, side * 50 + i, 741);
      const isDoorway = side === 3 && Math.abs(i / count - 0.5) < 0.34;
      if (roll < (isDoorway ? 0.85 : 0.5)) continue;
      const t = (i + hash(seed, side * 50 + i, 742)) / count;
      const [px, pz] = [ax + (bx - ax) * t, az + (bz - az) * t];
      const [gx, gy] = [x + px * cos + pz * sin, y + px * sin - pz * cos];
      const ground = groundHeight(gx, gy) - 0.02;
      for (let k = 0; k < 3; k++) {
        const angle = hash(i, k, 743 + side) * 6.28;
        const tall = (0.12 + 0.3 * hash(i, k, 744)) * (0.6 + 0.6 * roll);
        const [dx, dy] = [Math.cos(angle) * 0.035, Math.sin(angle) * 0.035];
        const [ox, oy] = [gx + 0.12 * (hash(i, k, 745) - 0.5), gy + 0.12 * (hash(i, k, 746) - 0.5)];
        const tip = [ox + Math.cos(angle * 3) * tall * 0.4, ground + tall, -oy + Math.sin(angle * 3) * tall * 0.4];
        const [a, b] = [
          [ox - dx, ground, -oy - dy],
          [ox + dx, ground, -oy + dy],
        ];
        blades[k % 2].push(...a, ...b, ...tip);
      }
    }
  });
  blades.forEach((positions, k) => {
    const up = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
    if (positions.length) batch.addRaw('plain', positions, up, null, ['#5a7a34', '#7f8f48'][k], 0.3, { kind: 'leaf' });
  });
}

// 桌機的木板牆：切成一片一片直的，木紋由下往上，每一片深淺不同，中間留一條縫。整面貼一張木紋會像放大的橫木
const PLANK = 0.3;
const GAP = 0.014;
const BOARD_METRES = 1.6;
function cutPlanks(batch, part, place, turned, tint) {
  const { positions, uvs, normal } = part;
  const across = new THREE.Vector3(normal[2], 0, -normal[0]).normalize();
  const up = new THREE.Vector3().crossVectors(new THREE.Vector3(...normal), across);
  const origin = new THREE.Vector3(...positions.slice(0, 3)).addScaledVector(across, -uvs[0]).addScaledVector(up, -uvs[1]);
  let top = -Infinity;
  for (let i = 1; i < positions.length; i += 3) top = Math.max(top, positions[i]);
  const point = new THREE.Vector3();
  const color = new THREE.Color(part.color).multiply(new THREE.Color(...tint));
  // 一個多邊形留下 u 在 limit 某一側的部分
  const clip = (ring, limit, side) =>
    ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const [inA, inB] = [(a[0] - limit) * side >= 0, (b[0] - limit) * side >= 0];
      const t = (limit - a[0]) / (b[0] - a[0]);
      return [...(inA ? [a] : []), ...(inA === inB ? [] : [[limit, a[1] + (b[1] - a[1]) * t]])];
    });
  const addStrip = (from, to, shade, shift) => {
    const out = { positions: [], normals: [], uvs: [], wear: [] };
    for (let i = 0; i < uvs.length; i += 6) {
      const triangle = [0, 2, 4].map(k => [uvs[i + k], uvs[i + k + 1]]);
      const ring = clip(clip(triangle, from, 1), to, -1);
      for (let k = 1; k < ring.length - 1; k++)
        for (const [u, v] of [ring[0], ring[k], ring[k + 1]]) {
          point.copy(origin).addScaledVector(across, u).addScaledVector(up, v);
          out.positions.push(...place(point.x, point.y, point.z));
          out.normals.push(...turned);
          out.uvs.push(v / BOARD_METRES + shift, (u - from) / BOARD_METRES + shift);
          out.wear.push(Math.max(0.002, point.y + 0.15), top > 1.8 ? Math.max(0.002, top - point.y) : 9);
        }
    }
    if (out.positions.length)
      batch.addRaw('driftwood', out.positions, out.normals, out.uvs, color.clone().multiplyScalar(shade), 0, { wear: out.wear });
  };
  const all = uvs.filter((_, i) => i % 2 === 0);
  const [left, right] = [Math.min(...all), Math.max(...all)];
  const count = Math.max(1, Math.round((right - left) / PLANK));
  const wide = (right - left) / count;
  for (let i = 0; i < count; i++) {
    const roll = hash(i, Math.round(positions[0] * 20), Math.round(positions[2] * 20) + 761);
    addStrip(left + i * wide, left + (i + 1) * wide - (i < count - 1 ? GAP : 0), 0.8 + 0.32 * roll, 7 * roll);
    if (i < count - 1) addStrip(left + (i + 1) * wide - GAP, left + (i + 1) * wide, 0.28, 0);
  }
}
const isBoardWall = ({ skin, isFace, normal, uvs }) => {
  if (skin !== 'board' || !isFace || Math.abs(normal[1]) > 0.3) return false;
  const span = k => {
    const values = uvs.filter((_, i) => i % 2 === k);
    return Math.max(...values) - Math.min(...values);
  };
  return span(0) > 0.9 && span(1) > 0.9;
};

// 任何一張草圖都可以這樣蓋起來：spot 是 { x, y, turn, tilt }，floor 是地板多高
export function raise(batch, glow, sketch, spot, floor) {
  const place = Sketch.placer(spot, floor);
  const [cos, sin] = [Math.cos(spot.turn), Math.sin(spot.turn)];
  for (const part of sketch.parts) {
    const [material, tint, metres] = SKINS[part.skin] ?? PLAIN;
    if (isBoardWall(part)) {
      const [nx, ny, nz] = part.normal;
      cutPlanks(batch, part, place, [nx * cos + nz * sin, ny, -nx * sin + nz * cos], tint);
      continue;
    }
    const positions = [];
    const normals = [];
    const { positions: from, normals: many, normal: one } = part;
    for (let i = 0; i < from.length; i += 3) {
      positions.push(...place(from[i], from[i + 1], from[i + 2]));
      const [nx, ny, nz] = many ? [many[i], many[i + 1], many[i + 2]] : one;
      normals.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
    }
    // 門板也是木頭：順著長邊，不照牆面量
    const uvs = part.skin === 'timber' ? null : (part.uvs?.map((value, i) => value / metres[i % 2]) ?? null);
    batch.addRaw(material, positions, normals, uvs, new THREE.Color(part.color).multiply(new THREE.Color(...tint)), part.shade, {
      kind: MADE_OF[part.skin] ?? null,
      wear: wearOf(part, from),
    });
    if (part.skin === 'turf') growTufts(batch, part, place);
  }
  addLights(glow, sketch, place);
  sketch.reportSeats(place);
  return smokeOf(sketch, place);
}

export function addLights(glow, sketch, place) {
  for (const corners of sketch.lights) {
    const positions = [0, 1, 2, 0, 2, 3].flatMap(k => place(...corners[k]));
    glow.addRaw('glow', positions, new Array(18).fill(0), null, '#ffc168', 0.12);
    spillLight(glow, positions);
  }
}
export function smokeOf(sketch, place) {
  if (!sketch.smoke) return null;
  const [x, height, z] = place(...sketch.smoke);
  return { x, y: -z, height };
}
export { FLOOR };

// 窗下兩片柔光也併進亮窗的批次。法線的長度作記號，普通燈籠不受影響。
function spillLight(glow, [x, y, z, right, , back, , top]) {
  const dx = right - x;
  const dz = back - z;
  const width = Math.hypot(dx, dz);
  const point = (u, out, up) => {
    const east = x + dx * (0.5 + u) - dz * out / width;
    const south = z + dz * (0.5 + u) + dx * out / width;
    return [east, up ?? groundHeight(east, -south) + 0.042, south];
  };
  const wash = (tag, a, b, c, d) => {
    const xyz = [a, b, c, a, c, d].flat();
    glow.addRaw('glow', xyz, Array(6).fill([0, tag, 0]).flat(), [-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1], '#ff9d45', 0);
  };
  const span = 0.6 + 0.91 / width;
  wash(2, point(-span, .08, y - 1.15), point(span, .08, y - 1.15), point(span, .08, top + .85), point(-span, .08, top + .85));
  if (y - groundHeight(x, -z) < 2.6) wash(3, point(-span, .02), point(span, .02), point(span * 1.4, 3.5), point(-span * 1.4, 3.5));
}
