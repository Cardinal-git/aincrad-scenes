// 一個人怎麼動：走、跑、站著做事。
// 走路的樣子來自 gait-clips.js（走、慢跑、衝刺三段動作，依速度混在一起）；站著做事來自 poses.js。
// 腳另外算：先決定踩在哪，再反推髖和膝，所以不會滑，也踩得到坡。披風和裙襬疊在最後。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { createSkeleton } from '../beasts/sculpt.js';
import { TAU, clamp, easeFactor, lerp, smoothstep } from '../lib/math.js';
import { POSES } from './poses.js';
import { FRAMES, GAITS } from './gait-clips.js';
import { JOINTS, LEG, SIDES } from './skeleton.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const THIGH_REST = V(...LEG.knee).sub(V(...LEG.hip)); // 右腳把 x 反過來
const SHIN_REST = V(...LEG.ankle).sub(V(...LEG.knee));
const THIGH = THIGH_REST.length();
const SHIN = SHIN_REST.length();
const SOLE = { heel: -0.059, toe: 0.153 }; // 鞋跟和鞋尖離腳踝多遠
// 每秒走幾個循環（兩步算一個）。真的人走路一分鐘一百零幾步，慢跑一百五十幾，衝刺一百九
const CADENCE = [
  [0, 0.62],
  [1.35, 0.9],
  [2.2, 1.08],
  [4.6, 1.3],
  [8.4, 1.62],
];
const TURNING = Object.keys(GAITS.walk.turns);
const STAND_DROP = 0.018; // 站著膝蓋也微彎
export const SKIRT_TOP = 1.05; // 裙頭離地多高
const HANGING = { ArmUpper: [0.03, 0, -0.5], ArmLower: [-0.22, 0, -0.1], Hand: [-0.05, 0, 0] };
const TURNS = ['chest', 'neck', 'head', 'ArmUpperL', 'ArmUpperR', 'ArmLowerL', 'ArmLowerR'];
const FLAT = { up: 0, slope: 0 };
const NUMBERS = ['drop', 'lean', 'roll', 'twist', 'sway'];

const blank = () => ({
  ...Object.fromEntries(NUMBERS.map(key => [key, 0])),
  ...Object.fromEntries(TURNS.map(key => [key, [0, 0, 0]])),
  footL: [0, 0, 0],
  footR: [0, 0, 0],
  armed: 0, // armed：手臂此刻由姿勢決定的程度
});

const ACROSS = V(1, 0, 0);
const scratch = {
  hip: V(),
  reach: V(),
  bend: V(),
  thigh: V(),
  shin: V(),
  side: V(),
  front: V(),
  turn: new THREE.Quaternion(),
  upper: new THREE.Quaternion(),
  lower: new THREE.Quaternion(),
  foot: new THREE.Quaternion(),
  basis: new THREE.Matrix4(),
  rest: new THREE.Quaternion(),
};
// 一根骨頭要朝哪（along）、膝蓋朝哪（bend）→ 它的旋轉。rest：站直時這根骨頭朝哪
function frame(into, along, bend) {
  const up = scratch.front.copy(along).normalize();
  const side = scratch.side.crossVectors(up, bend).normalize();
  const front = V().crossVectors(side, up);
  return into.setFromRotationMatrix(scratch.basis.makeBasis(side, up, front));
}
const restFrames = new Map();
function facing(into, along, bend, rest, sign) {
  const key = `${rest === THIGH_REST ? 'thigh' : 'shin'}${sign}`;
  if (!restFrames.has(key)) restFrames.set(key, frame(new THREE.Quaternion(), V(rest.x * sign, rest.y, rest.z), V(0, 0, 1)).invert());
  return frame(into, along, bend).multiply(restFrames.get(key));
}

