// 霍倫卡到美黛，路上看得到的東西。一個地方一個函式，回傳 { solids, walls, meshes }。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash, wrapAngle } from '../../lib/math.js';
import { createWall } from '../../lib/walls.js';
import { bench, sack, table } from '../../places/fittings.js';
import { PropBatch, beam, box, drum, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { createPool } from '../../places/water.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const GREY_ROCK = '#8f8b81';

const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
// within：輕的兩檔，走近這麼多公尺才畫
const all = (batch, name, materials, tall, within) =>
  batch.build(name, materials).map(mesh => ({ mesh, ...(within ? { within } : { tall }), castsShadow: true }));

// ---- 採藥人的晾架：三排架子、一把把倒掛的藥草、一只一直冒煙的陶盆、一間靠樹搭的小棚

export const SMOKE_POT = offsetFrom(SPOTS.rack, 3.6, 1.8);

export function createRack(quality, materials) {
  const isFine = quality.name === 'desktop';
  const batch = new PropBatch();
  const { rack } = SPOTS;
  const herbs = ['#6f7f4a', '#8a8450', '#7a6a48', '#5f6f45', '#93865a'];
  for (let row = 0; row < 3; row++) {
    const right = -1.2 - row * 1.5;
    for (const forward of [-2.6, 0, 2.6])
      beside(batch, rack, { right, forward, height: -0.1 })(drum(0.04, 0.055, 1.95, 6), 'wood', DARK_WOOD);
    beside(batch, rack, { right, height: 1.76 })(new THREE.CylinderGeometry(0.028, 0.028, 5.6, 6).rotateX(Math.PI / 2), 'wood', WOOD);
    for (let k = 0; k < (isFine ? 13 : 8); k++) {
      const long = 0.34 + 0.22 * hash(row, k, 401);
      const bundle = new THREE.ConeGeometry(isFine ? 0.085 : 0.11, long, isFine ? 6 : 4).scale(1, 1, 0.8).translate(0, -long / 2, 0);
      const place = beside(batch, rack, { right, forward: -2.4 + (k * 4.8) / (isFine ? 12 : 7), height: 1.74, turn: k });
      place(bundle, 'plain', herbs[(k + row * 2) % herbs.length], 0.3);
      if (isFine) place(new THREE.TorusGeometry(0.03, 0.008, 4, 8).rotateX(Math.PI / 2).translate(0, -0.05, 0), 'plain', '#b59b6d');
    }
  }
  // 冒煙的陶盆
  const spot = { ...SMOKE_POT, tx: rack.tx, ty: rack.ty };
  batch.add(
    placeAt(
      spot,
      new THREE.LatheGeometry(
        [
          [0.05, 0],
          [0.22, 0.03],
          [0.3, 0.22],
          [0.26, 0.36],
          [0.22, 0.36],
          [0.25, 0.22],
          [0.05, 0.1],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        14,
      ),
    ),
    'plain',
    '#8a5a40',
  );
  batch.add(placeAt(spot, new THREE.CylinderGeometry(0.21, 0.21, 0.05, 12), { height: 0.27 }), 'ember', '#b5532a');
  for (let i = 0; i < 6; i++)
    batch.add(
      placeAt(spot, rock(0.14, i + 3), { right: Math.cos(i * 1.05) * 0.5, forward: Math.sin(i * 1.05) * 0.5 }),
      'plain',
      GREY_ROCK,
    );
  // 三個提得走的小煙籠，掛在架子頭
  for (let i = 0; i < 3; i++) {
    const at = { right: 0.5, forward: -2.6 + i * 0.42, height: 0.62 };
    beside(batch, rack, at)(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 9, 1, true), 'plain', '#4b423a');
    beside(batch, rack, at)(new THREE.TorusGeometry(0.09, 0.007, 4, 10, Math.PI).translate(0, 0.1, 0), 'plain', '#3b3733');
  }
  table(beside(batch, rack, { right: 0.5, forward: -2.2, turn: Math.PI / 2 }), { width: 1.4, depth: 0.55, height: 0.52 });
  // 小棚
  const hut = { right: -7.4, forward: 0.4 };
  for (const right of [-1.1, 1.1])
    for (const forward of [-1.3, 1.3])
      beside(batch, rack, { right: hut.right + right, forward: hut.forward + forward, height: -0.1 })(
        drum(0.06, 0.08, right > 0 ? 2.3 : 1.7, 6),
        'wood',
        DARK_WOOD,
      );
  beside(batch, rack, { ...hut, height: 1.95 })(new THREE.BoxGeometry(3.0, 0.1, 3.4).rotateZ(0.24), 'wood', '#a88d68');
  beside(batch, rack, { right: hut.right - 0.3, forward: hut.forward })(box(0.85, 0.36, 2.0), 'wood', WOOD);
  beside(batch, rack, { right: hut.right - 0.3, forward: hut.forward + 0.2, height: 0.36 })(box(0.8, 0.08, 1.4), 'plain', '#6f6a5a');
  for (let i = 0; i < 3; i++) sack(beside(batch, rack, { right: hut.right + 1, forward: hut.forward - 1 + i * 0.7 }), '#9c8a64', i + 5);
  return {
    solids: [
      { ...SMOKE_POT, radius: 0.45 },
      { ...offsetFrom(rack, 0.5, -2.2), radius: 0.7 },
      { ...offsetFrom(rack, hut.right, hut.forward), radius: 1.5 },
      ...[-1.2, -2.7, -4.2].flatMap(right => [-1.8, 0, 1.8].map(forward => ({ ...offsetFrom(rack, right, forward), radius: 0.42 }))),
    ],
    meshes: all(batch, 'rack', materials, 1.9, isFine ? 0 : 130),
  };
}

// ---- 舔鹽石：一大塊粉色的岩鹽，一層深一層淺。低的那一面被舔出三個光滑的凹窩。旁邊的樹樁上有靠過東西的磨痕

const SALT_BANDS = ['#cf9480', '#e0b5a3', '#d6a390', '#e8c6b7', '#c58571', '#dcae9b', '#e5bfae'];
export function createSaltLick(quality, materials) {
  const isFine = quality.name === 'desktop';
  const batch = new PropBatch();
  const { salt, stump } = SPOTS;
  const [around, layers] = isFine ? [44, 22] : quality.name === 'laptop' ? [26, 12] : [16, 8];
  const SIDE = Math.PI; // 朝著路的那一面
  // 被舔的地方：[哪個方向, 多高, 多大, 多深]
  const LICKS = [
    [SIDE + 0.1, 0.72, 0.5, 0.62],
    [SIDE + 1.0, 0.6, 0.42, 0.5],
    [SIDE - 0.75, 0.66, 0.4, 0.46],
  ];
  const at = (k, layer) => {
    const angle = (k / around) * TAU;
    const up = layer / layers;
    let reach = 1.42 * (1 - 0.72 * up ** 3.2) * (1 + 0.1 * Math.sin(angle * 2 + 1) + 0.06 * Math.sin(angle * 5 + up * 3));
    reach += 0.035 * Math.sin(up * 34 + 1.2 * Math.sin(angle * 2)); // 一層一層，風化得不一樣深
    let shine = 0;
    for (const [turn, high, wide, deep] of LICKS) {
      const away = Math.hypot(wrapAngle(angle - turn) * 1.2, (up * 1.45 - high) * 1.1) / wide;
      reach -= deep * Math.exp(-(away ** 2) * 1.6);
      shine = Math.max(shine, Math.exp(-(away ** 2) * 1.2));
    }
    return { point: [Math.cos(angle) * reach, 1.45 * up ** 0.92, -Math.sin(angle) * reach], shine };
  };
  const bands = {};
  for (let layer = 0; layer < layers; layer++)
    for (let k = 0; k < around; k++) {
      const [a, b, c, d] = [at(k, layer), at(k + 1, layer), at(k + 1, layer + 1), at(k, layer + 1)];
      const isPolished = (a.shine + b.shine + c.shine + d.shine) / 4 > 0.58;
      const key = isPolished ? 'licked' : Math.floor((layer / layers) * 13) % SALT_BANDS.length;
      (bands[key] ??= []).push(...a.point, ...b.point, ...c.point, ...a.point, ...c.point, ...d.point);
    }
  const top = Array.from({ length: around }, (_, k) => [...at(k, layers).point, ...at(k + 1, layers).point, 0, 1.5, 0]).flat();
  bands[5] = [...(bands[5] ?? []), ...top];
  for (const [key, points] of Object.entries(bands)) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    beside(batch, salt, { height: -0.12 })(
      geometry,
      key === 'licked' ? 'clay' : 'rock',
      key === 'licked' ? '#ecccbe' : SALT_BANDS[key],
      0.06,
    );
  }
  for (let i = 0; i < 7; i++)
    beside(batch, salt, { right: 2.1 * Math.cos(i * 1.4), forward: 2.2 * Math.sin(i * 1.4) })(
      rock(0.16 + 0.2 * hash(i, 411), i, { flatness: 0.6 }),
      'rock',
      SALT_BANDS[i % 7],
    );
  batch.add(placeAt(stump, drum(0.33, 0.42, 0.6, 14), { height: -0.06 }), 'earth', '#7a6650');
  batch.add(placeAt(stump, drum(0.325, 0.325, 0.02, 14), { height: 0.535 }), 'plain', '#cbb288');
  for (const forward of [-0.12, 0.05, 0.16])
    batch.add(placeAt(stump, box(0.03, 0.16, 0.05), { right: 0.34, forward, height: 0.42 }), 'plain', '#6b5238');
  return {
    solids: [
      { x: salt.x, y: salt.y, radius: 1.45 },
      { x: stump.x, y: stump.y, radius: 0.42 },
    ],
    meshes: all(batch, 'salt-lick', materials, 1.4, isFine ? 0 : 160),
  };
}

