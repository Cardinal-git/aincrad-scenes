// 殘存的券石和柱頭。中庭、地面的圖與兩根倒柱仍留在原位。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { box, drum, placeAt, rock } from '../../places/prop-batch.js';
import { inlay } from '../../places/inlay.js';
import { HALL } from './plan.js';

export function arcade(part, quality, materials) {
  const fine = quality.name === 'desktop';
  const pale = '#d6c9a9',
    grey = '#958e80',
    dark = '#787467';
  return inlay(part, 'hall', materials, (batch) => {
    const put = (g, right, forward, height, tint, turn = 0) =>
      batch.add(placeAt(HALL, g, { right, forward, height, turn }), 'stone', tint, 0.06);
    for (const side of [-1, 1]) {
      for (const [y, w, h, color] of [
        [0, 1.28, 0.37, grey],
        [2.75, 1, 0.16, pale],
        [2.91, 1.29, 0.23, grey],
        [3.14, 1.4, 0.13, pale],
      ])
        put(box(w, h, 0.99), 5.5, side * 1.15, y, color);
      put(drum(0.195, 0.24, 2.52, fine ? 10 : 6), 5.93, side * 1.15, 0.31, pale);
    }
    // 路口上方完整的承重弧，後方僅剩一側拱腳。
    const arch = (right, forward, bottom, r, n, remaining) => {
      for (let i = 0; i < remaining; i++) {
        const angle = ((i + 0.5) * Math.PI) / n;
        const a = remaining === n ? angle : Math.PI - angle;
        const tall = 0.42 + 0.17 * hash(i, 430);
        const w = 2 * r * Math.tan(Math.PI / (2 * n));
        const g = box(w, tall, 0.96 + hash(i, 433) * 0.19);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) * (0.977 + p.getY(k) / r));
        g.translate(0, r, 0).rotateZ(a - Math.PI / 2);
        put(g, right, forward, bottom, i % 3 ? pale : grey, Math.PI / 2);
      }
    };
    arch(5.5, 0, 3.6, 1.32, fine ? 17 : 9, fine ? 17 : 9);
    arch(-3.9, -2.42, 3.29, 2.18, 15, 6);
    for (const [x, z, y] of [
      [-3.9, -4.6, 3.08],
      [3.9, -4.6, 1.18],
      [-3.9, -0.2, 0.68],
      [3.9, -0.2, 3.68],
      [-3.9, 4.2, 2.28],
      [3.9, 4.2, 0.88],
    ]) {
      put(drum(0.58, 0.44, 0.21, 8), x, z, y - 0.13, grey);
      put(box(1.21, 0.18, 1.21).rotateY(0.12 * hash(y * 10, 211)), x, z, y + 0.07, pale);
      if (fine) for (let i = 0; i < 4; i++) put(drum(0.49, 0.48, 0.063, 12), x, z, 0.29 + ((y - 0.34) * i) / 4, dark);
    }
    for (const [right, forward, top, len, across] of [
      [-5.5, -4.6, 2.6, 5, false],
      [5.5, 4.6, 3.1, 4.8, false],
      [-3.6, 7.5, 3.4, 3.6, true],
    ]) {
      const n = fine ? 11 : 5;
      for (let i = 0; i < n; i++) {
        const t = (i / n - 0.5) * len;
        const h = 0.17 + 0.61 * hash(i, forward * 10, 57);
        put(
          rock(0.56, i + 271, { detail: 0 }).scale((len / n) * 1.4, h, 0.76),
          right + (across ? t : 0),
          forward + (across ? 0 : t),
          top,
          i % 2 ? grey : dark,
          across ? 0 : Math.PI / 2,
        );
      }
    }
    for (const e of part.meshes) if (e.mesh.name === 'hall-stone') e.tall = 6;
  });
}
