// 谷口村：石屋、屋頂上長著草、一口冰冷的泉、一排牛鈴、蓋了一半就住滿貓的乳酪窖。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { barrel, bench, crate, table } from './fittings.js';
import { floorHeight } from './floors.js';
import { buildVillageLightly } from './house-groups.js';
import { buildHouse } from './houses.js';
import { PropBatch, box, drum, offsetFrom, onGround, placeAt, rock } from './prop-batch.js';
import { BELLS, CELLAR, CENTRE, HOUSES, SPRING, atDoorOf } from './valley-plan.js';
import { createPool } from './water.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const STONE = '#b7b0a2';
const CAT_COATS = ['#3a332e', '#b9773f', '#d9d2c4', '#7d766c', '#2b2725', '#c08a55', '#8a7a68'];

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

// 泉：石槽接著從石縫流出來的水，槽裡泡著一罐罐奶油
function addSpring(batch, solids) {
  const spot = { ...SPRING, tx: 0, ty: 1 };
  const put = options => beside(batch, spot, options);
  for (const [right, forward, w, d] of [
    [0, -1.15, 5.2, 0.32],
    [0, 1.15, 5.2, 0.32],
    [-2.6, 0, 0.32, 2.6],
    [2.6, 0, 0.32, 2.6],
  ]) {
    put({ right, forward, height: -0.1 })(box(w, 0.75, d), 'stone', STONE);
  }
  for (let i = 0; i < 9; i++)
    put({ right: 3.1 + 0.8 * hash(i, 751), forward: -1 + 0.28 * i, height: 0.1 + 0.2 * (i % 3) })(
      rock(0.45 + 0.3 * hash(i, 752), i, { flatness: 0.8 }),
      'plain',
      i % 2 ? '#9a958a' : '#8b887e',
    );
  put({ right: 2.75, height: 0.82 })(box(0.8, 0.07, 0.24), 'wood', DARK_WOOD);
  for (let i = 0; i < 11; i++) {
    const place = put({ right: -2.1 + (i % 6) * 0.68 + 0.1 * hash(i, 753), forward: i < 6 ? -0.45 : 0.45, height: 0.14 });
    place(
      new THREE.LatheGeometry(
        [
          [0.02, 0],
          [0.15, 0.02],
          [0.18, 0.2],
          [0.13, 0.33],
          [0.15, 0.36],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        10,
      ),
      'plain',
      i % 3 ? '#8f6b4a' : '#6f7f86',
    );
    place(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 10).translate(0, 0.37, 0), 'plain', '#e6dcc4');
  }
  for (const right of [-1.8, 0, 1.8]) solids.push({ ...offsetFrom(spot, right, 0), radius: 1.35 });
}

// 牛鈴架：五個鈴從大到小，整點自己響
function addBells(batch, solids) {
  const spot = { ...BELLS, tx: 0.6, ty: 0.8 };
  const put = options => beside(batch, spot, options);
  for (const right of [-1.7, 1.7]) put({ right, height: -0.2 })(drum(0.09, 0.12, 2.9, 8), 'wood', WOOD);
  put({ height: 2.45 })(new THREE.CylinderGeometry(0.07, 0.07, 3.9, 7).rotateZ(Math.PI / 2), 'wood', DARK_WOOD);
  put({ height: 2.72 })(new THREE.BoxGeometry(4.2, 0.07, 0.75).rotateX(0.35), 'wood', '#8f7a62');
  for (let i = 0; i < 5; i++) {
    const size = 1 - i * 0.14;
    const profile = [
      [0.03, 0.42],
      [0.13, 0.4],
      [0.17, 0.1],
      [0.21, 0],
      [0.16, 0],
    ].map(([r, h]) => new THREE.Vector2(r * size, h * size));
    put({ right: -1.25 + i * 0.62, height: 2.3 - 0.42 * size })(
      new THREE.LatheGeometry(profile, 12),
      'plain',
      i % 2 ? '#a5873f' : '#8f7434',
    );
    put({ right: -1.25 + i * 0.62, height: 2.28 })(drum(0.012, 0.012, 0.16, 4), 'plain', '#5a3d28');
  }
  for (const right of [-1.7, 1.7]) solids.push({ ...offsetFrom(spot, right, 0), radius: 0.2 });
}

