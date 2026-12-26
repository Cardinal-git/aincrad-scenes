// 同船殼的一點側傾。護舷、肋條和桅索接在曲面上，不蓋住船側的焦油。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { beam, box } from '../../places/prop-batch.js';
import { inlay } from '../../places/inlay.js';
import { groundHeight } from '../../terrain/land.js';
import { BOAT } from './plan.js';

export function strakes(part, quality, materials) {
  const fine = quality.name === 'desktop',
    n = fine ? 14 : 7;
  const { x, y, tx, ty, long, side, half } = BOAT;
  const heading = Math.atan2(ty, tx) + Math.PI / 2;
  const ground = groundHeight(x, y) - 0.06;
  return inlay(part, 'boat', materials, (batch) => {
    const put = (g, m, c) => batch.add(g.rotateZ(0.05).rotateY(heading).translate(x, ground, -y), m, c, 0.055);
    const spar = (a, b, r, c, m = 'driftwood') => put(beam(a, b, r, { sides: 4 }), m, c);
    const v = (...p) => new THREE.Vector3(...p);
    for (const sign of [-1, 1]) {
      const rim = (u, down = 0) => {
        const width = half * Math.min(1, 0.62 + 1.5 * u) * (1 - Math.max(0, (u - 0.45) / 0.55) ** 2.1);
        return v(sign * (Math.max(0.03, width) + 0.059), side + 0.92 * (u - 0.4) ** 2 - down, (u - 0.5) * long);
      };
      for (let i = 0; i < n; i++) {
        const a = i / n,
          b = (i + 1) / n;
        spar(rim(a, 0.13), rim(b, 0.13), 0.085, '#487573', 'paint');
        if (fine) spar(rim(a, 0.27), rim(b, 0.27), 0.045, '#cca069');
        if (i % 2 === 0) {
          const foot = rim(a, 0.47);
          foot.x *= 0.95;
          spar(foot, rim(a, -0.04), 0.067, '#71543a');
          if (fine)
            put(
              new THREE.OctahedronGeometry(0.042).translate(...rim(a, 0.14).toArray()).translate(sign * 0.085, 0, 0),
              'iron',
              '#c2995c',
            );
        }
      }
      // 上緊的支索與纏索木樁
      for (const u of [0.43, 0.89]) {
        const root = rim(u);
        spar(root, v(0, 5.65, 1.2), 0.019, '#72563c', 'rope');
        spar(root.clone().add(v(0, -0.16, 0)), root.clone().add(v(0, 0.26, 0)), 0.056, '#77512d');
      }
      for (const z of [-2.92, -1.83, -1.17, -0.18])
        put(box(0.12, 1.29, 0.09).translate(sign * 1.014, 1.12, z), 'driftwood', '#604833');
      for (const h of [1.69, 2.08, 2.32])
        put(box(0.16, 0.07, h === 2.32 ? 3.1 : 0.86).translate(sign * 1.03, h, -1.5), 'driftwood', '#d3aa76');
    }
    spar(v(0, 1.55, 4.6), v(0, 2.07, 4.94), 0.095, '#9d7246');
    spar(v(0, 2.05, 4.94), v(0, 5.67, 1.2), 0.021, '#866646', 'rope');
  });
}
