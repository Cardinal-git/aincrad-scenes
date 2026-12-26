// 把同一處的零件依材質併成幾個網格，減少繪製次數。貼圖座標由世界位置投影，磚縫大小才會一致。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { mergeVertices } from '../../../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from '../lib/math.js';
import { offsetFrom } from '../lib/offset.js';
import { groundHeight } from '../terrain/land.js';
import { STUFFS, guessStuff } from '../view/stuffs.js';
import { alongGrain, grainAxis } from './grain-axis.js';
import { registerSeats } from './seats.js';

// 一張貼圖蓋幾公尺
const TEXTURE_METRES = {
  stone: 5.2,
  wood: 1.6,
  driftwood: 1.6,
  leaves: 1,
  roof: 2.6,
  tile: 2.6,
  plaster: 3,
  earth: 2,
  plain: 1,
  glow: 1,
  ember: 1,
};

const HAS_GRAIN = { wood: true, driftwood: true };
const RUNS_DOWN = new Set(['paint', 'straw']); // 這幾種自己畫的花紋是直的

// 這個零件的貼圖座標怎麼算：木頭順著長邊，其他的沿著面量
function projector(material, tint, positions, kind) {
  const metres = TEXTURE_METRES[material];
  const isDrawn = material === 'plain' && RUNS_DOWN.has(kind ?? guessStuff(tint));
  if (!HAS_GRAIN[material] && !isDrawn) return (uvs, x, y, z, nx, ny, nz) => pushProjected(uvs, x, y, z, nx, ny, nz, metres);
  const axis = grainAxis(positions);
  const shift = 7 * hash(Math.round(positions[0] * 50), Math.round(positions[1] * 50), Math.round(positions[2] * 50)); // 並排的木板花紋不一樣
  return (uvs, x, y, z, nx, ny, nz) => {
    const [along, across] = alongGrain(axis, x, y, z, [nx, ny, nz]);
    if (isDrawn) uvs.push(across / metres + shift, along / metres);
    else uvs.push(along / metres + shift, across / metres + shift);
  };
}

// 沿著面的方向量：平的用 x、z，立著的用水平距離和高度。面朝哪裡花紋都不會拉長
function pushProjected(uvs, x, y, z, nx, ny, nz, metres) {
  if (Math.abs(ny) > 0.7) {
    uvs.push(x / metres, z / metres);
    return;
  }
  const length = Math.hypot(nx, nz) || 1;
  uvs.push((x * nz - z * nx) / length / metres, y / metres);
}

export class PropBatch {
  constructor() {
    this.parts = {};
  }

  add(geometry, material, color = '#ffffff', variation = 0.12, kind = null) {
    if (material === 'seat') {
      registerSeats({ positions: geometry.attributes.position.array, isTwoSided: geometry.userData.isTwoSided });
      return this;
    }
    const named = STUFFS[material]; // 直接寫材料的名字也可以：'iron'、'linen'……
    if (named) return this.add(geometry, 'plain', color, variation, material);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!geometry.userData.isSmooth) flat.computeVertexNormals();
    const positions = flat.attributes.position.array;
    const normals = flat.attributes.normal.array;
    const tint = new THREE.Color(color);
    const part = this.#partFor(material);
    this.#describe(part, material, tint, positions, kind);
    const project = projector(material, tint, positions, kind);
    for (let vertex = 0; vertex < positions.length / 3; vertex++) {
      const k = vertex * 3;
      const [x, y, z] = [positions[k], positions[k + 1], positions[k + 2]];
      const [nx, ny, nz] = [normals[k], normals[k + 1], normals[k + 2]];
      part.positions.push(x, y, z);
      part.normals.push(nx, ny, nz);
      project(part.uvs, x, y, z, nx, ny, nz);
      const shade = 1 - variation * hash(Math.floor(vertex / 6), positions.length, 3);
      part.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    return this;
  }

