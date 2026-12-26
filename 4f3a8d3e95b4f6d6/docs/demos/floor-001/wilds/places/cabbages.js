// 菜田畫出來的樣子：一顆顆的菜、欄杆、被拱出來的土、稻草人。位置來自 plot.js。
import { peggedPost } from './joinery.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';
import { CROP_CELLS, CROP_COUNT } from '../view/textures.js';
import { createLeafMaterial } from './leaf-material.js';
import { PropBatch, beam, box, cone, onGround, placeAt, rock } from './prop-batch.js';

const WOOD = '#c9ab84';

function createCabbageGeometry() {
  const positions = [];
  const colors = [];
  const addRing = (innerRadius, outerRadius, innerHeight, outerHeight, leaves, spin, color) => {
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * TAU + spin;
      const b = a + (TAU / leaves) * 0.92;
      const middle = (a + b) / 2;
      positions.push(Math.cos(middle) * innerRadius, innerHeight, Math.sin(middle) * innerRadius);
      positions.push(Math.cos(b) * outerRadius, outerHeight, Math.sin(b) * outerRadius);
      positions.push(Math.cos(a) * outerRadius, outerHeight, Math.sin(a) * outerRadius);
      for (let k = 0; k < 3; k++) colors.push(...color.map(value => value * (k ? 1 : 0.55)));
    }
  };
  addRing(0.02, 0.4, 0.03, 0.15, 5, 0, [0.075, 0.15, 0.045]);
  addRing(0.02, 0.27, 0.1, 0.3, 5, 0.6, [0.135, 0.235, 0.07]);
  addRing(0.0, 0.13, 0.32, 0.25, 4, 0.2, [0.225, 0.32, 0.115]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const normals = [];
  for (let i = 0; i < positions.length; i += 3) {
    const normal = new THREE.Vector3(positions[i], positions[i + 1] * 0.8 + 0.12, positions[i + 2]).normalize();
    normals.push(normal.x, normal.y, normal.z);
  }
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

// isBare(位置)：這裡不種
export function buildCabbages(plot, low, isBare = () => false) {
  const { halfLength, halfWidth, pits, inField } = plot;
  const plants = [];
  const rowGap = low ? 2.42 : 1.6;
  const rows = (halfWidth - 4.5) / rowGap;
  const perRow = Math.floor((halfLength - 3.5) / 1.15);
  for (let row = -Math.floor(rows); row <= rows; row++) {
    for (let k = -perRow; k <= perRow; k++) {
      const at = { along: k * 1.15 + 0.3 * hash(row, k), across: row * rowGap };
      const toPit = Math.min(Infinity, ...pits.map(pit => Math.hypot(at.along - pit.along, at.across - pit.across)));
      const eaten = toPit < 3.6 + 1.2 * hash(row, k, 4) || hash(row, k, 5) > 0.82;
      if (!eaten && !isBare(at)) plants.push({ ...inField(at), scale: 0.85 + 0.5 * hash(row, k, 6), turn: hash(row, k, 7) * TAU });
    }
  }
  const matrices = plants.map(plant =>
    new THREE.Matrix4()
      .makeRotationY(plant.turn)
      .scale(new THREE.Vector3().setScalar(plant.scale))
      .setPosition(plant.x, groundHeight(plant.x, plant.y), -plant.y),
  );
  const material = low
    ? new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })
    : createLeafMaterial();
  const mesh = new THREE.InstancedMesh(low ? createCabbageGeometry() : createLeafyCabbage(1), material, plants.length);
  mesh.name = 'cabbages';
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.computeBoundingSphere();
  if (!low) showDetailNearby(mesh, matrices);
  return mesh;
}

// ---- 走近才換上的高麗菜：中間一顆球，外面一圈圈有葉脈的葉子

