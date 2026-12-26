// 米羅的驢子，名字叫「不要」。只肯往谷口村走；路上想停就停，沒有人管得動。
import { createFurMaterial } from '../../beasts/fur.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { HorseBody } from '../../beasts/horse-body.js';
import { distance, easeFactor, wrapAngle } from '../../lib/math.js';
import { groundHeight } from '../../terrain/land.js';
import { HITCH, RIDE_LENGTH, alongRide, rideAt } from './plan.js';

const PACE = 3.1;
const SIZE = 0.82;
const BACK = 0.62; // 坐著的時候，屁股比站著高多少
// 走到這裡就停：[驢子走了多遠, 停幾秒, 停下來時說的話]
export const STOPS = [
  [58, 6, '牠停下來，低頭吃草。你等了一會兒。牠也等了一會兒。'],
  [rideAt(560), 0, ''],
  [rideAt(484), 7, '牠對著岩壁叫了一聲。岩壁也叫了一聲。牠很不高興，又叫了一聲。'],
  [rideAt(292), 6, '牠抬頭看崖上的羊。羊低頭看牠。誰也沒有贏。'],
  [rideAt(120), 4, '牠忽然轉頭看你一眼，確定你還在，然後繼續走。'],
].filter(([, seconds]) => seconds > 0);

export class Donkey {
  constructor({ scene, quality }) {
    this.quality = quality;
    const { material } = createFurMaterial();
    this.body = new HorseBody({ simple: quality.name !== 'desktop', material, size: SIZE, seed: 0.35, kind: 'donkey' });
    scene.add(this.body.mesh);
    this.goHome();
  }

  goHome() {
    Object.assign(this, { along: 0, speed: 0, isOut: false, waiting: 0, stopsDone: 0, x: HITCH.x, y: HITCH.y, heading: HITCH.heading });
  }

  set out(isOut) {
    this.isOut = isOut;
  }

  get hasArrived() {
    return this.along > RIDE_LENGTH - 4;
  }

  get seat() {
    return {
      x: this.x - 0.12 * Math.cos(this.heading),
      y: this.y - 0.12 * Math.sin(this.heading),
      heading: this.heading,
      height: groundHeight(this.x, this.y) + BACK,
      sits: { height: groundHeight(this.x, this.y) + BACK + 0.32, footing: groundHeight(this.x, this.y), isAstride: true },
      moves: true,
    };
  }

  // 回傳停下來時要說的話；沒有就是 null
  update(dt, player) {
    let says = null;
    const near = distance(this, player);
    if (this.isOut) {
      const next = STOPS[this.stopsDone];
      if (this.waiting > 0) this.waiting -= dt;
      else if (next && this.along >= next[0]) {
        this.stopsDone++;
        [, this.waiting, says] = next;
      }
      const wanted = this.waiting > 0 || this.hasArrived ? 0 : PACE;
      this.speed += (wanted - this.speed) * easeFactor(dt, 2.2);
      this.along = Math.min(RIDE_LENGTH, this.along + this.speed * dt);
      const at = alongRide(this.along);
      const ahead = alongRide(this.along + 3);
      const turn = Math.atan2(ahead.y - at.y, ahead.x - at.x);
      Object.assign(this, {
        x: at.x,
        y: at.y,
        heading: wrapAngle(this.heading + wrapAngle((this.hasArrived ? at.heading : turn) - this.heading) * easeFactor(dt, 3)),
      });
    }
    const { mesh } = this.body;
    mesh.visible = near < Math.min(200, this.quality.beasts.simulateWithin);
    if (!mesh.visible) return says;
    standOnGround(mesh, this, { tilt: 0.7 });
    const pose = this.speed > 0.2 ? 'stand' : this.isOut || Math.sin(this.body.time * 0.13) > 0 ? 'graze' : 'stand';
    this.body.update(dt, this.speed, pose, near < 30 ? groundUnder(mesh) : null);
    mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    return says;
  }
}
