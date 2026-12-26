import { moorings } from './moorings.js';
// 街道不只是兩排房子：跨街的過街樓、退進去的小院子、橫過街的曬衣繩。
import { rememberStop } from '../view/approaches.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, lerp } from '../lib/math.js';
import { createWall } from '../lib/walls.js';
import { FacadeBatch } from './facades.js';
import { floorHeight, footingOf } from './floors.js';
import { block, openings, roof } from './house-forms.js';
import { Sketch } from './house-sketch.js';
import { raise } from './houses.js';
import { PropBatch } from './prop-batch.js';
import { crateOfVegetables, leafyCrown } from './greens.js';
import { groundHeight, pointOnRoad } from '../terrain/land.js';
import { sectionAt } from './street-houses.js';

const STONE = '#b9b0a0';
const TRIM = '#a5876a';
const CLOTHS = ['#8fa0a8', '#d9cfb8', '#a8654f', '#c9b48e', '#5f7068', '#e6dcc4', '#6d7f94'];

// 過街樓：兩座石墩，中間一個拱，上面一間房
function overpass(s, half, seed) {
  const [pier, deep, crown] = [1.7, 2.3, 4.5];
  for (const side of [-1, 1]) {
    const x0 = side > 0 ? half : -half - pier;
    block(s, { x0, x1: x0 + pier, z0: -deep, z1: deep, y0: -0.8, y1: crown, skin: 'stone', color: STONE });
  }
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.absellipse(0, 0, half, 1.5, Math.PI, 0, true);
  shape.lineTo(half, 1.95);
  shape.lineTo(-half, 1.95);
  s.solid(
    new THREE.ExtrudeGeometry(shape, { depth: deep * 2, bevelEnabled: false, curveSegments: s.finest > 1 ? 12 : 6 }),
    'stone',
    '#c6bca8',
    [0, crown - 1.95, -deep],
    { level: 0 },
  );
  const wide = half + pier + 0.15;
  const room = { x0: -wide, x1: wide, z0: -deep - 0.25, z1: deep + 0.25, y0: crown, y1: crown + 2.5 };
  const tint = seed % 2 ? '#d8b48c' : '#c9d0c0';
  block(s, { ...room, skin: 'plaster', color: tint, frame: seed % 2 ? 'cross' : 'knee', timber: TRIM });
  roof(s, {
    w: wide * 2,
    d: deep * 2 + 0.5,
    axis: 'x',
    y: crown + 2.5,
    rise: 2.0,
    skin: 'tile',
    color: seed % 2 ? '#8f5a46' : '#7f6f62',
    gable: { skin: 'plaster', color: tint, bars: TRIM },
    sag: 0.25,
  });
  const style = { shutter: seed % 2 ? '#5f7280' : '#8a5a4a', trim: TRIM, frame: 'cross', window: 0.8 };
  for (const [z, facing] of [
    [room.z1, 0],
    [room.z0, Math.PI],
  ])
    openings(
      s,
      { seed: seed + (facing ? 5 : 0) },
      { x0: room.x0, x1: room.x1, z, y0: crown - 0.1, rows: 1, facing, door: false, style },
    );
}

// 一棵小樹的樹冠：葉子一片一片插在外面，邊緣才不是一顆球
function crown(s, core, seed) {
  if (s.finest > 1) {
    leafyCrown(s, core, 1.25, seed);
    return;
  }
  s.solid(new THREE.IcosahedronGeometry(1.05, 0).scale(1.1, 0.85, 1), 'leaf', '#4a6630', core, { level: 0, shade: 0.35 });
  if (s.finest < 1) return;
  for (let i = 0; i < 8; i++) {
    const up = 1 - (2 * (i + 0.5)) / 8;
    const flat = Math.sqrt(1 - up * up);
    const out = [Math.cos(i * 2.4) * flat, up * 0.8, Math.sin(i * 2.4) * flat];
    const away = 0.85 + 0.42 * hash(i, seed, 712);
    const at4 = k => {
      const turn = hash(i, seed, 714) * 6.28 + k;
      return [
        core[0] + out[0] * away * 1.1 + Math.cos(turn) * 0.44,
        core[1] + out[1] * away + Math.sin(turn) * 0.44,
        core[2] + out[2] * away + Math.sin(turn * 1.3) * 0.31,
      ];
    };
    for (const face of [1, -1])
      s.face([at4(0), at4(1.3), at4(3.1), at4(4.5)], 'leaf', ['#5f7f3a', '#7a9648', '#527034', '#8a9f50'][i % 4], {
        out: out.map(v => v * face),
        level: 1,
        shade: 0.25,
      });
  }
}