// rows：一片葉子分幾段；1 是遠一點看的
function createLeafyCabbage(rows) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const cell = (u, v) => [(CROP_CELLS.greens + 0.01 + 0.98 * u) / CROP_COUNT, 0.01 + 0.98 * v];
  // 一片葉子分三段往外翻，兩側往上捲
  const addLeaf = (turn, reach, rise, wide, opens, tint) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (u, t) => {
      const out = 0.05 + reach * Math.sin((t * Math.PI) / 2) ** (opens ? 0.9 : 1.5);
      const up = rise * (opens ? Math.sin(t * Math.PI * 0.62) : t ** 0.8) + 0.05 * Math.abs(u) * wide * 6;
      const across = u * wide * Math.sin(Math.PI * (0.16 + 0.66 * t));
      return [c * out - s * across, 0.02 + up, s * out + c * across];
    };
    const put = (u, t) => {
      const p = at(u, t);
      positions.push(...p);
      const n = new THREE.Vector3(p[0], p[1] * 0.7 + 0.18, p[2]).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(...cell(0.5 + u * 0.5, t));
      const light = 0.5 + 0.5 * t;
      colors.push(...tint.map(value => value * light));
    };
    for (let k = 0; k < rows; k++)
      for (const [left, right] of rows > 1
        ? [
            [-1, 0],
            [0, 1],
          ]
        : [[-1, 1]]) {
        const [a, b] = [k / rows, (k + 1) / rows];
        for (const [u, t] of [
          [left, a],
          [right, a],
          [right, b],
          [left, a],
          [right, b],
          [left, b],
        ])
          put(u, t);
      }
  };
  const isNear = rows > 1;
  const outer = isNear ? 6 : 5;
  for (let i = 0; i < outer; i++) addLeaf((i / outer) * TAU, 0.36, 0.17, 0.2, true, [0.13, 0.225, 0.075]);
  for (let i = 0; i < 5; i++) addLeaf((i / 5) * TAU + 0.5, 0.25, 0.26, 0.19, false, [0.2, 0.31, 0.11]);
  for (let i = 0; i < (isNear ? 4 : 0); i++) addLeaf((i / 4) * TAU + 0.2, 0.13, 0.31, 0.16, false, [0.3, 0.41, 0.17]);
  const head = new THREE.SphereGeometry(isNear ? 0.145 : 0.17, isNear ? 9 : 5, isNear ? 6 : 3).translate(0, 0.17, 0).toNonIndexed();
  const { position, normal } = head.attributes;
  for (let i = 0; i < position.count; i++) {
    positions.push(position.getX(i), position.getY(i), position.getZ(i));
    normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
    uvs.push(...cell(0.5 + position.getX(i) * 1.6, 0.35 + position.getY(i) * 1.1));
    colors.push(0.4, 0.5, 0.24);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

const DETAIL_WITHIN = 13;
const DETAIL_MOST = 330;
// 走動時把離鏡頭近的幾棵從 coarse 換到細的那一組
function showDetailNearby(coarse, matrices) {
  const fine = new THREE.InstancedMesh(createLeafyCabbage(3), coarse.material, DETAIL_MOST);
  fine.name = 'cabbages-near';
  fine.frustumCulled = false;
  fine.receiveShadow = true;
  fine.count = 0;
  coarse.add(fine);
  const places = matrices.map(matrix => new THREE.Vector3().setFromMatrixPosition(matrix));
  const sortedAt = new THREE.Vector3(Infinity, 0, 0);
  coarse.onBeforeRender = (renderer, scene, camera) => {
    if (camera.position.distanceTo(sortedAt) < 1.5) return;
    sortedAt.copy(camera.position);
    let [near, far] = [0, 0];
    matrices.forEach((matrix, i) => {
      if (near < DETAIL_MOST && places[i].distanceTo(camera.position) < DETAIL_WITHIN) fine.setMatrixAt(near++, matrix);
      else coarse.setMatrixAt(far++, matrix);
    });
    [fine.count, coarse.count] = [near, far];
    fine.instanceMatrix.needsUpdate = coarse.instanceMatrix.needsUpdate = true;
  };
}

// raise：{ fallen, stood } 兩個批次，玩家扶得起來的那一格分開畫
export function addFence(batch, plot, raise = null) {
  const { spot: field, inField, panels } = plot;
  const post = (along, across, lean = 0, into = batch) => {
    const geometry = box(0.14, 1.2, 0.14).rotateX(lean);
    peggedPost(into, field, { right: across, forward: along }, lean, Math.abs(across) === plot.halfWidth && across > 0);
    into.add(placeAt(field, geometry, { right: across, forward: along, height: -0.1 }), 'wood', WOOD);
  };
  const rails = (from, to, fallen = false, into = batch) => {
    const a = inField(from);
    const b = inField(to);
    for (const height of [0.45, 0.85]) {
      const start = onGround(a.x, a.y, fallen ? 0.06 : height);
      const end = onGround(b.x, b.y, fallen ? height * 0.4 : height);
      into.add(beam(start, end, 0.05, { sides: 4 }), 'wood', WOOD);
    }
  };
  for (const panel of panels) {
    const { from, to, isDown, isFirstDown } = panel;
    if (raise && panel === plot.mendable) {
      post(from.along, from.across, 0.9, raise.fallen);
      rails(from, to, true, raise.fallen);
      post(from.along, from.across, 0, raise.stood);
      post(to.along, to.across, 0.06, raise.stood);
      rails(from, to, false, raise.stood);
      continue;
    }
    post(from.along, from.across, isDown ? 0.9 : 0);
    if (!isDown || isFirstDown) rails(from, to, isDown);
  }
}

export function addTurnedSoil(batch, { spot: field, pits }, count) {
  for (let i = 0; i < count; i++) {
    const pit = pits[i % pits.length];
    const radius = 4 * Math.sqrt(hash(i, 21));
    const angle = hash(i, 22) * TAU;
    const at = { right: pit.across + Math.sin(angle) * radius, forward: pit.along + Math.cos(angle) * radius, height: 0.01 };
    const clod = rock(0.07 + 0.15 * hash(i, 23), i, { detail: 0, flatness: 0.6 });
    batch.add(placeAt(field, clod, at), 'earth', hash(i, 24) > 0.3 ? '#5a4230' : '#7a5b42');
  }
}

export function addScarecrow(batch, field, at) {
  batch.add(placeAt(field, box(0.09, 2.1, 0.09), at), 'wood', WOOD);
  batch.add(placeAt(field, box(1.5, 0.08, 0.08), { ...at, height: 1.45, turn: 0.3 }), 'wood', WOOD);
  const coat = new THREE.ConeGeometry(0.42, 0.9, 8, 1, true).translate(0, 0.45, 0);
  batch.add(placeAt(field, coat, { ...at, height: 0.85 }), 'plain', '#7d6650');
  batch.add(placeAt(field, new THREE.SphereGeometry(0.17, 9, 7), { ...at, height: 1.85 }), 'plain', '#cdb98d');
  batch.add(placeAt(field, cone(0.36, 0.3, 10), { ...at, height: 1.95 }), 'plain', '#9c7f45');
}
