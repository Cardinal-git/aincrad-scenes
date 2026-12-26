// 西林裡看得到的東西：路口的木樁、樹上的平台和水桶、苗圃。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../../lib/math.js';
import { barrel, bench, crate, table } from '../../places/fittings.js';
import { PropBatch, beam, box, drum, offsetFrom, placeAt, rock } from '../../places/prop-batch.js';
import { SPOTS, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { BUCKET, DECK_HEIGHT } from './plan.js';

const WOOD = '#cbb08a';
const DARK_WOOD = '#a5876a';
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);
const all = (batch, name, materials, tall) => batch.build(name, materials).map(mesh => ({ mesh, tall, castsShadow: true }));

// 路口的木樁
export function createWestGate(materials) {
  const batch = new PropBatch();
  const spot = pointOnRoad(6, 2.6);
  const put = options => beside(batch, spot, { ...options, turn: 0.3 }); // 轉向走進來的人
  put({ height: -0.15 })(drum(0.14, 0.17, 1.5, 9), 'driftwood', '#a08a6a');
  put({ height: 1.35 })(drum(0.02, 0.15, 0.13, 9), 'driftwood', '#8f7a5c'); // 削尖的頂
  put({ height: 0.62, forward: -0.17 })(box(0.62, 0.52, 0.05), 'wood', WOOD);
  // 牌子上刻的兩行字：往裡面走的人／請先吃飽
  [6, 4].forEach((count, line) => {
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++)
        put({ height: 1.045 - i * 0.073 - k * 0.018, forward: -0.199, right: 0.13 - line * 0.24 })(
          box(k === 1 ? 0.075 : 0.045, 0.009, 0.004).translate(0.012 * Math.sin(i * 5 + k * 2), 0, 0),
          'mixed',
          '#4a3524',
          0,
        );
  });
  return { solids: [{ x: spot.x, y: spot.y, radius: 0.25 }], meshes: all(batch, 'west-post', materials, 1.2) };
}
// 樹上的平台：一圈木板、低欄杆、一塊布當屋頂、收起來的繩梯、垂下來的水桶
export function createTreehouse(quality, materials) {
  const batch = new PropBatch();
  const { treehouse } = SPOTS;
  const isFine = quality.name === 'desktop';
  const put = options => beside(batch, treehouse, options);
  const planks = isFine ? 13 : 7;
  for (let i = 0; i < planks; i++) {
    const right = -2.1 + (i + 0.5) * (4.2 / planks);
    const reach = Math.sqrt(Math.max(0.4, 2.25 ** 2 - right ** 2));
    for (const side of [-1, 1]) {
      const inner = Math.abs(right) < 0.62 ? 0.62 : 0;
      const length = reach - inner;
      put({ right, forward: side * (inner + length / 2), height: DECK_HEIGHT })(
        box(4.0 / planks, 0.07, length),
        'wood',
        i % 2 ? WOOD : '#b99c76',
        0.25,
      );
    }
  }
  const at = (angle, away, height) => {
    const spot = offsetFrom(treehouse, Math.cos(angle) * away, Math.sin(angle) * away);
    return new THREE.Vector3(spot.x, groundHeight(treehouse.x, treehouse.y) + height, -spot.y);
  };
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * TAU + 0.35;
    batch.add(beam(at(angle, 0.45, DECK_HEIGHT - 1.7), at(angle, 1.95, DECK_HEIGHT - 0.02), 0.07, { sides: 5 }), 'wood', DARK_WOOD);
    batch.add(beam(at(angle, 2.05, DECK_HEIGHT), at(angle, 2.05, DECK_HEIGHT + 0.85), 0.04, { sides: 5 }), 'wood', DARK_WOOD);
    const next = angle + TAU / 7;
    if (i !== 2)
      for (const up of [0.42, 0.8])
        batch.add(beam(at(angle, 2.05, DECK_HEIGHT + up), at(next, 2.05, DECK_HEIGHT + up), 0.018, { sides: 4 }), 'plain', '#b59b6d'); // 繩子當欄杆，朝路那邊空著
  }
  // 布頂：四角綁在樹枝上，中間塌下去
  const cloth = new THREE.PlaneGeometry(3.6, 3.0, 8, 8).rotateX(-Math.PI / 2);
  const { position } = cloth.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i) / 1.8, position.getZ(i) / 1.5];
    position.setY(i, -0.38 * (1 - x * x) * (1 - z * z) - 0.12 * z);
  }
  cloth.computeVertexNormals();
  cloth.userData.isSmooth = true;
  for (const flip of [1, -1]) {
    const face = cloth.clone();
    face.userData.isSmooth = true;
    if (flip < 0) {
      const { index } = face;
      for (let i = 0; i < index.count; i += 3) {
        const keep = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, keep);
      }
      face.computeVertexNormals();
    }
    put({ forward: 0.9, height: DECK_HEIGHT + 2.25, turn: 0.2 })(face, 'plain', '#8f9a78', 0.1);
  }
  // 毯子、一疊本子、掛著的一串橡實
  put({ forward: 1.25, right: 0.7, height: DECK_HEIGHT + 0.07 })(box(0.8, 0.12, 1.3), 'plain', '#7d6a5c');
  for (let i = 0; i < 4; i++)
    put({ forward: 0.95, right: -0.9, height: DECK_HEIGHT + 0.07 + i * 0.045, turn: i * 0.2 })(
      box(0.26, 0.04, 0.2),
      'plain',
      ['#8a5a44', '#5c6b4e', '#a08a5c', '#6a5a70'][i],
    );
  // 捲起來的繩梯
  for (let i = 0; i < 5; i++)
    put({ right: -1.75, forward: -0.7, height: DECK_HEIGHT + 0.14 + 0.05 * i, turn: 0.3 * i })(
      new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5).rotateZ(Math.PI / 2),
      'wood',
      WOOD,
    );
  // 水桶和滑輪上的繩子
  const rope = BUCKET;
  const ground = groundHeight(rope.x, rope.y);
  batch.add(
    new THREE.CylinderGeometry(0.012, 0.012, DECK_HEIGHT + 0.6, 4).translate(
      rope.x,
      groundHeight(treehouse.x, treehouse.y) + 1.0 + (DECK_HEIGHT + 0.6) / 2,
      -rope.y,
    ),
    'plain',
    '#b59b6d',
  );
  batch.add(drum(0.17, 0.13, 0.3, 12).translate(rope.x, ground + 0.72, -rope.y), 'wood', '#b08d66');
  batch.add(
    new THREE.TorusGeometry(0.165, 0.01, 4, 16).rotateX(Math.PI / 2).translate(rope.x, ground + 0.95, -rope.y),
    'plain',
    '#55524c',
  );
  return { solids: [], meshes: all(batch, 'treehouse', materials, 3) };
}

