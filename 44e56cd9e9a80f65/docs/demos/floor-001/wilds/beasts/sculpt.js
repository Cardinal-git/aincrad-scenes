// 用一塊塊圓頭錐體融出有機的形體，順便算好骨架權重與頂點色。不需要模型檔。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, lerp } from '../lib/math.js';

const NEIGHBOUR_EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
];
const WEIGHT_FALLOFF = 0.028; // 公尺。越小，關節處的過渡越窄

// 形塊 { from, to, radius: [起, 迄], bone, flat 左右壓扁, blend 與別塊融合的寬度, mirrored 左右各一 }
export function expandMirrored(shapes) {
  return shapes.flatMap(shape => {
    if (!shape.mirrored) return [shape];
    const flip = ([x, y, z]) => [-x, y, z];
    return [
      { ...shape, bone: `${shape.bone}L` },
      { ...shape, bone: `${shape.bone}R`, from: flip(shape.from), to: flip(shape.to) },
    ];
  });
}

function distanceToShape(shape, x, y, z) {
  const flat = shape.flat ?? 1;
  const ax = shape.from[0] / flat;
  const dx = shape.to[0] / flat - ax;
  const dy = shape.to[1] - shape.from[1];
  const dz = shape.to[2] - shape.from[2];
  const qx = x / flat - ax;
  const qy = y - shape.from[1];
  const qz = z - shape.from[2];
  const t = clamp((qx * dx + qy * dy + qz * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1);
  const surface = lerp(shape.radius[0], shape.radius[1], t);
  return (Math.hypot(qx - dx * t, qy - dy * t, qz - dz * t) - surface) * Math.min(1, flat);
}

export function blendedDistance(shapes, x, y, z) {
  let result = Infinity;
  for (const shape of shapes) {
    const distance = distanceToShape(shape, x, y, z);
    if (result === Infinity) {
      result = distance;
      continue;
    }
    const blend = shape.blend ?? 0.05;
    const overlap = Math.max(0, blend - Math.abs(result - distance)) / blend;
    result = Math.min(result, distance) - overlap * overlap * blend * 0.25;
  }
  return result;
}

// 從正前方看進去，(x, y) 那一點的表面在多前面。五官要貼在這裡
export function frontOf(shapes, x, y, from = 0.2) {
  for (let z = from; z > -from; z -= 0.001) if (blendedDistance(shapes, x, y, z) < 0) return z;
  return 0;
}

function boundsOf(shapes, margin) {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const shape of shapes) {
    const reach = Math.max(...shape.radius) + margin;
    for (let axis = 0; axis < 3; axis++) {
      low[axis] = Math.min(low[axis], shape.from[axis] - reach, shape.to[axis] - reach);
      high[axis] = Math.max(high[axis], shape.from[axis] + reach, shape.to[axis] + reach);
    }
  }
  return { low, high };
}

