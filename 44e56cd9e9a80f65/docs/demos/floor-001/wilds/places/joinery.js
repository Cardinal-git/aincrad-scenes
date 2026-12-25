// 木頭磨亮的地方與扣緊的地方。棧面、繩高、欄杆缺口仍照原來的位置。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { beam, box, drum, headingOf, offsetFrom, placeAt } from './prop-batch.js';
import { hash } from '../lib/math.js';

export function deckDetails(batch, bridge, low) {
  const put = (g, x, z, y, tint, material = 'wood') => {
    const p = offsetFrom(bridge, x, z);
    batch.add(g.rotateY(headingOf(bridge)).translate(p.x, bridge.height + y, -p.y), material, tint, 0.08);
  };
  for (const side of [-1, 1]) {
    for (const z of [-7.8, 7.8]) {
      for (let i = 0; i < (low ? 2 : 5); i++) {
        const loop = new THREE.CylinderGeometry(0.122, 0.124, low ? 0.086 : 0.031, low ? 7 : 12, 1, true);
        put(loop, side * 0.95, z, 0.67 + i * (low ? 0.087 : 0.036), '#ac864f', 'rope');
      }
      put(drum(0.102, 0.115, 0.084, 7), side * 0.95, z, 0.89, '#574636', 'iron');
      put(drum(0.072, 0.096, 0.054, 7), side * 0.95, z, 0.966, '#be9869');
      if (!low)
        for (let j = 0; j < 3; j++) {
          const x = side * 0.95;
          const a = new THREE.Vector3(x, 0.68, 0),
            b = new THREE.Vector3(x + 0.04 * j, 0.39 - 0.065 * j, 0.11);
          put(beam(a, b, 0.016), 0, z, 0, '#937751', 'rope');
        }
    }
    // 鐵釘埋入板面，幾條沿木紋的乾裂只在近處看得見。
    for (let i = 0; i < 10; i++) {
      const z = -7.24 + i * 1.59 + (hash(i, side, 273) - 0.5) * 0.13;
      put(drum(0.027, 0.03, 0.012, 5), side * 0.41, z, 0.007, '#513e30', 'iron');
      if (low) continue;
      const len = 0.2 + 0.66 * hash(i, side, 280);
      put(box(0.011, 0.005, len).rotateY(0.011), side * (0.24 + hash(i, side, 281) * 0.19), z + 0.25, 0.011, '#5a412a');
    }
  }
}

export function peggedPost(batch, spot, options, lean, full) {
  const { forward, right } = options;
  const set = (g, color) => batch.add(placeAt(spot, g.rotateX(lean), { right, forward, height: -0.1 }), 'wood', color, 0.08);
  const head = box(0.154, 0.095, 0.154);
  const p = head.attributes.position;
  for (let k = 0; k < p.count; k++)
    if (p.getY(k) > 0) p.setXYZ(k, p.getX(k) * 0.59, 0.095 + 0.17 * p.getZ(k), p.getZ(k) * 0.59);
  set(head.translate(0, 1.18, 0), '#d7b985');
  if (lean || !full) return;
  for (const y of [0.55, 0.95]) {
    set(new THREE.CylinderGeometry(0.024, 0.024, 0.17, 5).rotateZ(Math.PI / 2).translate(0, y, 0), '#644329');
  }
  if (Math.round(forward) % 4 === 0) {
    for (const y of [0.87, 1.014]) set(box(0.157, 0.027, 0.158).translate(0, y, 0), '#987a4f');
  }
  set(box(0.15, 0.21, 0.15).translate(0, 0.08, 0), '#896844');
}
