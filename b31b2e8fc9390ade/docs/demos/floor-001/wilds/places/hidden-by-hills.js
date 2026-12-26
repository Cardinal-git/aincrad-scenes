// 整個被山擋住的地點不必畫。每一格只查幾個，一輪不到一秒；換地方時一次查完。
// 查的點比實際的屋頂高一截，所以翻過坡之前就已經開始畫，不會突然冒出來。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { canSee, groundHeight } from '../terrain/land.js';

const ALWAYS_WITHIN = 130; // 這麼近就不省了
const CHECKS_PER_FRAME = 3;
const EYE_HEIGHT = 5;
const HEADROOM = 6;
const SAMPLES = 8;

// 外框的四角和中間，都取最高處；再加幾個頂點
function highPoints(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const top = box.max.y + HEADROOM;
  const at = (x, z) => ({ x, y: -z, z: top });
  const middle = box.getCenter(new THREE.Vector3());
  return [
    at(middle.x, middle.z),
    at(box.min.x, box.min.z), at(box.min.x, box.max.z), at(box.max.x, box.min.z), at(box.max.x, box.max.z),
    ...samples(mesh).map(({ x, y, z }) => ({ x, y: -z, z: y + HEADROOM })),
  ];
}

// 山谷裡的村子，外框的四角會落在山坡裡面，光看那幾點會以為整村都被擋住。所以再抽幾個真的頂點
function samples(mesh) {
  const { position } = mesh.geometry.attributes;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const vertex = Math.floor(((i + 0.5) / SAMPLES) * position.count);
    return new THREE.Vector3().fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
  });
}

export class HiddenByHills {
  constructor(entries) {
    this.items = entries.map(entry => ({ entry, points: highPoints(entry.mesh) }));
    this.next = 0;
  }

  check(eye, { all = false } = {}) {
    const from = { x: eye.x, y: eye.y, z: groundHeight(eye.x, eye.y) + EYE_HEIGHT };
    const count = all ? this.items.length : CHECKS_PER_FRAME;
    for (let i = 0; i < count; i++) {
      const { entry, points } = this.items[this.next];
      this.next = (this.next + 1) % this.items.length;
      const away = Math.hypot(entry.centre.x - eye.x, entry.centre.y - eye.y) - entry.reach;
      entry.isHidden = away > ALWAYS_WITHIN && !points.some(point => canSee(from, point, { throughTrees: true }));
    }
  }
}
