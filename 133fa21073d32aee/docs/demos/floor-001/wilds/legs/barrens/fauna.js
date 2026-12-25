// 荒野上的動物：推泥球的甲蟲，和一隻狼。
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { WolfBody } from '../../beasts/wolf-body.js';
import { clamp, distance, wrapAngle } from '../../lib/math.js';
import { SPOTS } from '../../terrain/land.js';
import { Beetles } from './beetles.js';

// 只有一隻，坐在很遠的地方看路。走近，牠就起來，走到一樣遠的地方再坐下。天黑前嚎一聲，沒有誰回答
class LoneWolf {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const { material } = createFurMaterial();
    this.body = new WolfBody({ simple: quality.name !== 'desktop', material, size: 1.3, seed: 0.62, isLeader: true });
    this.body.mesh.visible = false;
    scene.add(this.body.mesh);
    Object.assign(this, { x: SPOTS.wolf.x, y: SPOTS.wolf.y, heading: 0, speed: 0 });
    this.howledOn = null;
    this.howls = 0; // 還要抬頭嚎幾秒
  }

  update(dt, player, { hour, snap }) {
    const away = distance(this, player);
    const isShown = away < Math.max(220, this.quality.beasts.simulateWithin);
    this.body.mesh.visible = isShown;
    if (snap) Object.assign(this, { x: SPOTS.wolf.x, y: SPOTS.wolf.y, speed: 0 });
    if (hour > 17.6 && hour < 18.4 && this.howledOn !== Math.floor(hour) && away < 260) {
      this.howledOn = Math.floor(hour);
      this.howls = 5;
      this.sound.at('howl', this, { pitch: 330, seconds: 4.2, volume: 0.5 });
    }
    if (hour < 17) this.howledOn = null;
    if (!isShown) return;
    this.howls = Math.max(0, this.howls - dt);
    // 隔著五十步：人靠近就退，人走遠就慢慢跟回來
    const isTooNear = away < 42;
    const drifts = distance(this, SPOTS.wolf) > 26 && away > 78;
    const goal = isTooNear
      ? Math.atan2(this.y - player.y, this.x - player.x)
      : drifts
        ? Math.atan2(SPOTS.wolf.y - this.y, SPOTS.wolf.x - this.x)
        : null;
    const wanted = goal ?? Math.atan2(player.y - this.y, player.x - this.x);
    this.heading = wrapAngle(this.heading + clamp(wrapAngle(wanted - this.heading), -2.4 * dt, 2.4 * dt));
    const pace = goal === null || this.howls > 0 ? 0 : isTooNear ? 4.4 : 1.4;
    this.speed += (pace - this.speed) * Math.min(1, 3 * dt);
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    const pose = this.howls > 0 ? 'howl' : this.speed > 3 ? 'run' : this.speed > 0.25 ? 'stand' : 'look';
    standOnGround(this.body.mesh, this, { tilt: 0.6 });
    this.body.update(dt, this.speed, pose, away < 40 ? groundUnder(this.body.mesh) : null);
    this.body.mesh.castShadow = away < (this.quality.shadows?.radius ?? 0);
  }
}

export async function createFauna(shared) {
  const beetles = new Beetles(shared);
  const wolf = new LoneWolf(shared);
  return {
    beetles,
    wolf,
    groups: {},
    isThreatening: false,
    update(dt, player, now) {
      beetles.update(dt, player, now);
      wolf.update(dt, player, now);
    },
  };
}
