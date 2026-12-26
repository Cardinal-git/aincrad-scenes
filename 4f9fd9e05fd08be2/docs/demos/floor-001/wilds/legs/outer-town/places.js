// 外城西半看得到的東西。一個地方一個函式，回傳 { solids, meshes }。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash, lerp } from '../../lib/math.js';
import { addWallSegment, addWallTower, buildGateProps, buildRooftops, buildWalls } from '../../places/city.js';
import { buildGatehouse } from '../../places/city-buildings.js';
import { addFence, addScarecrow, addTurnedSoil, buildCabbages } from '../../places/cabbages.js';
import { awning, barrel, bench, clothesline, crate, lampPost, pileOfStones, sack, table, well, wheel } from '../../places/fittings.js';
import { drawHopscotch } from '../../places/hopscotch.js';
import { FacadeBatch } from '../../places/facades.js';
import { dressHouse } from '../../places/house-styles.js';
import { floorHeight } from '../../places/floors.js';
import { PropBatch, beam, box, cone, drum, headingOf, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { large } from '../../places/street-houses.js';
import { createStream } from '../../places/water.js';
import { SPOTS, STOP_AT, cityEdge, groundHeight, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';
import { PLAZA, POSTERN, WALL_RADIUS, isInside } from './inner-city.js';
import { LINE_ACROSS, SAFE_LINE } from './line.js';
import { WALL_GAP } from './map.js';
import { seatMark } from '../../places/seats.js';
import { STREET_LAMPS, atDoorOf } from './plan.js';
import { PLOT } from './plot.js';

const STONE = '#c3cad2';
const STONE_DARK = '#a3a9b0';
const WOOD = '#cbb08a';

// 把零件擺在門前：out 離門多遠，side 往旁邊
function inFrontOf(batch, name, out, side, { turn = 0, lift = 0 } = {}) {
  const at = atDoorOf(name, out, side);
  const height = floorHeight(at.x, at.y) + lift;
  return (geometry, material, color, variation) =>
    batch.add(geometry.rotateY(at.turn + turn).translate(at.x, height, -at.y), material, color, variation);
}
// 擺在某個地點旁邊
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
// 整條街擋在前面，這麼遠本來就看不到：不必等它小到兩個像素
const nearOnly = (metres, meshes) => meshes.map(({ tall, ...entry }) => ({ ...entry, within: metres }));

// ---- 內城的牆和便門。牆後面是內城，只看得到屋頂

const RING = WALL_RADIUS - 1; // 牆的中線。外面那一側剛好在走不進去的那條線上
const GATE_ANGLE = Math.atan2(POSTERN.y - PLAZA.y, POSTERN.x - PLAZA.x);
const onRing = (angle, radius = RING) => ({ x: PLAZA.x + Math.cos(angle) * radius, y: PLAZA.y + Math.sin(angle) * radius });
// 便門站在牆上，正對著外面。路從這裡斜斜地接出去
const GATE = { ...onRing(GATE_ANGLE), tx: Math.cos(GATE_ANGLE), ty: Math.sin(GATE_ANGLE) };
const KEEP = { right: 6.6, radius: 4.3, height: 19 }; // 門兩邊的圓塔

// 牆頭上露出來的屋頂和尖塔。只有輪廓，裡面是別人的作品
function addRoofsBehind(batch, count) {
  for (let k = 0; k < count; k++) {
    const at = onRing(GATE_ANGLE + (hash(k, 71) - 0.5) * 0.62, RING - 26 - 120 * hash(k, 72));
    const base = groundHeight(at.x, at.y);
    const width = 9 + 7 * hash(k, 73);
    const wall = 11 + 9 * hash(k, 74);
    const turn = 3.2 * hash(k, 75);
    const put = (geometry, material, color) => batch.add(geometry.rotateY(turn).translate(at.x, base, -at.y), material, color);
    if (k % 7 === 3) {
      put(drum(2.6, 3, wall + 13, 8), 'stone', STONE);
      put(cone(3.9, 9, 8).translate(0, wall + 13, 0), 'roof', '#ffffff');
      continue;
    }
    put(box(width, wall, width * 1.3), 'plaster', '#d9ccb2');
    const roof = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1).rotateY(Math.PI / 4);
    put(roof.scale(width * 0.8, width * 0.75, width * 1.02).translate(0, wall + width * 0.375, 0), 'roof', '#ffffff');
  }
}

export function createInnerWall(quality, materials) {
  const batch = new PropBatch();
  const beyond = new PropBatch();
  const glow = new PropBatch();
  const step = 40 / RING;
  const opening = KEEP.right / RING;
  const count = { desktop: 7, laptop: 6, phone: 3 }[quality.name];
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const from = onRing(GATE_ANGLE + side * (opening + i * step));
      const to = onRing(GATE_ANGLE + side * (opening + (i + 1) * step));
      addWallSegment(batch, side < 0 ? from : to, side < 0 ? to : from, i < 2);
      if (i % 2) addWallTower(batch, to, i < 3 ? 12 : 6);
    }
  }
  const add = (geometry, material, color, options) => batch.add(placeAt(GATE, geometry, options), material, color);
  const sides = quality.name === 'phone' ? 10 : 20;
  // 兩座圓塔：腳放寬，牆頭挑出來一圈，上面是尖頂
  for (const side of [-1, 1]) {
    const right = side * KEEP.right;
    add(drum(KEEP.radius, KEEP.radius + 0.9, 3, sides), 'stone', STONE_DARK, { right, height: -0.6 });
    add(drum(KEEP.radius - 0.15, KEEP.radius, KEEP.height, sides), 'stone', STONE, { right });
    add(drum(KEEP.radius + 0.12, KEEP.radius + 0.12, 0.45, sides), 'stone', STONE_DARK, { right, height: 12.6 });
    add(drum(KEEP.radius + 0.75, KEEP.radius - 0.1, 1.5, sides), 'stone', STONE_DARK, { right, height: KEEP.height - 0.4 });
    for (let k = 0; k < 12; k++) {
      const turn = (k / 12) * TAU;
      const merlon = box(1.35, 1.3, 0.5)
        .translate(0, 0, KEEP.radius + 0.45)
        .rotateY(turn);
      add(merlon, 'stone', STONE, { right, height: KEEP.height + 1.1 });
    }
    add(cone(KEEP.radius + 0.1, 8.5, sides), 'roof', '#ffffff', { right, height: KEEP.height + 1.1 });
    add(drum(0.05, 0.07, 3, 5), 'iron', '#3a3733', { right, height: KEEP.height + 9.4 });
    for (const [turn, height] of [
      [0.25, 6.4],
      [-0.5, 10.2],
      [0.1, 15.4],
    ]) {
      const slit = box(0.3, 1.5, 0.3)
        .translate(0, 0, KEEP.radius - 0.12)
        .rotateY(side * turn + Math.PI);
      add(slit, 'plain', '#15130f', { right, height });
    }
  }
  // 中間：厚牆上一個矮拱，上面一道走廊，門板開著
  const arch = new THREE.Shape();
  arch.moveTo(-4, 0);
  arch.lineTo(-1.25, 0);
  arch.lineTo(-1.25, 2.1);
  arch.absarc(0, 2.1, 1.25, Math.PI, 0, true);
  arch.lineTo(1.25, 0);
  arch.lineTo(4, 0);
  arch.lineTo(4, 14.4);
  arch.lineTo(-4, 14.4);
  add(new THREE.ExtrudeGeometry(arch, { depth: 4.2, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -2.1), 'stone', STONE, {
    height: -0.2,
  });
  for (let k = 0; k <= 10; k++) {
    // 拱石：一塊塊楔形，比牆凸出來一點
    const angle = (k / 10) * Math.PI;
    const stone = box(0.4, 0.5, 0.3)
      .translate(0, 1.28, 0)
      .rotateZ(angle - Math.PI / 2);
    add(stone, 'stone', k === 5 ? STONE : STONE_DARK, { forward: 2.12, height: 1.9 });
  }
  add(box(6.4, 0.4, 0.7), 'stone', STONE_DARK, { forward: 2.2, height: 9.6 });
  for (let k = -2; k <= 2; k++) add(box(0.34, 0.9, 0.7), 'stone', STONE_DARK, { right: k * 1.25, forward: 2.2, height: 8.8 });
  for (const right of [-1.6, 0, 1.6]) add(box(0.62, 1.7, 0.2), 'plain', '#15130f', { right, forward: 2.06, height: 10.8 });
  for (const right of [-1.8, -0.6, 0.6, 1.8]) add(box(0.7, 1.2, 0.6), 'stone', STONE, { right, forward: 1.8, height: 14.1 });
  add(box(2.6, 3.4, 0.14), 'plain', '#17130f', { forward: -1.4 });
  add(box(1.2, 2.9, 0.1), 'wood', '#8f7253', { right: 1.75, forward: 2.75, turn: 1.25 });
  for (const right of [-2.35, 2.35]) add(box(0.5, 0.42, 1.7), 'stone', STONE_DARK, { right, forward: 3.1 });
  // 門邊兩盞鐵架燈
  for (const side of [-1, 1]) {
    add(box(0.07, 0.07, 0.7), 'iron', '#2a2622', { right: side * 1.95, forward: 2.4, height: 3.55 });
    glow.add(placeAt(GATE, box(0.26, 0.38, 0.26), { right: side * 1.95, forward: 2.7, height: 3.1 }), 'glow', '#ffc977');
  }
  addRoofsBehind(beyond, { desktop: 44, laptop: 30, phone: 12 }[quality.name]);
  return {
    solids: [
      ...[-1, 1].map(side => ({ ...offsetFrom(GATE, side * KEEP.right, 0), radius: KEEP.radius + 1 })),
      { ...offsetFrom(GATE, 0, -0.6), radius: 2.4 },
      ...[-1, 1].map(side => ({ ...offsetFrom(GATE, side * 2.35, 3.1), radius: 0.6 })),
    ],
    meshes: [
      ...large(all(batch, 'inner-wall', materials, 12)),
      ...large(beyond.build('inner-roofs', materials).map(mesh => ({ mesh, tall: 12 }))),
      ...glow.build('postern-lamps', materials).map(mesh => ({ mesh, within: 220 })),
    ],
  };
}

