// 美黛：蘆葦屋頂的木屋架在樁上，圍著一片曬魚的廣場，中間一口船鐘。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { floorHeight } from './floors.js';
import { drawHopscotch } from './hopscotch.js';
import { barrel, bench, clothesline, crate, table } from './fittings.js';
import { buildVillageLightly } from './house-groups.js';
import { buildHouse } from './houses.js';
import { BELL, CENTRE, HOP_SPOT, HOUSES, around, atDoorOf } from './medai-plan.js';
import { PropBatch, beam, box, drum, onGround, placeAt, rock } from './prop-batch.js';

const WOOD = '#b7a184';
const DARK_WOOD = '#8f7a62';

const all = (batch, name, materials, tall, within) =>
  batch.build(name, materials).map(mesh => ({ mesh, ...(within ? { within } : { tall }), castsShadow: true }));
const beside = (batch, spot, options) => (geometry, material, color, variation) =>
  batch.add(placeAt(spot, geometry, options), material, color, variation);

// 門口的東西：out 離門多遠，side 往旁邊
function inFrontOf(batch, name, out, side, { turn = 0, lift = 0 } = {}) {
  const at = atDoorOf(name, out, side);
  const height = floorHeight(at.x, at.y) + lift;
  return (geometry, material, color, variation) =>
    batch.add(geometry.rotateY(at.turn + turn).translate(at.x, height, -at.y), material, color, variation);
}

// 船鐘：四根柱子一個小棚頂，下面一口綠鏽的鐘
function addBell(batch) {
  const height = groundHeight(BELL.x, BELL.y);
  const place = geometry => geometry.translate(BELL.x, height, -BELL.y);
  batch.add(place(new THREE.CylinderGeometry(1.7, 1.9, 0.34, 12).translate(0, 0.1, 0)), 'stone', '#b7b0a2');
  for (const x of [-0.95, 0.95])
    for (const z of [-0.95, 0.95]) batch.add(place(box(0.17, 3.1, 0.17).translate(x, 0.2, z)), 'driftwood', DARK_WOOD);
  for (const z of [-0.95, 0.95]) batch.add(place(box(2.2, 0.16, 0.16).translate(0, 3.1, z)), 'driftwood', DARK_WOOD);
  batch.add(place(box(0.18, 0.18, 2.1).translate(0, 3.2, 0)), 'driftwood', DARK_WOOD);
  batch.add(place(new THREE.CylinderGeometry(0.01, 2.1, 1.1, 4).rotateY(Math.PI / 4).translate(0, 3.95, 0)), 'plain', '#b9ac84', 0.25);
  const profile = [
    [0.05, 0.62],
    [0.17, 0.58],
    [0.235, 0.34],
    [0.28, 0.1],
    [0.37, 0],
    [0.33, 0],
    [0.24, 0.12],
    [0.05, 0.5],
  ];
  batch.add(
    place(
      new THREE.LatheGeometry(
        profile.map(([r, h]) => new THREE.Vector2(r, h)),
        16,
      ).translate(0, 2.45, 0),
    ),
    'plain',
    '#5f7f6c',
  );
  batch.add(place(drum(0.018, 0.018, 0.9, 5).translate(0, 1.7, 0)), 'plain', '#b59b6d');
}

