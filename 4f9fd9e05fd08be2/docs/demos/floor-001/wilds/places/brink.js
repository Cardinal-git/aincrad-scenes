// 世界邊緣的斷面：泥土、岩石，再下去是鋼樑。只做走得到的那一段
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';
import { FLOOR_RADIUS, groundHeight } from '../terrain/land.js';
import { PropBatch } from './prop-batch.js';

const pointAt = (angle, reach, height) => [Math.cos(angle) * reach, height, -Math.sin(angle) * reach];

// middle：從圓心看過去的方向；reach：往兩邊各幾弧度
export function createBrink(quality, materials, { middle, reach }) {
  const batch = new PropBatch();
  const step = { desktop: 0.0016, laptop: 0.0032, phone: 0.0048 }[quality.name];
  const rows = [
    [0, 0.0, '#7a6246', 'soil'],
    [-2.2, -1.2, '#8a7255', 'soil'],
    [-7, 1.6, '#7d766a', 'rock'],
    [-15, -1.8, '#6f695f', 'rock'],
    [-24, -6, '#615c54', 'rock'],
  ];
  const at = (k, row) => {
    const angle = middle - reach + k * step;
    const [down, out] = rows[row];
    const jag = row === 0 ? 0 : (1.6 * hash(k, row, 1031) - 0.8) * (row > 1 ? 2.2 : 1);
    const top = groundHeight(Math.cos(angle) * (FLOOR_RADIUS - 1), Math.sin(angle) * (FLOOR_RADIUS - 1));
    return pointAt(angle, FLOOR_RADIUS - 0.4 + out + jag, top + down + (row ? 1.2 * (hash(k, row, 1032) - 0.5) : 0.03));
  };
  const count = Math.round((reach * 2) / step);
  const CHUNK = Math.ceil(count / 6);
  for (let from = 0; from < count; from += CHUNK)
    for (let row = 0; row < rows.length - 1; row++) {
      const positions = [];
      for (let k = from; k < Math.min(count, from + CHUNK); k++) {
        const [a, b, c, d] = [at(k, row), at(k + 1, row), at(k + 1, row + 1), at(k, row + 1)];
        positions.push(...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      batch.add(geometry, 'plain', rows[row + 1][2], 0.22, rows[row + 1][3]);
    }
  return { solids: [], meshes: batch.build('brink', materials).map(mesh => ({ mesh, within: 1100, castsShadow: false })) };
}
