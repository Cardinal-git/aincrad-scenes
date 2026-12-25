// 世界邊緣上看得到的東西：城牆上的燕子洞和門牌、懸崖的斷面和底下的鋼架、接東西的網、掛帽子的欄杆、
// 指著上面的風向標、比房子高的螺絲、撐著上一層的柱子。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { crate, pileOfStones } from '../../places/fittings.js';
import { PropBatch, beam, box, cone, drum, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { seatMark } from '../../places/seats.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { BOLT, HAT_FENCE, MASON_WALL, NESTS, NEST_WALL, NET, PILLAR, RIM, SUNSET, TREE, VANE } from './plan.js';

const STEEL = '#6f7a84';
const DARK_STEEL = '#4f5862';
const WOOD = '#b89a74';
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);

// ---- 牆上的洞。洞是他砌的時候留的，每一個旁邊釘一塊小門牌

export function createSwallowWall(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const hole = (wall, along, up, hasPlate, i) => {
    const put = options => beside(batch, wall, { right: along, ...options });
    put({ height: up, forward: -0.02 })(drum(0.17, 0.17, 0.05, 10).rotateX(Math.PI / 2), 'mixed', '#15120f', 0);
    for (let k = 0; k < (isFine ? 9 : 5); k++) {
      const turn = (k / (isFine ? 9 : 5)) * TAU;
      put({ height: up + 0.19 * Math.sin(turn), forward: 0.04 })(
        rock(0.065, k + i, { flatness: 0.8, detail: 0 }).translate(0.19 * Math.cos(turn), 0, 0),
        'rock',
        '#a59d8c',
      );
    }
    if (!hasPlate) return;
    put({ height: up - 0.42, forward: 0.05 })(box(0.16, 0.12, 0.02), 'paint', '#e6dcc2', 0.04);
    for (let k = 0; k < 1 + (i % 3); k++)
      put({ height: up - 0.395, forward: 0.066 })(
        box(0.014, 0.07, 0.008).translate((k - (i % 3) / 2) * 0.032, 0, 0),
        'mixed',
        '#3a2c22',
        0,
      );
  };
  NESTS.forEach(({ along, up }, i) => hole(NEST_WALL, along, up, false, i));
  for (let i = 0; i < 12; i++) hole(MASON_WALL, (i % 6) * 1.35 - 3.6, 1.9 + Math.floor(i / 6) * 1.5 + 0.3 * Math.sin(i * 2), true, i);
  // 他的梯子、灰泥桶、一堆分好大小的石頭
  const put = options => beside(batch, MASON_WALL, options);
  for (const right of [-0.27, 0.27])
    put({ right: 5.4 + right, forward: 1.1, height: -0.1 })(drum(0.035, 0.04, 5.2, 6).rotateX(-0.21), 'wood', WOOD);
  for (let i = 0; i < 12; i++)
    put({ right: 5.4, forward: 1.1 - 0.085 * (i + 1), height: 0.35 + i * 0.4 })(
      drum(0.022, 0.022, 0.56, 5)
        .rotateZ(Math.PI / 2)
        .translate(0.28, 0, 0),
      'wood',
      '#a5876a',
    );
  pileOfStones(put({ right: 8.2, forward: 2.4 }), isFine ? 18 : 8, 1.1, '#c3bdae', 5);
  pileOfStones(put({ right: 10.4, forward: 2.0 }), isFine ? 14 : 7, 0.8, '#aca596', 9);
  put({ right: 6.6, forward: 2.6 })(drum(0.24, 0.19, 0.3, 10), 'wood', '#8f7257');
  put({ right: 6.6, forward: 2.6, height: 0.28 })(drum(0.2, 0.2, 0.03, 10), 'mixed', '#cfc8b8');
  crate(put({ right: 7.2, forward: 3.6 }), 0.5);
  return {
    solids: [
      { ...offsetFrom(MASON_WALL, 8.2, 2.4), radius: 1.0 },
      { ...offsetFrom(MASON_WALL, 5.4, 1.0), radius: 0.4 },
    ],
    meshes: all(batch, 'swallow-wall', materials, 3),
  };
}

const pointAt = (angle, reach, height) => [Math.cos(angle) * reach, height, -Math.sin(angle) * reach];

