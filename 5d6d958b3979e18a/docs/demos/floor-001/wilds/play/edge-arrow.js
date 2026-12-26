// 說到的東西在畫面外：左邊或右邊出現一個箭頭指過去。只指方向，不轉鏡頭。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const INSIDE = 0.94; // 離畫面正中央幾成以內算看得到

export class EdgeArrow {
  constructor() {
    this.node = document.createElement('i');
    this.node.id = 'points';
    this.node.setAttribute('aria-hidden', 'true');
    this.node.hidden = true;
    document.body.append(this.node);
    this.at = new THREE.Vector3();
    this.side = null;
  }

  // targets：[{ x, y, height }]，全都在畫面外才出現，還看得到一個就不用指；鏡頭擺好之後叫
  update(camera, targets) {
    const sides = targets.map(target => this.#sideOf(camera, target));
    const side = sides.length && sides.every(Boolean) ? sides[0] : null;
    if (side === this.side) return;
    this.side = side;
    this.node.hidden = !side;
    if (side) this.node.className = side;
  }

  // 在畫面的哪一邊外面；看得到是 null
  #sideOf(camera, { x, y, height }) {
    const at = this.at.set(x, height + 0.5, -y).applyMatrix4(camera.matrixWorldInverse);
    const half = Math.tan(((camera.fov / 2) * Math.PI) / 180) * camera.aspect / camera.zoom;
    if (at.z < 0 && Math.abs(at.x) < -at.z * half * INSIDE) return null;
    return at.x < 0 ? 'left' : 'right';
  }
}