  #partFor(material) {
    return (this.parts[material] ??= { positions: [], normals: [], uvs: [], colors: [], stuffs: [], wears: [] });
  }

  // 每個頂點是什麼做的、離地多高。wear 沒給就從地面量
  #describe(part, material, tint, positions, kind, wear = null) {
    const count = positions.length / 3;
    if (material === 'plain' || material === 'earth') {
      const [layer, rough, scale, depth] = STUFFS[kind ?? (material === 'earth' ? 'soil' : guessStuff(tint))];
      for (let i = 0; i < count; i++) part.stuffs.push(layer, rough, scale, depth);
    }
    if (material === 'glow' || material === 'ember' || material === 'deadwood') return;
    if (wear) {
      for (let i = 0; i < wear.length; i++) part.wears.push(wear[i]);
      return;
    }
    const ground = groundHeight(positions[0], -positions[2]);
    for (let i = 0; i < count; i++) part.wears.push(Math.max(0.002, positions[i * 3 + 1] - ground), 9);
  }

  // 已經算好位置、法線和貼圖座標的三角形（房子用）。uvs 是 null 就照世界位置投影
  addRaw(material, positions, normals, uvs, color = '#ffffff', variation = 0.12, { kind = null, wear = null } = {}) {
    const tint = color instanceof THREE.Color ? color : new THREE.Color(color);
    const part = this.#partFor(material);
    this.#describe(part, material, tint, positions, kind, wear);
    const project = uvs ? null : projector(material, tint, positions, kind);
    for (let i = 0; i < positions.length / 3; i++) {
      const k = i * 3;
      part.positions.push(positions[k], positions[k + 1], positions[k + 2]);
      part.normals.push(normals[k], normals[k + 1], normals[k + 2]);
      if (uvs) part.uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
      else project(part.uvs, positions[k], positions[k + 1], positions[k + 2], normals[k], normals[k + 1], normals[k + 2]);
      const shade = 1 - variation * hash(Math.floor(i / 6), Math.round(positions[0] * 10), 3);
      part.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    return this;
  }

  // 每種材質一個網格。materials 來自 places/materials.js
  build(name, materials) {
    return Object.entries(this.parts).map(([material, part]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(part.uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(part.colors, 3));
      if (material === 'plain' || material === 'earth')
        geometry.setAttribute('stuff', new THREE.Float32BufferAttribute(part.stuffs, 4));
      if (!['glow', 'ember', 'deadwood'].includes(material))
        geometry.setAttribute('wear', new THREE.Float32BufferAttribute(part.wears, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, materials[material]);
      mesh.name = `${name}-${material}`;
      return mesh;
    });
  }
}

// ---- 零件。都立在原點、底部貼 y = 0

// 引道用的箱子：長邊（z）往 side 那一頭每公尺降 slope，頂面從 0 開始往下斜
export function leaningBox(width, height, long, { slope, side }) {
  const shape = box(width, height, long);
  const { array } = shape.attributes.position;
  for (let i = 0; i < array.length; i += 3) array[i + 1] -= slope * (long / 2 + side * array[i + 2]);
  return shape;
}
export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0);

export const drum = (topRadius, bottomRadius, height, sides = 8) =>
  new THREE.CylinderGeometry(topRadius, bottomRadius, height, sides).translate(0, height / 2, 0);

export const cone = (radius, height, sides = 8) => new THREE.ConeGeometry(radius, height, sides).translate(0, height / 2, 0);

export function rock(radius, seed, { flatness = 0.72, detail = 1 } = {}) {
  const ball = new THREE.IcosahedronGeometry(radius, detail);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const geometry = mergeVertices(ball);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const key = Math.round((position.getX(i) / radius) * 40) + Math.round((position.getZ(i) / radius) * 40) * 97;
    const bulge = 0.76 + 0.46 * hash(key, Math.round((position.getY(i) / radius) * 40), seed);
    position.setXYZ(i, position.getX(i) * bulge, position.getY(i) * bulge * flatness, position.getZ(i) * bulge);
  }
  geometry.computeVertexNormals();
  geometry.userData.isSmooth = true;
  return geometry;
}

// 兩點之間的圓木；細的不畫端面
export function beam(from, to, radius, { sides = 6, tipRadius = radius } = {}) {
  const axis = to.clone().sub(from);
  const length = axis.length();
  const openEnded = radius < 0.06;
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  return new THREE.CylinderGeometry(tipRadius, radius, length, sides, 1, openEnded)
    .translate(0, length / 2, 0)
    .applyQuaternion(turn)
    .translate(from.x, from.y, from.z);
}

// ---- 位置換算：從某地點往右 right、沿路往前 forward

export { offsetFrom };

export const headingOf = spot => Math.atan2(spot.ty, spot.tx) - Math.PI / 2;

// 地面上 (x, y)、離地 height 的 three.js 座標
export const onGround = (x, y, height = 0) => new THREE.Vector3(x, groundHeight(x, y) + height, -y);

// 把零件擺到地點旁邊；turn 是相對於路的方向
export function placeAt(spot, geometry, { right = 0, forward = 0, height = 0, turn = 0 } = {}) {
  const at = offsetFrom(spot, right, forward);
  const point = onGround(at.x, at.y, height);
  return geometry.rotateY(turn + headingOf(spot)).translate(point.x, point.y, point.z);
}