// 底下的鋼架：兩圈橫的大樑、直的柱、斜的撐。有幾根伸出來，比地面還外面
export function createTrusses(quality, materials) {
  const batch = new PropBatch();
  const middle = Math.atan2(SPOTS.bolt.y, SPOTS.bolt.x);
  const step = 0.0076; // 三十八公尺一格
  const n = { desktop: 28, laptop: 18, phone: 12 }[quality.name];
  const top = groundHeight(Math.cos(middle) * (RIM - 1), Math.sin(middle) * (RIM - 1));
  const node = (k, reach, down) => new THREE.Vector3(...pointAt(middle + (k - n / 2) * step, reach, top + down));
  const girder = (a, b, thick, color = STEEL) => {
    // 工字樑：腹板和兩片翼板
    const long = a.distanceTo(b);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    for (const [w, d, x] of [
      [thick * 0.22, thick, 0],
      [thick, thick * 0.2, thick * 0.5],
      [thick, thick * 0.2, -thick * 0.5],
    ])
      batch.add(
        new THREE.BoxGeometry(w, long, d)
          .translate(0, long / 2, x)
          .applyQuaternion(turn)
          .translate(a.x, a.y, a.z),
        'iron',
        color,
        0.1,
      );
  };
  for (let k = 0; k < n; k++) {
    girder(node(k, RIM - 7, -27), node(k + 1, RIM - 7, -27), 3.2);
    girder(node(k, RIM - 13, -58), node(k + 1, RIM - 13, -58), 3.6, DARK_STEEL);
    girder(node(k, RIM - 5, -14), node(k, RIM - 13, -60), 2.6);
    girder(node(k + (k % 2), RIM - 7, -27), node(k + 1 - (k % 2), RIM - 13, -58), 1.5, DARK_STEEL);
    // 每隔兩格伸出一根，尾端斜斜地撐回去
    if (k % 2) continue;
    girder(node(k, RIM - 9, -9), node(k, RIM + 15, -6.5), 1.7);
    girder(node(k, RIM + 13, -7.4), node(k, RIM - 8, -30), 1.1, DARK_STEEL);
  }
  return { solids: [], meshes: batch.build('trusses', materials).map(mesh => ({ mesh, tall: 40, castsShadow: false })) };
}

// ---- 接東西的網、掛帽子的欄杆、綁繩子的樁

const HAT_COLORS = ['#b9a468', '#7d5a42', '#4f6f94', '#a8553f', '#6b8a5c', '#8c7a9a', '#c9b48e', '#4a4640'];
function hat(put, kind, color) {
  if (kind === 0) {
    put(drum(0.24, 0.24, 0.014, 18), 'straw', color);
    put(drum(0.1, 0.12, 0.11, 14), 'straw', color);
    put(drum(0.122, 0.124, 0.03, 14), 'linen', '#6b4a3a');
  } else if (kind === 1) {
    put(new THREE.SphereGeometry(0.13, 12, 7, 0, TAU, 0, Math.PI / 2).scale(1, 0.95, 1), 'linen', color);
    put(new THREE.TorusGeometry(0.128, 0.02, 6, 16).rotateX(Math.PI / 2).translate(0, 0.015, 0), 'linen', color);
  } else {
    put(cone(0.13, 0.27, 12).rotateX(0.18), 'linen', color);
    put(drum(0.2, 0.2, 0.012, 16), 'linen', color);
  }
}

