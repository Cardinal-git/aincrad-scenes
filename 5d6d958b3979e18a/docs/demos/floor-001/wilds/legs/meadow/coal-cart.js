// 里程石旁的空炭車：魯迪和白馬煤球，把炭送進城，回程空車。坐後面就不用走那兩公里。
// 只畫車、馬、燈，說座位在哪；坐上去以後的事在 deeds.js，數字和句子在 loop-table.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { HorseBody } from '../../beasts/horse-body.js';
import { clamp, distance, easeFactor } from '../../lib/math.js';
import { CART as BUILD, buildCart, seatOnCart } from '../../places/cart-model.js';
import { createLamp } from '../../play/hand-lamp.js';
import { groundHeight, pointOnRoad } from '../../terrain/land.js';
import { CART } from './loop-table.js';

const HORSE_AHEAD = 2.75; // 馬在車斗前面多遠
const LOOKS_ASIDE = -0.42; // 弧度
const SEEN_WITHIN = 260;
const GOES_BACK = 130; // 人走開這麼遠，車就回里程石等下一個

export class CoalCart {
  constructor({ scene, quality, materials }) {
    this.quality = quality;
    this.group = new THREE.Group();
    const { body, wheel } = buildCart(materials, { isLoaded: false });
    this.group.add(...body);
    this.wheels = [-0.76, 0.76].map(x => {
      const spinning = new THREE.Group();
      spinning.position.set(x, BUILD.wheel, -0.1);
      spinning.add(...wheel.map(mesh => mesh.clone()));
      this.group.add(spinning);
      return spinning;
    });
    const lamp = createLamp(); // 掛在車頭右邊
    lamp.position.set(-0.6, BUILD.seat + 0.02, 1.32);
    this.group.add(lamp);
    this.horse = new HorseBody({ simple: quality.name !== 'desktop', material: createFurMaterial().material, size: 0.9, seed: 0.73, kind: 'white' });
    scene.add(this.group, this.horse.mesh);
    this.solids = [0.85, 0.85, 0.6].map(radius => ({ x: 0, y: 0, radius })); // 車斗前後、馬。擺好以前先放在走不到的地方
    this.speed = 0;
    this.isRiding = false;
    this.#stopAt(CART.waitsAt);
  }

  #stopAt(along) {
    Object.assign(this, { along, goal: along, speed: 0 });
  }

  get place() {
    return pointOnRoad(this.along, CART.right);
  }

  get heading() {
    const { tx, ty } = this.place;
    return Math.atan2(ty, tx);
  }

  // 坐在車尾的板子上，腳垂在後面，看著來路。looks：鏡頭從車後面看過去，看得到兩隻腳和前面的村子
  get seat() {
    return { ...seatOnCart(this.group, 'tail'), heading: this.heading + Math.PI, looks: this.heading + LOOKS_ASIDE, lift: BUILD.bed - 0.42, moves: true };
  }

  get driverSeat() {
    return { ...seatOnCart(this.group, 'driver'), heading: this.heading, height: this.group.position.y + BUILD.seat - 0.4 };
  }

  get isWaiting() {
    return !this.isRiding && this.along === CART.waitsAt;
  }

  // 暗著的時候：直接到村子外面，等亮了再走最後幾步
  comeToVillage() {
    this.#stopAt(CART.arrivesAt - CART.rolls);
    this.#draw(0);
  }

  rollIn() {
    this.goal = CART.arrivesAt;
  }

  update(dt, player) {
    this.away = distance(this.place, player);
    if (!this.isRiding && this.along !== CART.waitsAt && this.away > GOES_BACK) this.#stopAt(CART.waitsAt);
    const left = this.goal - this.along;
    this.speed += (clamp(left * 0.8, 0, CART.speed) - this.speed) * easeFactor(dt, 3);
    this.along = left < 0.05 ? this.goal : this.along + Math.min(left, this.speed * dt);
    this.#draw(dt);
  }

  #draw(dt) {
    const p = this.place;
    const away = this.away ?? 0;
    this.group.visible = this.horse.mesh.visible = away < SEEN_WITHIN;
    const { heading } = this;
    const at = forward => ({ x: p.x + Math.cos(heading) * forward, y: p.y + Math.sin(heading) * forward });
    this.solids.forEach((solid, i) => Object.assign(solid, this.isRiding ? { x: 0, y: 0 } : at([-0.6, 0.7, HORSE_AHEAD][i])));
    const front = at(HORSE_AHEAD);
    const [here, ahead] = [groundHeight(p.x, p.y), groundHeight(front.x, front.y)];
    this.group.position.set(p.x, here + 0.012 * Math.sin(this.along * 5.1) * Math.min(1, this.speed / 2), -p.y);
    this.group.rotation.set(-Math.atan2(ahead - here, HORSE_AHEAD), heading + Math.PI / 2, 0, 'YXZ');
    if (!this.group.visible) return;
    for (const one of this.wheels) one.rotation.x += (this.speed * dt) / BUILD.wheel;
    this.horse.mesh.position.set(front.x, ahead, -front.y);
    this.horse.mesh.rotation.y = heading + Math.PI / 2;
    this.horse.update(dt, this.speed * 0.62, this.speed > 0.1 ? 'stand' : 'graze');
    const casts = away < (this.quality.shadows?.radius ?? 0);
    this.horse.mesh.castShadow = casts;
    for (const mesh of this.group.children) if (mesh.isMesh) mesh.castShadow = casts;
  }
}
