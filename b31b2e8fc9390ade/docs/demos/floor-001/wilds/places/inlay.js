// 既有物件的裝飾層。只跟同地點、同材質的靜態網格合併；沿用該處的可見距離和陰影規則。
import { mergeGeometries } from '../../../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { PropBatch } from './prop-batch.js';

export function inlay(part, name, materials, draw) {
  const batch = new PropBatch();
  draw(batch);
  for (const detail of batch.build(name, materials)) {
    const match = part.meshes.find(({ mesh }) => mesh.name === detail.name);
    if (!match) throw new Error('Missing surface: ' + detail.name);
    const original = match.mesh.geometry;
    const combined = mergeGeometries([original, detail.geometry]);
    combined.computeBoundingSphere();
    match.mesh.geometry = combined;
    original.dispose();
    detail.geometry.dispose();
  }
  return part;
}
