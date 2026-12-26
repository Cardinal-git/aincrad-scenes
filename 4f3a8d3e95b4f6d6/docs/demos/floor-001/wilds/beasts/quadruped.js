// 四條腿的動物怎麼動：步態、姿勢、呼吸。先決定腳踩在哪，再反推關節。
// 腳走過的路、脊椎和頭頸的起伏來自 gait-clips.js（狼、馬、牛的走和奔跑）；小跑用走路的腳，對角的兩隻一起落地。
// 野豬和狼都從這裡來；各自的頭怎麼擺、耳朵怎麼動，寫在 boar-body.js 和 wolf-body.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, easeFactor, lerp, smoothstep } from '../lib/math.js';
import { FRAMES, GAITS } from './gait-clips.js';
import { LOOK } from './nerve.js';
import { createSkeleton } from './sculpt.js';

const POSE_KEYS = ['neck', 'head', 'ear', 'dip', 'roll', 'drop', 'fold'];

// 每隻腳在一個循環的哪裡著地。走：左後、左前、右後、右前，一隻一隻來；小跑：對角一起
const WALK = { HindL: 0, FrontL: 0.22, HindR: 0.5, FrontR: 0.72 };
const TROT = { HindL: 0, FrontL: 0.48, HindR: 0.5, FrontR: 0.98 };
const ON_GROUND = { walk: 0.63, trot: 0.46 }; // 一個循環裡腳踩在地上的比例；奔跑照動作資料
const GRAVITY = 9.81;

const angleBetween = (a, b) => Math.atan2(b[2] - a[2], b[1] - a[1]);
const lengthBetween = (a, b) => Math.hypot(b[1] - a[1], b[2] - a[2]);

const REACH_DOWN = 0.2; // 腳最多往上或往下找多遠，模型公尺
const SIDES = [
  ['L', 1],
  ['R', -1],
];

// 每條腿：hip → knee → hock；bend 是膝蓋往前（1）還是往後（-1）彎
const limbsOf = legs =>
  Object.entries(legs).flatMap(([leg, joints]) =>
    SIDES.map(([side]) => ({
      leg,
      side,
      id: `${leg}${side}`,
      joints,
      upperLength: lengthBetween(joints.hip, joints.knee),
      lowerLength: lengthBetween(joints.knee, joints.hock),
      upperRest: angleBetween(joints.hip, joints.knee),
      lowerRest: angleBetween(joints.knee, joints.hock),
      shank: [joints.toe[1] - joints.hock[1], joints.toe[2] - joints.hock[2]], // 最後一節腿：從踝到蹄（掌）
    })),
  );

// 從一個循環的表裡讀第 k 欄，at 是 0～1
function sample(list, width, k, at) {
  const place = (((at % 1) + 1) % 1) * FRAMES;
  const now = Math.floor(place) % FRAMES;
  return lerp(list[now * width + k], list[((now + 1) % FRAMES) * width + k], place - Math.floor(place));
}

