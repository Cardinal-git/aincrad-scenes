// 門的淨空仍為原來的矩形。尖頂在門楣以上，幾道券朝庭院依次凸出。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { box, drum } from '../../places/prop-batch.js';
import { DOOR } from './plan.js';

export function portal(put, radius, fine) {
  const face = radius + 1.2,
    spring = DOOR.height,
    half = DOOR.width / 2;
  const place = (g, x, y, z, tint) => put(g.translate(x, y, face + z), 'plain', tint, 0.04);
  const pale = '#baaf95',
    shadow = '#514f4d',
    trim = '#928c80';
  const steps = fine ? 12 : 5;
  const curve = (r, t) => [r * (1 - t * t), spring + r * (2.1 * t - 0.49 * t * t)];
  const points = new THREE.Shape();
  points.moveTo(-half, spring - 0.2);
  points.lineTo(half, spring - 0.2);
  for (let i = 0; i <= steps; i++) points.lineTo(...curve(half, i / steps));
  for (let i = steps - 1; i >= 0; i--) {
    const [x, y] = curve(half, i / steps);
    points.lineTo(-x, y);
  }
  place(new THREE.ShapeGeometry(points), 0, 0, 0.06, '#09090a');
  for (const side of [-1, 1]) {
    // 每層券的正面與內緣。背部藏在牆內，不做看不見的背面。
    const bands = fine
      ? [
          [0, 0.38, 0.36, pale],
          [0.38, 0.71, 0.43, shadow],
          [0.71, 1.35, 0.81, trim],
          [1.35, 1.53, 1.02, pale],
          [1.53, 2.25, 1.18, shadow],
          [2.25, 3.2, 1.55, pale],
          [3.2, 3.55, 1.73, trim],
        ]
      : [
          [0, 0.56, 0.38, pale],
          [0.56, 1.46, 0.8, shadow],
          [1.46, 2.36, 1.13, trim],
          [2.36, 3.55, 1.65, pale],
        ];
    let back = -0.66;
    for (const [lo, hi, z, color] of bands) {
      const span = hi - lo;
      place(box(span, spring, 2 * z), side * (half + lo + span / 2), 0, 0, color);
      const verts = [];
      function panel(a, b, c, d) {
        for (const p of side > 0 ? [a, b, c, a, c, d] : [a, d, c, a, c, b]) verts.push(...p);
      }
      const at = (r, t, d) => {
        const [x, y] = curve(half + r, t);
        return [side * x, y, d];
      };
      for (let i = 0; i < steps; i++) {
        const a = i / steps,
          b = (i + 1) / steps;
        panel(at(lo, a, z), at(hi, a, z), at(hi, b, z), at(lo, b, z));
        panel(at(lo, a, back), at(lo, a, z), at(lo, b, z), at(lo, b, back));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      place(g, 0, 0, 0, color);
      back = z;
    }
    // 兩根半嵌的柱、層疊的柱礎和柱頭。
    for (const x of fine ? [5.8, 7.3] : [7.3]) {
      const r = x > 7 ? 0.77 : 0.42;
      place(drum(r * 0.85, r, 12.8, fine ? 14 : 6), side * x, 1, 1.55, pale);
      for (const y of fine ? [1.1, 1.44, 12.9, 13.45] : [1.1, 13.4])
        place(box(r * 2.45, 0.38, 1.65), side * x, y, 1.62, trim);
    }
    for (const y of [0, 13.9]) place(box(3.75, 1.12, 2.9), side * 6.53, y, 1.25, pale);
    {
      for (const y of [0.4, 22.95, 23.64]) {
        const trim = new THREE.CylinderGeometry(
          radius + 1.95,
          radius + 1.7,
          0.62,
          fine ? 18 : 6,
          1,
          true,
          side > 0 ? 0.046 : -0.286,
          0.24,
        );
        put(trim.translate(0, y + 0.3, 0), 'plain', y > 23 ? pale : shadow);
      }
    }
    if (fine) {
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const [x, y] = curve(half + 2.78, t);
        const seam = box(1.04, 0.064, 0.13).rotateZ(side * Math.atan2(2.1 * t - 0.49 * t * t, 1 - t * t));
        place(seam, x * side, y, 1.57, shadow);
      }
      place(box(4.5, 0.36, 3), side * 6.53, 13.62, 1.25, shadow);
      for (const dx of [-1, 0, 1]) place(new THREE.OctahedronGeometry(0.42), side * 6.53 + dx, 14.49, 2.76, trim);
    }
    // 門側石砌，略離弧牆。深淺不齊的外沿接住斜光。
    const columns = fine ? 10 : 6,
      rows = fine ? 14 : 8;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const width = 37 / columns;
        const h = 23 / rows;
        const offset = (j % 2) * 0.46;
        const left = i ? i + offset : 0;
        const right = i === columns - 1 ? columns : i + 1 + offset;
        const x = 8 + (left + right) * 0.5 * width;
        const span = (right - left) * width;
        const angle = (side * x) / radius;
        const depth = 0.15 + hash(i, j, 24) * 0.36;
        const block = box(span - 0.08, h - 0.07, depth + 0.25);
        if (!fine) {
          // 四周由砌縫的底色收邊；低檔只留向外、朝上兩面。
          const index = block.index.array;
          block.setIndex([...index.slice(12, 18), ...index.slice(24, 30)]);
        }
        put(
          block.translate(0, j * h, radius + 0.94 + depth / 2).rotateY(angle),
          'plain',
          new THREE.Color(trim).multiplyScalar(0.64 + hash(i, j, 23) * 0.26),
          0.02,
        );
      }
  }
  place(new THREE.OctahedronGeometry(1.26).scale(0.77, 1.35, 0.78), 0, 26.74, 1.68, '#ae9061');
  place(new THREE.OctahedronGeometry(0.63).scale(0.78, 1.35, 0.6), 0, 26.74, 2.39, '#494c4d');
  // 門上方的菱花與中間的八角石印。
  place(box(19, 1.8, 1.7), 0, 28.4, 0, shadow);
  for (const y of [28.1, 30.2]) place(box(20, 0.42, 2.7), 0, y, 0, pale);
  for (let i = -6; i <= 6; i++) {
    const size = i ? 0.68 : 1.65;
    place(new THREE.OctahedronGeometry(size).scale(1, 1.12, 0.48), 1.4 * i, 29.3, 0.92, i ? pale : '#c49d5c');
  }
}
