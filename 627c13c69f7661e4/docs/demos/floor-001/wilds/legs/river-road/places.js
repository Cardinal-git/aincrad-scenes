// 外城的河看得到的東西：內城的牆、橋、價目板、河港、繩子走的長棚、還沒有人的地、攔東西的繩子、瀑布、望臺。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash, lerp } from '../../lib/math.js';
import { createWall } from '../../lib/walls.js';
import { addWallSegment, addWallTower, buildGateProps, buildRooftops, buildWalls } from '../../places/city.js';
import { buildGatehouse } from '../../places/city-buildings.js';
import { drawText } from '../../places/drawn-text.js';
import { barrel, bench, crate, lampPost, sack, table, wheel } from '../../places/fittings.js';
import { floorHeight } from '../../places/floors.js';
import { drawHopscotch } from '../../places/hopscotch.js';
import { PropBatch, beam, box, drum, headingOf, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { seatMark } from '../../places/seats.js';
import { large } from '../../places/street-houses.js';
import { createStream, createWater } from '../../places/water.js';
import { SPOTS, STOP_AT, groundHeight, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';
import {
  BRIDGE,
  CATCH,
  CRANE,
  DESK,
  DRIFTING,
  EGG_STALL,
  LANDINGS,
  LOTS,
  MOUTH,
  PIER,
  PLAZA,
  PORT_BELL,
  ROPEWALK,
  STREET_LAMPS,
  APRON,
  TERRACE,
  TERRACE_TOP,
  WALL_RADIUS,
  WATER,
  atDoorOf,
  besideRoad,
  bridgeHeight,
  jitter,
} from './plan.js';

const STONE = '#bdb6a8';
const STONE_DARK = '#a49d8f';
const WOOD = '#b89a74';
const DARK_WOOD = '#8f7257';
const ROPE = '#b59b6d';
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
// 擺在某個地點旁邊，高度直接給，不跟著地面起伏（橋、望臺）
const atHeight =
  (batch, spot, { right = 0, forward = 0, up, turn = 0 }) =>
  (geometry, material, color, variation) => {
    const p = offsetFrom(spot, right, forward);
    batch.add(geometry.rotateY(headingOf(spot) + turn).translate(p.x, up, -p.y), material, color, variation);
  };
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));
const nearOnly = (metres, meshes) => meshes.map(({ tall, ...entry }) => ({ ...entry, within: metres }));
// 沿河的地方：隔著街和樹，超過這個距離就不畫
const faded = (quality, meshes) => nearOnly({ desktop: 720, laptop: 420, phone: 260 }[quality.name], meshes);
const isFineOn = quality => quality.name === 'desktop';

// ---- 北門的背面、城牆、內城的牆、遠處的屋頂

export function createCityAround(quality, materials) {
  const batch = new PropBatch();
  const radius = WALL_RADIUS + 4.6;
  const pieces = { desktop: 64, laptop: 48, phone: 15 }[quality.name];
  const point = i => {
    const angle = lerp(1.35, -1.42, i / pieces);
    return { x: PLAZA.x + Math.cos(angle) * radius, y: PLAZA.y + Math.sin(angle) * radius };
  };
  for (let i = 0; i < pieces; i++) {
    addWallSegment(batch, point(i), point(i + 1), false);
    if (i % 5 === 2) addWallTower(batch, point(i), 8);
  }
  const { gate } = SPOTS;
  const keepClear = (x, y) => nearestOnRoad(x, y).distance < 120 || Math.hypot(x - PLAZA.x, y - PLAZA.y) < WALL_RADIUS + 40;
  const count = { desktop: 130, laptop: 60, phone: 14 }[quality.name];
  return {
    solids: [-1, 1].flatMap(side => [6.6, 11, 15.4].map(right => ({ ...offsetFrom(gate, side * right, -7), radius: 4.2 }))),
    meshes: [
      ...large(all(batch, 'inner-wall', materials, 12)),
      ...buildGatehouse(materials).map(mesh => ({ mesh, within: 1000, castsShadow: true })),
      ...buildGateProps(materials, false).map(mesh => ({ mesh, tall: 0.7 })),
      ...buildWalls(quality, materials, false).map(mesh => ({ mesh, tall: 12 })),
      ...buildRooftops(materials, count, keepClear, 2).map(mesh => ({ mesh, tall: 12 })),
    ],
  };
}

// ---- 橋：三個拱。中間留一塊給人靠著看水

