// 灰狼的頭、耳、尾怎麼動，和牠會擺的姿勢。身體和腿見 quadruped.js。
import { FEEL } from '../fight/feel.js';
import { smoothstep } from '../lib/math.js';
import { LOOK } from './nerve.js';
import { Quadruped } from './quadruped.js';
import { JOINTS, LEGS, wolfGeometry } from './wolf-model.js';

// 角度是弧度。neck、head 正值低頭；ear 正值往後貼；drop 身體下沉；fold 把腿收起來；dip 前身壓低
const POSES = {
  stand: { neck: 0.12, head: 0.06 },
  look: { neck: -0.06, head: 0.02, ear: -0.15 },
  sniff: { neck: 0.85, head: 0.25, dip: 0.05 },
  howl: { neck: -0.55, head: -0.78, ear: 0.7 },
  growl: { neck: 0.5, head: -0.2, ear: 1.1, dip: 0.13 }, // 壓低前身，臉還是朝著人
  bite: { neck: 0.10, head: -0.05, ear: 0.9, dip: 0.02 },
  run: { neck: 0.30, head: -0.02, ear: 0.5 },
  lie: { neck: 0.02, head: 0.08, ear: 0.1, drop: 0.455, fold: 1 },
  sleep: { neck: 0.95, head: 0.02, ear: 0.4, drop: 0.465, fold: 1 },
};
const DESIGN = {
  joints: JOINTS, legs: LEGS, poses: POSES, moves: 'wolf', supple: 1,
  tuck: { Front: { ahead: 0.30, up: -0.14, toe: -1.28 }, Hind: { ahead: 0.05, up: -0.19, toe: -1.25 } },
};

// 生氣幾成：眉壓下來、牙露出來、耳朵往後攤平
const ANGER = { growl: 1, bite: 1, run: 0.45 };
const HEAD_SCALE = 1.2; // 頭大一點才壓得住前胸

export class WolfBody extends Quadruped {
  constructor({ simple, material, size, seed, isLeader = false }) {
    super({ geometry: wolfGeometry(simple, isLeader), material, design: DESIGN, size, seed, name: 'Wolf' });
    this.bones.head.scale.setScalar(HEAD_SCALE);
    this.fangsAt = this.bones.fangs.position.y;
    this.browsAt = this.bones.browL.position.y;
  }

  smallMotions(poseName) {
    const { time } = this;
    return {
      breath: Math.sin(time * (poseName === 'sleep' ? 1.1 : 1.7)) * (poseName === 'sleep' ? 0.012 : 0.007),
      snap: poseName === 'bite' ? (this.snap ?? 0) : 0,
    };
  }

  showNerve(share) {
    const { bones } = this;
    const { turn, low, ear, jaw } = LOOK.wolf;
    bones.hips.rotation.y += share * turn;
    bones.hips.position.y -= share * low;
    bones.neck.rotation.y -= share * turn * 0.65;
    bones.head.rotation.y -= share * turn * 0.35;
    if (this.manner === 'north') {
      const { up, wide, tall, tail } = LOOK.hackles;
      bones.mane.position.y += share * up;
      bones.mane.scale.set(1 + share * wide, 1 + share * tall, 1);
      bones.tail.rotation.x += share * tail;
      return;
    }
    bones.earL.rotation.x -= share * ear;
    bones.earR.rotation.x -= share * ear;
    bones.jaw.rotation.x = Math.max(bones.jaw.rotation.x, share * jaw);
    bones.head.rotation.x -= share * jaw * 0.4; // 上唇掀起來
  }

  placeHead(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const { nod } = gait;
    const isStill = poseName === 'sleep' || poseName === 'howl';
    const lookAround = isStill ? 0 : Math.sin(time * 0.33 + seed * 9) * (poseName === 'stand' || poseName === 'lie' ? 0.40 : 0.10);
    bones.neck.rotation.set(pose.neck + nod - motion.snap * 0.15, lookAround * 0.6, 0);
    bones.head.rotation.set(pose.head - nod - motion.snap * 0.2, lookAround * 0.5, 0);
    const opens = { howl: 0.34, growl: 0.3, bite: FEEL.jaw.closed + (FEEL.jaw.open - FEEL.jaw.closed) * motion.snap }[poseName] ?? 0.10 * gait.gallop;
    if (poseName === 'bite') bones.jaw.rotation.x = opens;
    else bones.jaw.rotation.x += (opens - bones.jaw.rotation.x) * 0.3;
    const twitch = offset => Math.max(0, Math.sin(time * 0.7 + seed * offset) - 0.95) * 6 * Math.sin(time * 23);
    this.anger = (this.anger ?? 0) + ((ANGER[poseName] ?? 0) - (this.anger ?? 0)) * 0.2;
    const { anger } = this;
    const shiver = poseName === 'growl' ? 0.012 * Math.sin(time * 47) : 0; // 低吼的時候嘴唇在抖
    bones.fangs.position.y = this.fangsAt - (0.026 + shiver * 0.2) * anger;
    for (const [name, sign] of [['browL', 1], ['browR', -1]]) {
      bones[name].position.y = this.browsAt + 0.0015 - 0.009 * anger; // 平常揚起來，生氣才壓到眼睛上
      bones[name].rotation.z = sign * (0.62 * anger - 0.24);
    }
    bones.earL.rotation.set(-pose.ear * 0.8, 0, twitch(11) - 0.5 * anger);
    bones.earR.rotation.set(-pose.ear * 0.8, 0, 0.5 * anger - twitch(4));
    // 跑起來，頸毛被風壓平、往後拉；每跨一步抖一下
    const rush = gait.gallop + 0.35 * gait.trot;
    bones.mane.position.set(0, 0.012 * gait.moving * Math.sin(gait.angle * 2) - 0.005 * rush, 0.14 - 0.12 * rush);
    bones.mane.scale.set(1 - 0.22 * rush, 1 - 0.1 * rush, 1);
    const lift = 0.75 * gait.gallop + 0.18 * gait.moving + 0.35 * smoothstep(0.3, 1, pose.fold);
    bones.tail.rotation.set(lift, 0, Math.sin(time * 1.3 + seed * 5) * 0.10);
    bones.brush.rotation.set(lift * 0.5 + 0.05 * Math.sin(time * 1.9 + seed), 0, Math.sin(time * 1.3 + seed * 5 - 0.6) * 0.14);
  }
}
