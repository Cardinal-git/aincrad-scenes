// 青野豬的頭、耳、鼻怎麼動，和牠會擺的姿勢。身體和腿見 quadruped.js。
// 不管牠想去哪裡，那是 boars.js 的事。
import { JOINTS, LEGS, boarGeometries } from './boar-model.js';
import { LOOK } from './nerve.js';
import { Quadruped } from './quadruped.js';
import { TAU, smoothstep } from '../lib/math.js';

const YOUNG_SCALE = 0.40;

// 角度是弧度。neck、head 正值低頭；roll 側躺；drop 身體下沉；fold 把腿收起來；dip 前身壓低
const POSES = {
  stand: { neck: 0.10, head: 0.05 },
  look: { neck: -0.30, head: -0.02, ear: -0.35 },
  graze: { neck: 0.62, head: 0.42, ear: 0.15, dip: 0.015 },
  root: { neck: 0.66, head: 0.30, ear: 0.2, dip: 0.03 },
  drink: { neck: 0.60, head: 0.30, ear: 0.1, dip: 0.07 },
  threat: { neck: 0.5, head: 0.34, ear: 0.7, dip: 0.1 }, // 前腳壓低、鼻子貼地：不看驚嘆號也知道要衝了
  charge: { neck: 0.34, head: 0.16, ear: 0.7 },
  lie: { neck: 0.12, head: 0.05, ear: 0.3, roll: 1.30, drop: 0.36, fold: 1 },
  sit: { neck: 0.1, head: 0.05, drop: 0.40, fold: 1 },
};
const DESIGN = { joints: JOINTS, legs: LEGS, poses: POSES, moves: 'wolf', supple: 0.4 };

export class BoarBody extends Quadruped {
  constructor({ simple, material, young = false, size = 1, seed = 0 }) {
    super({
      geometry: boarGeometries(simple)[young ? 'young' : 'adult'],
      material, design: DESIGN, size: young ? size * YOUNG_SCALE : size, seed, name: young ? 'piglet' : 'boar',
    });
    if (young) this.bones.head.scale.setScalar(1.22); // 小豬頭大
  }

  smallMotions(poseName) {
    const t = this.time;
    const { seed } = this;
    this.push = poseName === 'root' ? Math.max(0, Math.sin(t * 2.1 + seed)) ** 3 : 0;
    return {
      breath: Math.sin(t * (poseName === 'charge' ? 9 : 1.9)) * 0.008,
      nibble: poseName === 'graze' ? Math.sin(t * 6.3) * 0.03 + Math.sin(t * 0.9 + seed * 5) * 0.10 : 0,
      lap: poseName === 'drink' ? Math.sin(t * 7) * 0.022 : 0,
    };
  }

  showNerve(share) {
    const { bones, bracedFor: held } = this;
    if (this.manner === 'old-boar') {
      const { up, down, hips, chest, neck, head } = LOOK.stamp;
      const rises = held < up ? smoothstep(0, up, held) : 1 - smoothstep(up, down, held);
      bones.hips.rotation.x -= rises * hips;
      bones.chest.rotation.x -= rises * chest;
      bones.neck.rotation.x += share * (1 - 2 * rises) * neck;
      bones.head.rotation.x += share * (1 - rises) * head;
      return;
    }
    const { seconds, turn, tilt, beats } = LOOK.shake;
    if (held > seconds) return;
    const swing = Math.sin(held * beats * TAU) * Math.sqrt(1 - held / seconds);
    bones.neck.rotation.y += swing * turn * 0.6;
    bones.head.rotation.y += swing * turn * 0.4;
    bones.head.rotation.z += swing * tilt;
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed, push } = this;
    const { nod } = gait;
    const lookAround = poseName === 'root'
      ? Math.sin(time * 0.8 + seed) * 0.28
      : Math.sin(time * 0.37 + seed * 9) * (poseName === 'stand' ? 0.22 : 0.06);
    bones.neck.rotation.set(pose.neck + motion.nibble * 0.5 - push * 0.20 - nod, lookAround, 0);
    bones.head.rotation.set(
      pose.head + motion.nibble + motion.lap - push * 0.30,
      lookAround * 0.6,
      poseName === 'graze' ? Math.sin(time * 3.1) * 0.05 : 0,
    );
    if (poseName === 'graze') bones.jaw.rotation.x = 0.06 + 0.06 * Math.sin(time * 9);
    else bones.jaw.rotation.x = poseName === 'charge' ? 0.28 : 0;

    const twitch = (rate, offset) => Math.max(0, Math.sin(time * rate + seed * offset) - 0.93) * 4.5 * Math.sin(time * 29);
    bones.earL.rotation.set(pose.ear, 0, twitch(0.83, 11));
    bones.earR.rotation.set(pose.ear, 0, -twitch(0.61, 4));
    bones.tail.rotation.set(gait.gallop * -1.9, 0, Math.sin(time * (poseName === 'graze' ? 5 : 2) + seed) * 0.4);
  }
}