export function createBridge(quality, { batch, glow }, uniforms) {
  const isFine = isFineOn(quality);
  const { reach, half } = BRIDGE;
  const piers = [];
  const put = options => atHeight(batch, BRIDGE, options);
  // 側面的輪廓：上緣跟著橋面，下緣三個拱
  const shape = new THREE.Shape();
  const low = WATER_AT_BRIDGE - 1.4;
  shape.moveTo(-reach, low);
  const arches = [
    [-10.4, 3.4],
    [0, 4.3],
    [10.4, 3.4],
  ];
  for (const [centre, radius] of arches) {
    shape.lineTo(centre - radius, low);
    const spring = WATER_AT_BRIDGE - 0.1;
    const top = bridgeHeight(centre) - 0.75;
    for (let i = 0; i <= (isFine ? 14 : 8); i++) {
      const t = (i / (isFine ? 14 : 8)) * Math.PI;
      shape.lineTo(centre - radius * Math.cos(t), spring + (top - spring) * Math.sin(t) ** 0.8);
    }
    shape.lineTo(centre + radius, low);
  }
  shape.lineTo(reach, low);
  for (let i = 0; i <= 14; i++) shape.lineTo(reach - (i / 14) * reach * 2, bridgeHeight(reach - (i / 14) * reach * 2) - 0.08);
  const body = new THREE.ExtrudeGeometry(shape, { depth: half * 2, bevelEnabled: false }).translate(0, 0, -half).rotateY(Math.PI / 2);
  put({ up: 0 })(body, 'stone', STONE);
  const walls = [];
  const solids = [];
  for (let i = 0; i < 14; i++) {
    const along = (i / 14 - 0.5) * 2 * reach + reach / 14;
    const up = bridgeHeight(along);
    const tilt = Math.atan2(bridgeHeight(along + 1) - bridgeHeight(along - 1), 2);
    const long = (reach * 2) / 14 + 0.06;
    put({ forward: along, up: up - 0.12 })(box(half * 2 - 0.5, 0.14, long).rotateX(tilt), 'stone', i % 2 ? '#c6bfb0' : '#cfc8b9');
    for (const side of [-1, 1]) {
      put({ right: side * (half - 0.2), forward: along, up: up - 0.1 })(box(0.42, 0.98, long).rotateX(tilt), 'stone', STONE);
      put({ right: side * (half - 0.2), forward: along, up: up + 0.86 })(box(0.58, 0.14, long).rotateX(tilt), 'stone', STONE_DARK);
    }
  }
  for (const side of [-1, 1]) {
    walls.push(createWall(offsetFrom(BRIDGE, side * (half - 0.4), -reach), offsetFrom(BRIDGE, side * (half - 0.4), reach)));
    // 橋墩尖的那一頭朝上游
    for (const along of [-5.6, 5.6]) {
      piers.push({ ...offsetFrom(BRIDGE, side * (half + 0.4), along), radius: 1 });
      put({ right: side * (half + 0.4), forward: along, up: low })(drum(0.9, 1.1, 3.0, 6), 'stone', STONE_DARK);
    }
  }
  // 兩邊欄杆上的長竿，中間拉著一串一串的小旗
  const FLAGS = ['#a8654f', '#d9b04c', '#4f7a86', '#e4d8bd', '#6f8f5a'];
  const poles = [-18.6, -6.9, 4.3, 16.6];
  const tip = (side, along) => {
    const p = offsetFrom(BRIDGE, side * (half - 0.2), along);
    return new THREE.Vector3(p.x, bridgeHeight(along) + 4.3, -p.y);
  };
  poles.forEach((along, i) => {
    for (const side of [-1, 1])
      put({ right: side * (half - 0.2), forward: along, up: bridgeHeight(along) + 0.9 })(drum(0.03, 0.05, 3.45, 6), 'wood', DARK_WOOD);
    const [a, b] = [tip(-1, along), tip(1, poles[(i + 1) % 4] < along ? along : poles[i + 1])];
    for (const [from, to] of [[a, tip(1, along)], ...(i < 3 ? [[i % 2 ? tip(1, along) : a, i % 2 ? tip(-1, poles[i + 1]) : b]] : [])]) {
      const count = { desktop: 13, laptop: 9, phone: 3 }[quality.name];
      const at = t =>
        from
          .clone()
          .lerp(to, t)
          .setY(lerp(from.y, to.y, t) - 1.0 * Math.sin(t * Math.PI));
      for (let k = 0; k < count; k++) {
        const [p, q] = [at(k / count), at((k + 1) / count)];
        batch.add(beam(p, q, 0.01, { sides: 3 }), 'rope', '#d6c49a');
        const middle = p.clone().lerp(q, 0.5);
        const edge = q.clone().sub(p).multiplyScalar(0.36);
        const flag = new THREE.BufferGeometry();
        const [l, r, down] = [middle.clone().sub(edge), middle.clone().add(edge), middle.clone().setY(middle.y - 0.42)];
        flag.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [l, down, r, l, r, down].flatMap(v => v.toArray()),
            3,
          ),
        );
        batch.add(flag, 'linen', FLAGS[(k + i) % 5], 0.05);
        if (k % 4 === 2) glow.add(box(0.17, 0.24, 0.17).translate(q.x, q.y - 0.27, q.z), 'glow', '#ffc977');
        if (k % 4 === 2) batch.add(box(0.21, 0.04, 0.21).translate(q.x, q.y - 0.05, q.z), 'iron', '#4a4238');
      }
    }
  });
  // 中間左手邊：一張矮桌，壓著一疊舊的價目表
  const nook = { right: -4.0, forward: 1.6, up: bridgeHeight(1.6) };
  table(put(nook), { width: 0.7, depth: 1.1, height: 0.62 });
  put({ ...nook, up: nook.up + 0.62 })(box(0.3, 0.07, 0.4), 'linen', '#e6dcc2');
  put({ ...nook, up: nook.up + 0.69 })(rock(0.07, 71), 'rock', '#8d877b');
  solids.push({ ...offsetFrom(BRIDGE, -4.0, 1.6), radius: 0.6 });
  return {
    solids,
    walls,
    meshes: [{ mesh: createStream(uniforms, { obstacles: piers }), within: 1400, castsShadow: false }],
  };
}
const WATER_AT_BRIDGE = 9.5;

// 市集這一帶的小東西合成同一批：createBridge、createPriceBoard、createEggHouse、createLamps 都往這裡放，最後才做成網格
export const emptyMarket = () => ({ batch: new PropBatch(), glow: new PropBatch() });
export const finishMarket = ({ batch, glow }, materials) => ({
  solids: [],
  meshes: [...all(batch, 'market', materials, 4), ...glow.build('market-lamps', materials).map(mesh => ({ mesh, tall: 6 }))],
});

// ---- 今天的價錢：一塊大石板，和記帳人的桌子

const PRICES = [
  ['高麗菜', '3', '4', '3'],
  ['魚乾 一串', '6', '5', '7'],
  ['麻布 一尺', '9', '9', '8'],
  ['麵粉 一袋', '12', '14', '15'],
  ['繩子 一捆', '20', '22', '18'],
];
function paintPrices(context) {
  const chalk = (text, x, y, isCrossed) => {
    context.fillText(text, x, y);
    if (!isCrossed) return;
    context.beginPath();
    context.moveTo(x - 6, y - 16);
    context.lineTo(x + context.measureText(text).width + 6, y - 20);
    context.stroke();
  };
  context.lineWidth = 4;
  context.font = '600 46px "Noto Serif TC", "Songti TC", serif';
  context.fillText('今天的價錢', 40, 66);
  context.font = '500 38px "Noto Serif TC", "Songti TC", serif';
  PRICES.forEach(([what, ...numbers], i) => {
    const y = 138 + i * 62;
    chalk(what, 40, y);
    numbers.forEach((number, k) => chalk(number, 330 + k * 88, y, k < 2));
  });
  // 最下面這一行，字比較舊，框起來
  context.strokeRect(24, 452, 592, 68);
  chalk('雞蛋 一顆', 40, 500);
  chalk('1', 330, 500);
}

