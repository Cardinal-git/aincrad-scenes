// 把幾塊上了色的形狀併成一個網格，一隻小動物才不會畫十幾次。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

// 回傳去掉索引、帶頂點顏色的形狀
export function painted(geometry, color) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!flat.attributes.normal) flat.computeVertexNormals();
  const { r, g, b } = new THREE.Color(color);
  const { count } = flat.attributes.position;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

export function mergePainted(parts) {
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const values = new Float32Array(parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0));
    let offset = 0;
    for (const part of parts) {
      values.set(part.attributes[name].array, offset);
      offset += part.attributes[name].array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  return merged;
}