// 苗圃：膝蓋高的矮籬、一畦一畦翻鬆的土、長桌、澆水的桶、一間靠樹的小屋
export function createNursery(quality, materials) {
  const batch = new PropBatch();
  const { nursery } = SPOTS;
  const isFine = quality.name === 'desktop';
  const put = options => beside(batch, nursery, options);
  const posts = isFine ? 34 : 18;
  const solids = [];
  for (let i = 0; i < posts; i++) {
    const angle = (i / posts) * TAU;
    if (Math.cos(angle) > 0.93) continue; // 朝路的那一邊開著
    const right = Math.cos(angle) * 8;
    const forward = Math.sin(angle) * 8;
    put({ right, forward, height: -0.1, turn: hash(i, 641) })(drum(0.035, 0.05, 0.62 + 0.1 * hash(i, 642), 5), 'wood', DARK_WOOD);
    const next = ((i + 1) / posts) * TAU;
    if (Math.cos(next) > 0.93) continue;
    const from = offsetFrom(nursery, right, forward);
    const to = offsetFrom(nursery, Math.cos(next) * 8, Math.sin(next) * 8);
    for (const up of [0.2, 0.4]) {
      const a = new THREE.Vector3(from.x, groundHeight(from.x, from.y) + up, -from.y);
      const b = new THREE.Vector3(to.x, groundHeight(to.x, to.y) + up, -to.y);
      batch.add(beam(a, b, 0.018, { sides: 4 }), 'wood', '#9d8468');
    }
    if (i % 2 === 0) solids.push({ ...from, radius: 0.4 });
  }
  for (let row = 0; row < 4; row++) {
    const right = -1.8 + row * 1.6;
    const bank = new THREE.PlaneGeometry(1.03, 5.4, 6, isFine ? 29 : 9).rotateX(-Math.PI / 2);
    const p = bank.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const rise = (1 - (x / 0.49) ** 2) * Math.min(1, (2.7 - Math.abs(z)) * 2);
      p.setXYZ(i, x + 0.07 * hash(i, row, 644), -0.04 + 0.25 * rise + 0.043 * hash(i, row, 645), z);
    }
    put({ right, forward: 1.2 })(bank, 'earth', '#785337', 0.28);
    for (let k = 0; k < 7; k++) {
      const sprout = put({ right, forward: -1 + k * 0.72, height: 0.19 });
      const size = 0.072 + 0.082 * hash(row, k, 643);
      for (let n = 0; n < (isFine ? 6 : 3); n++) {
        const leaf = new THREE.CircleGeometry(size, isFine ? 6 : 4).scale(0.31, 1, 1).translate(0, size, 0);
        leaf.rotateX(-0.45 - 0.9 * hash(k, n, 646)).rotateY(k + n * 2.4);
        sprout(leaf, 'leaf', ['#6d923e', '#a5c352', '#8ab53a'][n % 3], 0.16);
      }
    }
  }
  table(put({ right: 1.4, forward: -4.4, turn: 0.3 }), { width: 1.6, depth: 0.7, color: WOOD });
  for (let i = 0; i < 6; i++)
    put({ right: 0.9 + (i % 3) * 0.42, forward: -4.5 + Math.floor(i / 3) * 0.26, height: 0.78 })(
      new THREE.CylinderGeometry(0.08, 0.06, 0.13, 9).translate(0, 0.065, 0),
      'plain',
      '#a5673f',
    );
  barrel(put({ right: -1.6, forward: -4.8 }), { radius: 0.32, height: 0.75 });
  bench(put({ right: 4.3, forward: 2.6, turn: Math.PI / 2 }), { length: 1.4 });
  crate(put({ right: -2.6, forward: -4.4, turn: 0.4 }), 0.5, WOOD);
  // 靠著大樹樁的小屋：門只有一半高，另一半是留給矮的
  put({ right: -5.2, forward: -2.6, turn: 0.5 })(box(3.0, 2.1, 2.8), 'wood', '#b89a74');
  for (const side of [-1, 1]) {
    put({ right: -5.2, forward: -2.6, turn: 0.5, height: 2.05 })(
      new THREE.BoxGeometry(2.05, 0.16, 3.4).rotateZ(side * -0.6).translate(side * 0.8, 0.45, 0),
      'earth',
      '#5c6a34',
      0.25,
    );
  }
  put({ right: -5.2, forward: -2.6, turn: 0.5 })(box(0.8, 1.7, 0.08).translate(0.45, 0, 1.42), 'wood', '#7d6248');
  put({ right: -5.2, forward: -2.6, turn: 0.5 })(box(0.32, 0.42, 0.09).translate(-0.62, 0, 1.42), 'wood', '#5d4734'); // 小門
  solids.push(
    { ...offsetFrom(nursery, -5.2, -2.6), radius: 1.9 },
    { ...offsetFrom(nursery, 1.4, -4.4), radius: 0.8 },
    { ...offsetFrom(nursery, -1.6, -4.8), radius: 0.4 },
  );
  return { solids, meshes: all(batch, 'nursery', materials, 1.6) };
}