export function createPriceBoard({ batch }) {
  const { board, scribe, scale } = SPOTS;
  const put = options => beside(batch, board, options);
  const facing = { turn: -Math.PI / 2 };
  for (const forward of [-1.75, 1.75]) put({ forward, height: -0.2 })(drum(0.075, 0.09, 3.3, 8), 'wood', DARK_WOOD);
  put({ height: 0.72, ...facing })(box(3.36, 2.2, 0.09).translate(0, 0, -0.03), 'wood', WOOD);
  put({ height: 3.02, ...facing })(box(4.1, 0.08, 0.95).rotateX(0.16), 'wood', '#a58a64');
  const face = new THREE.Mesh(
    placeAt(board, new THREE.PlaneGeometry(3.1, 1.98).translate(0, 0.99, 0.03), { height: 0.83, ...facing }),
    drawText(640, 540, paintPrices, { board: '#3a4240', grain: 'rgba(210, 215, 205, .05)', ink: '#e9e6da' }),
  );
  face.name = 'price-board';
  face.geometry.computeBoundingSphere();
  // 站上去寫最上面那一行的木箱
  crate(put({ right: -0.75, forward: -1.0 }), 0.42);
  // 記帳人的桌子：紙、墨水、一杯冷掉的茶、一塊白石頭壓著明天的
  const desk = options => beside(batch, scribe, { ...options, turn: Math.PI / 2 });
  table(desk({ right: -0.75 }), { width: 1.7, depth: 0.85 });
  for (let i = 0; i < 4; i++)
    beside(batch, scribe, { right: -0.72 + 0.1 * jitter(i, 1), forward: -0.5 + i * 0.32, height: 0.78, turn: jitter(i, 2) })(
      box(0.24, 0.012 + 0.012 * (i % 3), 0.32),
      'linen',
      i % 2 ? '#e6dcc2' : '#d9cba8',
    );
  beside(batch, scribe, { right: -1.0, forward: 0.62, height: 0.78 })(drum(0.045, 0.05, 0.08, 8), 'plain', '#26313b');
  beside(batch, scribe, { right: -0.95, forward: -0.7, height: 0.78 })(drum(0.05, 0.04, 0.09, 9), 'plain', '#b9836a');
  const seat = beside(batch, scribe, { right: -0.02, turn: -Math.PI / 2 }); // 面對桌子
  seat(drum(0.21, 0.23, 0.44, 10), 'wood', DARK_WOOD);
  seat(seatMark(0.34, 0.44), 'seat');
  // 一座比人高的天平。左邊那盤一直放著同一塊石頭
  const beamAt = beside(batch, scale, { turn: Math.PI / 2 });
  beamAt(box(1.5, 0.16, 0.8), 'stone', STONE);
  beamAt(drum(0.07, 0.1, 2.5, 9), 'iron', '#5a5650');
  beamAt(box(2.5, 0.09, 0.07).rotateZ(-0.05).translate(0, 2.36, 0), 'iron', '#7d776a');
  beamAt(new THREE.SphereGeometry(0.1, 10, 8).translate(0, 2.52, 0), 'iron', '#a08a55');
  for (const side of [-1, 1]) {
    const top = 2.4 - side * 0.06;
    const pan = 0.72 - side * 0.06;
    for (let k = 0; k < 3; k++) {
      const angle = (k / 3) * TAU + 0.5;
      const to = [side * 1.2 + 0.36 * Math.cos(angle), pan + 0.06, 0.36 * Math.sin(angle)];
      beamAt(beam(new THREE.Vector3(side * 1.2, top, 0), new THREE.Vector3(...to), 0.009, { sides: 3 }), 'iron', '#6f695f');
    }
    beamAt(drum(0.4, 0.3, 0.07, 18).translate(side * 1.2, pan, 0), 'iron', '#a08a55');
  }
  beamAt(rock(0.17, 77, { flatness: 0.85 }).translate(-1.2, 0.88, 0), 'rock', '#e4e0d4');
  // 賣蛋的攤子：籃子裡鋪著麥草
  const eggs = beside(batch, EGG_STALL, { forward: 1.6, right: 1.9, height: 0 });
  eggs(drum(0.34, 0.27, 0.3, 14), 'straw', '#c9a868');
  eggs(drum(0.31, 0.31, 0.03, 14).translate(0, 0.27, 0), 'straw', '#d6bc82');
  for (let i = 0; i < 9; i++)
    eggs(
      new THREE.SphereGeometry(0.035, 9, 7)
        .scale(1, 1.25, 1)
        .translate(0.2 * Math.cos(i * 2.4) * (i / 9) ** 0.5, 0.33, 0.2 * Math.sin(i * 2.4) * (i / 9) ** 0.5),
      'plain',
      i % 3 ? '#ead9c0' : '#d9b48f',
    );
  return {
    solids: [
      { ...offsetFrom(board, 0, -1.2), radius: 0.7 },
      { ...board, radius: 0.7 },
      { ...offsetFrom(board, 0, 1.2), radius: 0.7 },
      { ...offsetFrom(scribe, -0.75, 0.3), radius: 0.7 },
      { ...offsetFrom(scribe, -0.75, -0.4), radius: 0.7 },
      { ...scale, radius: 0.9 },
      { ...offsetFrom(EGG_STALL, 1.9, 1.6), radius: 0.4 },
    ],
    meshes: [{ mesh: face, within: 150 }],
  };
}

// 老先生家門口：一張小桌、兩把椅子、兩個杯子
export function createEggHouse({ batch }) {
  const at = (side, out, turn = 0) => {
    const spot = atDoorOf('old-man', out, side);
    const height = floorHeight(spot.x, spot.y);
    return (geometry, material, color, variation) =>
      batch.add(geometry.rotateY(spot.turn + turn).translate(spot.x, height, -spot.y), material, color, variation);
  };
  table(at(1.7, 0.95), { width: 0.62, depth: 0.62, height: 0.66 });
  for (const side of [1.7 - 0.72, 1.7 + 0.72]) {
    const put = at(side, 0.95);
    put(box(0.42, 0.05, 0.4).translate(0, 0.42, 0), 'wood', WOOD);
    for (const x of [-0.17, 0.17]) for (const z of [-0.16, 0.16]) put(box(0.05, 0.42, 0.05).translate(x, 0, z), 'wood', DARK_WOOD);
    put(box(0.05, 0.46, 0.4).translate(side < 1.7 ? -0.2 : 0.2, 0.44, 0), 'wood', WOOD);
    put(seatMark(0.36, 0.47).rotateY(side < 1.7 ? Math.PI / 2 : -Math.PI / 2), 'seat'); // 兩個人面對面
    // 一人一個杯子，一人半顆蛋的小盤子
    const cup = at(1.7 + (side < 1.7 ? -0.16 : 0.16), 0.88);
    cup(drum(0.036, 0.03, 0.07, 9).translate(0, 0.66, 0), 'plain', side < 1.7 ? '#8fa3a0' : '#c8a173');
    cup(drum(0.075, 0.06, 0.015, 12).translate(0, 0.66, 0.16), 'plain', '#e2d8c4');
  }
  return {
    solids: [{ ...atDoorOf('old-man', 0.95, 1.7), radius: 0.4 }],
    meshes: [],
  };
}

// ---- 還沒有人的地：四個角的樁、拉著的線、一塊空白的牌子

export function createLots(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  for (const lot of LOTS) {
    const { wide, deep, index } = lot;
    const put = options => beside(batch, lot, options);
    const corners = [
      [-wide / 2, 5],
      [wide / 2, 5],
      [wide / 2, 5 - deep],
      [-wide / 2, 5 - deep],
    ];
    const tops = corners.map(([right, forward], k) => {
      const falls = index === 2 && k === 1; // 有一根倒了
      put({ right, forward, height: -0.15 })(
        drum(0.045, 0.055, 1.35, 6).rotateZ(falls ? 1.25 : 0.05 * jitter(index, k)),
        'wood',
        '#c9b08a',
      );
      const p = offsetFrom(lot, right, forward);
      return new THREE.Vector3(p.x, groundHeight(p.x, p.y) + (falls ? 0.12 : 0.98), -p.y);
    });
    tops.forEach((top, k) => batch.add(beam(top, tops[(k + 1) % 4], 0.022, { sides: 4 }), 'rope', '#e8dab0'));
    // 線上綁著小布條，遠遠看得出是一塊一塊的
    for (let i = 1; i < 6; i++) {
      const flag = tops[0].clone().lerp(tops[1], i / 6);
      batch.add(
        box(0.1, 0.2, 0.01)
          .rotateY(0.6 * jitter(index, i + 20))
          .translate(flag.x, flag.y - 0.2, flag.z),
        'linen',
        ['#a8654f', '#8fa0a8', '#c9a24c', '#6f8472'][index],
      );
    }
    put({ forward: 5.2, height: -0.1 })(box(0.07, 1.0, 0.05), 'wood', DARK_WOOD);
    put({ forward: 5.26, height: 0.62 })(box(0.62, 0.36, 0.035), 'wood', '#d2ba93');
    solids.push({ ...offsetFrom(lot, 0, 5.2), radius: 0.2 });
  }
  // 第二塊地裡已經有人先種了一棵很小的樹，用三根棍子撐著
  const young = offsetFrom(LOTS[1], 2.5, -1.5);
  const put = beside(batch, { ...young, tx: 1, ty: 0 }, {});
  put(drum(0.018, 0.028, 1.5, 6), 'driftwood', '#8f7a62');
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * TAU;
    put(
      beam(new THREE.Vector3(Math.cos(angle) * 0.5, 0, Math.sin(angle) * 0.5), new THREE.Vector3(0, 0.95, 0), 0.016),
      'wood',
      '#c9b08a',
    );
  }
  for (let i = 0; i < 26; i++)
    put(
      new THREE.SphereGeometry(0.05, 5, 4)
        .scale(1.5, 0.35, 1)
        .rotateY(i * 2.4)
        .translate(0.24 * Math.cos(i * 2.4), 1.05 + 0.55 * hash(i, 1121), 0.24 * Math.sin(i * 2.4)),
      'leaf',
      i % 3 ? '#7f9c4c' : '#93ad5b',
    );
  return { solids, meshes: faded(quality, all(batch, 'lots', materials, 0.9)) };
}