// 坐著或趴著的貓：從背後看是一顆梨
function addCat(batch, at, height, coat, turn, isLoaf) {
  const put = (geometry, color = coat) => batch.add(geometry.rotateY(turn).translate(at.x, height, -at.y), 'plain', color, 0.15);
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const geometry = new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(x, y, z);
    geometry.userData.isSmooth = true;
    return geometry;
  };
  if (isLoaf) put(ball(0.13, 0, 0.1, 0, 0.95, 0.75, 1.5));
  else {
    put(ball(0.115, 0, 0.1, -0.03, 1, 1, 1.05));
    put(ball(0.085, 0, 0.23, 0.04, 0.9, 1.35, 0.9));
    for (const x of [-0.035, 0.035]) put(drum(0.016, 0.02, 0.18, 5).translate(x, 0, 0.1));
  }
  const [headY, headZ] = isLoaf ? [0.21, 0.18] : [0.37, 0.09];
  put(ball(0.066, 0, headY, headZ, 1.05, 0.92, 0.95));
  put(ball(0.026, 0, headY - 0.02, headZ + 0.056, 1.2, 0.8, 0.8), '#e6dccb');
  for (const side of [-1, 1]) {
    put(new THREE.ConeGeometry(0.026, 0.055, 4).translate(side * 0.038, headY + 0.07, headZ - 0.005));
    put(ball(0.0095, side * 0.026, headY + 0.012, headZ + 0.056, 0.8, 1, 0.6), '#c9c04a');
  }
  put(new THREE.TorusGeometry(0.12, 0.02, 5, 14, 3.4).rotateX(Math.PI / 2).translate(0.02, 0.025, -0.05));
}

// 乳酪窖：四面石牆砌到肩膀高就停了。石縫裡、牆頭上、門口都是貓
function addCellar(batch, cats, solids) {
  const put = options => beside(batch, CELLAR, options);
  const walls = [
    [0, 4.4, 7.4, 0.55],
    [0, -4.4, 7.4, 0.55],
    [-3.6, 0, 0.55, 8.4],
  ];
  for (const [right, forward, w, d] of walls) put({ right, forward, height: -0.4 })(box(w, 1.8, d), 'stone', STONE);
  for (const forward of [-2.9, 2.9]) put({ right: 3.6, forward, height: -0.4 })(box(0.55, 1.8, 2.7), 'stone', STONE);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 4.4 : -4.4;
    put({ right: -3.2 + (i >> 1) * 0.9, forward: side, height: 1.36 })(
      box(0.5 + 0.3 * hash(i, 761), 0.16 + 0.24 * hash(i, 762), 0.5),
      'stone',
      i % 3 ? '#a8a195' : STONE,
    );
  }
  // 沒用上的石頭和樑，堆在旁邊；兩層架子上已經擺了三輪乳酪
  for (let i = 0; i < 12; i++)
    put({ right: 5.4 + 0.9 * hash(i, 763), forward: -4 + 0.5 * i, height: 0.08 })(
      box(0.6, 0.35, 0.45).rotateY(hash(i, 764)),
      'stone',
      STONE,
    );
  for (let i = 0; i < 4; i++)
    put({ right: 1.2, forward: -2.6 + i * 0.3, height: 0.05 + 0.2 * (i % 2) })(box(4.6, 0.18, 0.2), 'wood', DARK_WOOD);
  for (const up of [0.5, 1.05]) put({ right: -2.7, forward: 0.6, height: up })(box(0.75, 0.06, 4.4), 'wood', WOOD);
  for (const forward of [-1.4, 0.6, 2.6]) put({ right: -2.7, forward, height: 0 })(box(0.7, 1.35, 0.08), 'wood', DARK_WOOD);
  for (const [forward, up] of [
    [0, 0.56],
    [1.0, 0.56],
    [-0.6, 1.11],
  ])
    put({ right: -2.7, forward, height: up })(drum(0.27, 0.27, 0.15, 16), 'plain', '#d9b45a');
  const spots = [
    [-1.6, -4.4, 1.5, 0.4, false],
    [1.1, -4.4, 1.52, -0.3, true],
    [2.2, 4.4, 1.56, 2.6, false],
    [-2.7, 1.75, 1.11, 1.5, true],
    [0.4, 0.9, 0.0, 0.9, true],
    [3.2, 0.3, 0.0, 1.4, false],
    [-3.6, -1.6, 1.42, -1.4, false],
  ];
  const base = groundHeight(CELLAR.x, CELLAR.y);
  spots.forEach(([right, forward, up, turn, isLoaf], i) =>
    addCat(cats, offsetFrom(CELLAR, right, forward), (up ? base + up : base) + 0.02, CAT_COATS[i], turn, isLoaf),
  );
  for (const [right, forward, w, d] of walls) {
    const along = Math.max(w, d);
    for (let t = -along / 2 + 0.6; t <= along / 2 - 0.5; t += 1.2)
      solids.push({ ...offsetFrom(CELLAR, right + (w > d ? t : 0), forward + (w > d ? 0 : t)), radius: 0.62 });
  }
  for (const forward of [-3.6, -2.4, 2.4, 3.6]) solids.push({ ...offsetFrom(CELLAR, 3.6, forward), radius: 0.62 });
}

