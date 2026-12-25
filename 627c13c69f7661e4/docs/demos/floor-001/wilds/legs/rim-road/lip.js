// 七公尺外才是人走的地方。讓貼地的鉚接片和斷層從草沿探出來，沿雲海近大遠小。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { box, drum, rock } from '../../places/prop-batch.js';
import { inlay } from '../../places/inlay.js';
import { atEdge } from './plan.js';

export function edgePlates(part, quality, materials) {
  const fine = quality.name === 'desktop';
  return inlay(part, 'brink', materials, (batch) => {
    for (const spot of [SPOTS.cliff, SPOTS.sunset, SPOTS.bolt]) {
      for (let j = -4; j <= 4; j++) {
        const seed = Math.floor(spot.x);
        const p = atEdge(spot, 1.6, j * 6.9 + (j % 3 ? (hash(j, seed) - 0.5) * 3.7 : 0));
        const top = groundHeight(p.x, p.y);
        const put = (g, kind, tint) => batch.add(g.rotateY(p.heading - Math.PI / 2).translate(p.x, top, -p.y), kind, tint);
        if (j % 3 === 0) {
          put(box(1.65, 0.2, 0.24).translate(0, 1.12, -1.45), 'iron', '#5d5547');
          put(box(1.35, 0.52, 3.7).translate(0, -0.24, -0.68), 'iron', '#504c43');
          put(box(0.86, 0.16, 3.8).translate(0, 0.26, -0.68), 'iron', '#88745a');
          for (const side of [-1, 1]) {
            put(drum(0.16, 0.19, 0.13, 6).translate(0, 0.41, side * 1.45 - 0.65), 'iron', '#453f34');
            put(box(0.18, 1.26, 0.27).translate(side * 0.46, 0.18, -1.45), 'iron', '#665647');
            put(box(0.31, 0.15, 0.39).translate(side * 0.46, 1.36, -1.45), 'iron', '#a88351');
            if (fine) {
              put(box(0.13, 0.25, 3.8).translate(side * 0.56, 0.17, -0.66), 'iron', '#a88a62');
              put(
                new THREE.TorusGeometry(0.24, 0.047, 5, 12).rotateY(Math.PI / 2).translate(0, 0.43, side * 1.05),
                'iron',
                '#725239',
              );
            }
          }
        } else {
          const size = 0.94 + hash(j, seed, 217) * 1.46;
          // 以石層平面投影，不把頂點法線當成紋理方向。
          const slab = rock(size, j + 120, { detail: fine ? 1 : 0 })
            .scale(1.45, 0.79, 1)
            .translate(0, -0.18, -0.75);
          slab.userData.isSmooth = false;
          put(slab, 'rock', '#80775f');
          const cap = rock(size, j + 120, { detail: 0 })
            .scale(1.22, 0.46, 0.96)
            .translate(0, 0.21 * size, -0.69);
          cap.userData.isSmooth = false;
          put(cap, 'rock', j % 2 ? '#a39776' : '#95916d');
          if (fine)
            for (let k = 0; k < 5; k++) {
              const r = 0.18 + hash(j, k, 22) * 0.63;
              put(
                rock(r, j * 7 + k, { detail: 0 }).translate((k - 2) * 0.98, -0.04, 2 * hash(j, k, 23)),
                'rock',
                k % 2 ? '#998e76' : '#686754',
              );
            }
        }
      }
    }
  });
}