// ---- 河港

const CARGO = ['#b89a74', '#a58a64', '#c4a87e', '#9c8a70'];
function stack(put, count, seed, spread = 1.5) {
  for (let i = 0; i < count; i++) {
    const size = 0.56 + 0.22 * hash(i, seed, 1131);
    const up = i % 3 === 2 ? 0.66 : 0;
    crate(
      put({
        right: (i % 3 === 2 ? 0.35 : (i % 3) * 0.8) + spread * Math.floor(i / 3),
        forward: 0.25 * jitter(i, seed),
        height: up,
        turn: 0.35 * jitter(i, seed + 3),
      }),
      size,
      CARGO[(i + seed) % 4],
    );
  }
}

export function createPort(quality, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const isFine = isFineOn(quality);
  const solids = [];
  const pier = ({ height = 0, ...options }) => atHeight(batch, PIER, { ...options, up: PIER.top + height });
  const { from, to, half } = PIER;
  const planks = isFine ? Math.round((to - from) / 0.36) : 12;
  for (let i = 0; i < planks; i++) {
    const long = (to - from) / planks;
    pier({ forward: from + (i + 0.5) * long, height: -0.09, turn: 0.015 * jitter(i, 5) })(
      box(half * 2 + 0.14 * jitter(i, 6), 0.08, long * 0.93),
      'driftwood',
      ['#a89274', '#9c886c', '#b39d7f'][i % 3],
      0.16,
    );
  }
  // 上岸的那一段斜板
  const shore = offsetFrom(PIER, 0, from - 3);
  const start = new THREE.Vector3(shore.x, groundHeight(shore.x, shore.y) + 0.02, -shore.y);
  const rise = Math.atan2(PIER.top - start.y, 3);
  atHeight(batch, PIER, { forward: from - 1.5, up: (start.y + PIER.top) / 2 - 0.08 })(
    box(half * 2, 0.08, 3.06 / Math.cos(rise)).rotateX(rise),
    'driftwood',
    '#9c886c',
  );
  for (let k = 0; k < 5; k++)
    for (const side of [-1, 1]) {
      const p = offsetFrom(PIER, side * (half + 0.02), lerp(from + 0.4, to - 0.2, k / 4));
      const top = PIER.top + (k === 4 || k === 1 ? 0.75 : 0.1);
      batch.add(drum(0.12, 0.14, top - WATER + 1.6, 8).translate(p.x, WATER - 1.6, -p.y), 'driftwood', '#7d6a55');
      if (k === 4 || k === 1) solids.push({ ...p, radius: 0.2 });
    }
  // 開船的鐘
  const bell = PORT_BELL;
  const post = (geometry, material, color) => batch.add(geometry.translate(bell.x, PIER.top, -bell.y), material, color);
  post(drum(0.06, 0.075, 2.3, 7), 'driftwood', '#7d6a55');
  post(box(0.6, 0.07, 0.07).translate(0.25, 2.2, 0), 'driftwood', '#7d6a55');
  post(
    new THREE.LatheGeometry(
      [
        [0.03, 0.2],
        [0.07, 0.18],
        [0.09, 0.08],
        [0.13, 0],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      14,
    ).translate(0.44, 1.92, 0),
    'iron',
    '#a08a55',
  );
  solids.push({ ...bell, radius: 0.15 });
  stack(options => pier({ ...options, right: options.right - 1.1, forward: options.forward + from + 1.3 }), 3, 4);
  solids.push({ ...offsetFrom(PIER, -0.6, from + 1.3), radius: 0.75 });
  // 岸上的貨
  const yard = (right, forward) => options => beside(batch, { ...offsetFrom(PIER, right, forward), tx: PIER.tx, ty: PIER.ty }, options);
  stack(yard(12, from - 7), 9, 11);
  stack(yard(-16, from - 4), 6, 7);
  for (let i = 0; i < 7; i++)
    barrel(yard(-20 + (i % 4) * 0.75, from - 6.5 + Math.floor(i / 4) * 0.75)({}), {
      radius: 0.32,
      height: 0.9,
      color: i % 2 ? '#a88762' : '#b08d66',
    });
  for (let i = 0; i < 9; i++)
    sack(yard(17 + (i % 4) * 0.55, from - 4 - Math.floor(i / 4) * 0.4)({ height: i > 6 ? 0.3 : 0 }), ['#c9b98f', '#b8a27c'][i % 2], i);
  solids.push(
    ...[
      [13.2, -7, 1.6],
      [15.2, -7, 1.3],
      [-15, -4, 1.5],
      [-18.8, -6.2, 1.4],
      [17.8, -4.2, 1.2],
    ].map(([right, back, radius]) => ({ ...offsetFrom(PIER, right, from + back), radius })),
  );
  // 吊貨的架子：一根斜的長桿，後面一個人踩的大輪子
  const crane = options => beside(batch, CRANE, options);
  for (const right of [-0.9, 0.9])
    crane({ right, height: -0.3 })(
      beam(new THREE.Vector3(0, 0, 1.1), new THREE.Vector3(-right * 0.75, 5.6, 0), 0.13),
      'wood',
      DARK_WOOD,
    );
  crane({ height: -0.3 })(beam(new THREE.Vector3(0, 0, -1.6), new THREE.Vector3(0, 5.7, 0), 0.14), 'wood', DARK_WOOD);
  crane({ height: 2.4 })(beam(new THREE.Vector3(0, 0, 0.9), new THREE.Vector3(0, 5.0, -5.4), 0.13, { tipRadius: 0.08 }), 'wood', WOOD);
  wheel(crane({ right: 1.45, forward: -1.1, height: 0.05 }), 1.35);
  wheel(crane({ right: 1.0, forward: -1.1, height: 0.05 }), 1.35);
  crane({ right: 1.2, forward: -1.1, height: 1.32 })(
    new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8).rotateZ(Math.PI / 2),
    'wood',
    DARK_WOOD,
  );
  solids.push({ ...CRANE, radius: 1.3 }, { ...offsetFrom(CRANE, 1.2, -1.1), radius: 1.1 });
  // 記帳的桌子：帳本攤開，上面一片布棚
  const desk = options => beside(batch, DESK, options);
  table(desk({}), { width: 1.5, depth: 0.78 });
  desk({ height: 0.78 })(box(0.68, 0.03, 0.47), 'leather', '#5a4030');
  desk({ height: 0.81 })(box(0.62, 0.04, 0.42), 'linen', '#e6dcc2');
  desk({ height: 0.78, right: -0.52, forward: 0.12 })(drum(0.045, 0.05, 0.08, 8), 'plain', '#26313b');
  desk({ height: 0.78, right: 0.55, forward: 0.05 })(box(0.3, 0.12, 0.22), 'leather', '#6b4c33');
  const stool = desk({ forward: -0.5, turn: Math.PI });
  stool(drum(0.2, 0.22, 0.44, 10), 'wood', DARK_WOOD);
  stool(seatMark(0.34, 0.44), 'seat');
  for (const right of [-1.5, 1.5])
    for (const forward of [-1.0, 1.2])
      desk({ right, forward, height: -0.1 })(drum(0.05, 0.06, forward > 0 ? 2.5 : 2.8, 6), 'wood', DARK_WOOD);
  for (let i = 0; i < 6; i++)
    desk({ right: -1.375 + i * 0.55, height: 2.52 })(box(0.55, 0.03, 2.8).rotateX(-0.13), 'linen', i % 2 ? '#e4d8bd' : '#4f6a78');
  solids.push({ ...DESK, radius: 0.75 });
  // 繫船的矮樁，沿著岸
  for (let i = 0; i < 6; i++) {
    const p = offsetFrom(PIER, -22 + i * 9 + (i > 2 ? 4 : 0), from - 0.6);
    batch.add(drum(0.15, 0.18, 0.75, 8).translate(p.x, groundHeight(p.x, p.y) - 0.1, -p.y), 'driftwood', '#7d6a55');
    solids.push({ ...p, radius: 0.22 });
  }
  return {
    solids,
    meshes: faded(quality, all(batch, 'port', materials, 3.2)).concat(
      glow.build('port-lamps', materials).map(mesh => ({ mesh, tall: 6 })),
    ),
  };
}

