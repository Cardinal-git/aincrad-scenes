// 路邊的小東西：石堆、壞掉的車、稻草人、熄掉的火、只剩門框的門。放在兩個地方中間最空的那幾段。
// 不說明是誰留下的，也不能拿。每一段路放哪幾種寫在 map.js 的 roadside；放在哪裡由這裡照空檔算。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { MAP } from '../legs/current.js';
import { TAU, distance, hash, lerp } from '../lib/math.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, distanceToStream, groundHeight, isInLake, pointOnRoad, waterDepth } from '../terrain/land.js';
import { FacadeBatch } from './facades.js';
import { Sketch } from './house-sketch.js';
import { raise } from './houses.js';
import { PropBatch } from './prop-batch.js';

const STONE = '#b9b0a0';
const WOOD = '#b2946a';
const DARK = '#8f7a62';
const EVERY = 165; // 沿著路，隔這麼遠要有一樣東西
const KEEPS_FROM = 34; // 離有名字的地方這麼近就不放

const stone = (s, r, seed, at, options) =>
  s.solid(new THREE.DodecahedronGeometry(r, 0).scale(1.15, 0.75, 1), 'stone', ['#b9b0a0', '#a59d8f', '#c6bdac'][seed % 3], at, {
    level: 0,
    turn: seed * 1.3,
    ...options,
  });
const haystack = (s, x, z, r, h) => {
  // 下面是舊草，頂上新補過；每一層外緣都往下散開。
  const n = s.finest === 2 ? 21 : 11;
  const rings = [[0, 0.9], [0.41, 1], [0.39, 1.07], [0.72, 0.74], [0.69, 0.86], [0.94, 0.32], [1, 0.09]];
  const at = (i, j) => {
    const a = i / n * TAU;
    const [up, size] = rings[j];
    const reach = size * r * (0.95 + 0.1 * hash(i % n, j, 783));
    return [x + reach * Math.cos(a), h * up - 0.19 * hash(i % n, j, 784), z + reach * Math.sin(a)];
  };
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * TAU;
    const out = [Math.cos(a), 0.2, Math.sin(a)];
    for (const [j, color] of ['#b39251', '#816032', '#d3b565', '#947742', '#e2c575', '#dfc47a'].entries()) {
      s.face([at(i,j), at(i+1,j), at(i+1,j+1), at(i,j+1)], 'thatch', color, { out });
      if (j === 2 || j === 4) {
        const p = at(i,j);
        s.face([p, [p[0]+0.06*out[0],p[1]-0.22,p[2]+0.06*out[2]], at(i+1,j)], 'thatch', color, { out });
      }
    }
  }
  s.pole([x, h - 0.26, z], [x + 0.04, h + 0.36, z], 0.05, 'timber', DARK, { level: 0 });
};

