// 霍倫卡：林中開墾地上的十三間木屋、小廣場、報時的木鐘架。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, wrapAngle } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { CENTRE, FENCE_RADIUS, HOUSES, HOUSE_COUNT, OPENINGS, awayFromCentre } from './horunka-plan.js';
import { buildVillageLightly } from './house-groups.js';
import { buildHouse } from './houses.js';
import { PropBatch, beam, box, drum, onGround, placeAt } from './prop-batch.js';

const HOUSE_HEIGHT = 7;
const WOOD = '#b89a74';
const centre = CENTRE;
const OPENING_HALF_WIDTH = 0.075; // 開口半寬，弧度

function addBellTower(batch) {
  const height = groundHeight(centre.x, centre.y);
  const place = geometry => geometry.translate(centre.x, height, -centre.y);
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.8, 0.8]) batch.add(place(box(0.24, 5.4, 0.24).translate(x, 0, z)), 'wood', WOOD);
  }
  for (const y of [2.4, 5.1]) {
    batch.add(place(box(2.7, 0.2, 0.2).translate(0, y, -0.8)), 'wood', WOOD);
    batch.add(place(box(2.7, 0.2, 0.2).translate(0, y, 0.8)), 'wood', WOOD);
  }
  batch.add(place(box(0.24, 0.24, 1.9).translate(0, 5.2, 0)), 'wood', WOOD);
  const roof = new THREE.CylinderGeometry(0.01, 2.5, 1.6, 4).rotateY(Math.PI / 4).translate(0, 6.2, 0);
  batch.add(place(roof), 'roof', '#c9b7a4');
  const profile = [
    [0.06, 0.72],
    [0.22, 0.66],
    [0.3, 0.34],
    [0.36, 0.08],
    [0.47, 0],
  ];
  const bell = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    16,
  ).translate(0, 4.4, 0);
  batch.add(place(bell), 'plain', '#a8823e', 0);
}

// 每個開口各一座木門架，兩盞燈
function addEntrances(batch, glow) {
  for (const angle of OPENINGS) {
    const spot = awayFromCentre(angle, FENCE_RADIUS + 1);
    for (const right of [-3, 3]) {
      batch.add(placeAt(spot, drum(0.17, 0.2, 3.6, 8), { right, height: -0.2 }), 'wood', WOOD);
      glow.add(placeAt(spot, box(0.28, 0.4, 0.28), { right, forward: 0.05, height: 3.45 }), 'glow', '#ffc977');
    }
    batch.add(placeAt(spot, box(6.6, 0.2, 0.24), { height: 3.3 }), 'wood', WOOD);
  }
}

function addFence(batch, posts) {
  const isOpen = angle => OPENINGS.some(opening => Math.abs(wrapAngle(angle - opening)) < OPENING_HALF_WIDTH);
  const at = i => awayFromCentre((i / posts) * TAU, FENCE_RADIUS);
  for (let i = 0; i < posts; i++) {
    const angle = (i / posts) * TAU;
    if (isOpen(angle)) continue;
    const post = at(i);
    const foot = onGround(post.x, post.y, -0.2);
    batch.add(drum(0.07, 0.12, 1.4 + 0.25 * hash(i, 141), 5).translate(foot.x, foot.y, foot.z), 'wood', WOOD);
    if (isOpen(((i - 1) / posts) * TAU) || isOpen(((i - 0.5) / posts) * TAU)) continue;
    const previous = at(i - 1);
    for (const height of [0.45, 0.95]) {
      batch.add(beam(onGround(previous.x, previous.y, height), onGround(post.x, post.y, height), 0.05, { sides: 4 }), 'wood', WOOD);
    }
  }
}

// within：從隔壁的路段看過來時，輕的裝置走遠了就不畫
export function createHorunka(quality, materials, { within } = {}) {
  const low = quality.name !== 'desktop';
  const batch = new PropBatch();
  const glow = new PropBatch();
  const halves = [new PropBatch(), new PropBatch()]; // 分兩批，背對的那一半裁得掉
  // 輕的裝置分組畫；桌機每一間都是立體的門窗
  const light = low ? buildVillageLightly(HOUSES, quality, materials, 'horunka-houses') : null;
  const chimneys =
    light?.chimneys ?? HOUSES.map((house, i) => buildHouse(halves[i < HOUSE_COUNT / 2 ? 0 : 1], glow, house)).filter(Boolean);
  addBellTower(batch);
  addEntrances(batch, glow);
  addFence(batch, quality.name === 'phone' ? 30 : 46);

  const standing = (from, name) =>
    from.build(name, materials).map(mesh => ({ mesh, ...(within && low ? { within } : { tall: HOUSE_HEIGHT }), castsShadow: true }));
  return {
    solids: [
      { x: centre.x, y: centre.y, radius: 1.5 },
      ...HOUSES.map(({ x, y, width, depth }) => ({ x, y, radius: (width + depth) / 3.6 })),
    ],
    chimneys,
    meshes: [
      ...standing(batch, 'horunka'),
      ...halves.flatMap(half => standing(half, 'horunka-houses')),
      ...(light?.meshes ?? []),
      ...glow.build('horunka-lamps', materials).map(mesh => ({ mesh, tall: HOUSE_HEIGHT })),
    ],
  };
}