export class PersonBody {
  constructor({ geometry, material, size = 1, stoop = 0, seed = 0, name = 'person' }) {
    this.size = size;
    this.stoop = stoop; // 駝背
    this.seed = seed;
    const skeleton = createSkeleton(JOINTS);
    this.bones = skeleton.bones;
    this.hipsRest = skeleton.bones.hips.position.y;
    this.hemRest = skeleton.bones.hemFront.position.z;
    this.skirt = geometry.userData.skirt; // 長裙多長；沒有就是 0
    this.mesh = new THREE.SkinnedMesh(geometry, material);
    this.mesh.name = name;
    this.mesh.userData.castsWhenNear = true;
    this.mesh.add(skeleton.root);
    skeleton.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(skeleton.list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    this.mesh.scale.setScalar(size);
    this.pose = blank();
    this.ground = { L: FLAT, R: FLAT };
    this.sink = 0;
    this.time = seed * 17;
    this.stride = seed % 1;
    this.steps = 0; // 踏了幾步，腳步聲用
    this.turns = Object.fromEntries(TURNING.map(name => [name, new THREE.Quaternion()])); // 此刻走路的樣子
    this.feet = { L: { ahead: 0, up: 0, point: 0 }, R: { ahead: 0, up: 0, point: 0 } };
    this.bob = { side: 0, up: 0 };
    this.glance = { yaw: 0, tilt: 0 }; // 想看哪裡；外面設定
    this.look = { yaw: 0, tilt: 0 };
    this.bank = 0; // 轉彎時身體往內傾
    this.movingBefore = 0;
    this.push = 0; // 正在加速（正）或停下來（負）
    this.speedBefore = 0;
    this.cape = { back: 0, backSpeed: 0, side: 0, sideSpeed: 0, low: 0, lowSpeed: 0, before: 0 }; // 披風：兩段擺，慢半拍
  }

  // speed 公尺／秒；poseName 站著時的動作；wind 0～1
  // groundUnder(x, z)：腳底下的地比身體站的平面高多少；沒給就當平地
  update(dt, speed, poseName = 'stand', { bank = 0, wind = 0.3, groundUnder = null } = {}) {
    this.time += dt;
    this.#feelGround(groundUnder);
    this.bank += (bank - this.bank) * easeFactor(dt, 6);
    this.#easePose(dt, poseName);
    this.#feelPush(dt, speed);
    const gait = this.#advance(dt, speed / this.size);
    this.#placeTorso(gait);
    this.#placeArms(gait);
    this.#placeHead(dt, gait);
    if (this.impact) this.#flinch(this.impact); // 腳還踩在原地，所以在腿之前
    const thighs = this.#placeLegs(gait);
    this.#placeHems(gait, thighs, wind);
    this.#swingCape(dt, speed, gait, thighs, wind);
  }

  // 狗頭人挨打：上身順著刀轉、往後仰，膝蓋彎一下（fight/FEEL.md）
  #flinch({ side, force, twist, toss, pitch, sink }) {
    const { chest, neck, hips } = this.bones;
    chest.rotateY(side * force * twist);
    chest.rotateX(-force * pitch);
    neck.rotateX(-force * toss);
    hips.position.y -= force * sink;
  }