export const KINDS = {
  // 每個路過的人放一顆
  cairn(s, seed) {
    let up = 0;
    for (let i = 0; i < 7; i++) {
      const r = 0.42 - i * 0.045;
      stone(s, r, seed + i, [0.04 * Math.sin(i * 2), up + r * 0.55, 0.04 * Math.cos(i * 3)]);
      up += r * 1.0;
    }
    for (let i = 0; i < 6; i++) stone(s, 0.13, seed + i, [Math.cos(i * 1.1) * 0.75, 0.06, Math.sin(i * 1.1) * 0.7], { level: 2 });
    s.face(
      [
        [0.1, up - 0.25, 0.1],
        [0.75, up - 0.4, 0.2],
        [0.72, up - 0.52, 0.22],
        [0.1, up - 0.35, 0.12],
      ],
      'linen',
      ['#a8463a', '#4f6f94', '#c9a04a'][seed % 3],
      { out: [0, 0.4, 1] },
    );
  },
  // 掉了一個輪子的車，輪子靠在旁邊
  cart(s, seed) {
    const lean = 0.2;
    const bed = (w, h, d, x, y, z, color) =>
      s.solid(new THREE.BoxGeometry(w, h, d).rotateZ(lean), 'board', color, [x, y, z], { level: 0 });
    bed(2.3, 0.1, 1.25, 0, 0.62, 0, WOOD);
    for (const z of [-0.62, 0.62]) bed(2.3, 0.4, 0.06, -0.03, 0.84, z, '#a08460');
    s.solid(new THREE.TorusGeometry(0.52, 0.055, 5, s.finest > 1 ? 16 : 9), 'timber', DARK, [0.35, 0.55, 0.72], { level: 0 });
    s.solid(new THREE.TorusGeometry(0.52, 0.055, 5, s.finest > 1 ? 16 : 9).rotateX(-0.35), 'timber', DARK, [-1.2, 0.5, 0.95], {
      level: 0,
    });
    // 斷軸端露在外面，掉下來的輪子斜靠著車側。
    s.pole([0.35,0.55,-1.04], [0.35,0.55,1.12], 0.077, 'timber', '#704c30', { level: 0 });
    for (let j = 0; j < 2; j++) {
      const centre = new THREE.Vector3(j ? -1.2 : 0.35, j ? 0.5 : 0.55, j ? 0.95 : 0.72);
      const at = (x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(1,0,0), j ? -0.35 : 0).add(centre).toArray();
      s.pole(at(0,0,-0.13), at(0,0,0.13), 0.115, 'timber', '#88522e', { level: 0, sides: 8 });
      for (let i = 0; i < 5; i++) {
        const x = 0.51 * Math.cos(i * Math.PI / 5), y = 0.51 * Math.sin(i * Math.PI / 5);
        s.pole(at(-x,-y,0), at(x,y,0), 0.032, 'timber', '#a9824d', { level: 0, sides: 4 });
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        bed(2.34, 0.026, 0.04, 0, 0.72 + i * 0.115, side * 0.65, '#63452e');
      }
      for (const x of [-1.02, 0.94]) bed(0.105, 0.57, 0.09, x, 0.84 + x * lean, side * 0.68, '#895735');
    }
    for (let i = 0; i < 3; i++)
      s.solid(
        new THREE.IcosahedronGeometry(0.28, 1).scale(1.15, 0.75, 1),
        'linen',
        ['#c9b98f', '#b8a27c'][i % 2],
        [-1.5 - 0.35 * i, 0.16, -0.5 + 0.35 * i],
        { turn: seed + i },
      );
    s.pole([1.1, 0.8, 0], [2.4, 0.15, 0.1], 0.05, 'timber', DARK);
  },
  // 穿著別人外套的稻草人
  scarecrow(s, seed) {
    s.pole([0, -0.2, 0], [0.06, 1.95, 0], 0.05, 'timber', DARK, { level: 0 });
    s.pole([-0.75, 1.42, 0], [0.8, 1.48, 0], 0.04, 'timber', DARK, { level: 0 });
    const coat = ['#6d5a78', '#5f7068', '#8a5a4a'][seed % 3];
    const straw = '#d4b45f';
    const simple = { level: 0, sides: 7 };
    s.drum(0.29, 0.2, 0.42, 'linen', coat, [0, 1, 0], simple);
    s.drum(0.2, 0.35, 0.35, 'linen', coat, [0, 0.69, 0], simple);
    s.drum(0.225, 0.22, 0.07, 'timber', DARK, [0, 1, 0], simple);
    for (const side of [-1, 1]) {
      s.pole([0, 1.36, 0], [side * 0.65, 1.37 + side * 0.09, 0], 0.14, 'linen', coat, simple);
      for (let i = 0; i < 5; i++) {
        s.pole([side * 0.59, 1.4, 0], [side * (0.86 + 0.13 * hash(i, seed)), 1.25 + side * 0.09 + i * 0.055, 0.08 * Math.sin(i)],
          0.016, 'thatch', straw, { sides: 3, level: i % 2 });
      }
    }
    s.solid(new THREE.SphereGeometry(0.22, 10, 7).scale(1, 1.09, 0.94), 'linen', '#e2c690', [0.04, 1.73, 0], simple);
    for (const side of [-1, 1]) {
      s.solid(new THREE.IcosahedronGeometry(0.032), 'plain', '#37261a', [0.04 + side * 0.081, 1.74, 0.19], simple);
    }
    s.pole([-0.02, 1.65, 0.19], [0.1, 1.66, 0.19], 0.01, 'timber', '#513326', simple);
    s.drum(0.18, 0.39, 0.08, 'thatch', straw, [0.04, 1.84, 0], simple);
    s.drum(0.13, 0.2, 0.16, 'thatch', '#bd9345', [0.04, 1.9, 0], simple);
    s.drum(0.2, 0.21, 0.06, 'linen', '#92402f', [0.04, 1.9, 0], simple);
    s.drum(0.21, 0.27, 0.14, 'linen', '#af4531', [0.02, 1.43, 0], simple);
    for (let i = 0; i < 3; i++) {
      s.solid(new THREE.IcosahedronGeometry(0.027), 'timber', '#ecbe72', [0, 1.11 + i * 0.113, 0.23 + i * 0.026], simple);
    }
    s.face([[0,1.55,0.21],[0.13,1.46,0.24],[0.29,1.13,0.21],[0.11,1.2,0.27]], 'linen', '#b44b36', { out: [0,0,1] });
  },
  hay(s) {
    haystack(s, 0, 0, 1.15, 2.3);
    haystack(s, 2.5, -0.7, 0.9, 1.8);
    s.pole([1.25, 0, 0.6], [0.9, 1.6, 0.3], 0.025, 'timber', WOOD);
  },
  // 一段沒有圍住什麼的石牆，中間有三階踏腳
  stile(s, seed) {
    for (let i = 0; i < 7; i++) {
      const h = 0.95 - 0.12 * Math.abs(i - 3) - (i === 6 ? 0.3 : 0) + 0.1 * hash(i, seed, 721);
      const courses = i === 6 ? 1 : 3;
      for (let j = 0; j < courses; j++) {
        const size = (h + 0.14) / courses;
        const top = j === courses - 1;
        const slab = new THREE.BoxGeometry(0.97, size - 0.012, top ? 0.58 : 0.5, s.finest ? 3 : 1, 1, 1);
        const p = slab.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
          const chip = hash(i * 7 + j, Math.round(100 * x + 35 * y + 23 * z), seed);
          p.setXYZ(k, x * (0.94 + chip * 0.08), y + 0.056 * (chip - 0.5), z + 0.082 * chip);
        }
        s.solid(slab, 'stone', top ? '#b9ae96' : i % 2 ? STONE : '#92897a',
          [(i - 3) * 0.98 + 0.26 * (j % 2), -0.14 + (j + 0.5) * size, 0.036 * (i % 2)], { level: 0 });
      }
    }
    for (const [z, up] of [
      [0.55, 0.2],
      [0.38, 0.48],
      [-0.5, 0.3],
    ])
      s.box(0.85, 0.12, 0.49, 'board', WOOD, [0, up, z], { level: 0 });
    for (const x of [-0.32, 0.32]) s.pole([x, 0, 0.68], [x, 0.51, 0.34], 0.047, 'timber', DARK, { level: 0 });
    for (let i = 0; i < 4; i++) stone(s, 0.2, seed + i, [3.6 + 0.35 * i, 0.08, 0.3 * (i % 2)], { level: 1 });
  },
  // 只剩門框。門沒有鎖，因為沒有門
  doorway(s) {
    for (const x of [-0.62, 0.62]) s.box(0.2, 2.35, 0.2, 'timber', '#9b8a70', [x, -0.15, 0], { level: 0 });
    s.box(1.75, 0.2, 0.24, 'timber', '#9b8a70', [0, 2.18, 0], { level: 0 });
    s.box(1.5, 0.14, 0.6, 'stone', STONE, [0, -0.05, 0.1], { level: 0 });
    for (let i = 0; i < 6; i++)
      s.box(
        0.8,
        0.22 + 0.16 * hash(i, 5, 722),
        0.42,
        'stone',
        i % 2 ? STONE : '#a9a192',
        [(i < 3 ? -1 : 1) * (1.2 + (i % 3) * 0.85), -0.1, 0],
        { level: i % 3 ? 1 : 0 },
      );
  },
  // 有人在這裡過夜，火已經涼了
  camp(s, seed) {
    for (let i = 0; i < 8; i++)
      stone(s, 0.15, seed + i, [Math.cos((i / 8) * TAU) * 0.52, 0.07, Math.sin((i / 8) * TAU) * 0.52], { level: i % 2 });
    s.drum(0.42, 0.42, 0.04, 'plain', '#2f2b28', [0, 0.0, 0], { sides: 9, level: 0 });
    for (let i = 0; i < 3; i++)
      s.pole(
        [Math.cos(i * 2.1) * 0.35, 0.05, Math.sin(i * 2.1) * 0.35],
        [-Math.cos(i * 2.1) * 0.12, 0.16, -Math.sin(i * 2.1) * 0.12],
        0.05,
        'timber',
        '#3a332e',
      );
    for (const [x, z, turn] of [
      [1.35, 0.2, 1.4],
      [-0.5, 1.4, 0.2],
    ])
      s.solid(new THREE.CylinderGeometry(0.2, 0.22, 1.7, 7).rotateZ(Math.PI / 2), 'log', '#a08a6a', [x, 0.17, z], { level: 0, turn });
    s.drum(0.07, 0.05, 0.1, 'plain', '#c9b48e', [1.3, 0.38, 0.45], { sides: 7, level: 2 });
  },
  // 路邊的小龕：一個屋頂那麼大，裡面點著一盞燈
  shrine(s) {
    s.box(0.62, 0.7, 0.55, 'stone', STONE, [0, -0.1, 0], { level: 0 });
    for (const x of [-0.27, 0.27]) s.box(0.09, 0.6, 0.45, 'timber', DARK, [x, 0.6, 0], { level: 0 });
    s.box(0.62, 0.6, 0.06, 'board', WOOD, [0, 0.6, -0.22], { level: 0 });
    for (const side of [-1, 1])
      for (const up of [1, -1])
        s.face(
          [
            [0, 1.58, -0.38],
            [0, 1.58, 0.42],
            [side * 0.55, 1.17, 0.42],
            [side * 0.55, 1.17, -0.38],
          ],
          'shingle',
          '#8a7a68',
          { out: [side * up, up, 0] },
        );
    s.drum(0.06, 0.07, 0.15, 'plain', '#e6dcc0', [0, 0.62, 0.02], { sides: 7 });
    s.lights.push([
      [-0.09, 0.7, 0.08],
      [0.09, 0.7, 0.08],
      [0.09, 0.98, 0.08],
      [-0.09, 0.98, 0.08],
    ]);
    for (let i = 0; i < 5; i++)
      s.solid(
        new THREE.IcosahedronGeometry(0.05, 0),
        'plain',
        ['#c8553d', '#e0b64a', '#efe7d6'][i % 3],
        [-0.24 + i * 0.12, 0.65, 0.24],
        { level: 2 },
      );
  },
  // 橫倒的大樹，被人鋸到一半，鋸子不見了
  trunk(s, seed) {
    s.solid(new THREE.CylinderGeometry(0.46, 0.56, 4.6, s.finest > 1 ? 11 : 7).rotateZ(Math.PI / 2), 'log', '#8f7f68', [0, 0.4, 0], {
      level: 0,
    });
    s.solid(
      new THREE.CylinderGeometry(0.44, 0.44, 0.06, s.finest > 1 ? 11 : 7).rotateZ(Math.PI / 2),
      'plain',
      '#d3b88c',
      [-2.31, 0.4, 0],
    );
    s.box(0.07, 0.55, 1.0, 'plain', '#2f2620', [0.7, 0.42, 0]);
    s.drum(0.3, 0.36, 0.45, 'log', '#a08a6a', [0.4, 0, 1.25], { sides: 8 });
    for (let i = 0; i < 5; i++)
      s.drum(
        0.12,
        0.04,
        0.05,
        'plain',
        ['#c98f5a', '#d9b48a'][i % 2],
        [-1.3 + i * 0.5, 0.86 - 0.05 * (i % 2), 0.12 * Math.sin(i + seed)],
        { sides: 7, level: 2 },
      );
  },
  // 木樁當桌子，上面一盤下到一半的石子
  game(s, seed) {
    s.drum(0.42, 0.48, 0.62, 'log', '#a08a6a', [0, 0, 0], { sides: 10, level: 0 });
    for (const x of [-0.95, 0.95]) s.drum(0.24, 0.28, 0.4, 'log', '#8f7a62', [x, 0, 0.05], { sides: 8, level: 0 });
    for (let i = 0; i < 9; i++)
      s.solid(
        new THREE.IcosahedronGeometry(0.035, 0),
        'plain',
        i % 2 ? '#2f2b28' : '#e6e0d0',
        [((i % 3) - 1) * 0.17 + 0.03 * hash(i, seed, 723), 0.65, (Math.floor(i / 3) - 1) * 0.17],
        { level: 2 },
      );
  },
  // 一把椅子，背對著路
  chair(s) {
    const at = (x, z) => [x, 0, z];
    for (const x of [-0.22, 0.22])
      for (const z of [-0.22, 0.22]) s.box(0.06, z > 0 ? 1.0 : 0.44, 0.06, 'timber', DARK, at(x, z), { level: 0 });
    s.box(0.52, 0.06, 0.5, 'board', WOOD, [0, 0.43, 0], { level: 0 });
    for (const up of [0.62, 0.82]) s.box(0.48, 0.1, 0.04, 'board', WOOD, [0, up, 0.23], { level: 1 });
    s.drum(0.05, 0.04, 0.09, 'plain', '#c9b48e', [0.42, 0, -0.1], { sides: 7, level: 2 });
    s.seat([0, 0.49, 0], Math.PI);
  },
  // 石縫裡接出來的水，杯子用繩子綁著
  spring(s, seed) {
    for (let i = 0; i < 5; i++)
      stone(s, 0.4 + 0.12 * hash(i, seed, 724), seed + i, [-0.8 + i * 0.4, 0.2 + 0.12 * (i % 2), -0.45], { level: 0 });
    s.pole([0, 0.62, -0.3], [0, 0.55, 0.12], 0.045, 'timber', DARK);
    for (const [x, z, w, d] of [
      [0, 0.5, 1.2, 0.14],
      [0, -0.05, 1.2, 0.14],
      [-0.55, 0.22, 0.14, 0.45],
      [0.55, 0.22, 0.14, 0.45],
    ])
      s.box(w, 0.42, d, 'stone', STONE, [x, -0.05, z], { level: 0 });
    s.box(1.0, 0.02, 0.45, 'plain', '#7fa7a6', [0, 0.28, 0.22], { level: 0 });
    s.pole([0.02, 0.54, 0.12], [0.02, 0.28, 0.16], 0.014, 'plain', '#cfe4e4', { sides: 4 });
    s.drum(0.06, 0.05, 0.1, 'timber', '#a08058', [0.62, 0.36, 0.52], { sides: 7, level: 2 });
  },
  // 一排草編的蜂箱
  hives(s) {
    s.box(3.4, 0.08, 0.5, 'board', WOOD, [0, 0.5, 0], { level: 0 });
    for (const x of [-1.5, 0, 1.5]) s.box(0.1, 0.5, 0.4, 'timber', DARK, [x, 0, 0], { level: 0 });
    for (let i = 0; i < 4; i++) {
      const x = -1.25 + i * 0.83;
      const levels = s.finest ? 7 : 4;
      for (let k = 0; k < levels; k++) {
        const r = 0.34 * Math.sqrt(1 - (k / levels) ** 3);
        const h = (0.56 + 0.08 * hash(i, 738)) / levels;
        s.drum(r * 0.94, r, h + 0.012, 'thatch', k % 2 ? '#c59550' : '#dab065',
          [x, 0.58 + h * k, 0], { level: 0, sides: s.finest ? 11 : 7 });
      }
      s.drum(0.06, 0.22, 0.085, 'thatch', '#e4ba6b', [x, 1.14 + 0.08 * hash(i, 738), 0], { level: 0 });
      s.box(0.13, 0.085, 0.065, 'plain', '#302015', [x, 0.63, 0.32], { level: 0 });
      s.box(0.25, 0.035, 0.17, 'board', '#996640', [x, 0.6, 0.36], { level: 0 });

    }
  },
  // 收割下來綁成束的蘆葦，立著曬
  reeds(s, seed) {
    for (let i = 0; i < 5; i++) {
      const x = Math.cos(i * 2.4) * 0.72 * Math.sqrt(i / 5);
      const z = Math.sin(i * 2.4) * 0.72 * Math.sqrt(i / 5);
      const h = 0.66 + 0.45 * hash(i, seed, 790);
      const options = { level: 0, sides: 6 };
      s.drum(0.105, 0.25, h, 'thatch', '#ad904e', [x, 0, z], options);
      s.drum(0.19, 0.105, 0.39, 'thatch', '#d6bd76', [x, h, z], options);
      s.drum(0.135, 0.135, 0.11, 'timber', '#704826', [x, h - 0.065, z], options);
      const n = s.finest ? 15 : 7;
      for (let k = 0; k < n; k++) {
        const a = TAU * k / n;
        const tip = [x + 0.42 * Math.sin(a), h + 0.55 + 0.58 * hash(k, i, seed), z + 0.42 * Math.cos(a)];
        const out = [Math.sin(a), 0, Math.cos(a)];
        const dx = 0.036 * Math.cos(a), dz = -0.036 * Math.sin(a);
        s.face([[x-dx,h,z-dz], [x+dx,h,z+dz], tip], 'thatch', k % 2 ? '#cea958' : '#a09751', { out });
        if (k % 2 === 0) {
          const head = new THREE.IcosahedronGeometry(0.04).scale(1, 3.7, 1).rotateX(0.33).rotateY(a);
          s.solid(head, 'thatch', '#f1d9a4', tip, { level: k % 4 ? 0 : 1 });
        }
      }
    }
    s.pole([1.3, 0, 0.3], [1.5, 1.6, 0.2 + 0.1 * (seed % 3)], 0.025, 'timber', WOOD);
  },
  // 倒扣著的小船，底有一個洞
  boat(s) {
    const hull = (i, j) => {
      const v = (i / 6) * 2 - 1;
      const t = (j / 4) * Math.PI;
      const wide = 0.78 * Math.sqrt(Math.max(0.01, 1 - Math.abs(v) ** 2.4));
      return [v * 1.75, 0.09 + Math.sin(t) * wide * 0.99 + 0.46 * v * v, Math.cos(t) * wide];
    };
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        if (i === 3 && j === 2) continue;
        s.face([hull(i, j), hull(i + 1, j), hull(i + 1, j + 1), hull(i, j + 1)], 'board', ['#3e7176', '#b97a42', '#c7905d', '#3e7176'][j], {
          out: [0, 1, j < 2 ? 0.6 : -0.6],
        });
      }
    for (let i = 0; i < 6; i++) {
      for (const j of [0, 2, 4]) {
        s.pole(hull(i, j), hull(i + 1, j), j === 2 ? 0.067 : 0.043, 'timber', j === 2 ? '#613b22' : '#925132',
          { level: 0, sides: 4 });
      }
    }
    for (const side of [-1, 1]) {
      s.pole([1.75 * side,0.28,0], [1.85 * side,0.74,0], 0.07, 'timber', '#784331', { level: 0 });
    }
    // 磨白的槳葉搭在船舷旁。
    s.pole([-1.9, 0.09, 0.9], [0.5, 0.12, 1.15], 0.04, 'timber', WOOD, { level: 0 });
    s.face([[0.38,0.17,1.14],[0.73,0.12,1.03],[1.37,0.08,1.11],[1.4,0.11,1.42],[0.68,0.13,1.33]],
      'board', '#bd9663');
  },
  // 綁著布條的木桿，風從哪邊來看得出來
  pole(s, seed) {
    s.pole([0, -0.2, 0], [0.05, 3.2, 0], 0.06, 'timber', DARK, { level: 0 });
    for (let i = 0; i < 4; i++) {
      const up = 3.0 - i * 0.32;
      const long = 0.75 + 0.3 * hash(i, seed, 725);
      for (const out of [1, -1])
        s.face(
          [
            [0.06, up, 0],
            [0.06, up - 0.13, 0],
            [long, up - 0.32, 0.12],
            [long, up - 0.2, 0.12],
          ],
          'linen',
          ['#a8463a', '#d9cfb8', '#4f6f94', '#c9a04a'][(i + seed) % 4],
          { out: [0, 0, out] },
        );
    }
    for (let i = 0; i < 4; i++) stone(s, 0.17, seed + i, [Math.cos(i * 1.6) * 0.25, 0.06, Math.sin(i * 1.6) * 0.25], { level: 1 });
  },
};
const WIDTH = { hay: 1.9, cart: 1.5, stile: 1.2, doorway: 0.7, trunk: 1.1, hives: 1.2, boat: 1.2, camp: 0.6 };

