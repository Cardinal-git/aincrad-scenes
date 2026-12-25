// 海因的貨車：一匹驢，兩輪，每天早上從美黛運魚乾到城裡，下午空車回去。
// 幾點在哪由 plan.js 的時刻表決定；斷輪坡那一段，輪子一定會掉一次。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { HorseBody } from '../../beasts/horse-body.js';
import { distance, easeFactor, wrapAngle } from '../../lib/math.js';
import { CART, buildCart, seatOnCart } from '../../places/cart-model.js';
import { groundHeight, pointOnRoad } from '../../terrain/land.js';
import { wagonAt } from './plan.js';

const DONKEY_AHEAD = 2.35;

export class Wagon {
  constructor({ scene, quality, materials }) {
    this.quality = quality;
    this.group = new THREE.Group();
    const { body, wheel } = buildCart(materials);
    this.group.add(...body);
    this.wheels = [-0.76, 0.76].map(x => {
      const spinning = new THREE.Group();
      spinning.position.set(x, CART.wheel, -0.1);
      spinning.add(...wheel.map(mesh => mesh.clone()));
      this.group.add(spinning);
      return spinning;
    });
    const { material } = createFurMaterial();
    this.donkey = new HorseBody({ simple: quality.name !== 'desktop', material, size: 0.76, seed: 0.7, kind: 'donkey' });
    scene.add(this.group, this.donkey.mesh);
    this.state = wagonAt(12);
    this.along = this.state.along;
    this.speed = 0;
    this.heading = null;
    this.tilt = 0;
    this.isMended = false; // 玩家幫忙扶過，今天提早上路
  }

  // 還給牠的草帽：戴在兩隻耳朵中間，耳朵從帽子裡穿出來
  wearHat() {
    if (this.hat) return;
    const straw = new THREE.MeshStandardMaterial({ color: '#d2b46e', roughness: 0.95 });
    const band = new THREE.MeshStandardMaterial({ color: '#6b4a3a', roughness: 0.95 });
    this.hat = new THREE.Group();
    const add = (geometry, material, y) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = y;
      this.hat.add(mesh);
    };
    add(new THREE.CylinderGeometry(0.2, 0.215, 0.014, 20), straw, 0);
    add(new THREE.CylinderGeometry(0.086, 0.108, 0.1, 16), straw, 0.055);
    add(new THREE.CylinderGeometry(0.108, 0.11, 0.026, 16), band, 0.022);
    this.hat.name = 'donkey-hat';
    this.hat.position.set(0, 0.125, -0.02);
    this.hat.rotation.x = 0.22;
    this.donkey.bones.head.add(this.hat);
  }

  get place() {
    return pointOnRoad(this.along, this.state.right);
  }

  // 坐在車尾的板子上，腳垂在後面
  get seat() {
    return { ...seatOnCart(this.group, 'tail'), heading: this.heading + Math.PI, lift: CART.bed - 0.42, moves: true };
  }

  get driverSeat() {
    return { ...seatOnCart(this.group, 'driver'), heading: this.heading, height: this.group.position.y + CART.seat - 0.4 };
  }

  // 輪子掉下來的時候，海因蹲在哪裡
  get mendingSpot() {
    const { x, y } = this.place;
    const { heading } = this;
    return {
      x: x + Math.cos(heading) * -0.5 + Math.sin(heading) * 1.5,
      y: y + Math.sin(heading) * -0.5 - Math.cos(heading) * 1.5,
      heading: heading + Math.PI / 2,
    };
  }

  update(dt, player, { hour, snap }) {
    this.state = wagonAt(hour);
    const before = this.along;
    this.along += (this.state.along - this.along) * (snap || Math.abs(this.state.along - this.along) > 30 ? 1 : easeFactor(dt, 1.5));
    this.speed = dt > 0 && !snap ? Math.min(3, Math.abs(this.along - before) / dt) : 0;
    const p = this.place;
    const direction = Math.atan2(p.ty, p.tx) + this.state.turn;
    this.heading =
      this.heading === null || snap ? direction : wrapAngle(this.heading + wrapAngle(direction - this.heading) * easeFactor(dt, 3));
    const near = distance(p, player);
    this.group.visible = this.donkey.mesh.visible = near < 240;
    const isLame = this.state.isBroken && !this.isMended;
    this.tilt += ((isLame ? 0.17 : 0) - this.tilt) * easeFactor(dt, 4);
    const { heading } = this;
    const front = { x: p.x + Math.cos(heading) * DONKEY_AHEAD, y: p.y + Math.sin(heading) * DONKEY_AHEAD };
    const here = groundHeight(p.x, p.y);
    const ahead = groundHeight(front.x, front.y);
    this.group.position.set(p.x, here - this.tilt * 0.75, -p.y);
    this.group.rotation.set(-Math.atan2(ahead - here, DONKEY_AHEAD), heading + Math.PI / 2, this.tilt, 'YXZ');
    if (!this.group.visible) return; // 看不到也要跟著走：趕車的人坐在上面
    this.wheels.forEach((one, i) => {
      one.rotation.x += (this.speed * dt) / CART.wheel;
      // 掉下來的那個輪子躺在旁邊
      const isOff = isLame && i === 0;
      one.position.set(isOff ? -1.7 : [-0.76, 0.76][i], isOff ? 0.12 : CART.wheel, isOff ? 0.5 : -0.1);
      one.rotation.z = isOff ? 1.5 : 0;
    });
    this.donkey.mesh.position.set(front.x, ahead, -front.y);
    this.donkey.mesh.rotation.y = heading + Math.PI / 2;
    this.donkey.update(dt, this.speed, this.speed > 0.1 ? 'stand' : 'graze');
    const casts = near < (this.quality.shadows?.radius ?? 0);
    this.donkey.mesh.castShadow = casts;
    for (const mesh of this.group.children) if (mesh.isMesh) mesh.castShadow = casts;
  }
}