// 最老的那一株四周：掉下來的舊藤、一圈被坐得很平的苔
export function createOldGround(quality, materials) {
  const batch = new PropBatch();
  const { old } = SPOTS;
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4;
    const away = 4.5 + 3 * hash(i, 651);
    const vine = new THREE.TorusGeometry(0.5 + 0.4 * hash(i, 652), 0.035, 5, 14, 2 + 2 * hash(i, 653)).rotateX(Math.PI / 2);
    beside(batch, old, { right: Math.cos(angle) * away, forward: Math.sin(angle) * away, height: 0.05, turn: angle })(
      vine,
      'plain',
      i % 2 ? '#7c7a4a' : '#6b6a40',
      0.3,
    );
  }
  for (let i = 0; i < (quality.name === 'desktop' ? 22 : 10); i++) {
    const angle = (i / 22) * TAU * (quality.name === 'desktop' ? 1 : 2.2);
    const moss = rock(0.5 + 0.4 * hash(i, 654), i, { flatness: 0.22 });
    beside(batch, old, { right: Math.cos(angle) * 10.4, forward: Math.sin(angle) * 10.4, height: 0.02 })(
      moss,
      'plain',
      i % 3 ? '#5d7434' : '#73883f',
      0.3,
    );
  }
  // 照肚子最粗的地方擋：只擋腳邊的話，人貼得太近，鏡頭會卡進牠身體裡
  return { solids: [{ x: old.x, y: old.y, radius: 2.5, lens: 1.9 }], meshes: all(batch, 'old-ground', materials, 0.6) };
}
