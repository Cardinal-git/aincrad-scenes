// 約斯特的馬車：停在便門外。坐上去就沿著路走到西北門，比走路快一倍，隨時可以下車。
// 走路看得到細節，坐車看得到整條街怎麼變成田：同一條路，兩種看法。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { HorseBody } from '../../beasts/horse-body.js';
import { easeFactor, wrapAngle } from '../../lib/math.js';
import { CART, buildCart, seatOnCart } from '../../places/cart-model.js';
import { ROAD_LENGTH, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';

const WAITS_AT = 30; // 停在第幾公尺
const WAITS_RIGHT = 2.2;
const SPEED = 8.6; // 公尺／秒
const STOPS_BEFORE_END = 26;
const HORSE_AHEAD = 2.75; // 馬在車斗前面多遠
const { seat: SEAT_HEIGHT, wheel: WHEEL_RADIUS } = CART;

export class Cart {
  constructor({ scene, quality, materials }) {
    this.quality = quality;
    this.group = new THREE.Group();
    const { body, wheel: wheelMeshes } = buildCart(materials);
    this.group.add(...body);
    this.wheels = [-0.76, 0.76].map(x => {
      const spinning = new THREE.Group();
      spinning.position.set(x, WHEEL_RADIUS, -0.1);
      spinning.add(...wheelMeshes.map(mesh => mesh.clone()));
      this.group.add(spinning);
      return spinning;
    });
    const { material } = createFurMaterial();
    this.horse = new HorseBody({ simple: quality.name !== 'desktop', material, size: 0.92, seed: 0.4 });
    scene.add(this.group, this.horse.mesh);
    this.isRiding = false;
    this.along = WAITS_AT;
    this.right = WAITS_RIGHT;
    this.speed = 0;
    this.heading = null;
  }

  get place() {
    return pointOnRoad(this.along, this.right);
  }

  get seat() {
    return { ...seatOnCart(this.group, 'bench'), heading: this.heading, lift: SEAT_HEIGHT - 0.4 };
  }

  // 約斯特坐在前面，手裡握著韁繩
  get driverSeat() {
    return { ...seatOnCart(this.group, 'driver'), heading: this.heading, height: this.group.position.y + SEAT_HEIGHT - 0.4 };
  }

  board() {
    this.isRiding = true;
  }

  // 下車的人站到車旁邊；車過一會兒自己回到便門外等下一個人
  leave() {
    this.isRiding = false;
    this.away = 0;
  }

  get hasArrived() {
    return this.along >= ROAD_LENGTH - STOPS_BEFORE_END;
  }

  update(dt, player) {
    const wanted =
      this.isRiding && !this.hasArrived ? SPEED * Math.min(1, (ROAD_LENGTH - STOPS_BEFORE_END - this.along) / 14 + 0.15) : 0;
    this.speed += (wanted - this.speed) * easeFactor(dt, 1.1);
    this.along += this.speed * dt;
    this.right += ((this.isRiding ? 0 : this.along > WAITS_AT + 5 ? 2.6 : WAITS_RIGHT) - this.right) * easeFactor(dt, 0.8);
    const p = this.place;
    const direction = Math.atan2(p.ty, p.tx);
    this.heading = this.heading === null ? direction : this.heading + wrapAngle(direction - this.heading) * easeFactor(dt, 3);
    if (!this.isRiding) this.#goHome(dt, player, p);
    this.#draw(dt, p, player);
  }

  // 沒有人看見的時候，車回到便門外
  #goHome(dt, player, p) {
    const isFar = Math.hypot(p.x - player.x, p.y - player.y) > 130;
    if (this.along > WAITS_AT + 5 && isFar) Object.assign(this, { along: WAITS_AT, right: WAITS_RIGHT, speed: 0, heading: null });
  }

  #draw(dt, p, player) {
    const near = Math.hypot(p.x - player.x, p.y - player.y) < 260;
    this.group.visible = this.horse.mesh.visible = near;
    if (!near || this.heading === null) return;
    const { heading } = this;
    const front = { x: p.x + Math.cos(heading) * HORSE_AHEAD, y: p.y + Math.sin(heading) * HORSE_AHEAD };
    const here = this.floorAt(p.x, p.y);
    const ahead = this.floorAt(front.x, front.y);
    this.group.position.set(p.x, here + 0.012 * Math.sin(this.along * 5.1) * Math.min(1, this.speed / 4), -p.y);
    this.group.rotation.set(-Math.atan2(ahead - here, HORSE_AHEAD), heading + Math.PI / 2, 0, 'YXZ');
    for (const one of this.wheels) one.rotation.x += (this.speed * dt) / WHEEL_RADIUS;
    this.horse.mesh.position.set(front.x, ahead, -front.y);
    this.horse.mesh.rotation.y = heading + Math.PI / 2;
    this.horse.update(dt, this.speed * 0.62, 'stand');
    const casts = Math.hypot(p.x - player.x, p.y - player.y) < (this.quality.shadows?.radius ?? 0);
    this.horse.mesh.castShadow = casts;
    for (const mesh of this.group.children) if (mesh.isMesh) mesh.castShadow = casts; // 輪子的影子和車斗疊在一起，省下來
  }

  // 過橋時走橋面；bridge 由外面給
  floorAt(x, y) {
    const { bridge } = this;
    const ground = groundHeight(x, y);
    if (!bridge) return ground;
    const along = (x - bridge.x) * bridge.tx + (y - bridge.y) * bridge.ty;
    return Math.abs(along) < bridge.halfLength ? Math.max(ground, bridge.height) : ground;
  }

  // 車子沿路經過哪裡，約斯特就講到哪裡
  static talkAt = [
    [STOP_AT.alley - 40, '牆根巷！湯少一味，可是我每天來。'],
    [STOP_AT.workshops - 60, '抬頭，抬頭！左邊那間的屋頂，看到沒有？豆子！'],
    [STOP_AT.canal - 10, '坐穩，過橋。石板路就到這裡，再來屁股會痛。'],
    [STOP_AT.green - 30, '那五隻也是我家的。放心，牠們會讓車，不會讓人。'],
    [STOP_AT.farmhouse - 40, '那六個人，第一個月連澆水都澆在葉子上。你看現在。'],
    [STOP_AT.plot + 10, '牆那邊，瓦勒還在砌。一天一塊，我車子跑一輩子他也砌不完。'],
  ];
}