// 曬魚架：一排排剖開的魚
function addFishRack(batch, spot, fish, low) {
  const place = options => beside(batch, spot, options);
  for (const forward of [-2, 0, 2]) {
    for (const right of [-0.55, 0.55])
      place({ right, forward, height: -0.1 })(drum(0.04, 0.05, 1.75, 5).rotateZ(right > 0 ? 0.28 : -0.28), 'driftwood', DARK_WOOD);
  }
  for (const [right, height] of [
    [0, 1.62],
    [-0.28, 0.98],
    [0.28, 0.98],
  ]) {
    place({ right, height })(new THREE.CylinderGeometry(0.02, 0.02, 4.5, 5).rotateX(Math.PI / 2), 'driftwood', WOOD);
    for (let k = 0; k < fish; k++) {
      const long = 0.3 + 0.12 * hash(k, Math.round(height * 10), 511);
      const body = new THREE.SphereGeometry(0.5, low ? 4 : 6, low ? 2 : 5).scale(0.045, long, 0.13).translate(0, -long / 2 - 0.02, 0);
      place({ right, height, forward: -2 + (k + 0.5) * (4 / fish) })(body, 'plain', k % 3 ? '#b9a98c' : '#a58f6e', 0.3);
      place({ right, height, forward: -2 + (k + 0.5) * (4 / fish) })(
        new THREE.ConeGeometry(0.06, 0.09, 4).scale(0.3, 1, 1).translate(0, -long - 0.04, 0),
        'plain',
        '#8f7a5e',
      );
    }
  }
}

// 倒扣著曬的小船
function addBoat(batch, spot, options, low) {
  const hull = new THREE.SphereGeometry(1, low ? 8 : 14, low ? 4 : 8, 0, TAU, 0, Math.PI / 2).scale(0.62, 0.52, 2.0);
  const { position } = hull.attributes;
  for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) * (1 - 0.35 * (position.getZ(i) / 2) ** 2));
  hull.computeVertexNormals();
  hull.userData.isSmooth = true;
  const place = beside(batch, spot, options);
  place(hull, 'driftwood', '#94805f', 0.2);
  place(box(0.06, 0.08, 3.7).translate(0, 0.49, 0), 'driftwood', DARK_WOOD);
}

// 晾著的漁網：兩根柱子之間垂著的格子
function addNet(batch, spot, options, length, low) {
  const place = beside(batch, spot, options);
  for (const z of [-length / 2, length / 2]) place(drum(0.045, 0.06, 1.95, 6).translate(0, -0.1, z), 'driftwood', DARK_WOOD);
  const drop = z => 1.72 - 0.35 * Math.sin((z / length + 0.5) * Math.PI);
  const step = low ? 0.65 : 0.34;
  const rows = low ? 2 : 4;
  for (let z = -length / 2; z <= length / 2 + 0.01; z += step)
    place(box(0.008, 1.05, 0.012).translate(0, drop(z) - 1.05, z), 'plain', '#8d8468', 0);
  for (let row = 0; row < rows; row++) {
    for (let z = -length / 2; z < length / 2 - 0.01; z += step) {
      const from = new THREE.Vector3(0, drop(z) - (row * 1.36) / rows, z);
      const to = new THREE.Vector3(0, drop(z + step) - (row * 1.36) / rows, z + step);
      place(beam(from, to, row ? 0.005 : 0.013, { sides: 3 }), 'plain', row ? '#8d8468' : '#b59b6d', 0);
    }
  }
  for (let k = 0; k < 6; k++)
    place(
      new THREE.SphereGeometry(0.05, 6, 5).translate(0, drop((k / 5 - 0.5) * length * 0.9), (k / 5 - 0.5) * length * 0.9),
      'plain',
      '#c9b28a',
    );
}

