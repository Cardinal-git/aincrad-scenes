// 頭上有沒有東西遮著。整座鎮幾十萬個三角形，一條一條射線去比要好幾秒；
// 這裡只收「從下面看得到、又在會問到的地方上面」的三角形，依平面位置分格，問的時候只看那一格。
import { DoubleSide } from '../../../../../vendor/three/build/three.module.js';

const CELL = 2;
const keyOf = (i, j) => i * 65536 + j;

export class Overhead {
  // spots：會問到的地方 { x, y }
  constructor(meshes, spots) {
    this.cells = new Map();
    this.others = []; // 一次畫很多份的，交給一般的射線
    for (const { x, y } of spots) this.cells.set(keyOf(Math.floor(x / CELL), Math.floor(y / CELL)), []);
    if (this.cells.size) for (const mesh of meshes) this.#collect(mesh);
  }

  #collect(mesh) {
    if (mesh.isInstancedMesh || mesh.isSkinnedMesh || Array.isArray(mesh.material)) {
      this.others.push(mesh);
      return;
    }
    mesh.updateWorldMatrix(true, false);
    const m = mesh.matrixWorld.elements;
    const { index, attributes } = mesh.geometry;
    const { position } = attributes;
    const isTwoSided = mesh.material.side === DoubleSide;
    const count = index ? index.count : position.count;
    const p = new Float64Array(9);
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = index ? index.getX(i + k) : i + k;
        const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
        p[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; // 東
        p[k * 3 + 1] = -(m[2] * x + m[6] * y + m[10] * z + m[14]); // 北
        p[k * 3 + 2] = m[1] * x + m[5] * y + m[9] * z + m[13]; // 高
      }
      const turn = (p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1]); // 從上面看是逆時針就是朝上
      if (Math.abs(turn) < 1e-9 || (turn > 0 && !isTwoSided)) continue;
      this.#put(p);
    }
  }

  #put(p) {
    const [i1, j1] = [Math.max(p[0], p[3], p[6]) / CELL, Math.max(p[1], p[4], p[7]) / CELL];
    let kept = null;
    for (let i = Math.floor(Math.min(p[0], p[3], p[6]) / CELL); i <= i1; i++)
      for (let j = Math.floor(Math.min(p[1], p[4], p[7]) / CELL); j <= j1; j++) this.cells.get(keyOf(i, j))?.push((kept ??= Float64Array.from(p)));
  }

  // 站在 (x, y)，從 low 到 high 之間有沒有東西
  covers(x, y, low, high) {
    for (const p of this.cells.get(keyOf(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) {
      const [ax, ay, ah, bx, by, bh, cx, cy, ch] = p;
      const whole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      const b = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / whole;
      const c = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / whole;
      if (b < 0 || c < 0 || b + c > 1) continue;
      const h = ah + b * (bh - ah) + c * (ch - ah);
      if (h >= low && h <= high) return true;
    }
    return false;
  }
}