// 每個跨過表面的格子放一個頂點，相鄰四格連成一面（surface nets）
function extractSurface(shapes, cell) {
  const { low, high } = boundsOf(shapes, cell * 2);
  const size = low.map((value, axis) => Math.ceil((high[axis] - value) / cell) + 1);
  const indexOf = (i, j, k) => (k * size[1] + j) * size[0] + i;
  const field = new Float32Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++) {
    for (let j = 0; j < size[1]; j++) {
      for (let i = 0; i < size[0]; i++) {
        field[indexOf(i, j, k)] = blendedDistance(shapes, low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
      }
    }
  }

  const vertexOf = new Int32Array(field.length).fill(-1);
  const positions = [];
  for (let k = 0; k < size[2] - 1; k++) {
    for (let j = 0; j < size[1] - 1; j++) {
      for (let i = 0; i < size[0] - 1; i++) {
        const corner = q => field[indexOf(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
        const sum = [0, 0, 0];
        let crossings = 0;
        for (const [a, b] of NEIGHBOUR_EDGES) {
          const da = corner(a);
          const db = corner(b);
          if (da < 0 === db < 0) continue;
          const t = da / (da - db);
          for (let axis = 0; axis < 3; axis++) sum[axis] += lerp((a >> axis) & 1, (b >> axis) & 1, t);
          crossings++;
        }
        if (crossings === 0) continue;
        vertexOf[indexOf(i, j, k)] = positions.length / 3;
        [i, j, k].forEach((step, axis) => positions.push(low[axis] + (step + sum[axis] / crossings) * cell));
      }
    }
  }

  const index = [];
  const addFace = (a, b, c, d, facesOut) => {
    if (facesOut) index.push(a, b, c, a, c, d);
    else index.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < size[2] - 1; k++) {
    for (let j = 1; j < size[1] - 1; j++) {
      for (let i = 1; i < size[0] - 1; i++) {
        const v = (di, dj, dk) => vertexOf[indexOf(i + di, j + dj, k + dk)];
        const inside = field[indexOf(i, j, k)] < 0;
        if (inside !== field[indexOf(i + 1, j, k)] < 0) addFace(v(0, -1, -1), v(0, 0, -1), v(0, 0, 0), v(0, -1, 0), inside);
        if (inside !== field[indexOf(i, j + 1, k)] < 0) addFace(v(-1, 0, -1), v(-1, 0, 0), v(0, 0, 0), v(0, 0, -1), inside);
        if (inside !== field[indexOf(i, j, k + 1)] < 0) addFace(v(-1, -1, 0), v(0, -1, 0), v(0, 0, 0), v(-1, 0, 0), inside);
      }
    }
  }
  return { positions, index };
}

function normalAt(shapes, x, y, z, step) {
  const normal = [
    blendedDistance(shapes, x + step, y, z) - blendedDistance(shapes, x - step, y, z),
    blendedDistance(shapes, x, y + step, z) - blendedDistance(shapes, x, y - step, z),
    blendedDistance(shapes, x, y, z + step) - blendedDistance(shapes, x, y, z - step),
  ];
  const length = Math.hypot(...normal) || 1;
  return normal.map(value => value / length);
}

// 離哪幾塊最近，就跟著那幾根骨頭動；最多四根。closest 是最近的那一塊
function boneWeightsAt(shapes, x, y, z) {
  const distances = shapes.map(shape => distanceToShape(shape, x, y, z));
  const nearest = Math.min(...distances);
  const weights = {};
  distances.forEach((distance, i) => {
    const weight = Math.exp(-(distance - nearest) / WEIGHT_FALLOFF);
    const { bone } = shapes[i];
    weights[bone] = Math.max(weights[bone] ?? 0, weight);
  });
  const strongest = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
  return {
    closest: shapes[distances.indexOf(nearest)],
    weights: strongest.map(([bone, weight]) => ({ bone, weight: weight / total })),
  };
}

// cell：網格大小；swell：整體加粗（粗網格才不會把細腿吃掉）；paint(顏色, 位置, 法線, 最近的形塊)
export function sculpt(shapes, { cell, swell = 0, boneIndex, paint }) {
  const solid = expandMirrored(shapes).map(shape => ({
    ...shape,
    radius: shape.radius.map(radius => radius + swell),
  }));
  const { positions, index } = extractSurface(solid, cell);
  const count = positions.length / 3;
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const color = new THREE.Color();
  for (let vertex = 0; vertex < count; vertex++) {
    const [x, y, z] = positions.slice(vertex * 3, vertex * 3 + 3);
    const normal = normalAt(solid, x, y, z, cell * 0.4);
    normals.set(normal, vertex * 3);
    const { closest, weights } = boneWeightsAt(solid, x, y, z);
    weights.forEach(({ bone, weight }, slot) => {
      skinIndex[vertex * 4 + slot] = boneIndex[bone];
      skinWeight[vertex * 4 + slot] = weight;
    });
    paint(color, { x, y, z }, normal, closest);
    colors.set([color.r, color.g, color.b], vertex * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setIndex(index);
  return geometry;
}

// 硬的小零件（獠牙、眼、蹄、耳、鬃）：整塊跟著一根骨頭
export function attachRigid(geometry, bone, color) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!flat.attributes.normal) flat.computeVertexNormals();
  const count = flat.attributes.position.count;
  const tint = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let vertex = 0; vertex < count; vertex++) {
    colors.set([tint.r, tint.g, tint.b], vertex * 3);
    skinIndex[vertex * 4] = bone;
    skinWeight[vertex * 4] = 1;
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', flat.attributes.position);
  result.setAttribute('normal', flat.attributes.normal);
  result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  result.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  result.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  return result;
}

export function mergeSkinned(geometries) {
  const names = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];
  if (geometries.every(geometry => geometry.attributes.stuff)) names.push('stuff'); // 人物才有：是布、皮還是頭髮
  const merged = new THREE.BufferGeometry();
  for (const name of names) {
    const { itemSize } = geometries[0].attributes[name];
    const arrays = geometries.map(geometry => geometry.attributes[name].array);
    const total = arrays.reduce((sum, array) => sum + array.length, 0);
    const Type = name === 'skinIndex' ? Uint16Array : Float32Array;
    const values = new Type(total);
    let offset = 0;
    for (const array of arrays) {
      values.set(array, offset);
      offset += array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  }
  const index = [];
  let base = 0;
  for (const geometry of geometries) {
    const { count } = geometry.attributes.position;
    if (geometry.index) for (const vertex of geometry.index.array) index.push(vertex + base);
    else for (let vertex = 0; vertex < count; vertex++) index.push(vertex + base);
    base += count;
  }
  merged.setIndex(index);
  return merged;
}

// joints：{ 名稱: { parent, at } }，at 是站姿時的位置
export function createSkeleton(joints) {
  const names = Object.keys(joints);
  const bones = {};
  const boneIndex = {};
  names.forEach((name, i) => {
    const { parent, at } = joints[name];
    const origin = parent ? joints[parent].at : [0, 0, 0];
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]);
    bones[name] = bone;
    boneIndex[name] = i;
    if (parent) bones[parent].add(bone);
  });
  return { bones, boneIndex, list: names.map(name => bones[name]), root: bones[names[0]] };
}