  // 起步時身體先往前倒，停下來往後坐一下再站直
  #feelPush(dt, speed) {
    const push = dt > 0 ? clamp((speed - this.speedBefore) / dt, -16, 12) : 0;
    this.speedBefore = speed;
    this.push += (push - this.push) * easeFactor(dt, push * this.push < 0 || Math.abs(push) < Math.abs(this.push) ? 5 : 12);
  }

  // 坡上或台階邊：兩隻腳各自踩到地，身體降到低的那隻搆得到
  #feelGround(groundUnder) {
    let lowest = 0;
    for (const [side, sign] of SIDES) {
      const z = LEG.ankle[2] + this.pose[`foot${side}`][0] + this.feet[side].ahead * this.movingBefore; // 跨出去的那隻腳，看的是它要踩的地方
      const height = dz => clamp(groundUnder(LEG.ankle[0] * sign, z + dz), -0.22, 0.22);
      this.ground[side] = groundUnder ? { up: height(0.03), slope: Math.atan((height(0.12) - height(-0.06)) / 0.18) } : FLAT;
      lowest = Math.min(lowest, this.ground[side].up);
    }
    this.sink = lowest;
  }

  #easePose(dt, poseName) {
    const wanted = (POSES[poseName] ?? POSES.stand)(this.time, this.seed);
    const { pose } = this;
    const ease = easeFactor(dt, wanted.ease ?? 7);
    const blend = (from, to) =>
      from.forEach((value, i) => {
        from[i] = value + ((to?.[i] ?? 0) - value) * ease;
      });
    for (const key of NUMBERS) pose[key] += ((wanted[key] ?? 0) - pose[key]) * ease;
    for (const key of [...TURNS, 'footL', 'footR']) blend(pose[key], wanted[key]);
    pose.armed += ((wanted.ArmUpperR || wanted.ArmUpperL ? 1 : 0) - pose.armed) * ease;
  }

  // 走到循環的哪裡，三段動作各占多少
  #advance(dt, v) {
    const running = smoothstep(2.1, 3.3, v);
    const sprinting = smoothstep(5.4, 7.8, v);
    const moving = smoothstep(0.05, 0.7, v);
    const next = CADENCE.findIndex(([speed]) => speed > v);
    const [[v0, f0], [v1, f1]] = next < 0 ? CADENCE.slice(-2) : CADENCE.slice(Math.max(0, next - 1), Math.max(0, next - 1) + 2);
    const frequency = v < 0.03 ? 0 : lerp(f0, f1, Math.min(1.3, (v - v0) / (v1 - v0)));
    const before = this.stride;
    this.stride = (this.stride + dt * frequency) % 1;
    if (frequency && Math.floor(before * 2) !== Math.floor(this.stride * 2)) this.steps++;
    const gait = { running, sprinting, moving, angle: this.stride * TAU, reach: frequency ? v / frequency : 0 };
    this.#sampleClips(gait);
    this.movingBefore = moving;
    return gait;
  }

  // 依速度把動作混在一起。reach：這個速度下一個循環前進幾公尺，腳往前往後照它縮放，踩地時才不滑
  #sampleClips({ running, sprinting, reach }) {
    const mix = [
      ['walk', 1 - running],
      ['jog', running * (1 - sprinting)],
      ['sprint', running * sprinting],
    ].filter(([, share]) => share > 0.001);
    const at = this.stride * FRAMES;
    const now = Math.floor(at) % FRAMES;
    const next = (now + 1) % FRAMES;
    const part = at - Math.floor(at);
    const read = (list, width, k) => lerp(list[now * width + k], list[next * width + k], part);
    for (const name of TURNING) this.turns[name].set(0, 0, 0, 0);
    Object.assign(this.bob, { side: 0, up: 0 });
    for (const side of 'LR') Object.assign(this.feet[side], { ahead: 0, up: 0, point: 0 });
    for (const [clip, share] of mix) {
      const { hips, feet, turns, stride } = GAITS[clip];
      this.bob.side += share * read(hips, 2, 0);
      this.bob.up += share * read(hips, 2, 1);
      for (const side of 'LR') {
        const foot = this.feet[side];
        foot.up += share * read(feet[side], 3, 0);
        foot.ahead += (share * read(feet[side], 3, 1) * reach) / stride;
        foot.point += share * read(feet[side], 3, 2);
      }
      for (const name of TURNING) {
        const sum = this.turns[name];
        const list = turns[name];
        sum.set(
          sum.x + share * read(list, 4, 0),
          sum.y + share * read(list, 4, 1),
          sum.z + share * read(list, 4, 2),
          sum.w + share * read(list, 4, 3),
        );
      }
    }
    for (const name of TURNING) this.turns[name].normalize();
  }

  // 從站著的樣子過渡到走路的樣子
  #walkInto(name, share) {
    this.bones[name].quaternion.slerp(this.turns[name], share);
  }

  #placeTorso({ moving }) {
    const { bones, pose, time, seed, bob } = this;
    const still = 1 - moving;
    const breath = Math.sin(time * 1.4 + seed) * 0.004;
    const lift = this.sink + lerp(-STAND_DROP - pose.drop, bob.up - pose.drop * 0.3, moving) + Math.min(0, this.push) * 0.004;
    const shift = pose.sway * still * Math.sin(time * 0.42 + seed * 5) * 0.012;
    bones.hips.position.set(shift + bob.side * moving, this.hipsRest + lift, 0);
    bones.hips.rotation.set(pose.lean * 0.35, 0, pose.roll);
    this.#walkInto('hips', moving);
    bones.hips.rotateZ(-this.bank * 0.1);
    bones.hips.rotateX(this.push * (this.push > 0 ? 0.012 : 0.009));
    bones.chest.rotation.set(pose.lean * 0.65 + pose.chest[0] + breath * 2, pose.twist + pose.chest[1], -pose.roll * 0.6 - shift * 1.5);
    this.#walkInto('chest', moving * (1 - 0.5 * pose.armed));
    bones.chest.rotateX(this.stoop);
    this.torsoLean = bones.hips.rotation.x + bones.chest.rotation.x;
  }

  #placeArms({ moving }) {
    const { bones, pose, time, seed } = this;
    const mix = pose.armed;
    for (const [side, sign] of SIDES) {
      const idle = Math.sin(time * 0.9 + seed + sign) * 0.02;
      const set = (bone, rest, extra) => {
        const own = pose[bone + side] ?? [0, 0, 0];
        bones[bone + side].rotation.set(
          lerp(rest[0], 0, mix) + own[0] + extra,
          own[1] * sign,
          (lerp(rest[2], rest[2] * 0.2, mix) + own[2] * mix) * sign,
        );
      };
      set('ArmUpper', HANGING.ArmUpper, idle);
      set('ArmLower', HANGING.ArmLower, 0);
      bones[`Hand${side}`].rotation.set(HANGING.Hand[0], 0, 0);
      for (const bone of ['ArmUpper', 'ArmLower', 'Hand']) this.#walkInto(bone + side, moving * (1 - 0.85 * mix));
    }
  }

  // 身體前傾，臉仍朝前；想看哪裡再加上去
  #placeHead(dt, { moving }) {
    const { bones, pose, look, glance } = this;
    look.yaw += (clamp(glance.yaw, -1.1, 1.1) - look.yaw) * easeFactor(dt, 4);
    look.tilt += (clamp(glance.tilt, -0.6, 0.5) - look.tilt) * easeFactor(dt, 4);
    const level = -this.torsoLean * 0.72;
    bones.neck.rotation.set(level * 0.5 + pose.neck[0], 0, 0);
    bones.head.rotation.set(level * 0.5 + pose.head[0], pose.head[1] * (1 - moving), pose.head[2]);
    this.#walkInto('neck', moving);
    this.#walkInto('head', moving);
    bones.neck.rotateY(look.yaw * 0.35);
    bones.head.rotateY(look.yaw * 0.65);
    bones.head.rotateX(look.tilt - this.stoop * 0.6 * moving);
  }

  // 腳踝在哪、腳尖往下轉多少
  #footAt(side, { moving }) {
    const [ahead, up, tip = 0] = this.pose[`foot${side}`];
    const step = this.feet[side];
    // 長裙底下的腳抬不高，不然會從布裡穿出來
    const reach = this.skirt ? 0.62 : 1;
    const point = lerp(up * 1.2 + tip, step.point * lerp(1, reach, 0.6), moving);
    let height = lerp(this.skirt ? up * 0.5 : up, Math.max(0, step.up) * reach, moving);
    // 鞋底是硬的：腳尖往下轉時，腳踝要高到鞋尖不會插進地裡；往上翹時，換鞋跟
    const [dy, sin] = [LEG.ankle[1] * (1 - Math.cos(point)), Math.sin(point)];
    if (moving > 0) height = Math.max(height, moving * ((sin > 0 ? SOLE.toe * sin : SOLE.heel * sin) - dy));
    return { ahead: lerp(ahead, step.ahead, moving), up: height, point };
  }

  // 髖和膝由腳反推。骨盆會轉、會左右移，所以在立體裡算
  #placeLegs(gait) {
    const { bones } = this;
    const { hips } = bones;
    const angles = {};
    const backToHips = scratch.turn.copy(hips.quaternion).invert();
    const narrow = lerp(1, lerp(0.46, 0.28, gait.running), gait.moving); // 走路兩腳差不多踩在一條線旁邊，跑步幾乎同一條線
    for (const [side, sign] of SIDES) {
      const { ahead, up, point } = this.#footAt(side, gait);
      const upper = bones[`LegUpper${side}`];
      const hip = scratch.hip.copy(upper.position).applyQuaternion(hips.quaternion).add(hips.position);
      const slope = this.ground[side].slope;
      const toFoot = scratch.reach
        .set(LEG.ankle[0] * sign * narrow, LEG.ankle[1] + up + this.ground[side].up, LEG.ankle[2] + ahead)
        .sub(hip);
      const reach = clamp(toFoot.length(), 0.16, THIGH + SHIN - 0.002);
      toFoot.normalize();
      const opening = Math.acos(clamp((THIGH ** 2 + reach ** 2 - SHIN ** 2) / (2 * THIGH * reach), -1, 1));
      // 膝蓋往前彎，稍微朝外
      const bend = scratch.bend
        .set(0.08 * sign, 0, 1)
        .addScaledVector(toFoot, -(0.08 * sign * toFoot.x + toFoot.z))
        .normalize();
      const thigh = scratch.thigh.copy(toFoot).multiplyScalar(Math.cos(opening)).addScaledVector(bend, Math.sin(opening));
      const shin = scratch.shin.copy(toFoot).multiplyScalar(reach).addScaledVector(thigh, -THIGH).normalize();
      const thighTurn = facing(scratch.upper, thigh, bend, THIGH_REST, sign);
      const shinTurn = facing(scratch.lower, shin, bend, SHIN_REST, sign);
      upper.quaternion.copy(backToHips).multiply(thighTurn);
      bones[`LegLower${side}`].quaternion.copy(thighTurn).invert().multiply(shinTurn);
      bones[`Foot${side}`].quaternion
        .copy(shinTurn)
        .invert()
        .multiply(scratch.foot.setFromAxisAngle(ACROSS, point - slope));
      angles[side] = Math.atan2(-thigh.z, -thigh.y);
    }
    return angles;
  }

  // 披風自己有重量：起步時留在後面，停下來還會往前盪一下，轉彎甩到外側
  #swingCape(dt, speed, { running, sprinting, moving, angle }, thighs, wind) {
    const { cape, bones, time, seed, pose } = this;
    const step = Math.min(dt, 0.033);
    if (step <= 0) return;
    const push = clamp((speed - cape.before) / step, -30, 30);
    cape.before = speed;
    const breeze = Math.sin(time * 1.3 + seed * 5) * Math.sin(time * 0.7 + seed);
    // 身體往前傾時，布因為重量往下掉，反而離背比較遠；跑得快，風再把它撐起來
    const wanted =
      Math.max(0, -this.torsoLean) * 0.8 +
      0.05 * moving +
      0.16 * running +
      0.16 * sprinting +
      0.03 * wind * breeze +
      0.04 * moving * Math.sin(angle * 2 + 0.6);
    const spring = (value, velocity, target, stiff, damp, kick) => {
      const next = velocity + (stiff * (target - value) - damp * velocity + kick) * step;
      return [value + next * step, next];
    };
    [cape.back, cape.backSpeed] = spring(cape.back, cape.backSpeed, wanted, 60, 8, push * 0.35);
    [cape.low, cape.lowSpeed] = spring(
      cape.low,
      cape.lowSpeed,
      cape.back * 0.75 + 0.05 * running * Math.sin(angle * 2 - 1),
      34,
      5,
      push * 0.5,
    );
    [cape.side, cape.sideSpeed] = spring(cape.side, cape.sideSpeed, this.bank * 0.22 + 0.05 * moving * Math.sin(angle - 0.7), 40, 6, 0);
    const back = clamp(cape.back, 0, 1.1); // 背擋著，不會盪進身體
    if (back !== cape.back) cape.backSpeed *= 0.3;
    // 後面那條腿踢起來會把下襬頂開
    const leg = Math.max(0, Math.max(thighs.L, thighs.R)) * 0.9 - this.torsoLean * 0.4;
    const seated = smoothstep(0.2, 0.42, pose.drop);
    // 肩膀左右扭的時候，布跟不上，大致還是朝著正後面
    const twist = bones.chest.rotation.y + bones.hips.rotation.y;
    bones.capeTop.rotation.set(back, -twist * 0.75, cape.side * 0.6);
    bones.capeLow.rotation.set(
      Math.max(clamp(cape.low - back * 0.45, -0.25, 0.9), leg - back) * (1 - seated) - 0.12 * seated,
      0,
      cape.side * 0.9,
    );
  }

  #placeHems({ running, moving }, thighs, wind) {
    const { bones, time, seed, pose } = this;
    const flutter = (rate, phase) => Math.sin(time * rate + seed * 3 + phase) * (0.02 + 0.05 * wind + 0.06 * running);
    const front = Math.min(thighs.L, thighs.R);
    const back = Math.max(thighs.L, thighs.R);
    const seated = smoothstep(0.2, 0.42, pose.drop);
    let frontTurn = front * 0.85;
    let sideTurn = 0.45;
    if (this.skirt) {
      // 長裙：膝蓋把前面的布往前頂；蹲或坐下時，裙襬剛好垂到地上
      const waist = SKIRT_TOP - pose.drop - 0.05;
      const reachesGround = -Math.acos(clamp(waist / this.skirt, 0, 1));
      frontTurn = lerp(frontTurn, reachesGround, seated);
      sideTurn = lerp(sideTurn, 0.62, seated);
      bones.hemFront.position.z = this.hemRest + 0.24 * Math.max(0, -Math.sin(front));
    }
    bones.hemFront.rotation.x = Math.min(0.05, frontTurn) + flutter(2.1, 0) * 0.4;
    bones.hemBack.rotation.x = Math.max(0, back * 0.7) * (1 - seated) + 0.34 * running + 0.06 * moving + flutter(3.4, 2) - 0.9 * seated;
    bones.hemL.rotation.set(thighs.L * sideTurn + 0.15 * running, 0, 0.05 * moving + flutter(2.6, 1) * 0.6);
    bones.hemR.rotation.set(thighs.R * sideTurn + 0.15 * running, 0, -0.05 * moving + flutter(2.6, 4) * 0.6);
  }
}
