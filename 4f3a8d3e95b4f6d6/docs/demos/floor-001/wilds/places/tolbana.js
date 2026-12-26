// 托爾巴納：白牆的風車、灰石板的房子、噴水池、半圓會場。北門邊一排提燈，少了幾盞就有幾個人還在塔裡。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { rememberStop } from '../view/approaches.js';
import { hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { awning, barrel, bench, clothesline, crate, sack, table } from './fittings.js';
import { floorHeight } from './floors.js';
import { buildVillageLightly } from './house-groups.js';
import { buildHouse } from './houses.js';
import { PropBatch, box, cone, drum, offsetFrom, placeAt, rock } from './prop-batch.js';
import {
  FARM_HOUSES,
  FOUNTAIN,
  HOUSES,
  LAMP_RACK,
  MILLS,
  NORTH_GATE,
  SOUTH_GATE,
  SPAN,
  SPRINGS,
  TABLE,
  THEATRE,
  atDoorOf,
} from './tolbana-plan.js';
import { seatMark } from './seats.js';
import { createPool } from './water.js';
import { createWindmill } from './windmill.js';

const STONE = '#c9c2b3';
const STONE_DARK = '#aaa395';
const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const SQUARE = { centre: { x: 569, y: 3034 }, reach: 48 }; // 廣場和四周的店：東西散得開，不用外接球量
const SQUARE_WITHIN = { laptop: 36, phone: 16 }; // 輕的裝置：離這一圈多遠，桌椅、麵粉袋、曬的衣服就不畫
export const HOOKS = 24; // 架子上有幾個鉤子
export const EMPTY_HOOKS = [3, 8, 9, 14, 17, 20, 22]; // 今天早上借走、還沒有回來的

const all = (batch, name, materials, tall, within) =>
  batch.build(name, materials).map(mesh => ({ mesh, ...(within ? { within } : { tall }), castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
function inFrontOf(batch, name, out, side, { turn = 0, lift = 0 } = {}) {
  const at = atDoorOf(name, out, side);
  const height = floorHeight(at.x, at.y) + lift;
  return (geometry, material, color, variation) =>
    batch.add(geometry.rotateY(at.turn + turn).translate(at.x, height, -at.y), material, color, variation);
}

// 噴水池：池緣寬得可以站人，中間一根柱子頂著一個淺盤
function addFountain(batch, solids, low) {
  const spot = FOUNTAIN;
  const put = beside(batch, spot, {});
  const { radius } = spot;
  const sides = low ? 14 : 28;
  const ring = [
    [radius - 0.62, -0.2],
    [radius - 0.62, 0.52],
    [radius - 0.55, 0.62],
    [radius + 0.06, 0.62],
    [radius + 0.1, 0.5],
    [radius, 0.42],
    [radius, -0.2],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  put(new THREE.LatheGeometry(ring, sides), 'stone', STONE);
  const column = [
    [0.55, 0],
    [0.42, 0.3],
    [0.26, 0.6],
    [0.24, 1.35],
    [0.4, 1.5],
    [1.15, 1.72],
    [1.22, 1.86],
    [1.05, 1.84],
    [0.2, 1.62],
    [0.12, 2.2],
    [0, 2.25],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  put(new THREE.LatheGeometry(column, low ? 10 : 18), 'stone', '#d6d0c2');
  solids.push({ x: spot.x, y: spot.y, radius: radius + 0.15 });
}

// 半圓會場：一圈一圈的石階，和倒扣的碗剛好相反
function addTheatre(batch, glow, solids, low) {
  const { x, y, facing, inner, run, rise, tiers } = THEATRE;
  const ground = groundHeight(x, y);
  const put = (geometry, material, color, variation) => batch.add(geometry.translate(x, ground, -y), material, color, variation);
  const middle = facing + Math.PI;
  for (let tier = 0; tier < tiers; tier++) {
    const shape = new THREE.Shape();
    const [from, to] = [inner + tier * run, inner + (tier + 1) * run];
    shape.absarc(0, 0, to, middle - SPAN, middle + SPAN, false);
    shape.absarc(0, 0, from, middle + SPAN, middle - SPAN, true);
    const step = new THREE.ExtrudeGeometry(shape, { depth: (tier + 1) * rise + 0.4, bevelEnabled: false, curveSegments: low ? 7 : 22 });
    put(step.rotateX(-Math.PI / 2).translate(0, -0.4, 0), 'stone', tier % 2 ? STONE : '#d3ccbe', 0.08);
    // 每一階的前緣都能坐，腳踩在下一階
    const away = from + 0.24;
    for (let i = 0, count = Math.floor((2 * SPAN * away) / 0.8); i < count; i++) {
      const angle = middle + ((i + 0.5) / count - 0.5) * 2 * SPAN;
      const mark = seatMark(0.5, (tier + 1) * rise).rotateY(angle - Math.PI / 2);
      put(mark.translate(Math.cos(angle) * away, 0, -Math.sin(angle) * away), 'seat');
    }
  }
  // 圓形的地面，中間一塊站著講話的石板
  put(drum(inner - 0.2, inner, 0.1, low ? 16 : 32).translate(0, 0, 0), 'stone', '#b5ae9f');
  put(drum(1.0, 1.05, 0.16, 16).translate(Math.cos(facing) * 1.4, 0.04, -Math.sin(facing) * 1.4), 'stone', '#d6d0c2');
  // 開會時點的兩盆火
  for (const side of [-1, 1]) {
    const bowl = { x: x + 1.2, y: y + side * 4.1, tx: 0, ty: 1 };
    beside(batch, bowl, { height: -0.05 })(drum(0.1, 0.16, 0.95, 7), 'stone', STONE_DARK);
    beside(batch, bowl, { height: 0.88 })(drum(0.42, 0.24, 0.26, 10), 'plain', '#3f3a35');
    glow.add(placeAt(bowl, new THREE.SphereGeometry(0.32, 9, 6).scale(1, 0.75, 1), { height: 1.2 }), 'glow', '#ffab5a');
    solids.push({ x: bowl.x, y: bowl.y, radius: 0.35 });
  }
  // 牌子：「開會中，請小聲。」
  const sign = { x: x + 5.6, y: y - 7.4, tx: 0, ty: 1 };
  for (const right of [-0.55, 0.55]) beside(batch, sign, { right, height: -0.1 })(drum(0.04, 0.05, 1.5, 6), 'wood', DARK_WOOD);
  beside(batch, sign, { height: 0.9, turn: -1.1 })(box(1.5, 0.55, 0.06), 'wood', '#d8c19a');
  solids.push({ x: sign.x, y: sign.y, radius: 0.5 });
}

// 兩根石柱、一道橫樑、兩邊各一小段矮牆
function addGate(batch, glow, solids, spot, low) {
  const put = options => beside(batch, spot, options);
  for (const side of [-1, 1]) {
    put({ right: side * 3.4, height: -0.3 })(box(1.3, 5.4, 1.3), 'stone', STONE);
    put({ right: side * 3.4, height: 5.1 })(box(1.6, 0.3, 1.6), 'stone', STONE_DARK);
    put({ right: side * 3.4, height: 5.4 })(cone(1.15, 1.1, 4).rotateY(Math.PI / 4), 'roof', '#a85c46');
    for (let i = 0; i < (low ? 3 : 6); i++) {
      put({ right: side * (5.4 + i * 2.7), forward: -0.25 * i * i * 0.4, height: -0.4, turn: side * i * 0.05 })(
        box(2.8, 1.9 - 0.12 * i, 0.55),
        'stone',
        i % 2 ? STONE : STONE_DARK,
      );
      solids.push({ ...offsetFrom(spot, side * (5.4 + i * 2.7), -0.1 * i * i), radius: 1.35 });
    }
    solids.push({ ...offsetFrom(spot, side * 3.4, 0), radius: 0.95 });
    glow.add(placeAt(spot, box(0.24, 0.34, 0.24), { right: side * 2.5, height: 3.4, forward: -0.6 }), 'glow', '#ffc977');
  }
  put({ height: 4.3 })(box(7.0, 0.5, 0.6), 'wood', DARK_WOOD);
}

// 提燈架：兩排鉤子。每個進塔的人拿一盞走
function addLampRack(batch, glow, solids, sides) {
  const spot = LAMP_RACK;
  const put = options => beside(batch, spot, options);
  for (const forward of [-2.1, 0, 2.1]) put({ forward, height: -0.2 })(drum(0.06, 0.08, 2.3, 6), 'wood', DARK_WOOD);
  for (const height of [1.95, 1.2]) put({ height })(box(0.1, 0.09, 4.6), 'wood', WOOD);
  put({ height: 2.1 })(new THREE.BoxGeometry(0.9, 0.05, 4.9).rotateZ(0.2), 'roof', '#a85c46');
  for (let i = 0; i < HOOKS; i++) {
    const forward = -2.0 + (i % 12) * 0.364;
    const height = i < 12 ? 1.95 : 1.2;
    const isEmpty = EMPTY_HOOKS.includes(i);
    if (isEmpty || sides > 4) put({ forward, height: height - 0.07 })(box(0.02, 0.08, 0.02), 'plain', '#2f2b27'); // 掛著燈的鉤子，小螢幕上看不到
    if (isEmpty) continue;
    put({ forward, height: height - 0.4 })(drum(0.055, 0.07, 0.05, sides), 'plain', '#3b3733');
    put({ forward, height: height - 0.18 })(cone(0.08, 0.08, sides), 'plain', '#3b3733');
    put({ forward, height: height - 0.35 })(drum(0.045, 0.05, 0.17, sides), 'plain', '#d9c79a', 0);
    glow.add(placeAt(spot, drum(0.05, 0.055, 0.17, sides), { forward, height: height - 0.35 }), 'glow', '#ffd38a');
  }
  solids.push({ ...offsetFrom(spot, 0, -1.4), radius: 0.7 }, { ...offsetFrom(spot, 0, 1.4), radius: 0.7 });
}

// 到處都有的泉：石縫裡流出來，接在半個石盆裡
function addSprings(batch, solids) {
  SPRINGS.forEach((at, i) => {
    const spot = { ...at, tx: Math.cos(i * 2), ty: Math.sin(i * 2) };
    const put = options => beside(batch, spot, options);
    put({ height: -0.2, forward: -0.5 })(box(1.5, 1.7, 0.5), 'stone', STONE);
    put({ height: 1.0, forward: -0.18 })(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 7).rotateX(Math.PI / 2), 'plain', '#6b6f6d');
    put({ height: -0.05, forward: 0.15 })(drum(0.62, 0.5, 0.55, 12), 'stone', STONE_DARK);
    put({ height: 0.5, forward: 0.15 })(drum(0.52, 0.52, 0.012, 12), 'plain', '#7fa7a6', 0);
    put({ height: 0.5, forward: 0.0 })(drum(0.018, 0.03, 0.5, 5), 'plain', '#cfe4e4', 0);
    solids.push({ x: spot.x, y: spot.y, radius: 0.85 });
  });
}

// within：從隔壁的路段看過來時，輕的裝置走遠了就不畫
export function createTolbana(quality, materials, uniforms, { within = 0, hasFarm = true } = {}) {
  const low = quality.name !== 'desktop';
  const batch = new PropBatch();
  const small = new PropBatch(); // 廣場一帶
  const atGate = new PropBatch(); // 北門一帶：離廣場九十公尺，分開才收得掉
  const glow = new PropBatch();
  const solids = [];
  const houses = hasFarm ? [...HOUSES, ...FARM_HOUSES] : HOUSES;
  // 輕的裝置分組畫；桌機每一間都是立體的門窗
  const light = low ? buildVillageLightly(houses, quality, materials, 'tolbana-houses', 44) : null;
  const chimneys = light?.chimneys ?? houses.map(house => buildHouse(batch, glow, house)).filter(Boolean);
  const mills = MILLS.map(mill => createWindmill(batch, glow, mill, materials, { low, id: mill.id }));
  solids.push(...mills.map(({ solid }) => solid));
  [FOUNTAIN, ...SPRINGS].forEach(rememberStop);
  addFountain(batch, solids, low);
  addTheatre(batch, glow, solids, low);
  addGate(batch, glow, solids, SOUTH_GATE, low);
  addGate(batch, glow, solids, NORTH_GATE, low);
  addLampRack(atGate, glow, solids, quality.name === 'phone' ? 4 : 6);
  addSprings(small, solids);

  // 廣場的桌子：四個座位
  table(beside(small, TABLE, { height: 0 }), { width: 2.0, depth: 0.85 });
  for (const side of [-0.95, 0.95]) bench(beside(small, TABLE, { forward: side }), { length: 1.9 });
  solids.push({ x: TABLE.x, y: TABLE.y, radius: 0.95 });
  for (const angle of [0.5, 2.6, 4.4]) {
    const at = {
      x: FOUNTAIN.x + Math.cos(angle) * 6.4,
      y: FOUNTAIN.y + Math.sin(angle) * 6.4,
      tx: Math.cos(angle),
      ty: Math.sin(angle),
    };
    bench(beside(small, at, {}), { length: 1.8, back: true });
    solids.push({ x: at.x, y: at.y, radius: 0.6 });
  }
  // 廣場四角的燈
  for (const angle of [0.75, 2.35, 3.9, 5.45]) {
    const spot = { x: FOUNTAIN.x + Math.cos(angle) * 10.5, y: FOUNTAIN.y + Math.sin(angle) * 10.5, tx: 0, ty: 1 };
    small.add(placeAt(spot, drum(0.06, 0.09, 3.1, 7)), 'wood', DARK_WOOD);
    glow.add(placeAt(spot, box(0.28, 0.36, 0.28), { height: 3.05 }), 'glow', '#ffc977');
    solids.push({ x: spot.x, y: spot.y, radius: 0.16 });
  }
  // 麵包店：架子上一排黑麵包，牆邊七袋麵粉，最外面那一袋綁著紅繩子
  awning(inFrontOf(small, 'bakery', 0.15, 0, { lift: 0 }), { width: 4.2, reach: 1.9, height: 2.6, color: '#a8563f' });
  table(inFrontOf(small, 'bakery', 1.1, -1.9), { width: 2.0, depth: 0.7 });
  for (let i = 0; i < 9; i++)
    inFrontOf(small, 'bakery', 1.0 + 0.2 * (i % 2), -2.7 + i * 0.2, { lift: 0.8, turn: 0.4 * hash(i, 881) })(
      rock(0.12, i, { flatness: 0.7, detail: low ? 0 : 1 }),
      'bread',
      i % 3 ? '#4f3726' : '#5d4230',
    );
  for (let i = 0; i < 7; i++) sack(inFrontOf(small, 'bakery', 0.5 + 0.35 * (i % 2), 1.7 + i * 0.42), i % 2 ? '#e4dac3' : '#d9cdb2', i);
  inFrontOf(small, 'bakery', 0.5, 4.22, { lift: 0.44 })(
    new THREE.TorusGeometry(0.09, 0.02, 5, 12).rotateX(Math.PI / 2),
    'plain',
    '#b23a2e',
  );
  // 店面前的零碎
  crate(inFrontOf(atGate, 'store', 1.0, 1.9), 0.6, WOOD);
  crate(inFrontOf(atGate, 'store', 1.0, 2.6), 0.5, WOOD);
  barrel(inFrontOf(small, 'inn-lark', 1.0, 3.2));
  bench(inFrontOf(small, 'inn-lark', 0.95, -2.2), { length: 1.8 });
  bench(inFrontOf(small, 'inn-well', 0.95, 2.0), { length: 1.8 });
  barrel(inFrontOf(atGate, 'inn-gate', 1.0, -2.6));
  for (let i = 0; i < 5; i++) sack(inFrontOf(small, 'granary', 0.8, -2.6 + i * 0.62), '#e4dac3', i + 9);
  clothesline(beside(small, { x: 611, y: 3003, tx: 0.4, ty: 0.9 }, {}), {
    length: 5,
    colors: ['#8fa0a8', '#e0d8c6', '#a8654f', '#d9cfb8'],
  });
  clothesline(beside(small, { x: 512, y: 3071, tx: 1, ty: 0.2 }, {}), { length: 5, colors: ['#d9cfb8', '#5f7068', '#c9b48e'] });
  const pool = createPool(FOUNTAIN, FOUNTAIN.radius - 0.55, groundHeight(FOUNTAIN.x, FOUNTAIN.y) + 0.46, uniforms, { isRound: true });

  return {
    chimneys,
    mills,
    solids: [
      ...solids,
      ...houses.flatMap(({ x, y, turn, width, depth }) => {
        const along = Math.max(0, (depth - width) / 2) + 0.6;
        return [-1, 1].map(side => ({ x: x + side * along * Math.sin(turn), y: y - side * along * Math.cos(turn), radius: width / 2 }));
      }),
    ],
    meshes: [
      ...all(batch, 'tolbana', materials, 9),
      ...(light?.meshes ?? []),
      ...all(small, 'tolbana-things', materials, 1.8, low ? SQUARE_WITHIN[quality.name] : 0).map(entry => (low ? { ...entry, ...SQUARE } : entry)),
      ...all(atGate, 'tolbana-gate-things', materials, 1.8, quality.name === 'phone' ? Math.min(within, 60) : low ? within : 0),
      ...glow.build('tolbana-lamps', materials).map(mesh => ({ mesh, tall: 8 })),
      ...mills.filter(({ sails }) => sails).map(({ sails, sail }) => ({ mesh: sails, tall: sail, castsShadow: true })),
      { mesh: pool, tall: 2 },
    ],
  };
}

// 風多大就轉多快。大的慢，小的快
export function turnMills(mills, dt, wind) {
  for (const { sails, sail } of mills) if (sails) sails.rotation.z -= dt * wind * (5.2 / sail);
}
