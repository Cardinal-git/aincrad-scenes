// 原來的切面、土磚和水池不搬；沿著採挖的邊緣加上歪斜的斷面和碎屑。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { SPOTS } from '../../terrain/land.js';
import { PropBatch, placeAt, rock } from '../../places/prop-batch.js';
import { createPeat as field } from './places.js';

export function createPeat(quality, materials, uniforms) {
  const peat = field(quality, materials, uniforms);
  const fine = quality.name === 'desktop';
  const batch = new PropBatch();
  const n = fine ? 58 : 26;
  // 順著每一鏟留的縫，薄層的斷面露出乾濕不同的顏色。
  for (let i = 0; i < n; i++) {
    const right = -12 + (i + 0.5) * 24 / n;
    const front = 3.2 + (Math.floor(right / 5.5) % 2 ? 0 : 1.1) + 0.1 * hash(i, 453);
    const at = (shape, forward, height, color) =>
      batch.add(placeAt(SPOTS.peat, shape, { right, forward, height }), 'earth', color);
    const bank = new THREE.PlaneGeometry(24.2 / n, 0.84, 1, fine ? 8 : 4);
    const p = bank.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j);
      p.setXYZ(j, p.getX(j), y + 0.036 * hash(i, j, 455), 0.04 + 0.14 * hash(i, j, 456) - 0.18 * y);
    }
    at(bank, front - 3.4, 0.38, i % 3 ? '#594030' : '#473025');
    const clod = rock(0.1 + hash(i, 457) * 0.19, i + 492, { detail: fine ? 1 : 0 });
    at(clod, front - 3.65 - 0.32 * hash(i, 459), 0.04, '#473122');
    const sod = rock(0.18, i + 489, { flatness: 0.54, detail: 0 }).scale(2.3, 0.78, 1.5);
    at(sod, front - 3.49, 0.82, i % 2 ? '#626632' : '#636b31');
  }
  peat.meshes.push(...batch.build('peat-bank', materials).map(mesh => ({ mesh, tall: 1.2 })));
  return peat;
}