// ---- 空心的倒木：路直接從樹幹裡穿過去

const LOG = { length: 15, inside: 1.72, outside: 2.2 };
export function createHollowLog(quality, materials) {
  const isFine = quality.name === 'desktop';
  const batch = new PropBatch();
  const { log } = SPOTS;
  const rings = isFine ? 26 : 12;
  const sides = isFine ? 26 : 14;
  // 內外兩層，兩端的邊緣參差；頂上破一個洞，光從那裡掉下來
  const build = (radius, isInner) => {
    const positions = [];
    const index = [];
    for (let i = 0; i <= rings; i++) {
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * TAU;
        const ragged = i === 0 || i === rings ? (hash(k % sides, i, 421) - 0.35) * 0.55 : 0;
        const along = (i / rings - 0.5) * LOG.length + (i === 0 ? -ragged : ragged);
        const bark = isInner
          ? 0.05 * Math.sin(angle * 7 + i)
          : 0.1 * Math.abs(Math.sin(angle * 9 + 0.5 * Math.sin(i * 0.8))) + 0.12 * hash(k % sides, i, 422);
        const r = radius * (1 + 0.07 * Math.sin(i * 0.5)) + bark;
        positions.push(Math.sin(angle) * r, 1.28 + Math.cos(angle) * r * 0.96, along);
      }
    }
    const isHole = (i, k) => {
      const top = Math.min(k, sides - k) / sides;
      return top < 0.085 && Math.abs(i / rings - 0.56) < 0.075 && hash(i, k, 423) > 0.08;
    };
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < sides; k++) {
        if (isHole(i, k)) continue;
        const a = i * (sides + 1) + k;
        const b = a + sides + 1;
        if (isInner) index.push(a, a + 1, b, a + 1, b + 1, b);
        else index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.userData.isSmooth = true;
    return geometry;
  };
  beside(batch, log, { height: -0.35 })(build(LOG.outside, false), 'driftwood', '#6d5a45', 0.3);
  beside(batch, log, { height: -0.35 })(build(LOG.inside, true), 'driftwood', '#b39470', 0.2);
  // 青苔、一排層菇、翹起來的樹根盤
  for (let i = 0; i < (isFine ? 46 : 14); i++) {
    const angle = (hash(i, 431) - 0.5) * 2.2;
    const along = (hash(i, 432) - 0.5) * LOG.length * 0.9;
    if (Math.abs(angle) < 0.6 && Math.abs(along / LOG.length - 0.06) < 0.09) continue;
    const moss = rock(0.34 + 0.4 * hash(i, 433), i, { flatness: 0.28, detail: isFine ? 1 : 0 }).rotateZ(-angle);
    beside(batch, log, { right: Math.sin(angle) * (LOG.outside + 0.12), forward: along, height: 0.93 + Math.cos(angle) * LOG.outside })(
      moss,
      'plain',
      i % 3 ? '#54682f' : '#6f7f3a',
      0.3,
    );
  }
  for (let i = 0; i < 9; i++) {
    const shelf = new THREE.CylinderGeometry(0.19 + 0.12 * hash(i, 434), 0.08, 0.06, 9, 1, false, 0, Math.PI).rotateY(
      (Math.PI / 2) * (i % 2 ? 1 : -1),
    );
    beside(batch, log, { right: (i % 2 ? 1 : -1) * (LOG.outside + 0.03), forward: -5 + i * 1.25, height: 0.9 + 0.7 * hash(i, 435) })(
      shelf,
      'plain',
      i % 3 ? '#c9935a' : '#d9b98a',
    );
  }
  // 樹根盤：從樹幹外緣往外張，不擋中間
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * TAU + 0.12;
    if (Math.cos(angle) < -0.55) continue;
    const long = 1.0 + 1.3 * hash(i, 436);
    const from = new THREE.Vector3(Math.sin(angle) * 1.95, Math.cos(angle) * 1.9, 0);
    const bend = new THREE.Vector3(Math.sin(angle) * (1.95 + long * 0.6), Math.cos(angle) * (1.9 + long * 0.6), 0.25);
    const tip = new THREE.Vector3(Math.sin(angle + 0.25) * (1.95 + long), Math.cos(angle + 0.25) * (1.9 + long), 0.9 * hash(i, 437));
    const place = beside(batch, log, { forward: LOG.length / 2 - 0.35, height: 0.93 });
    place(beam(from, bend, 0.2, { sides: 6, tipRadius: 0.11 }), 'driftwood', '#6f5c47');
    place(beam(bend, tip, 0.11, { sides: 5, tipRadius: 0.025 }), 'driftwood', '#655440');
  }
  const side = right => createWall(offsetFrom(log, right, -LOG.length / 2 + 0.4), offsetFrom(log, right, LOG.length / 2 - 0.4));
  return {
    solids: [],
    walls: [side(-1.62), side(1.62), side(-2.35), side(2.35)],
    meshes: all(batch, 'hollow-log', materials, 4, isFine ? 0 : 190),
  };
}

