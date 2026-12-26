// 一小群溫馴的動物：在一片草地上散開吃草，晚上回去躺下，有人靠太近就讓開。羊和牛共用。
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { groundUnder, standOnGround } from './footing.js';

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Flock {
  // makeBody(i)：第幾隻的身體；centre：在哪一帶，near：玩家多近才放出來
  // goalOf(i, { hour, clock }) → { x, y, heading, pose, pace }：牠現在該在哪；沒給就照 pasture 散開
  // shyOf：多近會讓開；onVoice(動物)：偶爾叫一聲
  constructor({ scene, quality, makeBody, count, centre, near = 260, goalOf, shyWithin = 2.6, onVoice, voiceEvery = 33 }) {
    Object.assign(this, { quality, centre, near, goalOf, shyWithin, onVoice, voiceEvery });
    this.beasts = Array.from({ length: count }, (_, i) => {
      const body = makeBody(i);
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { body, index: i, x: 0, y: 0, heading: 0, speed: 0, awake: false };
    });
    this.clock = 0;
  }

  update(dt, player, { hour, snap }) {
    this.clock += dt;
    const isNear = distance(this.centre, player) < Math.min(this.near, this.quality.beasts.simulateWithin);
    for (const beast of this.beasts) {
      beast.body.mesh.visible = isNear;
      if (!isNear) beast.awake = false;
      else this.#live(beast, this.goalOf(beast.index, { hour, clock: this.clock }), player, dt, snap);
    }
  }

  #live(beast, goal, player, dt, snap) {
    if (!beast.awake || snap) Object.assign(beast, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0, awake: true });
    const near = distance(beast, player);
    const left = distance(beast, goal);
    const isShy = near < this.shyWithin && player.speed > 1.2;
    const isWalking = left > 0.7;
    const wanted = isShy ? headingTo(player, beast) : isWalking ? headingTo(beast, goal) : goal.heading;
    const speed = isShy ? 2.4 : isWalking ? goal.pace ?? (left > 8 ? 1.5 : 0.7) : 0;
    const maxTurn = (isShy ? 5 : 1.6) * dt;
    beast.heading = wrapAngle(beast.heading + clamp(wrapAngle(wanted - beast.heading), -maxTurn, maxTurn));
    beast.speed += (speed - beast.speed) * easeFactor(dt, 4);
    beast.x += Math.cos(beast.heading) * beast.speed * dt;
    beast.y += Math.sin(beast.heading) * beast.speed * dt;
    const { body } = beast;
    standOnGround(body.mesh, beast, { tilt: 0.7 });
    body.update(dt, beast.speed, speed ? 'stand' : goal.pose, near < 30 ? groundUnder(body.mesh) : null);
    body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    if (near < 60 && Math.random() < dt / this.voiceEvery) this.onVoice?.(beast);
  }
}

// 散在草地上：每隻有自己的一塊，隔一陣子換個位置
export function scatterOn({ x, y }, index, clock, { reach = 9, every = 21, salt = 0, lies = 0.15 } = {}) {
  const turn = Math.floor(clock / every + index * 0.27);
  const angle = index * 2.4 + 0.6 * hash(turn, index, salt + 1);
  const away = 2.5 + reach * hash(turn, index, salt + 2);
  const pose = hash(turn, index, salt + 3) < lies ? 'lie' : hash(turn, index, salt + 4) > 0.8 ? 'look' : 'graze';
  return { x: x + Math.cos(angle) * away, y: y + Math.sin(angle) * away, heading: hash(turn, index, salt + 5) * TAU, pose };
}
