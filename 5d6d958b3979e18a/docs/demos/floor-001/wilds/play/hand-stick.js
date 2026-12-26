// 拄在右手的枴杖。森丘兩頭的木桶裡拿的那一種。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

export class HandStick {
  constructor(scene) {
    const wood = new THREE.MeshStandardMaterial({ color: '#a5876a', roughness: 0.85 });
    this.mesh = new THREE.Group();
    this.mesh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.014, 1.2, 6).translate(0, -0.42, 0), wood));
    this.mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.19, 0), wood));
    for (const part of this.mesh.children) part.castShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // 走一步，往前探一下
  update(player, isHeld) {
    this.mesh.visible = isHeld;
    if (!isHeld) return;
    player.figure.handAt(this.mesh.position);
    const swing = 0.16 * Math.sin(player.along * 1.9) * Math.min(1, player.speed / 1.5);
    this.mesh.rotation.set(swing, player.heading + Math.PI / 2, 0, 'YXZ');
  }
}
