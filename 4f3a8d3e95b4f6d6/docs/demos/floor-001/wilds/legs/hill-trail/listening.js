// 孔沿被風磨掉一圈；不封住原洞，也不把傾倒處砌回去。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash, TAU, lerp } from '../../lib/math.js';
import { placeAt, box } from '../../places/prop-batch.js';
import { inlay } from '../../places/inlay.js';
import { WALL } from './plan.js';

export function wornCourses(part, quality, materials) {
  const fine = quality.name === 'desktop';
  const count = fine ? 12 : 6,
    span = WALL.length / count;
  return inlay(part, 'whispering-wall', materials, (batch) => {
    for (let i = 0; i < count; i++) {
      const along = (i + 0.5) * span - WALL.length / 2;
      if (Math.abs(along + 4.2) < span * 0.75) continue;
      const bow = 0.9 * Math.sin((along / WALL.length) * Math.PI);
      const at = { right: -Math.abs(bow) * 0.6, forward: along, turn: Math.PI / 2 + 0.05 * bow };
      const put = (g, color) => batch.add(placeAt(WALL, g, at), 'stone', color, 0.08);
      const tall = WALL.height * (0.74 + 0.3 * hash(i, 975));
      const next = WALL.height * (0.74 + 0.3 * hash(i + 1, 975));
      const steps = fine ? 6 : 4;
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const g = box(span / steps - 0.025, 0.12 + 0.24 * hash(i, k, 67), 0.73 + 0.13 * hash(i, k, 68));
        put(
          g.rotateZ(Math.atan2(next - tall, span)).translate(span * (t - 0.5), lerp(tall, next, t) - 0.09, 0),
          k % 3 ? '#b6ab92' : '#8c906a',
        );
      }
      const holes = fine ? 5 : 4;
      for (let k = 0; k < holes; k++) {
        const r = (fine ? 0.1 : 0.15) + 0.13 * hash(i, k, 977);
        const x = ((k + 0.5) / holes - 0.5) * span * 0.82,
          y = 0.55 + (tall - 1.1) * hash(i, k, 978);
        const n = fine ? 18 : 9;
        const rim = new THREE.RingGeometry(r, r + 0.05, n);
        const p = rim.attributes.position;
        for (let v = 0; v <= n; v++) {
          const a = (TAU * v) / n,
            radius = r + 0.04 + hash(k, v % n, i) * 0.039;
          p.setZ(v, 0.323);
          p.setXYZ(v + n + 1, radius * Math.cos(a), radius * Math.sin(a), 0.315 + 0.036 * hash(v % n, i, 52));
        }
        rim.userData.isSmooth = true;
        put(rim.translate(x, y, 0), k % 2 ? '#bba47c' : '#96846c');
        if (fine) {
          const streak = box(0.07, r * 0.8, 0.012).rotateZ(0.1);
          put(streak.translate(x, y - r * 1.83, 0.313), '#666d46');
        }
      }
    }
  });
}
