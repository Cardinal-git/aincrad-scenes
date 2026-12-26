// 提在手上的燈。草原上烏多的那一盞、托爾巴納北門借的那一盞，都是這個樣子。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

export function createLamp() {
  const lamp = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.7 });
  const flame = new THREE.MeshBasicMaterial({ color: '#ffc87a' });
  const add = (geometry, material) => lamp.add(new THREE.Mesh(geometry, material));
  add(new THREE.CylinderGeometry(0.075, 0.085, 0.025, 8), iron);
  add(new THREE.CylinderGeometry(0.055, 0.062, 0.15, 8).translate(0, 0.085, 0), flame);
  add(new THREE.ConeGeometry(0.09, 0.07, 8).translate(0, 0.195, 0), iron);
  add(new THREE.TorusGeometry(0.05, 0.006, 5, 12, Math.PI).translate(0, 0.225, 0), iron);
  for (let i = 0; i < 4; i++) {
    add(new THREE.BoxGeometry(0.008, 0.16, 0.008).translate(Math.cos(i * 1.571) * 0.066, 0.085, Math.sin(i * 1.571) * 0.066), iron);
  }
  return lamp;
}

// 跟著右手走的燈；isOn 才看得到
export class HandLamp {
  constructor(scene) {
    this.mesh = createLamp();
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(player, isOn) {
    this.mesh.visible = isOn;
    if (!isOn) return;
    player.figure.handAt(this.mesh.position);
    this.mesh.position.y -= 0.36;
  }

  // 給 main.js：附近最亮的一盞在哪
  get at() {
    return this.mesh.visible ? this.mesh.position : null;
  }
}
