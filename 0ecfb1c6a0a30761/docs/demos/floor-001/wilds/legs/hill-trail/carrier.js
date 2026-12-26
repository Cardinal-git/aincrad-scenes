// 走在路上的薇拉：每格把位置寫進 CARRIER；背上的那一捆枴杖是另外一個網格。幾點走到哪在 carrier-plan.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { easeFactor, hash, lerp, wrapAngle } from '../../lib/math.js';
import { ROAD_LENGTH, pointOnRoad } from '../../terrain/land.js';
import { CARRIER, walkAt } from './carrier-plan.js';

const KEEPS_RIGHT = 1.15;

export class Carrier {
  // townsfolk 裡要有 id 是 vera 的人；missing()：往回帶過一支的話，她背上少一支
  constructor({ scene, townsfolk, missing }) {
    this.vera = townsfolk.people.find(({ info }) => info.id === 'vera');
    this.missing = missing;
    this.along = null;
    this.bundle = this.#makeBundle();
    this.bundle.visible = false;
    scene.add(this.bundle);
  }

  #makeBundle() {
    const group = new THREE.Group();
    const wood = ['#a5876a', '#8f7257', '#b89a74'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    this.sticks = Array.from({ length: 12 }, (_, i) => {
      const long = 1.2 + 0.14 * hash(i, 961);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.019, long, 5), wood[i % 3]);
      const [column, row] = [i % 4, Math.floor(i / 4)];
      mesh.position.set((column - 1.5) * 0.045 + 0.012 * (row % 2), 0.04 * hash(i, 966), -row * 0.04);
      mesh.rotation.z = 0.05 * (hash(i, 967) - 0.5);
      mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    });
    const rope = new THREE.MeshStandardMaterial({ color: '#b59b6d', roughness: 0.95 });
    for (const up of [-0.3, 0.28]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 5, 16).rotateX(Math.PI / 2).scale(1, 1, 0.72), rope);
      band.position.set(0, up, -0.04);
      group.add(band);
    }
    return group;
  }

  update(dt, { hour, snap }) {
    const walk = walkAt(hour);
    if (snap) this.vera.isHome = true; // 剛換時刻：下一格直接站到新的地方，不從舊的地方走過去
    const { vera } = this;
    if (!walk) {
      // 不走的時候照行程；桶邊綁繩子那一會兒，捆子放在地上看不到
      const { plan } = vera.info;
      const now = [...plan].reverse().find(({ from }) => hour >= from) ?? plan.at(-1);
      vera.errand = now.at === CARRIER ? { at: null } : null; // 走去另一段路了
      this.bundle.visible = false;
      this.along = null;
      return;
    }
    const share = (hour - walk.from) / (walk.to - walk.from);
    const wanted = lerp(walk.start, walk.end, share) * ROAD_LENGTH;
    const before = this.along ?? wanted;
    this.along = snap || Math.abs(wanted - before) > 8 ? wanted : before + (wanted - before) * easeFactor(dt, 2);
    const isOnward = walk.end > walk.start;
    const spot = pointOnRoad(this.along, isOnward ? KEEPS_RIGHT : -KEEPS_RIGHT);
    const heading = Math.atan2(spot.ty, spot.tx) + (isOnward ? 0 : Math.PI);
    const turned = snap ? heading : wrapAngle(CARRIER.heading + wrapAngle(heading - CARRIER.heading) * easeFactor(dt, 4));
    const pace = dt > 0 ? Math.min(2.1, Math.abs(this.along - before) / dt) : 0;
    Object.assign(CARRIER, { x: spot.x, y: spot.y, heading: turned });
    vera.errand = { at: CARRIER, pose: 'stand', speed: pace };
    this.#showBundle(walk.carries);
  }

  #showBundle(carries) {
    const { body } = this.vera;
    this.bundle.visible = carries > 0 && Boolean(body?.mesh.visible);
    if (!this.bundle.visible) return;
    const count = carries - (this.missing() ? 1 : 0);
    this.sticks.forEach((stick, i) => (stick.visible = i < count));
    const { mesh } = body;
    this.bundle.position.copy(mesh.position);
    this.bundle.position.y += 1.18;
    this.bundle.position.x -= Math.cos(this.vera.heading) * 0.2;
    this.bundle.position.z += Math.sin(this.vera.heading) * 0.2;
    this.bundle.rotation.set(0.12, this.vera.heading + Math.PI / 2, 0.42, 'YXZ');
  }
}
