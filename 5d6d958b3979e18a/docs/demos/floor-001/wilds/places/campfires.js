// 路邊的火堆：一圈石頭、燒著的木頭、兩根可以坐的圓木。位置在 terrain/campfires.js，火在 flame.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash } from '../lib/math.js';
import { FIRES } from '../terrain/campfires.js';
import { campfire } from './flame.js';
import { PropBatch, drum, placeAt, rock } from './prop-batch.js';
import { seatMark } from './seats.js';

const SEAT_AT = 1.75; // 圓木離火多遠

export function createCampfires(quality, materials, uniforms) {
  const isPhone = quality.name === 'phone';
  const solids = [];
  const meshes = [];
  for (const [n, fire] of FIRES.entries()) {
    if (fire.isBuilt) continue;
    const batch = new PropBatch();
    const put = options => (geometry, ...how) => batch.add(placeAt(fire, geometry, options), ...how);
    const stones = isPhone ? 8 : 11;
    for (let i = 0; i < stones; i++) {
      const angle = (i / stones) * TAU + 0.2 * hash(i, n, 961);
      put({ right: Math.cos(angle) * 0.66, forward: Math.sin(angle) * 0.66, height: -0.02, turn: i })(
        rock(0.15 + 0.06 * hash(i, n, 962), i + n * 13, { flatness: 0.8, detail: isPhone ? 0 : 1 }),
        'plain',
        ['#8b857b', '#7a746b', '#9a9387'][i % 3],
      );
    }
    put({ height: 0.012 })(new THREE.CircleGeometry(0.56, 12).rotateX(-Math.PI / 2), 'plain', '#26211e', 0.3); // 灰
    for (let i = 0; i < 5; i++) put({ height: 0.07, turn: i * 1.26 })(drum(0.045, 0.06, 0.74, 6).rotateX(1.2), 'plain', i % 2 ? '#3a2a20' : '#4a3626');
    // 路在火的一邊：圓木在另外兩邊，中間空著，走得進來
    const away = Math.sign(fire.right) || 1;
    for (const [right, forward, turn] of [
      [SEAT_AT * away, 0, (-Math.PI / 2) * away],
      [0, -SEAT_AT, Math.PI],
    ]) {
      const log = put({ right, forward, turn });
      log(new THREE.CylinderGeometry(0.21, 0.24, 1.75, isPhone ? 7 : 10).rotateZ(Math.PI / 2).translate(0, 0.19, 0), 'wood', '#a98f6c');
      log(seatMark(1.5, 0.4, { each: 0.75 }), 'seat');
    }
    for (let i = 0; i < 4; i++) put({ right: -0.5 * away + 0.12 * i, forward: SEAT_AT, height: i === 3 ? 0.13 : 0, turn: Math.PI / 2 + 0.1 * hash(i, n, 963) })(drum(0.06, 0.07, 0.7, 6).rotateX(Math.PI / 2).translate(0, 0.07, -0.35), 'wood', '#8f7a62');
    solids.push({ x: fire.x, y: fire.y, radius: 0.55, lens: 0 });
    meshes.push(...batch.build(`camp-${n}`, materials).map(mesh => ({ mesh, tall: 0.6, castsShadow: true })), ...campfire(fire, uniforms.clock, quality));
  }
  return { solids, meshes };
}
