// 森丘裡看得到的東西：枴杖桶、踩凹的石階、有洞的牆、沒有屋頂的大廳和地上的圖、地精的石桌、瞭望的石頭、小屋。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash, lerp } from '../../lib/math.js';
import { crate, pileOfStones } from '../../places/fittings.js';
import { buildVillageLightly } from '../../places/house-groups.js';
import { buildHouse } from '../../places/houses.js';
import { PropBatch, box, drum, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { seatMark } from '../../places/seats.js';
import { sticksBarrel } from '../../places/walking-sticks.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { CHOPPING, HALL, HUT, LOOKOUTS, NOTEBOOK, TABLE, TABLE_HEIGHT, WALL, WOODPILE } from './plan.js';

const STONE = '#b3ab9b';
const OLD_STONE = '#8f8a7d';
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
// 照 heading 擺：前面是 +z
const facing =
  (batch, { x, y, heading }, lift = 0) =>
  (geometry, material, color, variation) =>
    batch.add(geometry.rotateY(heading + Math.PI / 2).translate(x, groundHeight(x, y) + lift, -y), material, color, variation);

export function createSticks(materials) {
  const batch = new PropBatch();
  sticksBarrel(batch, SPOTS.sticks, { inside: 3 });
  return { solids: [{ ...SPOTS.sticks, radius: 0.45 }], meshes: all(batch, 'sticks', materials, 1.3) };
}

// 石階：一階三塊，中間那塊踩凹了，邊上兩塊長青苔
export function createSteps(quality, materials) {
  const batch = new PropBatch();
  const every = quality.name === 'desktop' ? 1.35 : 2.7;
  for (let along = STOP_AT.steps - 4, i = 0; along < STOP_AT.steps + 96; along += every, i++) {
    if (hash(i, 971) < 0.12) continue; // 有幾階不見了
    for (const [right, wide, sinks] of [
      [-1.15, 1.0, 0],
      [0, 1.24, 0.055],
      [1.15, 1.0, 0],
    ]) {
      const spot = { ...pointOnRoad(along, right) };
      const slab = box(wide, 0.24, 0.72)
        .rotateY(0.06 * (hash(i, right * 9 + 20, 972) - 0.5))
        .rotateZ(0.05 * (hash(i, right * 9 + 20, 973) - 0.5));
      beside(batch, spot, { height: -0.13 - sinks + 0.02 * hash(i, right * 9 + 20, 974) })(
        slab,
        'stone',
        sinks ? '#c9c2b3' : OLD_STONE,
        0.18,
      );
    }
  }
  return { solids: [], meshes: all(batch, 'steps', materials, 1.2) };
}

// 有洞的牆：一整片乾砌的石牆，洞有大有小。頂上缺了好幾口，中間倒了一段
export function createWhisperingWall(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const segments = isFine ? 12 : 6;
  const long = WALL.length / segments;
  for (let i = 0; i < segments; i++) {
    const along = (i + 0.5) * long - WALL.length / 2;
    const isFallen = Math.abs(along + 4.2) < long * 0.75;
    const tall = isFallen ? 0.9 : WALL.height * (0.74 + 0.3 * hash(i, 975));
    const next = isFallen ? 0.7 : WALL.height * (0.74 + 0.3 * hash(i + 1, 975));
    const outline = new THREE.Shape([
      new THREE.Vector2(-long / 2, -0.7),
      new THREE.Vector2(long / 2, -0.7),
      new THREE.Vector2(long / 2, next),
      new THREE.Vector2(long * 0.12, lerp(tall, next, 0.6) + 0.22 * (hash(i, 976) - 0.5)),
      new THREE.Vector2(-long / 2, tall),
    ]);
    const holes = isFallen ? 1 : isFine ? 5 : 4;
    for (let k = 0; k < holes; k++) {
      const radius = (isFine ? 0.1 : 0.15) + 0.13 * hash(i, k, 977);
      const at = [((k + 0.5) / holes - 0.5) * long * 0.82, isFallen ? 0.35 : 0.55 + (tall - 1.1) * hash(i, k, 978)];
      outline.holes.push(new THREE.Path().absarc(at[0], at[1], radius, 0, TAU, true));
    }
    const slab = new THREE.ExtrudeGeometry(outline, { depth: 0.62, bevelEnabled: false, curveSegments: isFine ? 7 : 4 }).translate(
      0,
      0,
      -0.31,
    );
    const bow = 0.9 * Math.sin((along / WALL.length) * Math.PI); // 牆有一點彎
    beside(batch, WALL, { right: -Math.abs(bow) * 0.6, forward: along, turn: Math.PI / 2 + 0.05 * bow })(
      slab,
      'stone',
      i % 3 ? STONE : '#a59d8c',
      0.12,
    );
  }
  pileOfStones(beside(batch, WALL, { right: 1.0, forward: -4.2 }), isFine ? 16 : 7, 1.5, STONE, 3);
  // 聽的人坐的石頭：背後就是牆
  const seat = beside(batch, WALL, { right: 2.0, forward: 1.4, turn: Math.PI / 2 });
  seat(box(0.95, 0.44, 0.5), 'stone', '#c2bbab');
  seat(seatMark(0.7, 0.44, { isTwoSided: true }), 'seat');
  const solids = [];
  for (let along = -WALL.length / 2; along <= WALL.length / 2; along += 1.5)
    solids.push({ ...offsetFrom(WALL, -0.2, along), radius: 0.85 });
  return { solids, meshes: all(batch, 'whispering-wall', materials, 3.4) };
}

// 地上拼的圖：整座樓層。中間一塊藍的，現在那裡是荒野。缺了好些塊
function paintMosaic(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = '#7c7363';
  c.fillRect(0, 0, size, size);
  const tile = size / 74;
  // (u, v) 是 -1～1，北在上
  const toneAt = (u, v) => {
    const r = Math.hypot(u, v);
    if (r > 0.97) return null;
    if (r > 0.89) return Math.floor((Math.atan2(v, u) / TAU) * 48 + 48) % 2 ? '#c9b48a' : '#8a4b3a';
    if (Math.hypot(u, v - 0.8) < 0.055) return '#4a4640'; // 塔
    if (Math.hypot(u / 0.115, (v + 0.6) / 0.09) < 1) return '#b08a62'; // 城
    const lake = Math.hypot((u + 0.18) / 0.15, (v - 0.5) / 0.1) + 0.08 * Math.sin(Math.atan2(v - 0.5, u + 0.18) * 4);
    if (lake < 1) return hash(Math.round(u * 40), Math.round(v * 40), 981) > 0.5 ? '#2f6f96' : '#3b82a6';
    if (lake < 1.13) return '#e0d6b8';
    const road = Math.abs(u + 0.5 - 0.42 * Math.sin((v + 0.6) * 1.5)) < 0.014 && v > -0.52 && v < 0.62;
    if (road) return '#d9cba6';
    if (Math.hypot((u + 0.62) / 0.24, (v - 0.12) / 0.3) < 1 || Math.hypot(u / 0.3, (v - 0.78) / 0.16) < 1) return '#4d6b3e';
    return ['#8c9a5e', '#7f9055', '#97a267'][Math.floor(hash(Math.round(u * 37), Math.round(v * 37), 982) * 3)];
  };
  for (let j = 0; j < 74; j++)
    for (let i = 0; i < 74; i++) {
      const tone = toneAt(((i + 0.5) / 74) * 2 - 1, 1 - ((j + 0.5) / 74) * 2);
      const isGone = hash(Math.floor(i / 5), Math.floor(j / 5), 983) < 0.1 || hash(i, j, 984) < 0.07;
      if (!tone || isGone) continue;
      c.fillStyle = tone;
      const [dx, dy] = [hash(i, j, 985) * 1.4, hash(i, j, 986) * 1.4];
      c.fillRect(i * tile + 0.8 + dx, j * tile + 0.8 + dy, tile - 2, tile - 2);
      c.fillStyle = `rgba(${hash(i, j, 987) > 0.5 ? '255,250,230' : '30,24,16'},${0.16 * hash(i, j, 988)})`;
      c.fillRect(i * tile + 0.8 + dx, j * tile + 0.8 + dy, tile - 2, tile - 2);
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// 沒有屋頂的大廳：地板、幾截牆、兩排斷柱、一個還站著的門洞
export function createHall(quality, materials) {
  const batch = new PropBatch();
  const isFine = quality.name === 'desktop';
  const { long, wide } = HALL;
  const put = options => beside(batch, HALL, options);
  // 地板：大塊石板，有幾塊翹起來
  const step = isFine ? 1.5 : 2.5;
  for (let forward = -long / 2 + step / 2; forward < long / 2; forward += step)
    for (let right = -wide / 2 + step / 2; right < wide / 2; right += step) {
      if (Math.hypot(right, forward) < 3.1) continue; // 中間是那張圖
      const [a, b] = [Math.round(forward * 10), Math.round(right * 10)];
      if (hash(a, b, 991) < 0.16) continue;
      const slab = box(step - 0.06, 0.16, step - 0.06)
        .rotateX(0.03 * (hash(a, b, 992) - 0.5))
        .rotateZ(0.03 * (hash(a, b, 993) - 0.5));
      put({ right, forward, height: -0.1 + 0.03 * hash(a, b, 994) })(slab, 'stone', hash(a, b, 995) > 0.6 ? '#a8a192' : STONE, 0.14);
    }
  // 四面的牆剩幾截，高低不一
  const wallAt = (right, forward, length, tall, turn) =>
    put({ right, forward, turn, height: -0.4 })(box(length, tall + 0.4, 0.7), 'stone', OLD_STONE, 0.12);
  const solids = [];
  const solidLine = (right, forward, length, isAcross) => {
    for (let k = -length / 2; k <= length / 2; k += 1.2)
      solids.push({ ...offsetFrom(HALL, right + (isAcross ? k : 0), forward + (isAcross ? 0 : k)), radius: 0.62 });
  };
  for (const [right, forward, length, tall, isAcross] of [
    [-wide / 2, -4.6, 5.0, 2.6, false],
    [-wide / 2, 3.2, 3.4, 1.1, false],
    [wide / 2, -5.6, 2.6, 0.8, false],
    [wide / 2, 4.6, 4.8, 3.1, false],
    [-3.6, long / 2, 3.6, 3.4, true],
    [4.0, long / 2, 2.6, 1.7, true],
    [-4.2, -long / 2, 2.4, 1.2, true],
  ]) {
    wallAt(right, forward, length, tall, isAcross ? 0 : Math.PI / 2);
    if (isFine)
      wallAt(
        right + (isAcross ? length * 0.36 : 0),
        forward + (isAcross ? 0 : length * 0.36),
        length * 0.3,
        tall + 0.7,
        isAcross ? 0 : Math.PI / 2,
      );
    solidLine(right, forward, length, isAcross);
  }
  // 斷柱：兩排六根，兩根倒在地上
  for (let i = 0; i < 6; i++) {
    const [right, forward] = [i % 2 ? 3.9 : -3.9, -4.6 + Math.floor(i / 2) * 4.4];
    const tall = [2.9, 1.0, 0.5, 3.5, 2.1, 0.7][i];
    put({ right, forward, height: -0.1 })(drum(0.6, 0.66, 0.3, 10), 'stone', OLD_STONE);
    put({ right, forward, height: 0.18 })(drum(0.4, 0.46, tall, isFine ? 12 : 7), 'stone', '#beb6a6');
    solids.push({ ...offsetFrom(HALL, right, forward), radius: 0.62 });
  }
  for (const [right, forward, turn] of [
    [1.9, 5.6, 0.5],
    [-1.7, -6.2, 1.9],
  ])
    put({ right, forward, turn, height: 0.32 })(
      drum(0.39, 0.43, 2.5, isFine ? 12 : 7)
        .rotateZ(Math.PI / 2)
        .translate(1.25, 0, 0),
      'stone',
      '#b3ab9b',
    );
  // 還站著的門洞，朝著路
  for (const side of [-1.15, 1.15]) put({ right: wide / 2, forward: side, height: -0.3 })(box(0.8, 3.5, 0.7), 'stone', STONE);
  put({ right: wide / 2, height: 3.1 })(box(0.85, 0.55, 3.5), 'stone', '#a59d8c');
  for (const side of [-1.15, 1.15]) solids.push({ ...offsetFrom(HALL, wide / 2, side), radius: 0.55 });
  const mosaic = new THREE.Mesh(
    placeAt(HALL, new THREE.CircleGeometry(2.95, 40).rotateX(-Math.PI / 2), { height: 0.055 }),
    new THREE.MeshStandardMaterial({ map: paintMosaic(isFine ? 1024 : 512), roughness: 0.55 }),
  );
  mosaic.geometry.computeBoundingSphere();
  mosaic.name = 'mosaic';
  return { solids, meshes: [...all(batch, 'hall', materials, 3.6), { mesh: mosaic, within: 120 }] };
}

// 石桌上的九樣東西。每一樣都是別的地方少掉的
const THINGS = {
  // 左腳的靴子
  boot(put) {
    put(drum(0.062, 0.055, 0.21, 9).translate(0, 0.05, 0), 'leather', '#5c3f2a');
    put(box(0.1, 0.075, 0.25).translate(0, 0, 0.07), 'leather', '#523724');
    put(new THREE.TorusGeometry(0.062, 0.012, 5, 12).rotateX(Math.PI / 2).translate(0, 0.255, 0), 'leather', '#7a583c');
  },
  // 牛鈴的舌頭
  clapper(put) {
    put(drum(0.008, 0.008, 0.16, 5).rotateZ(1.5).translate(0, 0.03, 0), 'iron', '#6f6a62');
    put(new THREE.SphereGeometry(0.03, 9, 7).translate(-0.16, 0.03, 0), 'iron', '#8d8474');
  },
  glove(put) {
    put(box(0.11, 0.035, 0.13), 'leather', '#8a6a48');
    for (let i = 0; i < 4; i++) put(box(0.022, 0.03, 0.075).translate(-0.04 + i * 0.027, 0, 0.1), 'leather', '#8a6a48');
    put(box(0.024, 0.03, 0.06).rotateY(0.9).translate(0.075, 0, 0.02), 'leather', '#8a6a48');
  },
  // 很矮的牌子
  sign(put) {
    put(box(0.34, 0.12, 0.022).rotateX(-1.35).translate(0, 0.03, 0), 'wood', '#cbb08a');
  },
  slat: put => put(box(0.085, 0.022, 0.32).rotateY(0.4), 'wood', '#a5876a'),
  kitetail(put) {
    for (let i = 0; i < 5; i++) {
      put(
        box(0.08, 0.006, 0.05)
          .rotateY(i)
          .translate(-0.18 + i * 0.09, 0.005 + 0.01 * (i % 2), 0.03 * Math.sin(i * 2)),
        'linen',
        i % 2 ? '#b3523c' : '#e0c98a',
      );
    }
  },
  bowl(put) {
    const profile = [
      [0.02, 0],
      [0.05, 0.006],
      [0.1, 0.06],
      [0.092, 0.062],
      [0.02, 0.02],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    put(new THREE.LatheGeometry(profile, 14, 0.5, TAU - 0.7), 'clay', '#b98a5f');
  },
  key(put) {
    put(new THREE.TorusGeometry(0.028, 0.007, 6, 14).rotateX(Math.PI / 2).translate(0, 0.01, 0), 'iron', '#a08a55');
    put(box(0.012, 0.012, 0.11).translate(0, 0.004, 0.085), 'iron', '#a08a55');
    put(box(0.04, 0.012, 0.014).translate(0.018, 0.004, 0.13), 'iron', '#a08a55');
  },
  mirror(put) {
    put(drum(0.075, 0.075, 0.012, 16), 'iron', '#8f8468');
    put(drum(0.062, 0.062, 0.004, 16).translate(0, 0.012, 0), 'glass', '#8fa0a6');
  },
};
export const THING_NAMES = Object.keys(THINGS);

// 拿走一樣，桌上就少一樣：每樣自己一個網格
export function createTable(quality, materials) {
  const batch = new PropBatch();
  const put = options => beside(batch, TABLE, options);
  put({ height: 0.36, turn: 0.4 })(rock(1.45, 91, { flatness: 0.23, detail: 2 }).translate(0, 0.02, 0), 'rock', '#77726a');
  put({ height: TABLE_HEIGHT - 0.13 })(drum(1.28, 1.16, 0.13, 17), 'rock', '#8f897c');
  put({ right: 0.5, forward: 0.4, height: -0.1 })(rock(0.62, 92, { flatness: 0.8 }), 'rock', '#6c675e');
  put({ right: -0.5, forward: -0.3, height: -0.1 })(rock(0.66, 93, { flatness: 0.8 }), 'rock', '#746f66');
  // 牠們躲的矮牆和柱子，跟大廳是同一種石頭
  for (const [right, forward, tall, wide, turn] of [
    [8.2, 5.0, 1.15, 1.9, 0.5],
    [10.2, -1.5, 0.95, 2.4, 1.5],
    [7.2, -7.0, 1.2, 1.7, 2.2],
  ])
    put({ right, forward, turn, height: -0.25 })(box(wide, tall + 0.25, 0.55), 'stone', OLD_STONE);
  const things = {};
  THING_NAMES.forEach((name, i) => {
    const own = new PropBatch();
    const turn = (i / THING_NAMES.length) * TAU;
    const away = i % 3 === 0 ? 0.42 : 0.84;
    const at = { right: Math.cos(turn) * away, forward: Math.sin(turn) * away, height: TABLE_HEIGHT, turn: turn * 1.7 };
    const put = beside(own, TABLE, at);
    THINGS[name]((geometry, material, color, variation) => put(geometry.scale(1.35, 1.35, 1.35), material, color, variation));
    things[name] = own.build(`thing-${name}`, materials);
  });
  const meshes = Object.values(things).flat();
  return {
    things,
    solids: [
      { ...TABLE, radius: 1.3 },
      ...[
        [8.2, 5.0],
        [10.2, -1.5],
        [7.2, -7.0],
      ].map(([right, forward]) => ({ ...offsetFrom(TABLE, right, forward), radius: 0.95 })),
    ],
    meshes: [...all(batch, 'table', materials, 1.1), ...meshes.map(mesh => ({ mesh, within: 26 }))],
  };
}

// 瞭望的石頭：三塊疊起來，頂上平
export function createLookouts(quality, materials) {
  const batch = new PropBatch();
  const detail = quality.name === 'desktop' ? 2 : 1;
  LOOKOUTS.forEach((spot, i) => {
    const put = options => beside(batch, spot, options);
    put({ height: 0.45, turn: i })(rock(1.95, 95 + i, { flatness: 0.62, detail }), 'rock', '#686359');
    put({ right: -0.15, height: 2.45, turn: i * 2 + 1 })(rock(1.25, 101 + i, { flatness: 0.6, detail }), 'rock', '#69645a');
    put({ right: 0.2, height: 1.5, turn: i * 2 })(rock(1.45, 98 + i, { flatness: 0.55, detail }), 'rock', '#726d62');
    put({ height: spot.height - 0.32 })(drum(1.0, 1.15, 0.32, 9), 'rock', '#7d776b');
  });
  return { solids: LOOKOUTS.map(({ x, y }) => ({ x, y, radius: 1.9 })), meshes: all(batch, 'lookouts', materials, 2.6) };
}

// 山口：一塊長長的石頭，兩面都坐得下。坐哪一邊，看到的就是哪一邊
export function createSaddle(materials) {
  const batch = new PropBatch();
  const put = beside(batch, SPOTS.saddle, { right: 4.4, turn: 0.1 });
  put(box(2.3, 0.44, 0.62), 'stone', '#b7af9f');
  put(seatMark(1.9, 0.44, { isTwoSided: true }), 'seat');
  return { solids: [{ ...offsetFrom(SPOTS.saddle, 4.4, 0), radius: 0.7 }], meshes: all(batch, 'saddle', materials, 0.6) };
}

// 小屋、柴堆、砍柴的墩子、門邊架子上的留言本
export function createHut(quality, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const light = quality.name === 'desktop' ? null : buildVillageLightly([HUT], quality, materials, 'hut');
  const chimneys = light?.chimneys ?? [buildHouse(batch, glow, HUT)].filter(Boolean);
  const pile = facing(batch, WOODPILE);
  const isFine = quality.name === 'desktop';
  for (let row = 0; row < 8; row++)
    for (let i = 0; i < (isFine ? 9 : 5); i++) {
      const across = isFine ? 0.21 : 0.38;
      const log = drum(across * 0.47, across * 0.5, 0.5, isFine ? 6 : 5).rotateX(Math.PI / 2);
      pile(
        log.translate((i - (isFine ? 4 : 2) + (row % 2) / 2) * across, 0.1 + row * 0.185, -0.25),
        'wood',
        ['#c9a67d', '#b08d66', '#a5876a', '#d6bd95'][(i * 3 + row) % 4],
        0.2,
      );
    }
  for (const side of [-1.05, 1.15]) pile(drum(0.05, 0.06, 1.8, 6).translate(side, 0, 0), 'wood', '#8f7257');
  const block = facing(batch, CHOPPING);
  block(drum(0.3, 0.34, 0.46, 11), 'wood', '#a5876a');
  block(drum(0.295, 0.295, 0.012, 11).translate(0, 0.46, 0), 'plain', '#d3bc94');
  block(drum(0.016, 0.02, 0.66, 6).rotateX(0.75).translate(0.02, 0.5, -0.5), 'wood', '#b89a74');
  block(box(0.05, 0.1, 0.18).rotateX(0.75).translate(0.02, 0.47, 0.0), 'iron', '#8d9094');
  for (let i = 0; i < 6; i++)
    block(
      box(0.09, 0.07, 0.42)
        .rotateY(i * 1.3)
        .translate(0.6 * Math.cos(i * 1.1), 0, 0.6 * Math.sin(i * 1.1)),
      'wood',
      i % 2 ? '#d3bc94' : '#b89468',
    );
  const shelf = facing(batch, NOTEBOOK, 0.42);
  shelf(box(0.5, 0.04, 0.3).translate(0, 0.72, -0.62), 'wood', '#b89a74');
  shelf(box(0.2, 0.035, 0.27).rotateY(0.2).translate(-0.05, 0.76, -0.62), 'leather', '#6b3f34');
  shelf(box(0.18, 0.02, 0.25).rotateY(0.2).translate(-0.05, 0.775, -0.62), 'linen', '#e6dcc2');
  crate(
    facing(batch, {
      ...WOODPILE,
      ...offsetFrom({ ...WOODPILE, tx: Math.cos(WOODPILE.heading), ty: Math.sin(WOODPILE.heading) }, 0, 1.6),
    }),
    0.5,
  );
  return {
    chimneys,
    solids: [
      { x: HUT.x, y: HUT.y, radius: 3.1 },
      { ...WOODPILE, radius: 0.95 },
      { ...CHOPPING, radius: 0.36 },
    ],
    meshes: [
      ...all(batch, 'hut', materials, 4),
      ...(light?.meshes ?? []),
      ...glow.build('hut-lamps', materials).map(mesh => ({ mesh, tall: 4 })),
    ],
  };
}