// within：從隔壁的路段看過來時，輕的裝置走遠了就不畫
export function createMedai(quality, materials, { within = 0 } = {}) {
  const low = quality.name !== 'desktop';
  const batch = new PropBatch();
  const small = new PropBatch();
  const glow = new PropBatch();
  const solids = [{ ...BELL, radius: 1.8 }];
  // 輕的裝置分組畫；桌機每一間都是立體的門窗
  const light = low ? buildVillageLightly(HOUSES, quality, materials, 'medai-houses') : null;
  const chimneys = light?.chimneys ?? HOUSES.map(house => buildHouse(batch, glow, house)).filter(Boolean);
  addBell(batch);
  drawHopscotch(small, HOP_SPOT, { slab: false, ink: '#e9e3d2' });

  const facing = angle => ({ ...around(angle, 0), tx: Math.cos(angle), ty: Math.sin(angle) });
  const put = (angle, away) => ({ ...facing(angle), ...around(angle, away) });
  for (const [angle, away] of low
    ? [
        [2.98, 13.5],
        [2.12, 12.5],
      ]
    : [
        [2.98, 13.5],
        [2.12, 12.5],
        [3.3, 15.5],
      ]) {
    const spot = put(angle, away);
    addFishRack(small, { ...spot, tx: -Math.sin(angle), ty: Math.cos(angle) }, low ? 7 : 13, low);
    solids.push({ x: spot.x, y: spot.y, radius: 1.5 });
  }
  addNet(small, put(1.22, 12.4), { turn: 0.4 }, 5.2, low);
  addNet(small, put(1.8, 12.6), { turn: -0.3 }, 4.2, low);
  addBoat(small, put(0.98, 13.5), { turn: 0.7 }, low);
  addBoat(small, put(-3.02, 45), { turn: 0.2 }, low);
  addBoat(small, put(2.98, 50), { turn: -0.5 }, low);
  for (const [angle, away, radius] of [
    [0.98, 13.5, 1.2],
    [-3.02, 45, 1.2],
    [2.98, 50, 1.2],
  ])
    solids.push({ ...around(angle, away), radius });

  // 燻魚屋門口：一張剖魚的桌子、一桶鹽、一根掛著繩子的釘板
  table(inFrontOf(small, 'smokehouse', 1.25, 1.2), { width: 1.7, depth: 0.7, color: '#a99474' });
  for (let i = 0; i < 4; i++)
    inFrontOf(small, 'smokehouse', 1.25, 0.65 + i * 0.36, { lift: 0.78, turn: 0.2 })(
      new THREE.SphereGeometry(0.5, 7, 5).scale(0.1, 0.05, 0.36),
      'plain',
      '#9aa3a0',
    );
  barrel(inFrontOf(small, 'smokehouse', 1.1, -1.6), { radius: 0.27, height: 0.66 });
  inFrontOf(small, 'smokehouse', 0.12, -0.55, { lift: 1.3 })(box(0.9, 0.1, 0.05), 'driftwood', WOOD);
  for (let i = 0; i < 5; i++)
    inFrontOf(small, 'smokehouse', 0.17, -0.88 + i * 0.17, { lift: 1.0 - 0.06 * (i % 3) })(
      drum(0.008, 0.008, 0.34 + 0.08 * (i % 3), 4),
      'plain',
      '#b59b6d',
    );
  // 補網的門廊、道具店的木箱、旅店的長椅
  bench(inFrontOf(small, 'nets', 0.95, 0.8), { length: 1.6 });
  for (let i = 0; i < 3; i++) crate(inFrontOf(small, 'shop', 1.0 + (i % 2) * 0.1, 1.6 + i * 0.66), 0.55, WOOD);
  barrel(inFrontOf(small, 'shop', 1.1, -2.3));
  bench(inFrontOf(small, 'inn', 0.95, -1.7), { length: 1.8 });
  bench(inFrontOf(small, 'inn', 0.95, 1.7), { length: 1.8 });
  for (const [name, out, side, radius] of [
    ['smokehouse', 1.25, 1.2, 0.8],
    ['shop', 1.05, 2.3, 0.9],
  ])
    solids.push({ ...atDoorOf(name, out, side), radius });
  // 廣場四角的燈
  for (const angle of [0.2, 1.9, 3.4, 5.1]) {
    const spot = put(angle, 14.5);
    small.add(placeAt(spot, drum(0.05, 0.075, 2.6, 6)), 'driftwood', DARK_WOOD);
    glow.add(placeAt(spot, box(0.24, 0.32, 0.24), { height: 2.55 }), 'glow', '#ffc977');
    solids.push({ x: spot.x, y: spot.y, radius: 0.16 });
  }
  // 屋與屋之間：柴堆、菜圃、晾著的衣服、一排醃魚的桶
  for (const [angle, away] of [
    [-1.3, 24],
    [0.5, 31],
    [2.6, 31],
  ]) {
    const spot = put(angle, away);
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 7 - layer; k++) {
        small.add(
          placeAt(spot, new THREE.CylinderGeometry(0.1, 0.11, 0.85, low ? 5 : 7).rotateX(Math.PI / 2), {
            right: -0.8 + k * 0.23 + layer * 0.11,
            height: 0.11 + layer * 0.19,
          }),
          'driftwood',
          k % 2 ? WOOD : '#cbb592',
        );
      }
    solids.push({ x: spot.x, y: spot.y, radius: 0.9 });
  }
  for (const [angle, away] of [
    [-2.25, 25],
    [0.18, 27.5],
    [1.55, 29.5],
  ]) {
    const spot = put(angle, away);
    for (let row = 0; row < 4; row++) {
      small.add(placeAt(spot, box(0.75, 0.16, 5.2), { right: -1.8 + row * 1.2, height: -0.03 }), 'earth', '#5b4433', 0.2);
      for (let k = 0; k < (low ? 5 : 9); k++) {
        const leaf = new THREE.ConeGeometry(0.15 + 0.07 * hash(row, k, 531), 0.3 + 0.16 * hash(row, k, 532), low ? 4 : 6);
        small.add(
          placeAt(spot, leaf, {
            right: -1.8 + row * 1.2 + 0.1 * (hash(k, row, 533) - 0.5),
            forward: -2.3 + (k * 4.6) / (low ? 4 : 8),
            height: 0.26,
          }),
          'plain',
          ['#5f8a3c', '#7a9a48', '#4f7a3a', '#88a050'][row],
          0.3,
        );
      }
    }
  }
  clothesline(beside(small, put(-0.35, 28.5), { turn: 0.9 }), { length: 5.5, colors: ['#8fa0a8', '#d9cfb8', '#7a5c4a', '#c9b48e'] });
  clothesline(beside(small, put(2.55, 27), { turn: 0.3 }), { length: 5, colors: ['#a8654f', '#e0d8c6', '#5f7068'] });
  for (let i = 0; i < 4; i++) barrel(inFrontOf(small, 'smokehouse', -1.2 - i * 0.68, 3.75), { radius: 0.28, height: 0.7 });
  // 道具店外牆那排沒人領的東西：掛鉤一支一支，最右邊的空著
  const hook = (i, out = 0.1) => inFrontOf(small, 'shop', out, -2.7 + i * 0.3, { lift: 1.35 });
  hook(3)(box(2.3, 0.09, 0.05), 'driftwood', '#cbb592');
  hook(0)(new THREE.SphereGeometry(0.05, 6, 5).scale(0.8, 1.7, 0.4).translate(0, -0.12, 0.05), 'plain', '#6b4a38'); // 一只手套
  hook(1)(drum(0.012, 0.012, 0.42, 5).translate(0, -0.44, 0.05), 'plain', '#b59b6d');
  hook(2)(new THREE.TorusGeometry(0.075, 0.012, 5, 14).translate(0, -0.1, 0.05), 'plain', '#9a9c9d');
  hook(3)(box(0.1, 0.14, 0.09).translate(0, -0.2, 0.06), 'plain', '#4b423a');
  hook(4)(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 9).translate(0, -0.1, 0.09), 'plain', '#6f5a40');
  hook(5)(box(0.05, 0.3, 0.02).translate(0, -0.34, 0.05), 'plain', '#8f8a7c');
  // 岸邊的蘆葦石頭
  for (let i = 0; i < 16; i++) {
    const at = around(2.4 + 1.5 * hash(i, 521), 60 + 18 * hash(i, 522));
    const point = onGround(at.x, at.y, 0.02);
    small.add(rock(0.22 + 0.4 * hash(i, 523), i, { flatness: 0.6 }).translate(point.x, point.y, point.z), 'plain', '#9a958a');
  }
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
      ...all(batch, 'medai', materials, 8, low ? within : 0),
      ...(light?.meshes ?? []),
      ...all(small, 'medai-things', materials, 1.5, low ? 62 : 0),
      ...glow.build('medai-lamps', materials).map(mesh => ({ mesh, tall: 8 })),
    ],
  };
}
