// 有人在過日子的痕跡：每天換新的牌子、窯邊的兩個樹樁、村口的水桶、歪樹和平石、村後的水窪。
import { seatMark } from '../../places/seats.js';
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { COUNTER } from './counter.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { floorHeight } from '../../places/floors.js';
import { Blossom } from '../../places/blossom.js';
import { buildCrookedTree } from '../../places/hollow-tree.js';
import { ENTRANCE_ANGLE, FENCE_RADIUS, POND, SHOPS, atDoorOf } from '../../places/horunka-plan.js';
import { PropBatch, beam, box, drum, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { createPool } from '../../places/water.js';

const WOOD = '#cbb08a';

// 路上的這些地方，居民、玩家做的事和東西都要對得上，所以放在一起
export const SIGN = pointOnRoad(27, 4.4);
export const LAMP_STUMP = offsetFrom(SPOTS.kiln, 4.9, 2.9);
export const LAMP_TREE = pointOnRoad(STOP_AT.fork - 20, -2.9);
export const BUCKET = {
  x: SPOTS.horunka.x + Math.cos(ENTRANCE_ANGLE + 0.13) * (FENCE_RADIUS - 4.5),
  y: SPOTS.horunka.y + Math.sin(ENTRANCE_ANGLE + 0.13) * (FENCE_RADIUS - 4.5),
};
// 城門邊的兩個碗：出城放一顆石子在左邊，回來自己移到右邊
export const BOWLS = { left: offsetFrom(SPOTS.gate, 5.22, 5.2), right: offsetFrom(SPOTS.gate, 5.98, 5.2), height: 0.52 };
export const CROOKED_TREE = pointOnRoad(STOP_AT.milestone + 128, -5.6);
export const FLAT_STONE = offsetFrom({ ...CROOKED_TREE }, 1.9, 0.6);

// 牌子上的字。每天的那一句由外面決定
function createSignFace() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const write = line => {
    context.fillStyle = '#c4a67c';
    context.fillRect(0, 0, 512, 256);
    context.fillStyle = 'rgba(90, 62, 36, .22)';
    for (let i = 0; i < 26; i++) context.fillRect(0, i * 10 + 3 * Math.sin(i * 2.3), 512, 1.6);
    context.fillStyle = '#33241a';
    context.textAlign = 'center';
    context.font = '600 45px "Noto Serif TC", "Songti TC", serif';
    context.fillText('從這裡開始不安全。', 256, 96);
    context.font = '500 32px "Noto Serif TC", "Songti TC", serif';
    context.fillText(line, 256, 176);
    texture.needsUpdate = true;
  };
  return { texture, write };
}