// 平底船：前後翹起來的長箱子。三艘，跟著水晃，見 deeds.js
export function createBarges(quality, materials) {
  const spots = [
    { right: 5.6, forward: PIER.to - 3.2, turn: 0.04, kind: 0 },
    { right: -6.0, forward: PIER.to - 5.4, turn: -0.06, kind: 1 },
    { right: -17, forward: PIER.to - 6.2, turn: 0.1, kind: 2 },
  ].slice(0, quality.name === 'phone' ? 2 : 3);
  const barges = spots.map(({ right, forward, turn, kind }, i) => {
    const batch = new PropBatch();
    const side = new THREE.Shape();
    [
      [-3.9, 0.62],
      [-2.9, -0.28],
      [2.9, -0.28],
      [3.9, 0.62],
      [3.72, 0.62],
      [2.8, -0.12],
      [-2.8, -0.12],
      [-3.72, 0.62],
    ].forEach(([x, y], k) => (k ? side.lineTo(x, y) : side.moveTo(x, y)));
    batch.add(
      new THREE.ExtrudeGeometry(side, { depth: 2.1, bevelEnabled: false }).translate(0, 0, -1.05),
      'driftwood',
      ['#8d7458', '#7f7a68', '#94805f'][kind],
    );
    for (const z of [-1.08, 1.0]) {
      const board = new THREE.Shape();
      [
        [-3.9, 0.66],
        [-2.9, -0.28],
        [2.9, -0.28],
        [3.9, 0.66],
        [2.6, 0.42],
        [-2.6, 0.42],
      ].forEach(([x, y], k) => (k ? board.lineTo(x, y) : board.moveTo(x, y)));
      batch.add(
        new THREE.ExtrudeGeometry(board, { depth: 0.08, bevelEnabled: false }).translate(0, 0, z),
        'driftwood',
        ['#6f5a44', '#5f7f86', '#8a5a3f'][kind],
      );
    }
    const put =
      ({ right: x = 0, forward: z = 0, height = 0, turn: spin = 0 }) =>
      (geometry, material, color, variation) =>
        batch.add(geometry.rotateY(spin).translate(x, height - 0.1, z), material, color, variation);
    if (kind === 0) stack(options => put({ ...options, right: options.right - 1.6 }), 6, 21, 1.55);
    if (kind === 1)
      for (let k = 0; k < 8; k++)
        sack(put({ right: -1.4 + (k % 4) * 0.62, forward: k > 3 ? 0.4 : -0.35 }), k % 2 ? '#c9b98f' : '#b8a27c', k);
    if (kind === 2) for (const x of [-2, 2]) put({ right: x, height: 0.42 })(box(0.3, 0.05, 2.1), 'driftwood', '#a89274');
    batch.add(beam(new THREE.Vector3(3.0, 0.2, 0.8), new THREE.Vector3(-3.4, 0.75, 0.92), 0.028, { sides: 5 }), 'wood', '#c9b08a');
    const p = offsetFrom(PIER, right, forward);
    const meshes = batch.build(`barge-${i}`, materials);
    const heading = Math.atan2(PIER.ty, PIER.tx) + Math.PI / 2 + turn;
    for (const mesh of meshes) {
      mesh.position.set(p.x, WATER, -p.y);
      mesh.rotation.y = heading;
    }
    return { meshes, phase: i * 1.9 };
  });
  return { barges, solids: [], meshes: barges.flatMap(({ meshes }) => meshes.map(mesh => ({ mesh, within: 520, castsShadow: true }))) };
}

// 在碼頭邊一直打轉的那只箱子
export function createDriftingCrate(materials) {
  const batch = new PropBatch();
  crate((geometry, material, color) => batch.add(geometry.translate(0, -0.4, 0), material, color), 0.66, '#a58a64');
  const meshes = batch.build('drifting-crate', materials);
  for (const mesh of meshes) mesh.position.set(DRIFTING.x, WATER, -DRIFTING.y);
  return { drifting: meshes, solids: [], meshes: meshes.map(mesh => ({ mesh, within: 200, castsShadow: true })) };
}

// ---- 繩子走的路：一百多公尺的長棚，三條繩子從頭拉到尾

