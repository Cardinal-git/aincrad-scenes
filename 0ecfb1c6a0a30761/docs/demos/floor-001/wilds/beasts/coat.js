// 毛：從雕好的身體表面長出一束束尖尖的毛，跟著同一塊皮動。輪廓因此是毛的，不是黏土的。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';

// geometry：sculpt() 的結果；spacing：兩束之間至少隔多遠
// describe(位置, 法線, 第幾束) 回傳 null（這裡不長）或 { length, width, lift 翹起來多少, flow 往哪倒, tint 比底色亮多少 }
export function growCoat(geometry, { spacing, describe, looseBone = 0 }) {
  const { position, normal, color, skinIndex, skinWeight } = geometry.attributes;
  const taken = new Set();
  const made = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [] };
  const at = new THREE.Vector3();
  const up = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const side = new THREE.Vector3();
  const shade = new THREE.Color();
  let grown = 0;
  for (let k = 0; k < position.count; k++) {
    const i = (k * 7919) % position.count; // 打散順序，疏密才平均
    at.fromBufferAttribute(position, i);
    const key = `${Math.round(at.x / spacing)},${Math.round(at.y / spacing)},${Math.round(at.z / spacing)}`;
    if (taken.has(key)) continue;
    up.fromBufferAttribute(normal, i);
    const lock = describe(at, up, grown);
    if (!lock) continue;
    taken.add(key);
    grown++;
    flow
      .set(...lock.flow)
      .addScaledVector(up, -up.dot(flow))
      .normalize();
    side.crossVectors(up, flow).normalize();
    const lean = 0.5 - hash(grown, 1, 61);
    flow.addScaledVector(side, lean * 0.5).normalize();
    side.crossVectors(up, flow).normalize();
    const length = lock.length * (0.75 + 0.5 * hash(grown, 2, 61));
    const root = at.clone().addScaledVector(up, -0.006);
    const belly = root
      .clone()
      .addScaledVector(flow, length * 0.45)
      .addScaledVector(up, 0.01 + lock.lift * length * 0.45);
    const tip = root
      .clone()
      .addScaledVector(flow, length)
      .addScaledVector(up, lock.lift * length * 0.8);
    tip.y -= length * 0.12;
    const w = lock.width;
    const left = belly.clone().addScaledVector(side, w);
    const right = belly.clone().addScaledVector(side, -w);
    const start = root.clone();
    // 兩面都看得見；背面用同一個法線，光線才不會一明一暗
    const faces = [
      [start, left, right],
      [left, tip, right],
      [start, right, left],
      [left, right, tip],
    ];
    for (const corners of faces) {
      for (const corner of corners) {
        made.position.push(corner.x, corner.y, corner.z);
        const outward = corner === tip ? 0.55 : 0.25;
        made.normal.push(up.x + flow.x * outward * -0.3, up.y + 0.25 * outward, up.z + flow.z * outward * -0.3);
        const bright = corner === tip ? lock.tint * 1.16 : corner === start ? lock.tint * 0.6 : lock.tint * 0.94;
        shade.fromBufferAttribute(color, i).multiplyScalar(bright);
        made.color.push(shade.r, shade.g, shade.b);
        for (let slot = 0; slot < 4; slot++) {
          // loose：毛尖有幾成跟著另一根骨頭（跑起來會往後貼的鬃毛）
          const isLoose = lock.loose > 0 && corner === tip;
          const own = skinWeight.getComponent(i, slot);
          made.skinIndex.push(isLoose && slot === 3 ? looseBone : skinIndex.getComponent(i, slot));
          made.skinWeight.push(isLoose ? (slot === 3 ? lock.loose : own * (1 - lock.loose)) : own);
        }
      }
    }
  }
  const coat = new THREE.BufferGeometry();
  coat.setAttribute('position', new THREE.Float32BufferAttribute(made.position, 3));
  coat.setAttribute('normal', new THREE.Float32BufferAttribute(made.normal, 3));
  coat.setAttribute('color', new THREE.Float32BufferAttribute(made.color, 3));
  coat.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(made.skinIndex, 4));
  coat.setAttribute('skinWeight', new THREE.Float32BufferAttribute(made.skinWeight, 4));
  coat.normalizeNormals();
  return coat;
}
