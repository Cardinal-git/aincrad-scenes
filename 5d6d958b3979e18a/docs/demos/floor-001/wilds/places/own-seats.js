// 居民自己搬來坐的東西：行程那一行寫 brings: 'stump'、'stool'、'bench'、'block'，那個位置就會有一張。
// 椅子和人用同一個位置，所以不會坐空。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { distance } from '../lib/math.js';
import { LOOKS } from '../people/looks.js';
import { bench } from './fittings.js';
import { floorHeight } from './floors.js';
import { PropBatch, box, drum } from './prop-batch.js';
import { seatMark } from './seats.js';

const MAKE = {
  stump(put) {
    put(drum(0.23, 0.27, 0.43, 11), 'wood', '#a5876a');
    put(drum(0.225, 0.225, 0.012, 11).translate(0, 0.43, 0), 'plain', '#cbb288');
    put(seatMark(0.3, 0.44), 'seat');
  },
  stool(put) {
    put(drum(0.19, 0.18, 0.05, 11).translate(0, 0.39, 0), 'wood', '#cbb08a');
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.4;
      put(
        new THREE.CylinderGeometry(0.022, 0.026, 0.42, 5)
          .rotateZ(Math.cos(angle) * 0.2)
          .rotateX(-Math.sin(angle) * 0.2)
          .translate(Math.cos(angle) * 0.13, 0.2, Math.sin(angle) * 0.13),
        'wood',
        '#a5876a',
      );
    }
    put(seatMark(0.3, 0.44), 'seat');
  },
  // 長裙的人蹲著做事時坐的矮木墩
  low(put) {
    put(drum(0.17, 0.2, 0.26, 10).translate(0, 0, 0.07), 'wood', '#a5876a');
    put(drum(0.166, 0.166, 0.01, 10).translate(0, 0.26, 0.07), 'plain', '#cbb288');
  },
  bench: put => bench(put, { length: 1.35 }),
  block(put) {
    put(box(0.72, 0.44, 0.46).translate(0, -0.02, 0), 'stone', '#c9c2b4');
    put(seatMark(0.5, 0.42), 'seat');
  },
};

const CROUCHES = new Set(['tend', 'scrub']);

export function createOwnSeats(residents, materials) {
  const batch = new PropBatch();
  const made = [];
  for (const { plan, look } of residents) {
    const wearsLongSkirt = (LOOKS[look]?.hem?.length ?? 0) > 0.5;
    // 蹲著做事才給矮木墩；同一個地方有時候站著做別的事，就不能放，腳會插進去
    const needsLow = ({ at, pose }) =>
      wearsLongSkirt &&
      at &&
      CROUCHES.has(pose) &&
      !plan.some(other => other.at && !CROUCHES.has(other.pose) && distance(other.at, at) < 0.5);
    for (const entry of plan) {
      const { at, brings = needsLow(entry) ? 'low' : null } = entry;
      if (!brings || made.some(one => distance(one, at) < 0.5)) continue;
      const height = floorHeight(at.x, at.y);
      MAKE[brings]((geometry, material, color, variation) =>
        batch.add(geometry.rotateY(at.heading + Math.PI / 2).translate(at.x, height, -at.y), material, color, variation),
      );
      made.push({ x: at.x, y: at.y, radius: brings === 'bench' ? 0.42 : 0.24, lens: 0 });
    }
  }
  return { solids: made, meshes: batch.build('own-seats', materials).map(mesh => ({ mesh, tall: 0.5, castsShadow: true })) };
}