export function createRopewalk(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  const isFine = isFineOn(quality);
  const { from, to, right, every } = ROPEWALK;
  const count = Math.round((to - from) / every);
  const frame = i => {
    const p = pointOnRoad(from + i * every, right);
    return { x: p.x, y: p.y, tx: p.tx, ty: p.ty, ground: groundHeight(p.x, p.y) };
  };
  const pointAt = ({ x, y, tx, ty, ground }, aside, up) => new THREE.Vector3(x + ty * aside, ground + up, -(y - tx * aside));
  const strands = [-0.42, 0, 0.42];
  for (let i = 0; i <= count; i++) {
    const here = frame(i);
    const put = options => beside(batch, here, options);
    for (const side of [-1.55, 1.55]) {
      put({ right: side, height: -0.2 })(drum(0.075, 0.095, side < 0 ? 2.75 : 2.55, 7), 'wood', DARK_WOOD);
      solids.push({ ...offsetFrom(here, side, 0), radius: 0.18 });
    }
    put({ height: 2.34 })(box(3.5, 0.12, 0.12), 'wood', DARK_WOOD);
    put({ height: 0.92 })(box(1.3, 0.08, 0.08), 'wood', WOOD);
    for (const x of [-0.6, 0.6]) put({ right: x, height: -0.1 })(drum(0.035, 0.045, 1.05, 5), 'wood', DARK_WOOD);
    if (i === count) break;
    const next = frame(i + 1);
    for (const strand of strands) {
      // 兩個架子中間垂下來一點
      const middle = pointAt(here, strand, 1.02).lerp(pointAt(next, strand, 1.02), 0.5);
      middle.y -= 0.07;
      batch.add(beam(pointAt(here, strand, 1.02), middle, 0.017, { sides: isFine ? 5 : 3 }), 'rope', ROPE);
      batch.add(beam(middle, pointAt(next, strand, 1.02), 0.017, { sides: isFine ? 5 : 3 }), 'rope', ROPE);
    }
    // 屋頂：兩片斜的長板
    for (const [low, high, tint] of [
      [-2.2, 0, '#8a7a68'],
      [2.2, 0, '#7a6d5e'],
    ]) {
      const [a, b] = [pointAt(here, low, 2.38), pointAt(next, low, 2.38)];
      const [c, d] = [pointAt(here, high, 3.25), pointAt(next, high, 3.25)];
      const slab = new THREE.BufferGeometry();
      const under = [a, b, c, d].map(p => p.clone().setY(p.y - 0.1));
      const quads = [[a, b, d, c], [...[under[0], under[1], under[3], under[2]]].reverse(), [a, under[0], under[1], b]];
      const points = [];
      for (const [p, q, r, s] of quads) {
        const out = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p));
        const isUp = quads.indexOf(quads.find(one => one[0] === p)) === 0 ? out.y > 0 : true;
        const ring = isUp ? [p, q, r, p, r, s] : [p, r, q, p, s, r];
        for (const v of ring) points.push(v.x, v.y, v.z);
      }
      slab.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      batch.add(slab, 'tile', tint);
      if (isFine) batch.add(beam(pointAt(here, 0, 3.27), pointAt(next, 0, 3.27), 0.09, { sides: 6 }), 'wood', tint);
    }
  }
  // 頭：一個轉繩子的大輪子。尾：壓著石頭的滑板，繩子愈絞愈短，會把它往前拖
  const head = frame(-0.18);
  wheel(beside(batch, head, { height: 0.2, turn: Math.PI / 2 }), 0.95);
  for (const x of [-0.7, 0.7]) beside(batch, head, { right: x, height: -0.1 })(drum(0.07, 0.09, 1.7, 7), 'wood', DARK_WOOD);
  solids.push({ ...head, radius: 0.9 });
  const tail = frame(count + 0.16);
  beside(batch, tail, {})(box(1.4, 0.16, 1.2), 'wood', WOOD);
  for (let i = 0; i < 6; i++)
    beside(batch, tail, { right: -0.4 + (i % 3) * 0.4, forward: -0.2 + 0.4 * Math.floor(i / 3), height: 0.14 })(
      rock(0.24, i + 40),
      'rock',
      '#a59d8c',
    );
  beside(batch, tail, { forward: -0.45, height: 0.1 })(drum(0.05, 0.06, 1.0, 6), 'wood', DARK_WOOD);
  solids.push({ ...tail, radius: 0.85 });
  // 繞好的繩子，一捆一捆掛在柱子上
  for (let i = 1; i < count; i += 2)
    for (let k = 0; k < 3; k++)
      beside(batch, frame(i), { right: 1.42, height: 1.5 - k * 0.05, turn: Math.PI / 2 })(
        new THREE.TorusGeometry(0.2 + k * 0.02, 0.035, 5, isFine ? 14 : 8).scale(1, 1.35, 1),
        'rope',
        ROPE,
      );
  return { solids, meshes: faded(quality, all(batch, 'ropewalk', materials, 2.4)) };
}

// ---- 聽不見鐘的地方：鞦韆、晾得很低的小衣服、地上的格子

export function createQuietPlace(quality, materials) {
  const batch = new PropBatch();
  const { quiet } = SPOTS;
  const put = options => beside(batch, quiet, options);
  // 晾衣繩掛在大人腰的高度
  for (const forward of [3.6, 8.2]) put({ right: 2.2, forward, height: -0.1 })(drum(0.03, 0.04, 1.2, 5), 'wood', '#c9b08a');
  const rope = f => {
    const p = offsetFrom(quiet, 2.2, f);
    return new THREE.Vector3(p.x, groundHeight(quiet.x, quiet.y) + 1.02 - 0.1 * Math.sin(((f - 3.6) / 4.6) * Math.PI), -p.y);
  };
  for (let i = 0; i < 6; i++)
    batch.add(beam(rope(3.6 + i * 0.767), rope(3.6 + (i + 1) * 0.767), 0.007, { sides: 3 }), 'rope', '#d6c49a');
  ['#a8654f', '#8fa0a8', '#d9cfb8', '#c9a24c', '#6f8472', '#b98a92'].forEach((color, i) => {
    const forward = 4.0 + i * 0.68;
    const height = 0.58 - 0.02 * (i % 3);
    const shirt = put({ right: 2.2, forward, height });
    shirt(box(0.02, 0.36, 0.26), 'linen', color); // 袖子短短的
    shirt(box(0.02, 0.1, 0.44).translate(0, 0.24, 0), 'linen', color);
  });
  drawHopscotch(batch, { ...offsetFrom(quiet, 3.4, -3.4), tx: quiet.tx, ty: quiet.ty }, { slab: true });
  bench(put({ right: -2.8, forward: 2.6, turn: Math.PI / 2 }), { length: 1.1 });
  return {
    solids: [
      { ...offsetFrom(quiet, 2.2, 3.6), radius: 0.12 },
      { ...offsetFrom(quiet, 2.2, 8.2), radius: 0.12 },
      { ...offsetFrom(quiet, -2.8, 2.6), radius: 0.5 },
    ],
    meshes: all(batch, 'quiet-place', materials, 1),
  };
}
// 鞦韆：掛在橡樹伸出來的枝子上，沒有人也在晃
export function createSwing(materials) {
  const spot = offsetFrom(SPOTS.quiet, 0, 2.2);
  const top = groundHeight(spot.x, spot.y) + 3.3;
  const batch = new PropBatch();
  for (const x of [-0.27, 0.27]) batch.add(drum(0.012, 0.012, 2.72, 4).translate(x, -2.72, 0), 'rope', ROPE);
  batch.add(box(0.72, 0.05, 0.24).translate(0, -2.76, 0), 'wood', '#a58a64');
  const swing = new THREE.Group();
  for (const mesh of batch.build('swing', materials)) swing.add(mesh);
  swing.position.set(spot.x, top, -spot.y);
  swing.rotation.y = Math.atan2(SPOTS.quiet.ty, SPOTS.quiet.tx);
  const limb = new PropBatch();
  const trunk = SPOTS.quiet;
  limb.add(
    beam(
      new THREE.Vector3(trunk.x, top - 0.7, -trunk.y),
      new THREE.Vector3(...[offsetFrom(trunk, 0, 3.2)].flatMap(p => [p.x, top + 0.12, -p.y])),
      0.15,
      {
        sides: 7,
        tipRadius: 0.07,
      },
    ),
    'driftwood',
    '#6f5f4c',
  );
  return {
    swing,
    solids: [{ ...spot, radius: 0.3 }],
    meshes: limb.build('swing-limb', materials).map(mesh => ({ mesh, within: 300, castsShadow: true })),
  };
}

// ---- 河邊的下水處：有人每天在這裡提水、洗東西、把划子推出去