export function createHatPlace(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const put = options => beside(batch, HAT_FENCE, options);
  const long = 11;
  const solids = [];
  for (let i = 0; i <= 5; i++) {
    const right = (i / 5 - 0.5) * long;
    put({ right, height: -0.25 })(drum(0.05, 0.065, 1.5, 6), 'driftwood', '#94856f');
    solids.push({ ...offsetFrom(HAT_FENCE, right, 0), radius: 0.25 });
  }
  put({ height: 1.08 })(box(long + 0.3, 0.07, 0.09), 'driftwood', '#a3937a');
  put({ height: 0.55 })(box(long + 0.3, 0.06, 0.07), 'driftwood', '#94856f');
  const hats = isFine ? 19 : 11;
  for (let i = 0; i < hats; i++) {
    const right = (i / (hats - 1) - 0.5) * (long - 0.6);
    const peg = put({ right, forward: -0.09, height: 1.02 - 0.42 * (i % 2) });
    hat(
      (geometry, material, color) => peg(geometry.rotateX(-1.25).rotateZ(0.3 * (hash(i, 1041) - 0.5)), material, color),
      i % 3,
      HAT_COLORS[(i * 5) % 8],
    );
  }
  // 特別小、有兩個洞的那一頂：給驢子的
  const own = new PropBatch();
  const peg = beside(own, HAT_FENCE, { right: long / 2 - 0.05, forward: -0.1, height: 1.02 });
  hat((geometry, material, color) => peg(geometry.scale(0.8, 0.9, 0.8).rotateX(-1.2), material, color), 0, '#d2b46e');
  const donkeyHat = own.build('donkey-hat', materials);
  // 綁繩子的樁，繞了好幾圈
  const post = beside(batch, TREE, {});
  post(drum(0.16, 0.2, 1.05, 9), 'wood', '#8f7257');
  for (let i = 0; i < 5; i++)
    post(new THREE.TorusGeometry(0.185, 0.02, 5, 16).rotateX(Math.PI / 2).translate(0, 0.45 + i * 0.045, 0), 'rope', '#b59b6d');
  solids.push({ ...TREE, radius: 0.28 });
  // 網：兩根鋼樑中間，伸在天空上
  const net = isFine ? 13 : 7;
  const wide = 17;
  const deep = 9;
  const top = groundHeight(Math.cos(NET.heading) * (RIM - 1), Math.sin(NET.heading) * (RIM - 1));
  const at = (u, v) => {
    const spot = offsetFrom(NET, (u - 0.5) * wide, -1 + v * deep);
    return new THREE.Vector3(spot.x, top - 1.6 - 2.1 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI) - 0.6 * v, -spot.y);
  };
  for (let i = 0; i <= net; i++)
    for (let k = 0; k < net; k++) {
      batch.add(beam(at(i / net, k / net), at(i / net, (k + 1) / net), 0.017, { sides: 3 }), 'rope', '#a8936a');
      batch.add(beam(at(k / net, i / net), at((k + 1) / net, i / net), 0.017, { sides: 3 }), 'rope', '#a8936a');
    }
  for (const u of [0, 1]) batch.add(beam(at(u, 0), at(u, 1.06), 0.09, { sides: 6 }), 'wood', '#8f7257');
  batch.add(beam(at(-0.02, 1), at(1.02, 1), 0.07, { sides: 6 }), 'wood', '#8f7257');
  for (const [u, v, i] of [
    [0.32, 0.5, 2],
    [0.62, 0.66, 7],
    [0.55, 0.34, 4],
  ]) {
    const p = at(u, v);
    hat(
      (geometry, material, color) => batch.add(geometry.rotateZ(0.5).translate(p.x, p.y + 0.03, p.z), material, color),
      i % 3,
      HAT_COLORS[i],
    );
  }
  return { solids, donkeyHat, meshes: [...all(batch, 'hats', materials, 2), ...donkeyHat.map(mesh => ({ mesh, within: 60 }))] };
}

// 風向標：桿子立著，箭頭指著上面。風從底下來
export function createVane(materials) {
  const batch = new PropBatch();
  const put = options => beside(batch, VANE, options);
  put({ height: -0.3 })(drum(0.05, 0.09, 3.7, 8), 'iron', '#4a4f55');
  put({ height: -0.1 })(rock(0.5, 141, { flatness: 0.6 }), 'rock', '#7d766a');
  for (const [turn, text] of [0, 1, 2, 3].map(i => [(i * Math.PI) / 2, i]))
    put({ height: 2.65, turn })(box(0.03, 0.03, 0.55).translate(0, 0, 0.3), 'iron', text ? '#4a4f55' : '#a08a55');
  const arrow = new THREE.Group();
  const own = new PropBatch();
  own.add(drum(0.022, 0.022, 1.5, 6).translate(0, -0.75, 0), 'iron', '#8f7a45');
  own.add(new THREE.ConeGeometry(0.13, 0.32, 4).translate(0, 0.9, 0), 'iron', '#a08a55');
  own.add(box(0.02, 0.42, 0.36).translate(0, -0.86, 0.1), 'iron', '#8f7a45');
  own.add(
    box(0.02, 0.42, 0.36)
      .rotateY(Math.PI / 2)
      .translate(0.1, -0.86, 0),
    'iron',
    '#8f7a45',
  );
  for (const mesh of own.build('vane-arrow', materials)) arrow.add(mesh);
  arrow.position.set(VANE.x, groundHeight(VANE.x, VANE.y) + 3.5, -VANE.y);
  arrow.name = 'vane';
  return { arrow, solids: [{ ...VANE, radius: 0.4 }], meshes: all(batch, 'vane', materials, 3.4) };
}