// 靠邊擺的東西：樹下一圈長凳、菜攤、飲馬的石槽、手推車、鋸到一半的木料
// 攤位的架子：四根柱子、條紋布棚、檯面
function stallFrame(s, seed) {
  for (const x of [-1.2, 1.2])
    for (const z of [-0.65, 0.65])
      s.drum(0.05, 0.06, 2.15 + (z < 0 ? 0.35 : 0), 'timber', TRIM, [x, 0, z], { sides: 5, level: z > 0 ? 0 : 1 });
  for (let i = 0; i < 6; i++)
    for (const up of [1, -1])
      s.face(
        [
          [-1.4 + i * 0.467, 2.5, -0.75],
          [-0.933 + i * 0.467, 2.5, -0.75],
          [-0.933 + i * 0.467, 2.1, 0.95],
          [-1.4 + i * 0.467, 2.1, 0.95],
        ],
        'linen',
        i % 2 ? '#e4d8bd' : CLOTHS[seed % 7],
        { out: [0, up, 0] },
      );
  // 棚子前緣垂下來的一條，一片一片的
  for (let i = 0; i < 12; i++) {
    const x = -1.4 + i * 0.2333;
    s.box(
      0.2333,
      0.2 + 0.05 * (i % 2),
      0.012,
      'linen',
      Math.floor(i / 2) % 2 ? '#e4d8bd' : CLOTHS[seed % 7],
      [x + 0.1167, 1.88 - 0.05 * (i % 2), 0.955],
      { level: 0 },
    );
  }
  s.box(2.5, 0.08, 1.1, 'board', '#c4a87e', [0, 0.82, 0.1], { level: 0 });
  s.box(2.4, 0.7, 0.06, 'board', '#a58a64', [0, 0.1, 0.62], { level: 1 });
}