export function createLivedIn(quality, materials, uniforms) {
  // 一處一批：整條路合成一批的話，走到哪都裁不掉
  const batches = Object.fromEntries(['sign', 'kiln', 'village', 'crooked', 'pond'].map(name => [name, new PropBatch()]));
  let batch = batches.sign;
  const board = createSignFace();
  const signMeshes = [];
  {
    // 牌子：兩根棍子、一塊板，面向走出來的人
    const facing = Math.atan2(-SIGN.ty, -SIGN.tx) + 0.22;
    const turn = facing + Math.PI / 2;
    const behind = 0.055; // 棍子在板子後面，不擋字
    const across = side => ({
      x: SIGN.x + Math.cos(facing + Math.PI / 2) * side - Math.cos(facing) * behind,
      y: SIGN.y + Math.sin(facing + Math.PI / 2) * side - Math.sin(facing) * behind,
    });
    for (const side of [-0.42, 0.42]) {
      const at = across(side);
      batch.add(beam(onGround(at.x, at.y, -0.2), onGround(at.x, at.y, 1.42), 0.035, { sides: 6 }), 'wood', WOOD);
    }
    const height = groundHeight(SIGN.x, SIGN.y) + 1.16;
    const place = (geometry, out) => geometry.translate(0, 0, out).rotateY(turn).translate(SIGN.x, height, -SIGN.y);
    batch.add(place(new THREE.BoxGeometry(1.16, 0.6, 0.035), 0), 'wood', WOOD);
    const face = new THREE.Mesh(
      place(new THREE.PlaneGeometry(1.1, 0.55), 0.021),
      new THREE.MeshStandardMaterial({ map: board.texture, roughness: 0.9 }),
    );
    face.name = 'sign-face';
    face.geometry.computeBoundingSphere();
    signMeshes.push({ mesh: face, tall: 0.6 });
  }

  // 窯邊的兩個樹樁
  batch = batches.kiln;
  for (const [right, forward] of [
    [4.9, 0.4],
    [4.9, 2.9],
  ]) {
    batch.add(placeAt(SPOTS.kiln, drum(0.27, 0.32, 0.48, 10), { right, forward, height: -0.04 }), 'wood', '#b99c76');
    batch.add(placeAt(SPOTS.kiln, seatMark(0.3, 0.44), { right, forward, turn: Math.PI / 2 }), 'seat');
  }

  // 村口的水桶
  batch = batches.village;
  batch.add(drum(0.25, 0.2, 0.42, 12).translate(BUCKET.x, groundHeight(BUCKET.x, BUCKET.y), -BUCKET.y), 'wood', WOOD);
  batch.add(
    new THREE.TorusGeometry(0.245, 0.014, 5, 18)
      .rotateX(Math.PI / 2)
      .translate(BUCKET.x, groundHeight(BUCKET.x, BUCKET.y) + 0.34, -BUCKET.y),
    'plain',
    '#55524c',
  );
  batch.add(
    new THREE.CircleGeometry(0.22, 14).rotateX(-Math.PI / 2).translate(BUCKET.x, groundHeight(BUCKET.x, BUCKET.y) + 0.36, -BUCKET.y),
    'plain',
    '#4f6468',
    0,
  );

  // 坐人的長凳：旅店門廊、武器店門口
  const bench = ({ x, y, heading }, length) => {
    const turn = heading + Math.PI / 2;
    const base = floorHeight(x, y);
    const place = (geometry, px, py, pz) => geometry.translate(px, py, pz).rotateY(turn).translate(x, base, -y);
    batch.add(place(box(length, 0.07, 0.36), 0, 0.41, -0.1), 'wood', WOOD);
    for (const side of [-1, 1]) batch.add(place(box(0.08, 0.42, 0.32), side * (length / 2 - 0.15), 0, -0.1), 'wood', '#b3966f');
    batch.add(place(seatMark(length, 0.48), 0, 0, -0.1), 'seat');
  };
  bench(atDoorOf(SHOPS.inn, 1.0, 1.9), 1.5);
  bench(atDoorOf(SHOPS.weapons, 1.3, -1.5), 1.1);
  // 羅夫的小櫃檯：青銅劍放在上面（counter.js）
  {
    const { x, y, heading, height, width, depth } = COUNTER;
    const place = (geometry, px, pz) => geometry.translate(px, 0, pz).rotateY(heading + Math.PI / 2).translate(x, floorHeight(x, y), -y);
    batch.add(place(box(width, 0.06, depth).translate(0, height - 0.06, 0), 0, 0), 'wood', WOOD);
    for (const px of [-1, 1]) for (const pz of [-1, 1]) batch.add(place(box(0.07, height, 0.07), px * (width / 2 - 0.08), pz * (depth / 2 - 0.07)), 'wood', '#b3966f');
    batch.add(place(box(width - 0.2, 0.04, depth - 0.12).translate(0, 0.24, 0), 0, 0), 'wood', '#b3966f');
  }
  // 旅店門廊下的一排靴子
  for (let i = 0; i < 6; i++) {
    const at = atDoorOf(SHOPS.inn, 0.35, -0.9 - i * 0.34);
    const turn = at.heading + Math.PI / 2;
    const color = ['#5b4331', '#43332a', '#6b4f38', '#3c312b', '#58483a', '#6a5a48'][i];
    for (const side of [-0.07, 0.07]) {
      const place = (geometry, pz, py) =>
        geometry
          .translate(side, py, pz)
          .rotateY(turn)
          .translate(at.x, floorHeight(at.x, at.y), -at.y);
      batch.add(place(drum(0.055, 0.05, 0.27, 7), 0, 0), 'plain', color);
      batch.add(place(box(0.09, 0.07, 0.22), 0.06, 0), 'plain', color);
    }
  }

  // 里程石過去：一棵長歪的樹，一塊平平的石頭。沒有人知道是做什麼的
  batch = batches.crooked;
  const tree = new THREE.Mesh(buildCrookedTree(), materials.deadwood);
  tree.name = 'crooked-tree';
  tree.position.copy(onGround(CROOKED_TREE.x, CROOKED_TREE.y, -0.2));
  tree.rotation.y = 0.7;
  const flat = FLAT_STONE;
  batch.add(
    rock(0.82, 12, { flatness: 0.26, detail: 2 }).translate(flat.x, groundHeight(flat.x, flat.y) + 0.08, -flat.y),
    'plain',
    '#a9a598',
  );

  // 村後的水窪
  batch = batches.pond;
  const pool = createPool(POND, POND.radius, groundHeight(POND.x, POND.y) + 0.1, uniforms);
  pool.material.uniforms.tint.value.set('#3c5a55');
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.4;
    const away = POND.radius + 0.35 + 0.5 * Math.sin(i * 3.1);
    const x = POND.x + Math.cos(angle) * away;
    const y = POND.y + Math.sin(angle) * away;
    batch.add(rock(0.16 + 0.12 * (i % 4), 40 + i, { flatness: 0.6 }).translate(x, groundHeight(x, y) + 0.03, -y), 'plain', '#8f8b81');
  }

  const blossom = new Blossom(quality, tree);

  return {
    blossom,
    solids: [
      { ...SIGN, radius: 0.5 },
      { ...LAMP_STUMP, radius: 0.32 },
      { ...offsetFrom(SPOTS.kiln, 4.9, 0.4), radius: 0.32 },
      { ...BUCKET, radius: 0.28 },
      { x: COUNTER.x, y: COUNTER.y, radius: 0.5 },
      { ...CROOKED_TREE, radius: 0.45 },
      { x: POND.x, y: POND.y, radius: POND.radius - 0.6 },
    ],
    meshes: [
      ...signMeshes,
      ...Object.entries(batches)
        .flatMap(([name, one]) => one.build(`lived-in-${name}`, materials))
        .map(mesh => ({ mesh, tall: 0.9, castsShadow: true })),
      { mesh: tree, tall: 5, castsShadow: true },
      { mesh: pool, within: 260 },
    ],
    writeSign: board.write,
  };
}