export class Quadruped {
  // design：{ joints, legs, poses, moves: 照誰的動作（wolf、horse、cow）, supple: 脊椎多軟 0～1, tuck: 趴下時前後腳各放哪 { ahead, up, toe 腳掌轉多少 } }；size：放大幾倍
  constructor({ geometry, material, design, size, seed, name }) {
    this.design = design;
    this.limbs = limbsOf(design.legs);
    this.seed = seed;
    this.size = size;
    const skeleton = createSkeleton(design.joints);
    this.bones = skeleton.bones;
    this.hipsRestHeight = skeleton.bones.hips.position.y;
    this.legLength = design.legs.Hind.hip[1];
    this.clips = GAITS[design.moves];
    this.mesh = new THREE.SkinnedMesh(geometry, material);
    this.mesh.userData.castsWhenNear = true;
    this.mesh.name = name;
    this.mesh.add(skeleton.root);
    skeleton.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(skeleton.list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0.1), 1.6); // 固定的範圍，不必每格重算
    this.mesh.scale.setScalar(size);
    this.pose = Object.fromEntries(POSE_KEYS.map(key => [key, design.poses.stand[key] ?? 0]));
    this.stride = (seed * 7) % 1;
    this.time = seed * 13;
    this.push = 0; // 身體往前上頂的力道
    this.brace = 0; // 撐住的樣子擺到幾成；isBraced、manner（哪一種）、bracedFor（撐住幾秒了）由 foe.js 說
    this.bracedFor = Infinity;
  }

  // speed：公尺／秒；poseName：design.poses 的鍵
  // groundUnder(x, z)：腳底下的地比身體站的平面高多少，模型公尺；沒給就當平地
  update(dt, speed, poseName, groundUnder = null) {
    this.time += dt;
    this.#feelGround(groundUnder);
    this.#easePose(dt, poseName);
    const gait = this.#advanceGait(dt, speed);
    const motion = this.smallMotions(poseName);
    const lift = this.#placeTorso(gait, motion, poseName);
    this.placeHead(gait, motion, poseName);
    if (this.impact) this.#flinch(this.impact);
    this.bracedFor += dt;
    this.brace += ((this.isBraced ? 1 : 0) - this.brace) * easeFactor(dt, LOOK.comes);
    if (this.brace > 0.01) this.showNerve(this.brace);
    this.#placeLegs(gait, lift, poseName);
  }

  // 撐住的時候怎麼擺，各自的檔寫。在這裡加在平常的姿勢上面
  showNerve() {}

  // 跺地：兩隻前腳現在離地多高；沒在跺是 null
  get #stampHeight() {
    const { up, down, holds, high } = LOOK.stamp;
    if (this.manner !== 'old-boar' || !this.isBraced || this.bracedFor > holds) return null;
    return this.bracedFor < up ? high * smoothstep(0, up, this.bracedFor) : high * (1 - smoothstep(up, down, this.bracedFor));
  }

  #flinch({ side, force, rears, biting, twist, toss, pitch, sink }) {
    if (biting) return; // 咬中時收嘴，不是被刀打歪
    this.bones.neck.rotation.y += side * force * twist;
    this.bones.head.rotation.x -= force * toss;
    this.bones.chest.rotation.x += force * (rears ? -pitch : sink);
    this.bones.hips.position.y -= force * sink;
  }

  // 坡上四隻腳高低不同：每隻腳各自踩到地，身體降到最低的那隻搆得到
  #feelGround(groundUnder) {
    let lowest = 0;
    for (const limb of this.limbs) {
      const { hock } = limb.joints;
      const x = hock[0] * (limb.side === 'L' ? 1 : -1);
      const z = hock[2] + (limb.forward ?? 0); // 跨出去的那隻腳，看的是它要踩的地方
      limb.ground = groundUnder ? clamp(groundUnder(x, z + 0.03), -REACH_DOWN, REACH_DOWN) : 0;
      limb.slope = groundUnder ? Math.atan((groundUnder(x, z + 0.13) - groundUnder(x, z - 0.07)) / 0.2) : 0;
      limb.ground += 0.05 * Math.abs(limb.slope); // 腳掌有長度：斜的時候抬高一點，趾尖才不會插進土裡
      lowest = Math.min(lowest, limb.ground);
    }
    this.sink = lowest * 0.85;
  }

  #easePose(dt, poseName) {
    const { poses } = this.design;
    const target = poses[poseName] ?? poses.stand;
    const ease = easeFactor(dt, poseName === 'look' ? 9 : 4.2);
    for (const key of POSE_KEYS) this.pose[key] += ((target[key] ?? 0) - this.pose[key]) * ease;
  }

  // 腿長決定步子：腿越長，同樣的速度步子越大、越慢。步幅和換步態的速度照動物學的比例式
  // （R. McN. Alexander：步幅／腿長 ≈ 2.4 × 相對速度^0.68；相對速度 0.7 左右改小跑，1.6 左右改奔跑）
  #advanceGait(dt, speed) {
    const leg = this.legLength * this.size;
    const relative = speed / Math.sqrt(GRAVITY * leg);
    const gallop = smoothstep(1.3, 1.75, relative);
    const trot = smoothstep(0.62, 0.85, relative) * (1 - gallop);
    const strideLength = speed < 0.02 ? 0 : 2.4 * leg * Math.max(0.22, relative) ** 0.68; // 一個循環前進幾公尺
    const frequency = strideLength ? speed / strideLength : 0;
    this.stride = (this.stride + dt * frequency) % 1;
    const moving = smoothstep(0.02, 0.25, speed / this.size);
    const gait = { gallop, trot, moving, angle: this.stride * TAU, reach: strideLength / leg };
    this.#bendSpine(gait);
    return gait;
  }

  // 身體的起伏：走路時一點點，奔跑時整條脊椎一縮一放
  #bendSpine(gait) {
    const { walk, gallop } = this.clips;
    const { supple = 1 } = this.design;
    const share = [
      [walk, (1 - gait.gallop) * (1 + gait.trot)],
      [gallop, gait.gallop * supple],
    ];
    const at = key =>
      gait.moving *
      (1 - this.pose.fold) *
      share.reduce((sum, [{ torso }, part]) => sum + part * sample(torso[key], 1, 0, this.stride), 0);
    const chest = at('chest');
    const neck = at('neck');
    Object.assign(gait, { up: at('up') * this.legLength, hips: at('hips'), chest, nod: neck - chest, tip: at('head') - neck });
  }

  // 回傳身體被抬高或壓低多少，腿要跟著補
  #placeTorso(gait, motion, poseName) {
    const { bones, pose, time, seed } = this;
    const upright = 1 - pose.fold;
    const pitch = gait.hips - this.push * 0.05;
    const lift = -pose.dip - pose.drop + gait.up * upright + motion.breath + this.sink * (1 - pose.fold);
    const lying = pose.roll > 0.4;
    const wriggle = lying ? Math.sin(time * 1.35 + seed * 3) * 0.38 * (poseName === 'lie' ? 1 : 0.2) : 0;
    const twist = Math.sin(gait.angle) * 0.05 * gait.moving * (1 - gait.gallop);
    const rock = Math.cos(gait.angle) * 0.035 * gait.moving * (1 - gait.gallop) * (1 - gait.trot); // 走路時屁股左右晃
    bones.hips.position.y = this.hipsRestHeight + lift;
    bones.hips.rotation.set(pitch, -twist * 0.5, pose.roll + wriggle + rock);
    bones.chest.rotation.set(pose.dip * 1.1 + gait.chest - pitch, twist, -rock * 1.4);
    return lift;
  }

  // 一隻腳此刻離站姿的位置多遠：forward 前後、height 離地、swing 最後一節腿往前擺多少
  #footOffset(limb, gait, poseName) {
    const { pose, time, clips, legLength } = this;
    const { id } = limb;
    const foot = { forward: 0, height: 0, swing: 0 };
    const add = (clip, landing, share, onGround, lift) => {
      if (share < 0.001 || !gait.reach) return;
      const { contact, stride, path } = clip.feet[id];
      const planted = onGround ?? contact;
      const cycle = (this.stride - landing + 1) % 1;
      // 踩地的時間長短照步態，動作的樣子照資料
      const at = cycle < planted ? (cycle / planted) * contact : contact + ((cycle - planted) / (1 - planted)) * (1 - contact);
      const scale = (gait.reach * planted) / (stride * contact);
      foot.height += share * gait.moving * Math.max(0, sample(path, 3, 0, at)) * legLength * lift;
      foot.forward += share * gait.moving * sample(path, 3, 1, at) * legLength * scale;
      foot.swing += share * gait.moving * sample(path, 3, 2, at) * (cycle < planted ? 0.6 : 0.9);
    };
    add(
      clips.walk,
      lerp(WALK[id], TROT[id], smoothstep(0.2, 0.8, gait.trot)),
      1 - gait.gallop,
      lerp(ON_GROUND.walk, ON_GROUND.trot, gait.trot),
      1 + 0.5 * gait.trot,
    );
    add(clips.gallop, clips.gallop.lands[id], gait.gallop, null, 1);
    let { forward, height, swing } = foot;
    if (this.impact?.distance) {
      const hit = this.impact;
      if (hit.rears && limb.leg === 'Front') height += hit.force * hit.rear;
      const first = id === 'FrontL' || id === 'HindR';
      forward += hit.ahead * hit.distance * hit.offset * (first ? 1 : -1) / this.size;
      height += hit.step * (first ? hit.first : hit.second);
    } else if (limb.leg === 'Front' && this.#stampHeight !== null) {
      forward = 0.06;
      height = this.#stampHeight;
    } else if (poseName === 'threat' && id === 'FrontL') {
      // 刨地
      const scrape = (time * 0.95) % 1;
      const pulling = scrape < 0.5;
      forward = pulling ? lerp(0.14, -0.13, scrape * 2) : lerp(-0.13, 0.14, scrape * 2 - 1);
      height = pulling ? 0.008 : Math.sin((scrape * 2 - 1) * Math.PI) * 0.13;
    }
    const { tuck } = this.design;
    if (tuck && pose.fold > 0.02) {
      forward = lerp(forward, tuck[limb.leg].ahead, pose.fold);
      height = lerp(height, tuck[limb.leg].up, pose.fold);
    } else if (pose.fold > 0.02) {
      const lying = pose.roll > 0.4;
      const kick = lying ? Math.sin(time * 2.7 + WALK[id] * 9) * 0.07 : 0;
      const tucked = lying ? 0.02 + kick * 0.4 : -0.02;
      forward = lerp(forward, (limb.leg === 'Front' ? 0.17 : 0.13) + kick, pose.fold);
      height = lerp(height, pose.drop + tucked, pose.fold);
    }
    return { forward, height, swing: swing * (1 - pose.fold) };
  }

  // 腿根此刻在哪：骨盆和胸口會俯仰，腿根跟著動
  #socketOf({ joints: { hip, parent } }) {
    const { joints } = this.design;
    const { hips, chest } = this.bones;
    const turn = ([y, z], angle) => [y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)];
    const from = (a, b) => [b[1] - a[1], b[2] - a[2]];
    const pelvis = [hips.position.y, hips.position.z];
    if (parent !== 'chest') {
      const out = turn(from(joints.hips.at, hip), hips.rotation.x);
      return [pelvis[0] + out[0], pelvis[1] + out[1]];
    }
    const middle = turn(from(joints.hips.at, joints.chest.at), hips.rotation.x);
    const out = turn(from(joints.chest.at, hip), hips.rotation.x + chest.rotation.x);
    return [pelvis[0] + middle[0] + out[0], pelvis[1] + middle[1] + out[1]];
  }

  // 已知腿根和蹄（掌），求髖角與膝角；最後一節的角度由動作資料給
  #placeLegs(gait, lift, poseName) {
    const { bones, pose } = this;
    for (const limb of this.limbs) {
      const { toe, parent, bend } = limb.joints;
      const { forward, height, swing } = this.#footOffset(limb, gait, poseName);
      limb.forward = forward;
      const [socketUp, socketAhead] = this.#socketOf(limb);
      const curl = pose.fold * (this.design.tuck?.[limb.leg].toe ?? 0.9);
      // 腳掌有長度：最後一節斜的時候抬高一點，掌尖才不會插進地裡
      const hoofUp = toe[1] + height + limb.ground * (1 - pose.fold) + 0.05 * Math.abs(swing) * (height < 0.03 ? 1 : 0);
      const [up, ahead] = [
        limb.shank[0] * Math.cos(-swing) - limb.shank[1] * Math.sin(-swing),
        limb.shank[0] * Math.sin(-swing) + limb.shank[1] * Math.cos(-swing),
      ];
      const down = hoofUp - up - socketUp;
      const aheadBy = toe[2] + forward - ahead - socketAhead;
      const { upperLength: a, lowerLength: b } = limb;
      const reach = clamp(Math.hypot(down, aheadBy), 0.09, a + b - 0.002);
      const towardHock = Math.atan2(aheadBy, down);
      const hipOpening = Math.acos(clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1));
      const upperAngle = towardHock - bend * hipOpening;
      const lowerAngle = Math.atan2(
        Math.sin(towardHock) * reach - Math.sin(upperAngle) * a,
        Math.cos(towardHock) * reach - Math.cos(upperAngle) * a,
      );
      const parentPitch = bones.hips.rotation.x + (parent === 'chest' ? bones.chest.rotation.x : 0);
      const upperTurn = upperAngle - limb.upperRest;
      const lowerTurn = lowerAngle - limb.lowerRest;
      bones[`${limb.leg}Upper${limb.side}`].rotation.x = upperTurn - parentPitch;
      bones[`${limb.leg}Lower${limb.side}`].rotation.x = lowerTurn - upperTurn;
      bones[`${limb.leg}Foot${limb.side}`].rotation.x = -lowerTurn - swing + curl - limb.slope * (1 - pose.fold);
    }
  }
}