const THINGS = {
  tree(s, seed) {
    s.drum(1.0, 1.05, 0.42, 'stone', STONE, [0, -0.02, 0], { sides: 10, level: 0 });
    s.drum(1.1, 1.1, 0.07, 'board', '#b89a70', [0, 0.4, 0], { sides: 10, level: 1 });
    s.drum(0.62, 0.62, 0.03, 'plain', '#6b5644', [0, 0.46, 0], { sides: 10, level: 1 });
    s.pole([0, 0.3, 0], [0.15, 2.8, 0.05], 0.13, 'timber', '#8f7a62', { level: 0 });
    crown(s, [0.12, 3.35, 0], seed);
    crown(s, [-0.5, 2.95, 0.4], seed + 3);
  },
  stall(s, seed) {
    stallFrame(s, seed);
    for (let i = 0; i < 4; i++) {
      s.box(0.5, 0.16, 0.7, 'board', '#94785a', [-0.9 + i * 0.6, 0.9, 0.12]);
      // 沒有一顆顆菜的裝置，至少看得到箱子裡的顏色
      if (s.finest < 2)
        s.box(0.42, 0.1, 0.6, 'leaf', ['#a84f3c', '#c9a04a', '#6b8a5c', '#d9cfb8'][(i + seed) % 4], [-0.9 + i * 0.6, 1.0, 0.12], {
          level: 0,
        });
      else {
        // 顏色和種類是一對的：紅番茄、黃洋蔥、高麗菜、蕪菁
        const kind = ['tomato', 'onion', 'cabbage', 'turnip'][(i + seed) % 4];
        crateOfVegetables(s, kind, { x: -0.9 + i * 0.6, y: 1.03, z: 0.12, wide: 0.42, deep: 0.62, seed: seed * 4 + i });
      }
    }
  },
  // 一卷一卷的布，兩匹攤開垂在前面
  'cloth-stall'(s, seed) {
    stallFrame(s, seed + 2);
    for (let i = 0; i < 9; i++)
      s.solid(
        new THREE.CylinderGeometry(0.085, 0.085, 0.85, s.finest > 1 ? 10 : 6).rotateX(Math.PI / 2),
        'linen',
        CLOTHS[(i * 3 + seed) % 7],
        [-1.0 + (i % 5) * 0.21 + (i > 4 ? 0.1 : 0), 0.99 + (i > 4 ? 0.15 : 0), 0.05],
        { level: 0 },
      );
    for (const [x, color] of [
      [0.45, 4],
      [0.92, 0],
    ]) {
      s.box(0.42, 0.02, 0.95, 'linen', CLOTHS[(color + seed) % 7], [x, 0.91, 0.14], { level: 0 });
      s.box(0.42, 0.52, 0.02, 'linen', CLOTHS[(color + seed) % 7], [x, 0.4, 0.665], { level: 0 });
    }
  },
  // 大大小小的陶鍋，最大的放地上
  'pot-stall'(s, seed) {
    stallFrame(s, seed + 4);
    const pot = (r, x, y, z, i, level = 1) =>
      s.solid(
        new THREE.LatheGeometry(
          [
            [0.55, 0],
            [0.95, 0.45],
            [1, 0.8],
            [0.72, 1.25],
            [0.78, 1.4],
            [0.66, 1.4],
          ].map(([a, b]) => new THREE.Vector2(a * r, b * r)),
          s.finest > 1 ? 14 : 7,
        ),
        'plain',
        ['#a8674a', '#8f5a44', '#b98a62', '#6f7f82'][(i + seed) % 4],
        [x, y, z],
        { level },
      );
    for (let i = 0; i < 7; i++) pot(0.1 + 0.05 * hash(i, seed, 1111), -1.02 + i * 0.34, 0.9, i % 2 ? 0.34 : -0.08, i);
    pot(0.27, -0.95, 0, 0.98, seed, 0);
    pot(0.2, 1.0, 0, 0.95, seed + 1);
  },
  // 籃子，一個套一個疊起來
  'basket-stall'(s, seed) {
    stallFrame(s, seed + 5);
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 1 + ((i + seed) % 3); k++)
        s.drum(0.2, 0.15, 0.17, 'straw', ['#c9a868', '#b8955a', '#d6bc82'][(i + k) % 3], [-0.95 + i * 0.48, 0.9 + k * 0.1, 0.12], {
          sides: s.finest > 1 ? 12 : 7,
          level: k ? 1 : 0,
        });
    for (const x of [-0.6, 0.35])
      s.solid(new THREE.TorusGeometry(0.17, 0.018, 5, 12, Math.PI), 'straw', '#a8854e', [x, 1.95, 0.72], { level: 1 });
  },
  trough(s) {
    for (const [x, z, w, d] of [
      [0, 0.42, 2.3, 0.18],
      [0, -0.42, 2.3, 0.18],
      [-1.06, 0, 0.18, 0.7],
      [1.06, 0, 0.18, 0.7],
    ])
      s.box(w, 0.62, d, 'stone', STONE, [x, -0.05, z], { level: 0 });
    s.box(1.95, 0.03, 0.66, 'plain', '#6f94a0', [0, 0.42, 0], { level: 0 });
    s.box(0.42, 1.35, 0.42, 'stone', '#a89f8f', [-1.45, -0.05, 0], { level: 0 });
    s.pole([-1.25, 0.98, 0], [-0.82, 0.9, 0], 0.045, 'iron', '#5a5650');
    s.drum(0.15, 0.12, 0.26, 'timber', '#a08058', [1.45, 0, 0.35], { sides: 8 });
  },
  handcart(s, seed) {
    s.box(1.5, 0.09, 0.95, 'board', '#b2946a', [0, 0.62, 0], { level: 0 });
    for (const z of [-0.46, 0.46]) s.box(1.5, 0.32, 0.05, 'board', '#a58a64', [0, 0.7, z], { level: 0 });
    for (const z of [-0.6, 0.6]) {
      s.solid(new THREE.TorusGeometry(0.42, 0.045, 5, s.finest > 1 ? 16 : 9), 'timber', '#b08d66', [-0.15, 0.42, z], { level: 0 });
      for (let i = 0; i < 4; i++)
        s.solid(new THREE.CylinderGeometry(0.018, 0.018, 0.82, 4).rotateZ((i / 4) * Math.PI), 'timber', TRIM, [-0.15, 0.42, z], {
          level: 2,
        });
      s.pole([0.7, 0.62, z * 0.7], [1.75, 0.35, z * 0.7], 0.035, 'timber', TRIM, { level: 1 });
    }
    for (let i = 0; i < 5; i++)
      s.solid(
        new THREE.IcosahedronGeometry(0.27, 1).scale(1.1, 0.8, 1),
        'linen',
        ['#c9b98f', '#b8a27c', '#d3c6a4'][(i + seed) % 3],
        [-0.5 + (i % 3) * 0.42, 0.88 + (i > 2 ? 0.26 : 0), (i % 2) * 0.3 - 0.15],
        { turn: i },
      );
  },
  timber(s) {
    for (let i = 0; i < 9; i++)
      s.solid(
        new THREE.CylinderGeometry(0.16, 0.17, 3.2, s.finest > 1 ? 8 : 5).rotateX(Math.PI / 2),
        'log',
        i % 2 ? '#b89468' : '#cbb592',
        [-0.72 + (i % 5) * 0.35 + (i > 4 ? 0.18 : 0), 0.16 + (i > 4 ? 0.29 : 0), 0],
        { level: 0 },
      );
    for (const z of [-1.0, 1.0])
      for (const lean of [-0.3, 0.3]) s.pole([1.45 - lean, 0, z * 0.6], [1.45 + lean, 1.05, z * 0.6], 0.045, 'timber', TRIM);
    s.pole([1.45, 0.86, -1.1], [1.45, 0.86, 1.1], 0.11, 'log', '#d0b48c');
  },
};