// within：從隔壁的路段看過來時，輕的裝置走遠了就不畫
export function createValleyVillage(quality, materials, uniforms, { within = 0 } = {}) {
  const low = quality.name !== 'desktop';
  const batch = new PropBatch();
  const small = new PropBatch();
  const cats = new PropBatch();
  const glow = new PropBatch();
  const solids = [];
  // 輕的裝置分組畫；桌機每一間都是立體的門窗
  const light = low ? buildVillageLightly(HOUSES, quality, materials, 'valley-houses') : null;
  const chimneys = light?.chimneys ?? HOUSES.map(house => buildHouse(batch, glow, house)).filter(Boolean);
  addSpring(batch, solids);
  addBells(batch, solids);
  addCellar(batch, cats, solids);

  // 奶油房門口：攪奶油的木桶、一排模子、晾著的布；牛棚的草料；旅店的長椅
  const churn = inFrontOf(small, 'dairy', 1.15, 1.5);
  churn(
    new THREE.LatheGeometry(
      [
        [0.02, 0],
        [0.24, 0],
        [0.19, 0.75],
        [0.2, 0.78],
        [0.02, 0.78],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      12,
    ),
    'wood',
    WOOD,
  );
  for (const h of [0.15, 0.6])
    churn(new THREE.TorusGeometry(0.232 - h * 0.05, 0.012, 4, 16).rotateX(Math.PI / 2).translate(0, h, 0), 'plain', '#55524c');
  churn(drum(0.016, 0.016, 1.05, 6).translate(0, 0.45, 0), 'wood', '#9a7a56');
  table(inFrontOf(small, 'dairy', 1.2, -1.6), { width: 1.7, depth: 0.7, color: WOOD });
  for (let i = 0; i < 5; i++)
    inFrontOf(small, 'dairy', 1.2, -2.2 + i * 0.3, { lift: 0.78 })(drum(0.07, 0.07, 0.07, 8), 'plain', '#e8d27a');
  barrel(inFrontOf(small, 'dairy', 1.0, 2.7), { radius: 0.27, height: 0.7 });
  for (let i = 0; i < 7; i++)
    inFrontOf(small, 'barn', 1.4 + (i % 2) * 0.8, -3.2 + (i % 4) * 0.55, { turn: i })(
      new THREE.IcosahedronGeometry(0.5, 1).scale(1.2, 0.7, 1),
      'plain',
      i % 2 ? '#c2a862' : '#b59a52',
      0.3,
    );
  inFrontOf(small, 'barn', 0.1, -1.5)(box(2.6, 2.9, 0.1), 'wood', '#6b5238');
  bench(inFrontOf(small, 'inn', 0.95, -1.8), { length: 1.8 });
  bench(inFrontOf(small, 'inn', 0.95, 1.8), { length: 1.8 });
  crate(inFrontOf(small, 'inn', 1.0, 3.2), 0.55, WOOD);
  for (const [name, out, side, radius] of [
    ['dairy', 1.15, 1.5, 0.35],
    ['dairy', 1.2, -1.6, 0.8],
    ['barn', 1.8, -2.4, 1.4],
  ])
    solids.push({ ...atDoorOf(name, out, side), radius });
  // 燈、柴堆、石牆
  for (const angle of [0.9, 2.05, 3.9, 5.6]) {
    const spot = { x: CENTRE.x + Math.cos(angle) * 13, y: CENTRE.y + Math.sin(angle) * 13, tx: 0, ty: 1 };
    small.add(placeAt(spot, drum(0.05, 0.075, 2.6, 6)), 'wood', DARK_WOOD);
    glow.add(placeAt(spot, box(0.24, 0.32, 0.24), { height: 2.55 }), 'glow', '#ffc977');
    solids.push({ x: spot.x, y: spot.y, radius: 0.16 });
  }
  for (let i = 0; i < (low ? 14 : 34); i++) {
    // 村子外圈一道矮石牆，斷斷續續
    const angle = 0.4 + (i / 34) * TAU * (low ? 2.4 : 1);
    const at = { x: CENTRE.x + Math.cos(angle) * 49, y: CENTRE.y + Math.sin(angle) * 49 };
    if (Math.sin(angle) < -0.86 || Math.sin(angle) > 0.93 || hash(i, 781) > 0.78) continue;
    const foot = onGround(at.x, at.y, 0.05);
    for (let k = 0; k < 5; k++)
      small.add(
        rock(0.42, i * 5 + k, { flatness: 0.6, detail: 0 }).translate(
          foot.x + (hash(i, k, 782) - 0.5) * 3.4,
          foot.y + 0.1 + 0.28 * (k % 2),
          foot.z + (hash(i, k, 783) - 0.5) * 1.6,
        ),
        'plain',
        k % 2 ? '#a39e92' : '#8f8b81',
      );
  }
  const water = createPool(SPRING, 1.05, groundHeight(SPRING.x, SPRING.y) + 0.48, uniforms);
  water.geometry.translate(-SPRING.x, 0, SPRING.y).scale(2.05, 1, 0.95).translate(SPRING.x, 0, -SPRING.y);
  water.geometry.computeBoundingSphere();
  water.material.uniforms.tint.value.set('#4a7580');
  return {
    chimneys,
    solids: [
      ...solids,
      ...HOUSES.flatMap(({ x, y, turn, width, depth }) => {
        const along = Math.max(0, (depth - width) / 2) + 0.6;
        return [-1, 1].map(side => ({ x: x + side * along * Math.sin(turn), y: y - side * along * Math.cos(turn), radius: width / 2 }));
      }),
    ],
    meshes: [
      ...all(batch, 'valley', materials, 8),
      ...(light?.meshes ?? []),
      ...all(small, 'valley-things', materials, 1.5, low ? within : 0),
      ...all(cats, 'cats', materials, 0.4),
      ...glow.build('valley-lamps', materials).map(mesh => ({ mesh, tall: 8 })),
      { mesh: water, tall: 1.6 },
    ],
  };
}
