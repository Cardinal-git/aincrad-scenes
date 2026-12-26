// 在原有的七排木樁間接榫。人走的棧板、缺板、釣位、水尺照舊。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { beam, drum, offsetFrom } from '../../places/prop-batch.js';
import { groundHeight } from '../../terrain/land.js';
import { inlay } from '../../places/inlay.js';
import { JETTY, JETTY_TOP } from './plan.js';

export function bracedPier(part, quality, materials) {
  const fine = quality.name === 'desktop';
  return inlay(part, 'jetty', materials, (batch) => {
    const at = (x, z, y) => {
      const p = offsetFrom(JETTY, x, z);
      return new THREE.Vector3(p.x, JETTY_TOP + y, -p.y);
    };
    const brace = (a, b, r, color) => batch.add(beam(a, b, r, { sides: 4 }), 'driftwood', color, 0.09);
    for (let i = 0; i < 7; i++) {
      const z = 1 + i * 4;
      brace(at(-1.38, z, -0.27), at(1.38, z, -0.27), 0.18, '#806549');
      for (const side of [-1, 1]) {
        const x = JETTY.half * side;
        const point = at(x, z, 0);
        const foot = groundHeight(point.x, -point.z) - JETTY_TOP;
        const ring = (y, r, h, tint, kind) =>
          batch.add(drum(r, r + 0.009, h, fine ? 10 : 6).translate(point.x, JETTY_TOP + y, point.z), kind, tint);
        if (i % 2) {
          ring(0.66, 0.155, 0.11, '#484140', 'iron');
          ring(0.73, 0.129, 0.06, '#b69466', 'driftwood');
          for (let j = 0; j < (fine ? 5 : 1); j++) ring(0.37 + j * 0.034, 0.144, fine ? 0.032 : 0.14, '#b79968', 'rope');
        }
        if (i === 0 || foot > -0.75) continue;
        const bottom = Math.max(foot + 0.16, -2.4);
        brace(at(x + side * 0.09, z, bottom), at(x + side * 0.09, z - 4, -0.26), 0.099, '#967555');
        if (fine) {
          const previous = at(x, z - 4, 0);
          const low = Math.max(groundHeight(previous.x, -previous.z) - JETTY_TOP + 0.15, -2.4);
          if (low < -0.65 && i % 2 === 0)
            brace(at(x - side * 0.09, z - 4, low), at(x - side * 0.09, z, -0.26), 0.083, '#735b43');
          ring(foot - 0.08, 0.175, 0.38, '#635343', 'driftwood');
          ring(bottom, 0.16, 0.095, '#705849', 'iron');
        }
      }
    }
  });
}