export function createLandings(quality, materials) {
  const batch = new PropBatch();
  const solids = [];
  LANDINGS.forEach((river, i) => {
    const { water } = river;
    const put = options => atHeight(batch, river, options);
    for (let k = 0; k < 9; k++)
      put({ right: 11.4 - k * 0.55, up: water + 0.42 - (k < 2 ? 0 : 0.02 * jitter(i, k)), turn: 0.03 * jitter(k, i) })(
        box(0.5, 0.06, 1.5 + 0.12 * jitter(k, i + 9)),
        'driftwood',
        ['#a89274', '#9c886c', '#b39d7f'][k % 3],
      );
    for (const right of [10.8, 7.2])
      for (const forward of [-0.7, 0.7])
        put({ right, forward, up: water - 1.2 })(drum(0.07, 0.08, right < 8 && forward > 0 ? 2.5 : 1.65, 6), 'driftwood', '#7d6a55');
    // 划子
    const side = new THREE.Shape();
    [
      [-1.9, 0.4],
      [-1.3, -0.14],
      [1.2, -0.14],
      [2.0, 0.46],
      [1.86, 0.46],
      [1.15, -0.05],
      [-1.25, -0.05],
      [-1.78, 0.4],
    ].forEach(([x, y], k) => (k ? side.lineTo(x, y) : side.moveTo(x, y)));
    const boat = { right: 6.0, forward: 2.6 + i * 0.2, up: water, turn: Math.PI / 2 + 0.12 * jitter(i, 31) };
    put(boat)(new THREE.ExtrudeGeometry(side, { depth: 1.0, bevelEnabled: false }).translate(0, 0, -0.5), 'driftwood', '#94805f');
    for (const z of [-0.54, 0.48]) {
      const board = new THREE.Shape();
      [
        [-1.9, 0.44],
        [-1.3, -0.14],
        [1.2, -0.14],
        [2.0, 0.5],
        [1.0, 0.3],
        [-1.1, 0.3],
      ].forEach(([x, y], k) => (k ? board.lineTo(x, y) : board.moveTo(x, y)));
      put(boat)(
        new THREE.ExtrudeGeometry(board, { depth: 0.06, bevelEnabled: false }).translate(0, 0, z),
        'driftwood',
        ['#5f7f86', '#8a5a3f', '#6f7f5a', '#a08a5a'][i],
      );
    }
    put(boat)(box(0.26, 0.05, 1.0).translate(0, 0.2, 0), 'driftwood', '#a89274');
    // 桶子和一條忘了收的毛巾
    const top = offsetFrom(river, 12.6, -0.9);
    batch.add(drum(0.2, 0.16, 0.32, 10).translate(top.x, groundHeight(top.x, top.y), -top.y), 'wood', '#a08058');
    if (i % 2) put({ right: 7.2, forward: 0.7, up: water + 0.85 })(box(0.05, 0.42, 0.3), 'linen', ['#a8654f', '#8fa0a8'][i >> 1]);
    solids.push({ ...top, radius: 0.25 });
  });
  return { solids, meshes: nearOnly(quality.name === 'desktop' ? 520 : 260, all(batch, 'landings', materials, 1)) };
}

// ---- 最後一條繩子：攔住漂下來的東西

export function createCatchRope(quality, materials) {
  const batch = new PropBatch();
  const { half, water } = CATCH;
  const at = (right, up = 0) => {
    const p = offsetFrom(CATCH, right, 2.6 * (1 - (right / half) ** 2));
    return new THREE.Vector3(p.x, water + up, -p.y);
  };
  for (const side of [-1, 1]) {
    const p = offsetFrom(CATCH, side * (half + 0.9), 0);
    const ground = groundHeight(p.x, p.y);
    batch.add(drum(0.16, 0.2, 1.7, 8).translate(p.x, ground - 0.3, -p.y), 'driftwood', '#7d6a55');
    batch.add(beam(new THREE.Vector3(p.x, ground + 1.0, -p.y), at(side * half * 0.92, 0.06), 0.03), 'rope', ROPE);
  }
  const pieces = quality.name === 'phone' ? 14 : 26;
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [i, i + 1].map(k => (k / pieces - 0.5) * 2 * half * 0.92);
    batch.add(beam(at(a, 0.05), at(b, 0.05), 0.03, { sides: 5 }), 'rope', ROPE);
    if (i % 2) batch.add(new THREE.SphereGeometry(0.13, 9, 7).scale(1, 0.8, 1).translate(...at(a, 0.04).toArray()), 'wood', '#c9a24c');
  }
  // 攔下來的：木板、一頂帽子、一只鞋、瓶子、半個籃子、一塊寫著字的牌子
  const thing = (right, geometry, material, color, up = 0) => {
    const p = at(right, up);
    batch.add(geometry.translate(p.x + CATCH.tx * -0.35, p.y, p.z + CATCH.ty * 0.35), material, color);
  };
  thing(-7.4, box(1.7, 0.06, 0.24).rotateY(0.4), 'driftwood', '#a89274');
  thing(-6.7, box(1.2, 0.05, 0.2).rotateY(-0.3), 'driftwood', '#9c886c', 0.02);
  thing(-4.1, drum(0.22, 0.23, 0.014, 16), 'straw', '#c9a868', 0.03);
  thing(-4.1, drum(0.1, 0.12, 0.1, 12), 'straw', '#c9a868', 0.03);
  thing(-1.6, new THREE.SphereGeometry(0.12, 9, 6).scale(1.25, 0.6, 0.55).rotateY(0.8), 'leather', '#6b4c33', 0.02);
  thing(1.2, drum(0.05, 0.05, 0.2, 9).rotateZ(1.3), 'plain', '#5f7f78', 0.04);
  thing(3.3, drum(0.2, 0.15, 0.16, 12).rotateX(1.0), 'straw', '#b8955a', 0.05);
  thing(5.0, box(0.5, 0.3, 0.03).rotateX(-1.35).rotateY(0.5), 'wood', '#d2ba93', 0.03);
  thing(6.6, box(2.2, 0.07, 0.2).rotateY(0.15), 'driftwood', '#b39d7f');
  for (let i = 0; i < 40; i++)
    thing(
      -8.5 + 17 * hash(i, 1141),
      new THREE.SphereGeometry(0.05, 5, 3).scale(1.6, 0.2, 1).rotateY(i),
      'leaf',
      i % 3 ? '#8f9a52' : '#b0894a',
      0.01,
    );
  // 岸上：一根長鉤、一排晾著的、撈起來的東西
  const post = offsetFrom(CATCH, half + 3.6, -1.5);
  const bank = beside(batch, { ...post, tx: CATCH.tx, ty: CATCH.ty }, {});
  for (const z of [-1.8, 1.8]) bank(drum(0.04, 0.05, 1.5, 6).translate(0, 0, z), 'wood', DARK_WOOD);
  bank(new THREE.CylinderGeometry(0.025, 0.025, 3.8, 6).rotateX(Math.PI / 2).translate(0, 1.4, 0), 'wood', WOOD);
  bank(box(0.02, 0.6, 0.5).translate(0, 0.78, -1.1), 'linen', '#8fa0a8');
  bank(box(0.02, 0.8, 0.7).translate(0, 0.58, -0.2), 'linen', '#a8654f');
  for (const z of [0.7, 0.95])
    bank(new THREE.SphereGeometry(0.12, 9, 6).scale(0.55, 0.6, 1.25).translate(0, 1.28, z), 'leather', '#5a4030');
  return { solids: [{ ...post, radius: 0.5 }], meshes: faded(quality, all(batch, 'catch-rope', materials, 0.7)) };
}