// ---- 林盡：一塊坐得下的石頭。別的什麼都沒有，讓人看湖和塔

export function createView(materials) {
  const batch = new PropBatch();
  const seat = SPOTS['view-rock'];
  batch.add(placeAt(seat, rock(0.95, 31, { flatness: 0.5, detail: 2 }), { height: 0.1 }), 'plain', '#a9a498', 0.15);
  batch.add(placeAt(seat, rock(0.5, 32, { flatness: 0.7 }), { right: -1.3, forward: 0.5 }), 'plain', GREY_ROCK);
  return { solids: [{ x: seat.x, y: seat.y, radius: 0.8 }], meshes: all(batch, 'view', materials, 0.6) };
}

// ---- 牧人的石圈：矮石牆圍成一圈，中間的火四十年沒有熄過

export function createStoneRing(quality, materials) {
  const batch = new PropBatch();
  const { ring } = SPOTS;
  const radius = 6.2;
  const solids = [];
  const courses = quality.name === 'phone' ? 2 : 4;
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * TAU;
    if (Math.abs(Math.sin(angle / 2 - Math.PI * 0.25)) < 0.115) continue; // 開口朝路
    const right = Math.cos(angle) * radius;
    const forward = Math.sin(angle) * radius;
    for (let row = 0; row < courses; row++) {
      const size = 0.42 + 0.14 * hash(i, row, 441);
      const stone = rock(size, i * 7 + row, { flatness: 0.34, detail: quality.name === 'desktop' ? 1 : 0 })
        .scale(0.8, 1, 1.25)
        .rotateY(-angle + (hash(i, row, 442) - 0.5));
      const wobble = 0.22 * (hash(i, row, 443) - 0.5);
      beside(batch, ring, { right: right * (1 + wobble / radius), forward: forward * (1 + wobble / radius), height: row * 0.2 + 0.08 })(
        stone,
        'plain',
        ['#a7a294', '#96917f', '#b0ac9f', '#8b8779'][(i * 3 + row) % 4],
        0.2,
      );
    }
    if (i % 2 === 0) solids.push({ ...offsetFrom(ring, right, forward), radius: 0.55, lens: 0 });
  }
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * TAU;
    beside(batch, ring, { right: Math.cos(angle) * 0.62, forward: Math.sin(angle) * 0.62 })(rock(0.2, i + 50), 'plain', '#6e675c');
  }
  for (let i = 0; i < 5; i++)
    beside(batch, ring, { height: 0.06, turn: i * 0.63 })(
      new THREE.CylinderGeometry(0.06, 0.07, 0.95, 7).rotateZ(Math.PI / 2).rotateX(0.12),
      'wood',
      '#4a3a2c',
    );
  beside(batch, ring, { height: 0.02 })(
    new THREE.SphereGeometry(0.36, 9, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.45, 1),
    'ember',
    '#ff8a3a',
  );
  bench(beside(batch, ring, { right: -3.6, forward: 1.2, turn: Math.PI / 2 }), { length: 1.9 });
  bench(beside(batch, ring, { right: 0.4, forward: -3.7 }), { length: 1.7 });
  for (let layer = 0; layer < 3; layer++)
    for (let k = 0; k < 6 - layer; k++)
      beside(batch, ring, { right: -4.4 + k * 0.24 + layer * 0.12, forward: 3.4, height: 0.12 + layer * 0.2 })(
        new THREE.CylinderGeometry(0.11, 0.12, 0.9, 7).rotateX(Math.PI / 2),
        'wood',
        k % 2 ? '#b0926d' : '#c9a981',
      );
  solids.push(
    { x: ring.x, y: ring.y, radius: 0.8, lens: 0 },
    { ...offsetFrom(ring, -3.6, 1.2), radius: 0.7, lens: 0 },
    { ...offsetFrom(ring, 0.4, -3.7), radius: 0.7, lens: 0 },
  );
  return { solids, meshes: all(batch, 'stone-ring', materials, 1) };
}

