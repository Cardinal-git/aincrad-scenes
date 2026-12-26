// 把五格畫在地上。slab：底下要不要鋪石板；ink：用什麼顏色畫（城裡用炭，漁村用貝殼灰）
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { HOPSCOTCH } from './hopscotch-plan.js';
import { box, placeAt } from './prop-batch.js';

export function drawHopscotch(batch, spot, { slab = true, ink = '#2f2a26' } = {}) {
  for (const { number, forward, side } of HOPSCOTCH) {
    const at = { forward: forward * 0.72 - 0.7, right: side * 0.37, height: slab ? -0.026 : -0.045 };
    const draw = (geometry, lift = 0) => batch.add(placeAt(spot, geometry, { ...at, height: 0.026 + lift }), 'plain', ink);
    if (slab) batch.add(placeAt(spot, box(0.68, 0.05, 0.68), at), 'plain', number % 2 ? '#a9a192' : '#b7af9f');
    for (const edge of [-0.3, 0.3]) {
      draw(box(0.62, 0.004, 0.022).translate(0, 0, edge));
      draw(box(0.022, 0.004, 0.62).translate(edge, 0, 0));
    }
    for (let i = 0; i < number; i++)
      draw(box(0.018, 0.004, 0.16).translate((-0.05 * (number - 1)) / 2 + i * 0.05, 0, number === 4 ? -0.12 : 0));
    if (number !== 4) continue;
    // 最後一格的小記號：半圈套一個點
    draw(new THREE.TorusGeometry(0.1, 0.012, 4, 14, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, 0.16), 0.004);
    draw(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 10).translate(0, 0, 0.13), 0.002);
  }
}
