// 三塊路石的斷面不同，刻線和空白面仍是原件。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { box, drum, placeAt, rock } from './prop-batch.js';
import { inlay } from './inlay.js';
import { hash } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';

export function weatherStone(part, materials, spot, index) {
  const [name, turn, tall] = [
    ['milestone', Math.PI / 2 + 0.12, 2.56],
    ['blank-stone', Math.PI / 2 + 0.3, 1.38],
    ['halfway', -Math.PI / 2 + 0.25, 1.33],
  ][index];
  const base = groundHeight(spot.x, spot.y);
  const { color, stuff, position } = part.meshes.find((e) => e.mesh.name === name + '-plain').mesh.geometry.attributes;
  const foot = new THREE.Color('#837d61'),
    high = new THREE.Color(['#d3c7ae', '#c9bfac', '#b8bab0'][index]);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - spot.x,
      y = -position.getZ(i) - spot.y,
      h = position.getY(i) - base;
    if (Math.hypot(x, y) > 0.57 || color.getX(i) < 0.17) continue;
    stuff.setZ(i, 2.85);
    stuff.setW(i, 0.33);
    const c = foot.clone().lerp(high, Math.min(1, 0.12 + Math.max(0, h) / tall));
    c.multiplyScalar(0.92 + 0.08 * Math.sin(11 * x + 8 * y));
    color.setXYZ(i, c.r, c.g, c.b);
  }
  return inlay(part, name, materials, (batch) => {
    const set = (g, height, kind, tint) => batch.add(placeAt(spot, g, { height, turn }), kind, tint, 0.07);
    const width = index ? 0.86 : 1.02;
    const band = (w, d, y, h, tint) => {
      const shape = box(w, h, d);
      const p = shape.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.89, h, p.getZ(i) * 0.86);
      set(shape, y, 'rock', tint);
    };
    set(box(width + 0.17, 0.37, 0.73), -0.1, 'rock', '#746d5e');
    band(width + 0.18, 0.75, 0.27, 0.11, '#ada384');
    set(box(width + 0.03, 0.049, 0.5), tall - 0.145, 'rock', '#736d5e');
    band(width + 0.055, 0.56, tall - 0.096, 0.093, '#c3b495');
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4;
      const r = 0.055 + hash(k, index, 776) * 0.116;
      const g = rock(r, k, { detail: 0 }).translate(0.55 * Math.cos(a), 0, 0.34 * Math.sin(a));
      set(g, index === 0 ? 0.23 : 0.024, k % 2 ? 'rock' : 'leaf', k % 2 ? '#9e9377' : '#777c44');
    }
  });
}

export function signFrames(part, materials, signs) {
  return inlay(part, 'low-signs', materials, (batch) => {
    for (const sign of signs) {
      const put = (g, c) => batch.add(placeAt(sign, g, { height: 0.24, turn: -Math.PI / 2 + 0.55 }), 'wood', c, 0.06);
      for (const side of [-1, 1]) {
        put(box(0.019, 0.24, 0.041).translate(side * 0.308, -0.014, 0), '#9f7146');
        put(box(0.66, 0.015, 0.039).translate(0, side > 0 ? 0.21 : -0.019, 0), '#d1a762');
        put(
          drum(0.009, 0.01, 0.061, 5)
            .rotateX(Math.PI / 2)
            .translate(side * 0.309, 0.108, -0.026),
          '#382d25',
        );
      }
      put(box(0.071, 0.268, 0.047).translate(0, -0.083, -0.038), '#78553b');
    }
  });
}