// 兩個停點之間太空的地方，每隔一段放一樣；左右輪流
function findSpots(kinds, avoid) {
  const stops = [0, ...Object.values(STOP_AT).filter(Number.isFinite), ROAD_LENGTH].sort((a, b) => a - b);
  const found = [];
  const [emptyFrom, emptyTo] = (MAP.roadsideSkips ?? []).map(stop => STOP_AT[stop]); // 這一段刻意什麼都不放
  let n = 0;
  for (let i = 1; i < stops.length; i++) {
    if (stops[i - 1] >= emptyFrom && stops[i] <= emptyTo) continue;
    const gap = stops[i] - stops[i - 1];
    const count = Math.floor(gap / EVERY);
    for (let k = 1; k <= count; k++) {
      n++;
      const along = stops[i - 1] + (gap * k) / (count + 1) + 18 * (hash(n, 726) - 0.5);
      const side = n % 2 ? 1 : -1;
      const at = [5.2, 6.8, 9, 12]
        .map(away => ({ along, ...pointOnRoad(along, side * (away + 1.5 * hash(n, 727))) }))
        .find(p => isFree(p, avoid));
      if (at) found.push({ ...at, side, seed: n, kind: kinds[(n * 5 + Math.floor(n / kinds.length)) % kinds.length] });
    }
  }
  return found;
}
function isFree(p, avoid) {
  if (Object.values(SPOTS).some(spot => distance(spot, p) < KEEPS_FROM) || avoid.some(one => distance(one, p) < (one.radius ?? 0) + 3))
    return false;
  if (distanceToStream(p.x, p.y) < 14 || isInLake(p.x, p.y) || waterDepth(p.x, p.y) > 0) return false;
  const here = groundHeight(p.x, p.y);
  return [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ].every(([dx, dy]) => Math.abs(groundHeight(p.x + dx, p.y + dy) - here) < 0.55);
}