// ---- 第二根里程石：兩面都磨平了。真壁拿繩子量到這裡，插了一根木樁

export function createBlankStone(materials) {
  const batch = new PropBatch();
  const { blank } = SPOTS;
  const pillar = box(0.8, 1.5, 0.42);
  const { position } = pillar.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 1) position.setX(i, position.getX(i) * 0.86);
  batch.add(placeAt(blank, pillar, { height: -0.12, turn: Math.PI / 2 + 0.3 }), 'plain', '#b5b0a4');
  batch.add(
    placeAt(blank, new THREE.SphereGeometry(0.37, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.34, 0.56), {
      height: 1.37,
      turn: Math.PI / 2 + 0.3,
    }),
    'plain',
    '#c4bfb3',
  );
  batch.add(placeAt(blank, drum(0.03, 0.045, 0.8, 5), { right: -2.2, forward: 1.4 }), 'wood', DARK_WOOD);
  for (let i = 0; i < 4; i++)
    batch.add(
      placeAt(blank, new THREE.TorusGeometry(0.17 - 0.012 * i, 0.014, 4, 16).rotateX(Math.PI / 2), {
        right: -1.7,
        forward: 1.0,
        height: 0.03 + 0.025 * i,
      }),
      'plain',
      '#b59b6d',
    );
  return { solids: [{ x: blank.x, y: blank.y, radius: 0.55 }], meshes: all(batch, 'blank-stone', materials, 1.4) };
}