// 小院子：一截矮牆留個缺口，一棵樹，樹下有東西
const gateOf = ({ width, seed }) => width * (hash(seed, 711) < 0.5 ? 0.24 : -0.24);
function yard(s, house) {
  const { width: w, depth: d, yard: reach, seed } = house;
  const z = d / 2 + reach;
  const gate = gateOf(house);
  for (const [a, b] of [
    [-w / 2, gate - 0.7],
    [gate + 0.7, w / 2],
  ])
    s.box(b - a, 0.95, 0.34, 'stone', STONE, [(a + b) / 2, -0.25, z], { level: 0 });
  for (const side of [-1, 1])
    s.box(0.34, 0.95, reach - 0.2, 'stone', STONE, [side * (w / 2 - 0.17), -0.25, z - reach / 2], { level: 0 });
  const x = -Math.sign(gate) * w * 0.3;
  const at = z - reach * 0.48;
  s.pole([x, -0.2, at], [x + 0.12, 1.9, at + 0.05], 0.1, 'timber', '#8f7a62', { level: 0 });
  s.pole([x + 0.05, 1.3, at], [x - 0.5, 2.3, at + 0.2], 0.05, 'timber', '#8f7a62');
  crown(s, [x + 0.05, 2.75, at], seed);
  if (seed % 3 === 0)
    for (let i = 0; i < 3; i++)
      hen(
        s,
        [x + Math.sign(gate) * (0.45 + i * 0.5), 0, at + 0.45 - 0.35 * (i % 2)],
        ['#b9773f', '#e0d9ca', '#7d4a36'][i],
        seed + i * 1.9,
      );
}

// 樹下歇著的母雞：身子、翹起來的尾巴、脖子、頭、冠和嘴
function hen(s, [x, y, z], color, turn) {
  const [c, k] = [Math.cos(turn), Math.sin(turn)];
  const at = (ahead, up, aside = 0) => [x + ahead * c + aside * k, y + up, z - ahead * k + aside * c];
  const part = (geometry, tint, spot, kind = 'linen') =>
    s.solid(geometry.rotateY(turn), kind, tint, spot, { level: 2, isSmooth: true });
  part(new THREE.SphereGeometry(0.15, 9, 6).scale(1.3, 0.92, 0.88), color, at(0, 0.15));
  part(new THREE.ConeGeometry(0.085, 0.24, 7).scale(1, 1, 0.45).rotateZ(0.85), color, at(-0.21, 0.27));
  part(new THREE.CylinderGeometry(0.045, 0.085, 0.17, 8).rotateZ(-0.35), color, at(0.17, 0.27));
  part(new THREE.SphereGeometry(0.052, 8, 6), color, at(0.21, 0.37));
  part(new THREE.ConeGeometry(0.018, 0.055, 5).rotateZ(-Math.PI / 2), '#d8a13c', at(0.275, 0.365), 'plain');
  part(new THREE.SphereGeometry(0.03, 6, 4).scale(1.1, 0.9, 0.3), '#b8352a', at(0.205, 0.425), 'plain');
  for (const side of [-1, 1]) part(new THREE.SphereGeometry(0.11, 6, 4).scale(1.15, 0.7, 0.35), color, at(-0.03, 0.17, side * 0.115));
}