export function createRoadside(quality, materials, kinds, solidsAround) {
  const finest = { desktop: 2, laptop: 1, phone: 0 }[quality.name];
  const within = { desktop: 300, laptop: 130, phone: 95 }[quality.name];
  const solids = [];
  const meshes = [];
  const spots = []; // 可以順手做的小事在 play/wayside.js
  for (const spot of findSpots(kinds, solidsAround)) {
    const { x, y, tx, ty, side, seed, kind } = spot;
    const batch = new PropBatch();
    const glow = new PropBatch();
    const facades = new FacadeBatch();
    const sketch = new Sketch(finest);
    KINDS[kind](sketch, seed);
    const turn =
      (side > 0 ? Math.atan2(-ty, -tx) : Math.atan2(ty, tx)) + lerp(-0.4, 0.4, hash(seed, 728)) + (kind === 'chair' ? Math.PI : 0);
    const place = { x, y, turn };
    if (finest > 1) raise(batch, glow, sketch, place, groundHeight(x, y));
    else facades.addSketch(sketch, place, groundHeight(x, y), glow);
    for (const mesh of [...batch.build(`roadside-${kind}`, materials), ...facades.build(`roadside-${kind}`)])
      meshes.push({ mesh, within, castsShadow: true });
    for (const mesh of glow.build(`roadside-${kind}-lamp`, materials)) meshes.push({ mesh, within });
    const radius = WIDTH[kind] ?? 0.55;
    solids.push({ x, y, radius });
    spots.push({ x, y, radius, kind, seed, faces: Math.atan2(-Math.cos(turn), Math.sin(turn)) });
  }
  return { solids, meshes, spots };
}