// ---- 河沒有了：水從世界的邊緣翻出去，往下掉，掉到看不見

export function createFalls(quality, materials, uniforms) {
  const across = quality.name === 'phone' ? 6 : 12;
  const down = quality.name === 'phone' ? 14 : 26;
  const half = 10;
  const positions = [];
  const uvs = [];
  const index = [];
  for (let k = 0; k <= down; k++) {
    const t = (k / down) * 5.2; // 秒
    const out = 1.9 * t;
    const drop = 3.1 * t * t + 0.15 * t;
    for (let i = 0; i <= across; i++) {
      const side = (i / across) * 2 - 1;
      const wide = half * (1 + 0.06 * t);
      const p = offsetFrom(MOUTH, side * wide, out - 1.2 + 0.5 * Math.sin(i * 1.9) * Math.min(1, t));
      positions.push(p.x, MOUTH.water - 0.04 - drop + 0.25 * Math.sin(i * 2.7) * Math.min(1, t), -p.y);
      uvs.push(side * 0.96, 40 + out + drop * 0.9);
    }
    if (!k) continue;
    for (let i = 0; i < across; i++) {
      const a = k * (across + 1) + i;
      const b = a - across - 1;
      index.push(b, a, b + 1, b + 1, a, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  const water = createWater(geometry, 'falls', uniforms, { flow: 9, tint: '#9fb6b8', shine: 1.1, halfWidth: half });
  // 河口的石頭，被水磨圓了
  const batch = new PropBatch();
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const p = offsetFrom(MOUTH, side * (8.6 + 4 * hash(i, 1151)), -1.5 - 9 * hash(i, 1152));
    batch.add(rock(0.7 + 1.1 * hash(i, 1153), i + 200, { flatness: 0.75 }).translate(p.x, MOUTH.water + 0.1, -p.y), 'rock', '#8f897c');
  }
  // 面對河口的長椅，椅背被風吹得發白
  bench(beside(batch, SPOTS.fall, { turn: Math.PI }), { length: 1.8, back: true });
  return {
    solids: [{ ...SPOTS.fall, radius: 0.7 }],
    meshes: [{ mesh: water, within: 1500, castsShadow: false }, ...faded(quality, all(batch, 'falls-rocks', materials, 3))],
  };
}

// ---- 望臺：一座石頭的半圓，伸出世界的邊

export function createTerrace(quality, materials) {
  const batch = new PropBatch();
  const isFine = isFineOn(quality);
  const { radius } = TERRACE;
  const put = ({ height = 0, ...options }) => atHeight(batch, TERRACE, { ...options, up: TERRACE_TOP + height });
  const sides = isFine ? 56 : 28;
  put({ height: -1.6 })(new THREE.CylinderGeometry(radius, radius - 0.3, 1.56, sides).translate(0, 0.78, 0), 'stone', STONE);
  // 石裙：只有靠陸地的那一邊。圓柱的角度從往回的方向量起
  const fall = APRON.slope * APRON.reach;
  const half = Math.PI - APRON.wide;
  put({ height: -0.05 - fall })(
    new THREE.CylinderGeometry(radius - 0.25, radius + APRON.reach, fall, sides, 1, true, -half, half * 2).translate(0, fall / 2, 0),
    'stone',
    STONE,
  );
  put({ height: -0.05 })(new THREE.CylinderGeometry(radius - 0.9, radius - 0.9, 0.07, sides), 'rock', '#c4beb0');
  put({ height: -0.04 })(
    new THREE.RingGeometry(radius * 0.52, radius * 0.55, sides).rotateX(-Math.PI / 2).translate(0, 0.045, 0),
    'rock',
    '#a9a294',
  );
  // 底下一層一層收進去，像倒過來的碗
  let top = -1.6;
  [
    [radius - 0.8, radius - 5, 4.5],
    [radius - 5.4, radius - 11, 6],
    [radius - 11.6, radius - 18, 8],
  ].forEach(([wide, narrow, tall], i) => {
    put({ height: top - tall })(
      new THREE.CylinderGeometry(wide, narrow, tall, sides).translate(0, tall / 2, 0),
      'stone',
      ['#aca596', '#9a9487', '#8a857a'][i],
    );
    top -= tall;
  });
  // 欄杆：只圍外面那一半多一點
  const posts = isFine ? 30 : 18;
  const reach = 1.92; // 從正前方往兩邊各幾弧度
  const at = (angle, r) => ({ right: Math.sin(angle) * r, forward: Math.cos(angle) * r });
  for (let i = 0; i <= posts; i++) {
    const angle = lerp(-reach, reach, i / posts);
    put({ ...at(angle, radius - 0.55), turn: -angle })(box(0.36, 1.0, 0.36), 'stone', STONE);
    put({ ...at(angle, radius - 0.55), height: 1.0, turn: -angle })(box(0.46, 0.12, 0.46), 'stone', STONE_DARK);
    if (i === posts) break;
    const middle = lerp(-reach, reach, (i + 0.5) / posts);
    const long = (radius - 0.55) * ((2 * reach) / posts);
    put({ ...at(middle, radius - 0.55), height: 0.82, turn: -middle })(box(long, 0.15, 0.26), 'stone', STONE_DARK);
    for (let k = -1; k <= 1; k++)
      put({ ...at(middle + (k * 0.27 * long) / radius, radius - 0.55), turn: -middle })(
        drum(0.07, 0.1, 0.84, isFine ? 8 : 5),
        'stone',
        '#c9c2b3',
      );
  }
  for (const angle of [-0.75, 0, 0.75]) {
    const seat = put({ ...at(angle, radius - 4.6), turn: -angle });
    seat(box(2.3, 0.44, 0.55), 'stone', '#b1aa9b');
    seat(seatMark(2.1, 0.44, { isTwoSided: true }), 'seat');
  }
  return {
    solids: [-0.75, 0, 0.75].flatMap(angle =>
      [-0.7, 0.7].map(along => ({
        ...offsetFrom(
          TERRACE,
          Math.sin(angle) * (radius - 4.6) + along * Math.cos(angle),
          Math.cos(angle) * (radius - 4.6) - along * Math.sin(angle),
        ),
        radius: 0.42,
      })),
    ),
    meshes: faded(quality, all(batch, 'terrace', materials, 8)),
  };
}

// ---- 街燈

export function createLamps({ batch, glow }) {
  const solids = [];
  for (const [stop, forward, right] of STREET_LAMPS) {
    const spot = besideRoad(STOP_AT[stop] + forward, right);
    const height = floorHeight(spot.x, spot.y) - groundHeight(spot.x, spot.y);
    const lamp = lampPost(beside(batch, spot, { height, turn: Math.PI / 2 }));
    glow.add(placeAt(spot, box(0.2, 0.27, 0.2).translate(lamp.x, lamp.y, 0), { height, turn: Math.PI / 2 }), 'glow', '#ffc977');
    solids.push({ x: spot.x, y: spot.y, radius: 0.14 });
  }
  return { solids, meshes: [] };
}