// 繩子從這邊二樓拉到那邊二樓
function lineAcross(s, half, seed) {
  const sagAt = t => 4.7 - 0.55 * Math.sin(t * Math.PI);
  const n = 8;
  for (let i = 0; i < n; i++)
    s.pole(
      [lerp(-half, half, i / n), sagAt(i / n), 0],
      [lerp(-half, half, (i + 1) / n), sagAt((i + 1) / n), 0],
      0.014,
      'plain',
      '#b59b6d',
      { sides: 3 },
    );
  for (let i = 0; i < 7; i++) {
    const [a, b] = [0.14 + i * 0.105, 0.14 + i * 0.105 + 0.075];
    const drop = 0.65 + 0.6 * hash(i, seed, 713);
    const [xa, xb] = [lerp(-half, half, a), lerp(-half, half, b)];
    for (const out of [1, -1])
      s.face(
        [
          [xa, sagAt(a), 0],
          [xb, sagAt(b), 0],
          [xb, sagAt(b) - drop, 0.1],
          [xa, sagAt(a) - drop, -0.06],
        ],
        'linen',
        CLOTHS[(i + seed) % CLOTHS.length],
        { out: [0, 0, out], level: 0 },
      );
  }
}

// 矮牆擋人，缺口走得進去
function yardWalls(house) {
  const { x, y, turn, width: w, depth: d, yard: reach } = house;
  const z = d / 2 + reach;
  const gate = gateOf(house);
  const at = (px, pz) => ({ x: x + px * Math.cos(turn) + pz * Math.sin(turn), y: y + px * Math.sin(turn) - pz * Math.cos(turn) });
  return [
    [at(-w / 2, z), at(gate - 0.7, z)],
    [at(gate + 0.7, z), at(w / 2, z)],
    [at(-w / 2, z), at(-w / 2, d / 2)],
    [at(w / 2, z), at(w / 2, d / 2)],
  ].map(([a, b]) => createWall(a, b));
}

// 桌機的放進 street，跟街屋合成一批；輕的裝置自己分成小段
// overpasses、linesAcross、things：在第幾公尺，見 legs/outer-town/plan.js
export function createStreetCorners(quality, materials, street, { houses, overpasses = [], linesAcross = [], things = [] }) {
  const finest = { desktop: 2, laptop: 1, phone: 0 }[quality.name];
  const solids = [];
  const meshes = [];
  const batches = {};
  const add = (along, spot, floor, draw) => {
    const sketch = new Sketch(finest);
    draw(sketch);
    if (finest > 1) {
      raise(sectionAt(street, along).walls, street.glow, sketch, spot, floor);
      return;
    }
    const { facades, glow } = (batches[Math.floor(along / 130)] ??= { facades: new FacadeBatch(), glow: new PropBatch() });
    facades.addSketch(sketch, spot, floor, glow);
  };
  moorings(add);
  const acrossRoad = along => {
    const { x, y, tx, ty } = pointOnRoad(along);
    return { x, y, turn: Math.atan2(ty, tx) - Math.PI / 2, height: groundHeight(x, y) };
  };
  overpasses.forEach(({ along, half }, i) => {
    const spot = acrossRoad(along);
    add(along, spot, spot.height, s => overpass(s, half, i));
    for (const side of [-1, 1])
      for (const forward of [-1.4, 0, 1.4]) solids.push({ ...pointOnRoad(along + forward, side * (half + 0.85)), radius: 0.95 });
  });
  linesAcross.forEach((along, i) => {
    const spot = acrossRoad(along);
    add(along, spot, spot.height, s => lineAcross(s, 6.4, i));
  });
  things.forEach(([along, right, kind], i) => {
    const at = pointOnRoad(along, right);
    if (kind.endsWith('stall')) rememberStop(at);
    const turn = right > 0 ? Math.atan2(-at.ty, -at.tx) : Math.atan2(at.ty, at.tx); // 正面朝路，跟房子一樣
    add(along, { x: at.x, y: at.y, turn }, floorHeight(at.x, at.y), s => THINGS[kind](s, i));
    solids.push({ x: at.x, y: at.y, radius: 1.15 });
  });
  for (const house of houses) if (house.yard) add(house.along, house, footingOf(house).high + 0.02, s => yard(s, house));
  for (const [key, { facades, glow }] of Object.entries(batches)) {
    for (const mesh of facades.build(`corners-${key}`)) meshes.push({ mesh, within: finest ? 100 : 130, castsShadow: false });
    for (const mesh of glow.build(`corners-${key}-lamps`, materials)) meshes.push({ mesh, tall: 6 });
  }
  return { solids, meshes, walls: houses.filter(house => house.yard).flatMap(yardWalls) };
}