// ---- 牆根巷：湯店、一堆刷過的貨箱、井、跳格子

export function createAlley(quality, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const solids = [];
  // 湯店門廊：一張長桌、兩條長凳、三口鍋。桌子中間空了一塊，圓圓的印子
  table(inFrontOf(batch, 'soup', 1.35, 1.0), { width: 2.9, depth: 0.74 });
  bench(inFrontOf(batch, 'soup', 0.72, 1.0), { length: 2.6 });
  bench(inFrontOf(batch, 'soup', 1.98, 1.0), { length: 2.6 });
  for (const [side, color] of [
    [0.1, '#c9b28a'],
    [1.0, '#b9a27c'],
    [1.95, '#c9b28a'],
  ]) {
    inFrontOf(batch, 'soup', 1.35, side, { lift: 0.78 })(
      new THREE.LatheGeometry(
        [
          [0.02, 0],
          [0.09, 0.005],
          [0.115, 0.06],
          [0.105, 0.062],
          [0.02, 0.02],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        12,
      ),
      'plain',
      color,
    );
  }
  inFrontOf(batch, 'soup', 1.35, 0.55, { lift: 0.782 })(
    new THREE.TorusGeometry(0.085, 0.006, 4, 18).rotateX(Math.PI / 2),
    'plain',
    '#8b6f50',
  );
  const stove = inFrontOf(batch, 'soup', 1.0, -2.3);
  stove(box(1.5, 0.72, 0.8), 'stone', '#b5ab9c');
  for (const x of [-0.36, 0.36]) {
    stove(new THREE.CylinderGeometry(0.27, 0.22, 0.36, 12).translate(x, 0.9, 0), 'plain', '#35312d');
    stove(new THREE.CylinderGeometry(0.245, 0.245, 0.02, 12).translate(x, 1.05, 0), 'plain', x < 0 ? '#a9824f' : '#9a6f45', 0);
  }
  inFrontOf(batch, 'soup', 1.45, -2.3, { lift: 0.12 })(box(0.5, 0.26, 0.12), 'ember', '#ff8f3e');
  const sign = inFrontOf(batch, 'soup', 2.35, -0.6, { lift: 1.95 });
  sign(box(1.3, 0.42, 0.05), 'wood', WOOD);
  sign(
    new THREE.LatheGeometry(
      [
        [0.02, 0],
        [0.13, 0.02],
        [0.16, 0.12],
        [0.02, 0.12],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      10,
    )
      .scale(1, 1, 0.3)
      .translate(-0.36, 0.13, 0.04),
    'plain',
    '#5a4332',
  );
  // 內城牆腳那一側：倉庫、疊著的空箱、刷箱子的水盆
  const crates = SPOTS.crates;
  const stacks = [
    [0, 0, 0],
    [0.72, 0.1, 0],
    [1.5, -0.05, 0],
    [0.34, 0.05, 0.63],
    [1.1, 0.02, 0.63],
    [0.7, 0, 1.26],
    [-1.6, 0.5, 0],
    [-2.3, 0.4, 0],
    [-1.95, 0.45, 0.63],
  ];
  stacks.forEach(([forward, right, height], i) =>
    crate(
      beside(batch, crates, { forward: forward + 1.6, right: right + 1.5, height, turn: 0.12 * (hash(i, 191) - 0.5) * 6 }),
      0.62,
      i % 3 ? WOOD : '#b89a74',
    ),
  );
  barrel(beside(batch, crates, { forward: -0.9, right: 2.0 }));
  beside(batch, crates, { forward: -2.0, right: 0.7 })(
    new THREE.CylinderGeometry(0.46, 0.4, 0.3, 14).translate(0, 0.15, 0),
    'wood',
    '#b08d66',
  );
  beside(batch, crates, { forward: -2.0, right: 0.7 })(
    new THREE.CylinderGeometry(0.41, 0.41, 0.01, 14).translate(0, 0.27, 0),
    'plain',
    '#5d6f70',
    0,
  );
  solids.push(
    { ...offsetFrom(crates, 1.6, 2.0), radius: 0.9 },
    { ...offsetFrom(crates, 1.7, -0.6), radius: 0.9 },
    { ...offsetFrom(crates, 0.7, -2.0), radius: 0.5 },
  );
  // 井
  const spot = SPOTS.well;
  well(beside(batch, spot, {}));
  solids.push({ x: spot.x, y: spot.y, radius: 1.15 });
  barrel(beside(batch, spot, { right: 1.9, forward: 1.2 }), { radius: 0.24, height: 0.6 });
  // 跳格子：五塊石板，格子和數字用炭畫的（幾格就畫幾槓）
  drawHopscotch(batch, SPOTS.hopscotch);
  clothesline(beside(batch, spot, { right: 9.5, forward: -14, turn: 0.4 }), {
    length: quality.name === 'phone' ? 4 : 5.2,
    colors: ['#c9c2ae', '#8fa0a8', '#c9a24c', '#d8d1bf', '#a8654f'],
  });
  addStreetLamps(batch, glow, solids, STREET_LAMPS);
  return {
    solids,
    // 筆電檔的碗、招牌、曬的衣服不投影子，貨箱和桌椅照舊
    meshes: [...all(batch, 'alley', materials, 1.2).map(entry => (quality.name === 'desktop' || !entry.mesh.name.endsWith('-plain') ? entry : { ...entry, castsShadow: false })), ...glow.build('alley-lamps', materials).map(mesh => ({ mesh, tall: 3 }))],
  };
}

function addStreetLamps(batch, glow, solids, list) {
  for (const [stop, forward, right] of list) {
    const spot = pointOnRoad(STOP_AT[stop] + forward, right);
    const turn = right > 0 ? Math.PI : 0;
    const lamp = lampPost(beside(batch, spot, { turn }));
    batch.add(placeAt(spot, box(0.26, 0.05, 0.26).translate(lamp.x, lamp.y + 0.3, 0), { turn }), 'plain', '#2f2b27');
    glow.add(placeAt(spot, box(0.18, 0.28, 0.18).translate(lamp.x, lamp.y, 0), { turn }), 'glow', '#ffc977');
    solids.push({ x: spot.x, y: spot.y, radius: 0.16 });
  }
}

// ---- 工坊街：裁縫、皮匠、做輪子的

export function createWorkshops(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  // 裁縫：架子上三件衣服、一張長桌、一卷卷的布
  table(inFrontOf(batch, 'tailor', 1.5, 1.1), { width: 2.3, depth: 0.9 });
  ['#a8654f', '#8fa0a8', '#c9a24c', '#5f6f55'].forEach((color, i) => {
    inFrontOf(batch, 'tailor', 1.45, 0.45 + i * 0.27, { lift: 0.78 })(
      new THREE.CylinderGeometry(0.07, 0.07, 0.72, 9).rotateX(Math.PI / 2).translate(0, 0.07, 0),
      'plain',
      color,
    );
  });
  [-2.4, -1.75].forEach((side, i) => {
    const form = inFrontOf(batch, 'tailor', 1.7, side);
    form(drum(0.035, 0.05, 1.0, 6), 'wood', '#8d7257');
    form(
      new THREE.LatheGeometry(
        [
          [0.1, 0.92],
          [0.15, 1.02],
          [0.12, 1.16],
          [0.165, 1.34],
          [0.1, 1.47],
          [0.045, 1.5],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        12,
      ),
      'plain',
      i ? '#6f7f8c' : '#7d3f34',
    );
    form(cone(0.29, 0.5, 14).translate(0, 0.55, 0), 'plain', i ? '#62717d' : '#6d352c');
  });
  const stool = inFrontOf(batch, 'tailor', 0.72, 1.1);
  stool(drum(0.2, 0.22, 0.42, 10), 'wood', '#a5876a');
  stool(seatMark(0.3, 0.42), 'seat');
  awning(inFrontOf(batch, 'tailor', 3.0, 0.9), { width: 3.6, color: '#6f8472' });
  // 皮匠：一根橫桿掛滿背帶，最邊上一條單獨掛著
  const rack = inFrontOf(batch, 'leather', 1.75, 1.2);
  for (const side of [-1.35, 1.35]) rack(drum(0.04, 0.05, 1.9, 6).translate(side, 0, 0), 'wood', '#8d7257');
  rack(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 6).rotateZ(Math.PI / 2).translate(0, 1.85, 0), 'wood', WOOD);
  for (let i = 0; i < 7; i++) {
    const isBest = i === 6;
    const long = isBest ? 1.15 : 0.7 + 0.35 * hash(i, 201);
    const strap = new THREE.TorusGeometry(0.075, 0.02, 4, 12)
      .scale(1, long / 0.15, 0.6)
      .translate(isBest ? 1.12 : -1.15 + i * 0.29, 1.83 - long / 2, 0.03);
    rack(strap, 'plain', isBest ? '#7a4a28' : ['#5a4030', '#6b4c33', '#46311f'][i % 3]);
    if (isBest) rack(box(0.06, 0.05, 0.05).translate(1.12, 1.83 - long - 0.02, 0.05), 'plain', '#c9a85f');
  }
  table(inFrontOf(batch, 'leather', 1.45, -1.5), { width: 1.7, depth: 0.75, color: '#a88a66' });
  inFrontOf(batch, 'leather', 1.45, -1.5, { lift: 0.78 })(
    new THREE.CylinderGeometry(0.42, 0.42, 0.015, 9).scale(1.4, 1, 0.75),
    'plain',
    '#7f5a3a',
  );
  // 做輪子的：靠牆三個輪子、一個還沒裝完的車斗
  [
    [-2.9, 0.62],
    [-2.1, 0.5],
    [2.9, 0.62],
  ].forEach(([side, radius], i) => wheel(inFrontOf(batch, 'wheelwright', 0.45, side, { lift: 0 }), radius - 0.04 * i));
  const cart = inFrontOf(batch, 'wheelwright', 3.9, 1.0, { turn: 0.35 });
  cart(box(1.3, 0.1, 2.3).translate(0, 0.62, 0), 'wood', WOOD);
  for (const side of [-0.62, 0.62]) cart(box(0.06, 0.36, 2.3).translate(side, 0.7, 0), 'wood', '#b89a74');
  cart(box(0.5, 0.62, 0.5), 'wood', '#a5876a');
  const cartAt = atDoorOf('wheelwright', 3.9, 1.0);
  solids.push({ ...cartAt, radius: 1.1 });
  for (const [name, out, side, radius] of [
    ['tailor', 1.5, 1.1, 0.95],
    ['leather', 1.45, -1.5, 0.75],
    ['leather', 1.75, 1.2, 0.5],
    ['soup', 1.35, 1.0, 1.0],
    ['soup', 1.0, -2.3, 0.75],
  ])
    solids.push({ ...atDoorOf(name, out, side), radius });
  return { solids, meshes: nearOnly(380, all(batch, 'workshops', materials, 1.6)) };
}

// ---- 水渠、石橋、洗衣的石階

function describeBridge() {
  const middle = pointOnRoad(STOP_AT.canal);
  const ends = [-6.2, 6.2].map(offset => {
    const p = pointOnRoad(STOP_AT.canal + offset);
    return groundHeight(p.x, p.y);
  });
  return { ...middle, halfLength: 7.2, halfWidth: 1.75, height: Math.max(...ends) + 0.28 };
}

export function createCanal(quality, materials, uniforms) {
  const batch = new PropBatch();
  const bridge = describeBridge();
  const put = (geometry, material, color, right, forward, height) =>
    batch.add(
      geometry
        .rotateY(headingOf(bridge))
        .translate(
          bridge.x + bridge.ty * right + bridge.tx * forward,
          bridge.height + height,
          -(bridge.y - bridge.tx * right + bridge.ty * forward),
        ),
      material,
      color,
    );
  const side = new THREE.Shape();
  side.moveTo(-7.4, -2.4);
  side.lineTo(-3.3, -2.4);
  side.absarc(0, -2.4, 3.3, Math.PI, 0, true);
  side.lineTo(7.4, -2.4);
  side.lineTo(7.4, 0);
  side.lineTo(-7.4, 0);
  const vault = new THREE.ExtrudeGeometry(side, { depth: 4.1, bevelEnabled: false, curveSegments: 10 })
    .translate(0, 0, -2.05)
    .rotateY(Math.PI / 2)
    .scale(1, 0.66, 1);
  put(vault, 'stone', '#bdb6a8', 0, 0, -0.02);
  put(box(3.7, 0.06, 14.8), 'stone', '#cbc4b5', 0, 0, -0.05);
  for (const right of [-1.95, 1.95]) {
    put(box(0.34, 0.62, 14.8), 'stone', '#b1aa9b', right, 0, 0);
    put(box(0.46, 0.1, 15), 'stone', '#a49d8f', right, 0, 0.62);
  }
  // 洗衣的石階
  const wash = SPOTS.washing;
  for (let i = 0; i < 4; i++)
    beside(batch, wash, { right: 0, forward: 1.1 + i * 0.5, height: -0.12 * i })(box(2.6, 0.2, 0.5), 'plain', '#a8a192');
  barrel(beside(batch, wash, { right: -1.8, forward: 0 }), { radius: 0.3, height: 0.42 });
  return {
    bridge,
    solids: [],
    meshes: [...nearOnly(420, all(batch, 'canal', materials, 1.2)), { mesh: createStream(uniforms), within: 700, castsShadow: false }],
  };
}

// ---- 公有草地：羊圈的矮欄、草坡上的長椅

export function createGreen(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  const { green, bench: seat } = SPOTS;
  // 山羊夜裡睡的矮棚
  const pen = { right: -17, forward: -9 };
  for (const right of [-1.9, 1.9])
    for (const forward of [-1.4, 1.4])
      beside(batch, green, { right: pen.right + right, forward: pen.forward + forward, height: -0.1 })(
        drum(0.07, 0.09, forward < 0 ? 1.7 : 2.1, 6),
        'wood',
        '#a5876a',
      );
  beside(batch, green, { ...pen, height: 1.86 })(new THREE.BoxGeometry(4.6, 0.09, 3.6).rotateX(-0.13), 'wood', '#a88d68');
  for (let i = 0; i < 3; i++) sack(beside(batch, green, { right: pen.right - 1 + i, forward: pen.forward - 0.9 }), '#c4ad72', i);
  solids.push({ ...offsetFrom(green, pen.right, pen.forward), radius: 1.7 });
  // 飲水槽
  beside(batch, green, { right: 6, forward: 7, turn: 0.4 })(box(2.2, 0.36, 0.6), 'stone', '#aaa395');
  beside(batch, green, { right: 6, forward: 7, turn: 0.4, height: 0.33 })(box(2.0, 0.02, 0.42), 'plain', '#566a6e', 0);
  solids.push({ ...offsetFrom(green, 6, 7), radius: 0.8 });
  // 長椅：朝西，看得到落日和缺了一段的牆。不寫是誰放的
  bench(beside(batch, seat, { turn: Math.PI / 2 }), { length: 1.7, back: true });
  solids.push({ x: seat.x, y: seat.y, radius: 0.6 });
  return { solids, meshes: nearOnly(420, all(batch, 'green', materials, 1.1)) };
}

// ---- 六個人的家：門口六雙靴子、六把椅子都不一樣、記菜的木板

export function createFarmhouse(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  table(inFrontOf(batch, 'farmhouse', 4.6, 0.6), { width: 2.9, depth: 0.95 });
  const seats = [
    [-0.5, 3.92],
    [0.35, 3.8],
    [1.5, 3.85],
    [-0.5, 5.34],
    [0.35, 5.42],
    [1.5, 5.38],
  ];
  seats.forEach(([side, out], i) => {
    const seat = inFrontOf(batch, 'farmhouse', out, side, { turn: out > 4.6 ? 0 : Math.PI });
    const height = 0.38 + 0.08 * hash(i, 211);
    seat(seatMark(0.3, i === 1 || i === 4 ? height : height + 0.05).rotateY(Math.PI), 'seat');
    if (i === 1) seat(drum(0.2, 0.23, height, 9), 'wood', '#a88a66');
    else if (i === 4) seat(box(0.4, height, 0.4), 'wood', WOOD);
    else {
      seat(box(0.4, 0.05, 0.4).translate(0, height, 0), 'wood', WOOD);
      for (const x of [-0.16, 0.16])
        for (const z of [-0.16, 0.16]) seat(box(0.045, height, 0.045).translate(x, 0, z), 'wood', '#a5876a');
      if (i % 2) seat(box(0.4, 0.42, 0.04).translate(0, height + 0.05, 0.19), 'wood', WOOD);
    }
  });
  for (let i = 0; i < 6; i++) {
    for (const x of [-0.06, 0.06]) {
      const boot = inFrontOf(batch, 'farmhouse', 0.35, -3.2 + i * 0.32);
      const color = ['#5b4331', '#43332a', '#6b4f38', '#3c312b', '#58483a', '#6a5a48'][i];
      boot(drum(0.055, 0.05, 0.25, 7).translate(x, 0, 0), 'plain', color);
      boot(box(0.09, 0.07, 0.22).translate(x, 0, 0.06), 'plain', color);
    }
  }
  // 記菜的木板：每天被翻掉幾棵，一筆一畫
  const board = inFrontOf(batch, 'farmhouse', 2.0, 2.7, { turn: -0.5 });
  for (const side of [-0.5, 0.5]) board(drum(0.035, 0.045, 1.6, 6).translate(side, 0, 0), 'wood', '#8d7257');
  board(box(1.2, 0.85, 0.05).translate(0, 0.72, 0), 'mixed', '#3a3a36');
  for (let row = 0; row < 5; row++)
    for (let k = 0; k < 3 + ((row * 7) % 9); k++)
      board(
        box(0.012, 0.09, 0.006).translate(-0.5 + k * 0.075 + Math.floor(k / 5) * 0.04, 0.8 + row * 0.145, 0.03),
        'mixed',
        '#e4decf',
        0,
      );
  for (let i = 0; i < 4; i++) crate(inFrontOf(batch, 'farmhouse', 1.3 + (i % 2) * 0.66, -4.9 - Math.floor(i / 2) * 0.66), 0.55);
  solids.push({ ...atDoorOf('farmhouse', 4.6, 0.6), radius: 1.25 }, { ...atDoorOf('farmhouse', 1.6, -5.2), radius: 0.9 });
  return { solids, meshes: nearOnly(420, all(batch, 'farmhouse', materials, 1.2)) };
}

// ---- 合租的田：靠路半塊種得整齊，白石頭外面的半塊每晚被翻

export function createPlotScene(quality, materials) {
  const low = quality.name !== 'desktop';
  const batch = new PropBatch();
  const { field, hut, oak } = SPOTS;
  addFence(batch, PLOT);
  addTurnedSoil(batch, PLOT, low ? 34 : 90);
  addScarecrow(batch, field, { right: 8, forward: 9 });
  // 白石頭：安全的線
  const stones = [];
  for (let i = 1; i < SAFE_LINE.length; i++) {
    const a = SAFE_LINE[i - 1];
    const b = SAFE_LINE[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    for (let away = 0; away < length; away += 1.9) stones.push({ x: lerp(a.x, b.x, away / length), y: lerp(a.y, b.y, away / length) });
  }
  stones.forEach(({ x, y }, i) => {
    const at = onGround(x, y, 0.05);
    batch.add(rock(0.17 + 0.09 * hash(i, 221), i, { detail: low ? 0 : 1 }).translate(at.x, at.y, at.z), 'plain', '#efeade');
  });
  // 守夜的棚子：三面透風，一張矮床、一盞不點的燈、一疊毯子
  const put = options => beside(batch, hut, options);
  for (const right of [-1.4, 1.4])
    for (const forward of [-1.1, 1.1])
      put({ right, forward, height: -0.1 })(drum(0.06, 0.08, right < 0 ? 2.3 : 1.9, 6), 'wood', '#a5876a');
  put({ height: 2.02 })(new THREE.BoxGeometry(3.6, 0.1, 3.1).rotateZ(0.14), 'wood', '#a88d68');
  put({ right: 0.7, forward: 0 })(box(0.9, 0.34, 2.0), 'wood', WOOD);
  put({ right: 0.7, forward: 0.2, height: 0.34 })(box(0.8, 0.07, 1.4), 'plain', '#7d6a72');
  put({ right: 0.7, forward: -0.7, height: 0.34 })(box(0.5, 0.12, 0.35), 'plain', '#cfc4ae');
  // 老橡樹下：橡實、拱過的土、磨亮的樹根
  for (let i = 0; i < (low ? 26 : 60); i++) {
    const angle = hash(i, 231) * TAU;
    const away = 1.1 + 5.2 * Math.sqrt(hash(i, 232));
    const at = onGround(oak.x + Math.cos(angle) * away, oak.y + Math.sin(angle) * away, 0.03);
    batch.add(
      new THREE.SphereGeometry(0.05, 5, 4).scale(0.8, 0.8, 1.2).rotateY(angle).translate(at.x, at.y, at.z),
      'plain',
      i % 3 ? '#8a6235' : '#a5793f',
    );
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU + 0.3;
    const tip = onGround(oak.x + Math.cos(angle) * 2.3, oak.y + Math.sin(angle) * 2.3, -0.08);
    batch.add(
      beam(onGround(oak.x + Math.cos(angle) * 0.7, oak.y + Math.sin(angle) * 0.7, 0.34), tip, 0.2, { sides: 6, tipRadius: 0.07 }),
      'wood',
      '#a08a70',
    );
  }
  const besideLine = ({ across }) => Math.abs(across - LINE_ACROSS) < 1.6;
  const underOak = ({ along, across }) => {
    const { x, y } = PLOT.inField({ along, across });
    return Math.hypot(x - oak.x, y - oak.y) < 7.5;
  };
  return {
    solids: [{ ...offsetFrom(field, 8, 9), radius: 0.4 }, { ...offsetFrom(hut, 0.7, 0), radius: 0.8 }, ...PLOT.gapPosts],
    walls: PLOT.walls,
    meshes: [
      { mesh: buildCabbages(PLOT, low, at => besideLine(at) || underOak(at)), tall: low ? 0.22 : 0.4 },
      ...nearOnly(480, all(batch, 'plot', materials, 1.2)),
    ],
  };
}

// ---- 沒砌完的牆：兩頭一階階低下去，鷹架還在，石頭只剩一小堆。今天的那一塊顏色比較新

export function createUnfinishedWall(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  const [near, far] = WALL_GAP;
  const length = Math.hypot(far.x - near.x, far.y - near.y);
  const tx = (far.x - near.x) / length;
  const ty = (far.y - near.y) / length;
  const spot = away => ({ x: near.x + tx * away, y: near.y + ty * away, tx, ty });
  const step = (away, wide, height) => {
    batch.add(placeAt(spot(away), box(3.2, height + 1, wide), { height: -1 }), 'stone', STONE);
    solids.push({ ...spot(away), radius: 2.1 });
  };
  [
    [2, 4.2, 10],
    [6, 4.2, 7.4],
    [10, 4.2, 5],
    [14, 4.2, 3.1],
    [18, 4.2, 1.7],
    [22, 4.2, 0.8],
  ].forEach(one => step(...one));
  [
    [length - 2, 4.2, 9.4],
    [length - 6, 4.2, 6.2],
    [length - 10, 4.2, 3.6],
    [length - 14, 4.2, 1.5],
  ].forEach(one => step(...one));
  // 地基只挖了一條溝，長滿了草
  for (let away = 26; away < length - 18; away += 3.4) {
    if (hash(away, 241) < 0.35) continue;
    batch.add(
      placeAt(spot(away), box(1.6, 0.34, 1.1), { height: -0.12, right: (hash(away, 242) - 0.5) * 1.6, turn: hash(away, 243) }),
      'stone',
      STONE_DARK,
    );
  }
  // 今天的那一塊
  batch.add(placeAt(spot(20.3), box(0.9, 0.42, 0.6), { height: 1.72, right: -0.6 }), 'plain', '#e6e2d6');
  // 鷹架
  const mason = SPOTS.mason;
  for (const forward of [-2.4, 0, 2.4])
    for (const right of [2.6, 4.0])
      beside(batch, mason, { right: right - 6, forward, height: -0.2 })(drum(0.055, 0.07, 4.4, 6), 'wood', '#a5876a');
  for (const height of [1.6, 3.2]) beside(batch, mason, { right: -2.7, height })(box(1.7, 0.07, 5.6), 'wood', WOOD);
  pileOfStones(beside(batch, mason, { right: 2.2, forward: -3.0 }), 26, 1.7);
  table(beside(batch, mason, { right: 2.4, forward: 2.2, turn: 0.4 }), { width: 1.3, depth: 0.6, height: 0.6 });
  solids.push({ ...offsetFrom(mason, 2.2, -3.0), radius: 1.5 });
  return { solids, meshes: nearOnly(950, all(batch, 'unfinished-wall', materials, 5)) };
}

// ---- 西北門的裡面，和遠處的城牆、屋頂

// 更遠的街區：一塊一塊的，同一塊朝同一個方向。只當背景，走不到
function createFarQuarter(materials, count, isKeptClear) {
  const halves = [0, 1].map(() => ({ facades: new FacadeBatch(), glow: new PropBatch() }));
  let placed = 0;
  for (let k = 0; placed < count && k < 6000; k++) {
    const block = { i: Math.floor(hash(k, 301) * 34), j: Math.floor(hash(k, 302) * 24) };
    const turn = hash(block.i, block.j, 303) * TAU;
    const slot = Math.floor(hash(k, 304) * 9);
    const right = ((slot % 3) - 1) * 9.5;
    const forward = (Math.floor(slot / 3) - 1) * 17;
    const x = -2500 + block.i * 62 + right * Math.cos(turn) + forward * Math.sin(turn);
    const y = -3560 + block.j * 58 + right * Math.sin(turn) - forward * Math.cos(turn);
    if (cityEdge(x, y) > 0.95 || isInside(x, y, 25) || isKeptClear(x, y)) continue;
    const isTall = hash(k, 305) < 0.6;
    const plain = {
      x,
      y,
      turn,
      width: 7 + 2 * hash(k, 306),
      depth: 8,
      wall: isTall ? 5.6 : 3.1,
      rise: 2.9,
      storeys: isTall ? 2 : 1,
      seed: k,
      isPlain: true,
    };
    const house = dressHouse('outer', plain, k);
    const { facades, glow } = halves[x < -1500 ? 0 : 1];
    facades.addHouse(house, glow);
    placed++;
  }
  return halves
    .flatMap(({ facades, glow }, i) => [...facades.build(`far-${i}`), ...glow.build(`far-${i}`, materials)])
    .map(mesh => ({ mesh, tall: 9 }));
}

export function createGate(quality, materials) {
  const gate = SPOTS.gate;
  const solids = [-1, 1].flatMap(side => [6.6, 11, 15.4].map(right => ({ ...offsetFrom(gate, side * right, -7), radius: 4.2 })));
  const nearRoad = (x, y) => nearestOnRoad(x, y).distance < 118 || Math.hypot(x - SPOTS.field.x, y - SPOTS.field.y) < 190;
  const isDesktop = quality.name === 'desktop';
  const count = { desktop: 430, laptop: 150, phone: 30 }[quality.name];
  return {
    solids,
    meshes: [
      ...buildGatehouse(materials).map(mesh => ({ mesh, within: 1000, castsShadow: true })),
      ...buildGateProps(materials).map(mesh => ({ mesh, tall: 0.7 })),
      ...buildWalls(quality, materials).map(mesh => ({ mesh, tall: 12 })),
      ...(isDesktop
        ? createFarQuarter(materials, count, nearRoad)
        : buildRooftops(materials, count, nearRoad, 2).map(mesh => ({ mesh, tall: 12 }))),
    ],
  };
}