// ---- 泥炭田：切成一格格的溝、疊起來晾的泥炭磚、挖泥的長鏟

export function createPeat(quality, materials, uniforms) {
  const batch = new PropBatch();
  const { peat } = SPOTS;
  const hut = SPOTS['peat-hut'];
  const isFine = quality.name === 'desktop';
  const put = options => beside(batch, peat, options);
  // 切面：一道半人高的黑土坎，上面還留著草皮；一鏟一鏟切過的痕跡是直的
  const slices = isFine ? 58 : 26;
  const width = 24 / slices;
  for (let i = 0; i < slices; i++) {
    const right = -12 + (i + 0.5) * width;
    const step = Math.floor(right / 5.5) % 2 ? 0 : 1.1; // 有人挖得快，有人挖得慢
    const wobble = 0.1 * hash(i, 453);
    const tall = 0.78 + 0.06 * hash(i, 454);
    put({ right, forward: 3.2 + step + wobble, height: -0.25 })(
      box(width * 1.03, tall + 0.25, 3.4).translate(0, 0, 1.7),
      'earth',
      i % 3 ? '#2f2119' : '#3a291e',
      0.15,
    );
    put({ right, forward: 3.1 + step + wobble, height: tall })(
      box(width * 1.06, 0.14, 3.6).translate(0, -0.03 + 0.03 * hash(i, 460), 1.8 + 0.1 * hash(i, 461)),
      'earth',
      i % 2 ? '#56692c' : '#5a6d2f',
      0.35,
    );
  }
  for (let i = 0; i < (isFine ? 60 : 20); i++) {
    // 草皮邊上垂下來的草
    const right = -12 + 24 * hash(i, 455);
    const step = Math.floor(right / 5.5) % 2 ? 0 : 1.1;
    put({ right, forward: 3.1 + step, height: 0.86 })(
      new THREE.ConeGeometry(0.05, 0.4, 3).rotateX(2.2 + 0.7 * hash(i, 456)),
      'plain',
      '#6f7c40',
      0.3,
    );
  }
  // 疊起來晾的泥炭磚：一圈一圈，中間空的，讓風走
  for (let stack = 0; stack < 9; stack++) {
    const at = { right: -12.5 + stack * 3.1 + hash(stack, 451), forward: -3.2 - 3.6 * hash(stack, 452) };
    for (let row = 0; row < (isFine ? 6 : 3); row++) {
      const count = 7 - Math.floor(row * 0.8);
      for (let k = 0; k < count; k++) {
        const angle = (k / count) * TAU + row * 0.5;
        const away = 0.62 - row * 0.07;
        const scale = isFine ? 1 : 1.9;
        const brick = box(0.36, 0.15 * scale, 0.2)
          .rotateZ(0.12 * (hash(k, row, 457) - 0.5))
          .rotateY(-angle);
        put({ right: at.right + Math.cos(angle) * away, forward: at.forward + Math.sin(angle) * away, height: row * 0.17 * scale })(
          brick,
          'earth',
          k % 2 ? '#4a3526' : '#5e4433',
          0.3,
        );
      }
    }
  }
  // 一塊塊剛切下來、還平攤著的
  for (let i = 0; i < (isFine ? 44 : 16); i++) {
    put({
      right: -10 + (i % 11) * 2.0 + 0.3 * hash(i, 458),
      forward: 0.1 + Math.floor(i / 11) * 0.55,
      turn: 0.4 * hash(i, 459),
      height: 0.0,
    })(box(0.38, 0.13, 0.2), 'earth', '#3a291e', 0.2);
  }
  // 長鏟，插在坎上
  put({ right: 4.2, forward: 2.9, height: 0.0 })(drum(0.018, 0.022, 1.5, 6).rotateX(0.22), 'driftwood', '#cbb592');
  put({ right: 4.2, forward: 2.9, height: 0.0 })(box(0.16, 0.34, 0.02).rotateX(0.22), 'plain', '#6a6c6c');

  beside(batch, hut, { turn: 0.3 })(box(3.2, 2.0, 2.6), 'driftwood', '#a8957a');
  for (const side of [-1, 1]) {
    const slab = new THREE.BoxGeometry(2.1, 0.22, 3.5).rotateZ(side * -0.55).translate(side * 0.88, 2.45, 0);
    beside(batch, hut, { turn: 0.3 })(slab, 'earth', '#66713c', 0.25);
  }
  const gable = new THREE.CylinderGeometry(0.02, 1.62, 1.0, 4, 1)
    .rotateY(Math.PI / 4)
    .scale(1.4, 1, 1.12)
    .translate(0, 2.45, 0);
  beside(batch, hut, { turn: 0.3 })(gable, 'driftwood', '#9a8769');
  beside(batch, hut, { turn: 0.3 })(box(0.8, 1.6, 0.06).translate(0.5, 0, 1.33), 'driftwood', '#7d6a52');
  for (let i = 0; i < 2; i++)
    beside(batch, hut, { right: -2.1, forward: -0.5 + i * 0.4, height: 0.05 })(
      drum(0.02, 0.025, 1.9, 5).rotateX(-0.2),
      'driftwood',
      WOOD,
    );
  const pools = [
    [-7.5, 1.6, 1.7],
    [1.5, -0.4, 2.3],
    [8.4, 1.4, 1.5],
  ].map(([right, forward, radius]) => {
    const at = offsetFrom(peat, right, forward);
    const pool = createPool(at, radius, groundHeight(at.x, at.y) + 0.06, uniforms);
    pool.material.uniforms.tint.value.set('#2b2018');
    return { mesh: pool, within: 160 };
  });
  const bank = [-10, -7, -4, -1, 2, 5, 8, 10.5].map(right => ({ ...offsetFrom(peat, right, 5.4), radius: 1.9 }));
  return {
    solids: [{ x: hut.x, y: hut.y, radius: 2.0 }, ...bank],
    meshes: [...all(batch, 'peat', materials, 1.2, isFine ? 0 : 170), ...pools],
  };
}