// ---- 一顆螺絲：從地裡長出來，比房子高。旁邊一塊鋼板，鉚釘跟桌子一樣大
export function createBolt(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const put = options => beside(batch, BOLT, options);
  put({ height: -0.6 })(box(15, 1.0, 11).rotateY(0.12), 'iron', '#5d666f', 0.05);
  put({ height: 0.38 })(drum(4.1, 4.2, 0.35, isFine ? 36 : 16), 'iron', '#737d86');
  put({ height: 0.7 })(drum(3.35, 3.35, 2.6, 6).rotateY(0.3), 'iron', STEEL, 0.05); // 六角的螺帽
  for (let i = 0; i < 9; i++)
    put({ height: 3.3 + i * 0.34 })(drum(1.86 - (i > 7 ? 0.12 : 0), 2.0, 0.2, isFine ? 28 : 12), 'iron', i % 2 ? '#7f8992' : '#69737c'); // 螺紋
  put({ height: 3.25 })(drum(1.78, 1.78, 3.1, isFine ? 28 : 12), 'iron', '#5d666f');
  for (let i = 0; i < 8; i++) {
    const [right, forward] = [
      [-6.3, -4.2],
      [-2, -4.6],
      [2.4, -4.4],
      [6.4, -3.9],
      [-6.5, 4.0],
      [-2.2, 4.5],
      [2.2, 4.6],
      [6.3, 4.2],
    ][i];
    put({ right, forward, height: 0.36 })(
      new THREE.SphereGeometry(0.42, isFine ? 14 : 8, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.75, 1),
      'iron',
      '#7f8992',
    );
  }
  // 鋼板邊上長出來的草，和一窩花
  for (let i = 0; i < (isFine ? 60 : 24); i++) {
    const side = i % 2 ? 1 : -1;
    put({ right: side * (7.4 + 0.5 * hash(i, 1051)), forward: -5 + 10 * hash(i, 1052) })(
      new THREE.ConeGeometry(0.03, 0.3 + 0.3 * hash(i, 1053), 4).translate(0, 0.15, 0),
      'leaf',
      i % 3 ? '#6f8f42' : '#8fa85a',
    );
  }
  return { solids: [{ ...BOLT, radius: 4.1 }], meshes: all(batch, 'bolt', materials, 6.4) };
}

// ---- 柱子的腳：horizon.js 那一根只是影子，走到旁邊要有鋼板、鉚釘和裙邊
export function createPillarFoot(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const spot = { x: PILLAR.x, y: PILLAR.y, tx: 0, ty: 1 };
  const put = options => beside(batch, spot, options);
  const sides = isFine ? 40 : 20;
  put({ height: -1.5 })(drum(24.4, 26.5, 5.2, sides), 'iron', '#5d666f', 0.06);
  put({ height: 3.7 })(drum(23.2, 24.4, 0.9, sides), 'iron', '#7f8992', 0.06);
  for (const up of [18, 40, 70, 110])
    put({ height: up })(new THREE.CylinderGeometry(22.8, 22.8, 2.2, sides, 1, true).translate(0, 1, 0), 'iron', '#6f7a84', 0.06);
  for (let i = 0; i < 20; i++) {
    const turn = (i / 20) * TAU;
    // 直的肋，和裙邊上的鉚釘
    put({ height: 4 })(box(1.0, 120, 1.6).translate(0, 0, 22.3).rotateY(turn), 'iron', '#77828b', 0.05);
    if (isFine)
      for (const up of [0.6, 2.4])
        put({ height: up })(
          new THREE.SphereGeometry(0.5, 9, 6).translate(0, 0, 25.4 - up * 0.36).rotateY(turn + 0.157),
          'iron',
          '#8b959e',
        );
  }
  return {
    solids: [{ ...PILLAR, radius: 26.4 }],
    meshes: batch.build('pillar-foot', materials).map(mesh => ({ mesh, tall: 120, castsShadow: true })),
  };
}

// 看太陽下去的地方：一根橫木，一頭磨得比另外一頭亮
export function createSunsetLog(materials) {
  const batch = new PropBatch();
  const put = options => beside(batch, SUNSET, options);
  put({ height: 0.2 })(
    drum(0.24, 0.27, 3.0, 11)
      .translate(0, -1.5, 0)
      .rotateZ(Math.PI / 2),
    'wood',
    '#a08a6a',
  );
  put({ height: 0.0 })(seatMark(2.4, 0.44, { isTwoSided: true }), 'seat');
  for (const right of [-1.1, 1.1])
    put({ right, height: -0.05 })(rock(0.22, right > 0 ? 151 : 152, { flatness: 0.7 }), 'rock', '#7d766a');
  return { solids: [{ ...SUNSET, radius: 0.5 }], meshes: all(batch, 'sunset-log', materials, 0.5) };
}
