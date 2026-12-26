// 這塊表面是什麼做的。每個頂點帶一個 stuff：種類、橫向、縱向、哪一張臉。
// 種類決定 person-material.js 怎麼畫：皮膚、布的皺摺、皮革的紋、金屬的反光、頭髮的絲。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

export const STUFF = { skin: 0, cloth: 1, leather: 2, metal: 3, hair: 4, face: 5, blade: 6 };

// at(第幾個頂點) 回傳 [橫, 縱]；沒有就是 0
export function markStuff(geometry, kind, { at, faceSlot = 0 } = {}) {
  const { count } = geometry.attributes.position;
  const values = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [u, v] = at?.(i) ?? [0, 0];
    values.set([Array.isArray(kind) ? kind[i] : kind, u, v, faceSlot], i * 4);
  }
  geometry.setAttribute('stuff', new THREE.BufferAttribute(values, 4));
  return geometry;
}
