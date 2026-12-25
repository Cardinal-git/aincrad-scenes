// 逐面堆出一個幾何體：位置、法線、貼圖座標、頂點色。樹和草叢用它。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colors = [];
  }

  // corners 四個角（逆時針），uvs 對應四角；normalOf、colorOf 由頂點位置決定
  quad(corners, uvs, normalOf, colorOf) {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      const point = corners[corner];
      this.positions.push(...point);
      this.normals.push(...normalOf(point));
      this.uvs.push(...uvs[corner]);
      this.colors.push(...colorOf(point));
    }
  }

  // 一段圓柱，兩端粗細不同。uvOf(繞一圈的比例, 0 底 1 頂)
  limb(from, to, radiusFrom, radiusTo, sides, uvOf, color) {
    const axis = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    const helper = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(axis, helper).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const radial = angle => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      return [u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s];
    };
    const rim = (centre, radius, direction) => centre.map((value, k) => value + direction[k] * radius);
    for (let i = 0; i < sides; i++) {
      const a = radial((i / sides) * Math.PI * 2);
      const b = radial(((i + 1) / sides) * Math.PI * 2);
      const middle = a.map((value, k) => (value + b[k]) / 2);
      this.quad(
        [rim(from, radiusFrom, b), rim(from, radiusFrom, a), rim(to, radiusTo, a), rim(to, radiusTo, b)],
        [uvOf((i + 1) / sides, 0), uvOf(i / sides, 0), uvOf(i / sides, 1), uvOf((i + 1) / sides, 1)],
        () => middle,
        () => color,
      );
    }
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return geometry;
  }
}
