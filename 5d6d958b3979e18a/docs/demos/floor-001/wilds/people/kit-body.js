// 一位居民怎麼動。走、快走、跑、站來自共用的 people.motion；坐、打鐵、掃地……沿用 poses.js：
// 讓原本的 PersonBody 在幕後擺好姿勢，再把每根骨頭「比靜止時轉了多少」搬到這副骨架上。最後兩隻腳各自貼到地面。
import { download } from '../lib/download.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, easeFactor, lerp, smoothstep } from '../lib/math.js';
import { hammerLift } from './poses.js';
import { PersonBody } from './person-body.js';
import { SEATED, hipOver, sittingLeg } from './sitting.js';
import { JOINTS, SIDES } from './skeleton.js';

const UPRIGHT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)); // Blender → 遊戲
const LYING = { along: 0.72, up: 0.17, forward: 0.34 }; // 躺下後往旁邊移（讓身體中間在原地）、墊高半個身體的厚度、往前離開背後的長凳
const ARM_BONES = /Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Little/;
const OLD_ANKLE = JOINTS.FootL.at[1];
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const t = { a: V(), b: V(), c: V(), d: V(), e: V(), q: Q(), r: Q(), s: Q(), u: Q() };

export async function openMotion() {
  const file = await download(new URL('./kit/people.motion', import.meta.url)).then(r => r.arrayBuffer());
  const length = new DataView(file).getUint32(0, true);
  const { bones, clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length)));
  const start = 4 + length;
  for (const clip of Object.values(clips)) {
    clip.turns = new Int16Array(file, start + clip.q, clip.frames * bones.length * 4);
    clip.hips = new Int16Array(file, start + clip.h, clip.frames * 3);
  }
  return { bones, clips };
}

// 新骨架的哪一根跟著舊骨架的哪一根；share：在兩根之間轉多少
export const FOLLOWS = {
  J_Bip_C_Hips: ['hips'],
  J_Bip_C_Spine: ['hips', 'chest', 0.35],
  J_Bip_C_Chest: ['hips', 'chest', 0.75],
  J_Bip_C_UpperChest: ['chest'],
  J_Bip_C_Neck: ['neck'],
  J_Bip_C_Head: ['head'],
};
for (const [side] of SIDES) {
  FOLLOWS[`J_Bip_${side}_Shoulder`] = ['chest'];
  for (const [theirs, ours] of [
    ['UpperArm', 'ArmUpper'],
    ['LowerArm', 'ArmLower'],
    ['Hand', 'Hand'],
    ['UpperLeg', 'LegUpper'],
    ['LowerLeg', 'LegLower'],
    ['Foot', 'Foot'],
  ])
    FOLLOWS[`J_Bip_${side}_${theirs}`] = [ours + side];
}
// T 字站姿的手臂要先放到舊骨架靜止時的角度，之後兩邊的「轉了多少」才是同一回事。place(名字)：靜止時骨頭在哪
export function alignTo(name, place) {
  const side = name.includes('_L_') ? 'L' : 'R';
  const way = (a, b) =>
    place(`J_Bip_${side}_${b}`)
      .clone()
      .sub(place(`J_Bip_${side}_${a}`))
      .normalize();
  const between = (from, to) => Q().setFromUnitVectors(from, to);
  if (name.endsWith('UpperArm')) return between(way('UpperArm', 'LowerArm'), oldWay(`ArmUpper${side}`, `ArmLower${side}`));
  if (/LowerArm|Hand/.test(name)) return between(way('LowerArm', 'Hand'), oldWay(`ArmLower${side}`, `Hand${side}`));
  if (name.endsWith('UpperLeg')) return between(way('UpperLeg', 'LowerLeg'), oldWay(`LegUpper${side}`, `LegLower${side}`));
  if (name.endsWith('LowerLeg')) return between(way('LowerLeg', 'Foot'), oldWay(`LegLower${side}`, `Foot${side}`));
  return Q();
}
const oldWay = (from, to) => V().fromArray(JOINTS[to].at).sub(V().fromArray(JOINTS[from].at)).normalize();

// 穿長裙的人蹲著做事：坐得很低、膝蓋收在裙子裡，不會有一隻靴子伸在外面
const LOW = new Set(['tend', 'scrub']);
const SQUAT = { up: 0.25 }; // 坐在自己帶來的矮木墩上，見 places/own-seats.js

export class KitBody {
  constructor({ outfit, motion, material, stance = 'stand', gait = {}, size = 1, stoop = 0, seed = 0, name = 'person' }) {
    Object.assign(this, { outfit, motion, size, seed, stance, gait });
    const { geometry, rest, turn, bones, index } = outfit;
    this.index = index;
    this.list = bones.map(({ n }) => Object.assign(new THREE.Bone(), { name: n }));
    this.restLocal = [];
    this.restWorld = [];
    this.restAt = rest.map(at => at.clone().applyQuaternion(UPRIGHT));
    bones.forEach(({ p }, i) => {
      const world = UPRIGHT.clone().multiply(turn[i]);
      this.restWorld.push(world);
      const parent = p < 0 ? null : this.restWorld[p].clone().invert();
      const bone = this.list[i];
      bone.quaternion.copy(parent ? parent.clone().multiply(world) : world);
      bone.position.copy(this.restAt[i]);
      if (parent) bone.position.sub(this.restAt[p]).applyQuaternion(parent);
      this.restLocal.push({ q: bone.quaternion.clone(), p: bone.position.clone() });
      if (p >= 0) this.list[p].add(bone);
    });
    this.mesh = new THREE.SkinnedMesh(geometry, material);
    this.mesh.name = name;
    this.mesh.userData.castsWhenNear = true;
    bones.forEach(({ p }, i) => p < 0 && this.mesh.add(this.list[i]));
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.list));
    this.mesh.boundingSphere = geometry.boundingSphere.clone();
    this.mesh.scale.setScalar(size);
    if (outfit.isChild) this.boneNamed('J_Bip_C_Head').scale.setScalar(1.32); // 孩子的頭比較大

    // 舊骨架只用來擺 poses.js 的姿勢，不畫出來
    const empty = new THREE.BufferGeometry();
    empty.userData.skirt = outfit.hasSkirt ? 0.8 : 0;
    this.mime = new PersonBody({ geometry: empty, material, stoop, seed });
    this.moved = motion.bones.map(n => index.get(n));
    this.isArm = motion.bones.map(n => ARM_BONES.test(n));
    this.follows = Object.entries(FOLLOWS).map(([n, [one, two, share]]) => ({
      i: index.get(n),
      one,
      two,
      share,
      align: alignTo(n, name => this.restAt[index.get(name)]),
      isLeg: /Leg|Foot/.test(n),
      isArm: ARM_BONES.test(n),
    }));
    this.followed = new Map(this.follows.map(f => [f.i, f]));
    // 手指：放鬆時再彎一點，拿東西時握起來。軸是攤平時的前後方向
    this.fingers = [];
    bones.forEach(({ n }, i) => {
      const found = n.match(/_(L|R)_(Index|Middle|Ring|Little|Thumb)([123])$/);
      if (found)
        this.fingers.push({
          i,
          isThumb: found[2] === 'Thumb',
          axis: V()
            .set(0, 0, found[1] === 'L' ? -1 : 1)
            .applyQuaternion(this.restWorld[i].clone().invert()),
        });
    });
    this.fingerAt = new Map(this.fingers.map(f => [f.i, f]));
    this.grip = 0;
    this.holds = false; // person.js 告訴我手上有沒有東西
    this.hipLegs = SIDES.map(([side]) => ['UpperLeg', 'LowerLeg', 'Foot'].map(k => index.get(`J_Bip_${side}_${k}`)));
    this.basis = this.moved.map(() => Q());
    this.worldQ = this.list.map(() => Q());
    this.worldP = this.list.map(() => V());

    // 手上的東西（held.js）認得的座標：掌心往前、手指往下
    this.bones = {};
    for (const [side] of SIDES) {
      const hand = index.get(`J_Bip_${side}_Hand`);
      const socket = new THREE.Object3D();
      const align = this.followed.get(hand).align;
      socket.quaternion.copy(align.clone().multiply(this.restWorld[hand]).invert());
      this.list[hand].add(socket);
      this.bones[`Hand${side}`] = socket;
    }
    this.glance = { yaw: 0, tilt: 0 };
    this.look = { eyes: 0, yaw: 0, chest: 0, tilt: 0 };
    this.time = seed * 17;
    this.phase = seed % 1;
    this.steps = 0;
    this.pace = 0;
    this.bank = 0;
    this.posed = 0;
    this.poseName = 'stand';
    this.update(0, 0, 'stand');
    this.cape = index.has('Cape_0_0') && geometry.userData.hasCape !== false ? this.#makeCape() : null;
  }

  boneNamed(name) {
    return this.list[this.index.get(name)];
  }

  update(dt, speed, poseName = 'stand', { bank = 0, wind = 0.3, groundUnder = null, seat = null } = {}) {
    this.time += dt;
    // 原地換姿勢：先慢慢收回站著，再進下一個，不會一格切過去。都是坐著的就只換手
    const next = poseName === 'sleep' ? 'curl' : poseName;
    const isSwitching = dt > 0 && this.posed > 0.06 && next !== 'stand' && next !== this.poseName;
    if (isSwitching && !(SEATED.has(next) && SEATED.has(this.poseName))) [poseName, seat] = ['stand', null];
    if (this.outfit.hasSkirt && LOW.has(poseName)) seat = SQUAT;
    if (seat || this.posed < 0.05 || (poseName !== 'stand' && !SEATED.has(poseName))) this.seat = seat; // 站起來的時候還記得剛才坐多高，才會慢慢升起來
    this.pace += (speed / this.size - this.pace) * easeFactor(dt, speed / this.size > this.pace ? 9 : 5.5);
    this.bank += (bank - this.bank) * easeFactor(dt, 5);
    const isAsleep = poseName === 'sleep';
    this.lying = (this.lying ?? 0) + ((isAsleep ? 1 : 0) - (this.lying ?? 0)) * (dt ? easeFactor(dt, 3) : 1);
    if (this.lying < 0.004) this.lying = 0;
    if (this.lying) groundUnder = null; // 躺著的時候不找腳底的地
    if (poseName !== 'stand') this.poseName = isAsleep ? 'curl' : poseName;
    this.posed += ((poseName === 'stand' ? 0 : 1) - this.posed) * (dt ? easeFactor(dt, 6) : 1);
    if (this.posed < 0.004) this.posed = 0;
    this.grip += ((this.holds ? 1 : 0) - this.grip) * easeFactor(dt, 8);
    this.#sample(dt, speed / this.size);
    if (this.posed) this.mime.update(dt, 0, this.poseName, { wind, groundUnder });
    this.#place(dt, groundUnder);
    this.cape?.(dt);
    this.#lieDown();
  }

  // 睡覺：姿勢是站著蜷起來，再整個人往右側倒下。身體橫過來，臉仍朝原本的方向
  #lieDown() {
    const root = this.list[0],
      still = this.restLocal[0],
      { lying } = this;
    root.quaternion.copy(still.q);
    root.position.copy(still.p);
    if (!lying) return;
    const roll = t.q.setFromAxisAngle(t.a.set(0, 0, 1), (Math.PI / 2) * lying);
    root.quaternion.premultiply(roll);
    root.position.applyQuaternion(roll).add(t.b.set(LYING.along * lying, LYING.up * lying, LYING.forward * lying));
  }

  // 依速度把動作混在一起，寫進 basis（每根骨頭比靜止時轉了多少）
  #sample(dt, actual) {
    const { clips } = this.motion;
    const { walk = 'walk', brisk = 'brisk', run = 'run', freeArms = false } = this.gait;
    const v = this.pace;
    const moving = smoothstep(0.08, 0.7, v),
      faster = smoothstep(1.5, 2.5, v),
      running = smoothstep(3.3, 5.2, v);
    this.moving = moving;
    const mix = [
      [clips[this.stance], 1 - moving, true],
      [clips[walk], moving * (1 - faster)],
      [clips[brisk], moving * faster * (1 - running)],
      [clips[run], moving * faster * running],
    ].filter(([, share]) => share > 0.002);
    const legs = (this.legs ??= this.#legScale());
    const stride = mix.reduce((sum, [clip, share, stands]) => sum + (stands ? 0 : clip.stride * share), 0) / Math.max(moving, 0.01);
    const before = this.phase;
    if (moving > 0.01) this.phase = (this.phase + dt * clamp(actual / (stride * legs), 0, 2)) % 1;
    if (moving > 0.3 && Math.floor(before * 2) !== Math.floor(this.phase * 2)) this.steps++;
    for (const q of this.basis) q.set(0, 0, 0, 0);
    this.hip = (this.hip ?? V()).set(0, 0, 0);
    const width = this.moved.length * 4;
    const read = (clip, share, stands, only) => {
      const at = (stands ? (this.time / 6 + this.seed) % 1 : this.phase) * (clip.frames - 1);
      const now = Math.floor(at),
        next = Math.min(clip.frames - 1, now + 1),
        part = at - now;
      this.basis.forEach((q, i) => {
        if (only !== undefined && this.isArm[i] !== only) return;
        const a = now * width + i * 4,
          b = next * width + i * 4,
          s = clip.turns;
        const x = lerp(s[a], s[b], part),
          y = lerp(s[a + 1], s[b + 1], part),
          z = lerp(s[a + 2], s[b + 2], part),
          w = lerp(s[a + 3], s[b + 3], part);
        const sign = (q.x * x + q.y * y + q.z * z + q.w * w < 0 ? -share : share) / 32767;
        q.set(q.x + x * sign, q.y + y * sign, q.z + z * sign, q.w + w * sign);
      });
      if (only === true) return;
      const h = clip.hips,
        k = share / 10000;
      this.hip.x += lerp(h[now * 3], h[next * 3], part) * k;
      this.hip.y += lerp(h[now * 3 + 1], h[next * 3 + 1], part) * k;
      this.hip.z += lerp(h[now * 3 + 2], h[next * 3 + 2], part) * k;
    };
    for (const [clip, share, stands] of mix) {
      if (freeArms && !stands) {
        // 老人的步子，但手上沒有拐杖：手臂照一般人的擺
        read(clip, share, false, false);
        read(clips.walk, share, false, true);
      } else read(clip, share, stands);
    }
    for (const q of this.basis) q.normalize();
    this.hip.multiplyScalar(legs).applyQuaternion(UPRIGHT);
  }

  #legScale() {
    const [hip, knee, foot] = this.hipLegs[0].map(i => this.restAt[i]);
    return (hip.distanceTo(knee) + knee.distanceTo(foot)) / 0.845;
  }

  #place(dt, groundUnder) {
    const { list, worldQ, worldP, restLocal, restWorld, follows, followed, posed, moving, mime, outfit } = this;
    const upper = posed,
      lower = posed * (1 - moving); // 邊走邊端東西：只有手臂照姿勢，腿照走
    if (posed) mime.mesh.updateMatrixWorld(true);
    const basisOf = (this.basisOf ??= new Map(this.moved.map((bone, k) => [bone, k])));
    const { look, glance } = this;
    // 眼睛先找人，肩膀最後才跟上。離開後慢慢收回；在做事的人只分一點視線。
    const free = (1 - moving) * (1 - posed);
    if (glance.yaw) {
      this.aside = 0;
      this.until = 2 + (this.seed % 1);
    }
    const target = clamp(glance.yaw || this.#wander(dt) * free, -1.15, 1.15) * (1 - .48 * posed);
    look.eyes += (target - look.eyes) * easeFactor(dt, glance.yaw ? 24 : 6);
    look.yaw += (look.eyes - look.yaw) * easeFactor(dt, glance.yaw ? 8 : 3.2);
    look.chest += (look.yaw * .32 * free - look.chest) * easeFactor(dt, 2.7);
    const shoulders = look.chest * free;
    const head = look.yaw - shoulders;
    const eyes = clamp(look.eyes - look.yaw + .12 * head, -.19, .19);
    // 慢慢換腳、偏一邊久站、連換兩次後歇一會。坐姿只動上身，不挪座位。
    const t0 = this.time + this.seed * 4;
    const rhythm = Math.floor((this.seed % 1) * 3);
    const sway = rhythm === 0 ? Math.sin(t0 * .77)
      : rhythm === 1 ? .35 + Math.sin(t0 * .55) : Math.sin(t0 * 1.48) * smoothstep(-.65, .4, Math.sin(t0 * .51));
    const seated = SEATED.has(this.poseName) && this.poseName !== 'drive' ? lower : 0;
    const settle = seated * (.035 * Math.sin(t0 * 1.4) + .08 * smoothstep(.55, .98, Math.sin(t0 * .68)));
    this.shift = .038 * free * Math.tanh(2.1 * sway);
    look.tilt += (clamp(glance.tilt, -0.6, 0.5) - look.tilt) * easeFactor(dt, 4);
    outfit.bones.forEach(({ p, n }, i) => {
      const bone = list[i],
        parent = p < 0 ? null : worldQ[p];
      bone.quaternion.copy(restLocal[i].q);
      if (basisOf.has(i)) bone.quaternion.multiply(this.basis[basisOf.get(i)]);
      const finger = this.fingerAt.get(i);
      if (finger)
        bone.quaternion.multiply(t.q.setFromAxisAngle(finger.axis, finger.isThumb ? 0.1 + 0.25 * this.grip : 0.16 + 0.62 * this.grip));
      const world = worldQ[i].copy(bone.quaternion);
      if (parent) world.premultiply(parent);
      const f = posed && followed.get(i);
      const share = f && (f.isLeg || n === 'J_Bip_C_Hips' ? lower : f.isArm ? upper : lower);
      if (share) {
        const there = mime.bones[f.one].getWorldQuaternion(t.q);
        if (f.two) there.slerp(mime.bones[f.two].getWorldQuaternion(t.r), f.share);
        world.slerp(there.multiply(f.align).multiply(restWorld[i]), share);
      }
      if (n === 'J_Bip_C_Chest') {
        world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 1, 0), shoulders));
        world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 0, 1), this.shift * .66));
      }
      if (settle && n === 'J_Bip_C_UpperChest') world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 0, 1), settle * .53));
      if (settle && n === 'J_Bip_C_Head') world.premultiply(t.q.setFromAxisAngle(t.a.set(1, 0, 0), settle));
      if (n === 'J_Bip_C_Neck') world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 1, 0), head * .32));
      if (n === 'J_Bip_C_Head') world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 1, 0), head * (.56 + .32 * posed)));
      if (n === 'J_Adj_L_FaceEye' || n === 'J_Adj_R_FaceEye')
        world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 1, 0), eyes));
      if (n === 'J_Bip_C_Spine' && this.bank)
        world.premultiply(t.q.setFromAxisAngle(t.a.set(0, 0, 1), -clamp(this.bank, -0.7, 0.7) * 0.07 * moving));
      bone.quaternion.copy(world);
      if (parent) bone.quaternion.premultiply(t.s.copy(parent).invert());
      if (n === 'J_Bip_C_Hips') {
        const still = this.restAt[i];
        t.b.copy(still).add(this.hip);
        if (lower) {
          const drop = t.c.copy(mime.bones.hips.position);
          drop.y -= mime.hipsRest;
          if (this.seat) drop.y = hipOver(this.seat) - this.restAt[this.hipLegs[0][0]].y;
          t.b.lerp(drop.add(still), lower);
        }
        t.b.x += this.shift;
        this.hipAt = (this.hipAt ?? V()).copy(t.b);
        bone.position.copy(t.b);
        if (p >= 0) bone.position.sub(worldP[p]).applyQuaternion(t.s.copy(worldQ[p]).invert());
        worldP[i].copy(t.b);
      } else {
        worldP[i].copy(restLocal[i].p);
        if (parent) worldP[i].applyQuaternion(parent).add(worldP[p]);
      }
    });
    if (this.poseName === 'hammer' && lower) this.#hammer(lower);
    this.#plant(groundUnder, lower);
    if (this.outfit.hasSkirt) this.#drape(lower);
  }

  // 皮匠：在身體座標內求肘的位置。桌高 .78，皮料厚 .015；柄頭離掌心 .25。
  #hammer(share) {
    const { worldP, worldQ, list, index, outfit } = this;
    const upper = index.get('J_Bip_R_UpperArm'), lower = index.get('J_Bip_R_LowerArm'), hand = index.get('J_Bip_R_Hand');
    const shoulder = worldP[upper], elbow = worldP[lower], wrist = worldP[hand];
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
    const lift = hammerLift(this.mime.time);
    const grip = t.u.setFromAxisAngle(t.a.set(1, 0, 0), -.86 * lift);
    const goal = t.b.set(-.21, .7875 / this.size + .06 + .34 * lift, .30)
      .sub(t.c.set(-.022, -.058, .012).applyQuaternion(grip));
    const axis = t.a.subVectors(goal, shoulder);
    const reach = clamp(axis.length(), Math.abs(a - b) + .001, a + b - .001);
    axis.normalize();
    goal.copy(shoulder).addScaledVector(axis, reach);
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    const bend = t.c.set(-.6, 0, -1);
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    const joint = t.d.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    const turn = (i, rotation) => {
      worldQ[i].slerp(rotation, share);
      list[i].quaternion.copy(worldQ[outfit.bones[i].p]).invert().multiply(worldQ[i]);
    };
    const aim = (i, from, to) => turn(i, t.q.setFromUnitVectors(from.normalize(), to.normalize()).multiply(worldQ[i]));
    aim(upper, t.a.subVectors(elbow, shoulder), t.c.subVectors(joint, shoulder));
    aim(lower, t.a.subVectors(wrist, elbow), t.c.subVectors(goal, joint));
    turn(hand, grip.multiply(t.r.copy(this.bones.HandR.quaternion).invert()));
    this.hammerUp = lift;
  }

  // 長裙：走路時跟大腿的六成，膝蓋以下再多一點；坐下時整段貼著大腿，膝蓋以下垂直垂到地上
  #drape(lower) {
    const { worldQ, restWorld, index, list, mime } = this;
    const hips = index.get('J_Bip_C_Hips');
    const seated = lower * smoothstep(0.12, 0.34, mime.pose.drop);
    const hipTurn = t.u.copy(worldQ[hips]).multiply(t.q.copy(restWorld[hips]).invert());
    for (const side of 'LR') {
      const thigh = index.get(`J_Bip_${side}_UpperLeg`),
        skirt = index.get(`Skirt_${side}`),
        drape = index.get(`Drape_${side}`);
      const legTurn = t.r.copy(worldQ[thigh]).multiply(t.q.copy(restWorld[thigh]).invert());
      const held = worldQ[skirt].copy(hipTurn).slerp(legTurn, Math.max(lerp(0.62, 1, seated), this.lying));
      const below = worldQ[drape]
        .copy(held)
        .slerp(legTurn, 0.35 * (1 - seated))
        .slerp(this.seat?.isGround ? legTurn : t.q.identity(), seated);
      if (this.lying) {
        // 躺著：膝蓋以下跟著小腿收回來
        const shin = index.get(`J_Bip_${side}_LowerLeg`);
        below.slerp(t.r.copy(worldQ[shin]).multiply(t.q.copy(restWorld[shin]).invert()), 0.85 * this.lying);
      }
      held.multiply(restWorld[skirt]);
      below.multiply(restWorld[drape]);
      list[skirt].quaternion.copy(t.s.copy(worldQ[hips]).invert().multiply(held));
      list[drape].quaternion.copy(t.s.copy(held).invert().multiply(below));
    }
  }

  // 兩隻腳各自貼地。上下坡時骨盆先降到低的那隻腳搆得到
  #plant(groundUnder, lower) {
    const { hipLegs, worldQ, worldP, restAt, mime, list, outfit } = this;
    if (!groundUnder && !lower) return;
    const sits = [];
    const feet = hipLegs.map(([, , foot], k) => {
      const [side, sign] = SIDES[k];
      const at = worldP[foot].clone();
      at.x -= this.shift; // 換支撐腳，靴底不能跟著胯部橫滑
      const height = dz => (groundUnder ? clamp(groundUnder(at.x, at.z + dz), -0.25, 0.25) : 0);
      const up = height(0.03),
        slope = groundUnder ? Math.atan((height(0.12) - height(-0.06)) / 0.18) : 0;
      at.y += up;
      if (lower) {
        const theirs = mime.bones[`Foot${side}`].getWorldPosition(V()); // 地面的高低已經算在裡面
        theirs.y += restAt[foot].y - OLD_ANKLE;
        theirs.x = lerp(theirs.x, restAt[foot].x + 0.02 * sign, 0.5);
        if (this.seat) sits[k] = this.#sitLeg(k, groundUnder, theirs);
        at.lerp(theirs, lower);
      }
      const lifted = smoothstep(0.02, 0.1, worldP[foot].y - restAt[foot].y);
      return { at, up, slope: slope * (1 - 0.7 * lifted) * (1 - lower) };
    });
    const sink = Math.min(0, feet[0].up, feet[1].up) * (1 - lower);
    if (sink) {
      const hips = this.index.get('J_Bip_C_Hips');
      const p = outfit.bones[hips].p;
      list[hips].position.add(t.a.set(0, sink, 0).applyQuaternion(p < 0 ? t.s.identity() : t.s.copy(worldQ[p]).invert()));
      for (const at of worldP) at.y += sink;
    }
    hipLegs.forEach(([thigh, shin, foot], k) => {
      const { at, slope } = feet[k];
      const hip = worldP[thigh],
        knee = worldP[shin],
        ankle = worldP[foot];
      const l1 = hip.distanceTo(knee),
        l2 = knee.distanceTo(ankle);
      const way = t.a.subVectors(at, hip),
        far = clamp(way.length(), 0.14, l1 + l2 - 0.002);
      way.normalize();
      const out = t.b.subVectors(knee, hip);
      if (sits[k]) out.lerp(t.c.fromArray(sits[k].knee), lower);
      out.addScaledVector(way, -out.dot(way));
      if (out.lengthSq() < 4e-4) out.add(t.c.set(0, 0, 0.05)).addScaledVector(way, -out.dot(way));
      out.normalize();
      const cos = clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1);
      const newKnee = t.d
        .copy(hip)
        .addScaledVector(way, l1 * cos)
        .addScaledVector(out, l1 * Math.sqrt(1 - cos * cos));
      const newFoot = t.e.copy(hip).addScaledVector(way, far);
      const swing = (bone, a, b, c, d) =>
        worldQ[bone].premultiply(t.q.setFromUnitVectors(t.c.subVectors(b, a).normalize(), t.b.subVectors(d, c).normalize()));
      const footTurn = worldQ[foot].clone();
      swing(thigh, hip, knee, hip, newKnee);
      swing(shin, knee, ankle, newKnee, newFoot);
      footTurn.premultiply(t.q.setFromAxisAngle(t.c.set(1, 0, 0), -slope));
      const set = (bone, parentTurn) => list[bone].quaternion.copy(t.s.copy(parentTurn).invert().multiply(worldQ[bone]));
      set(thigh, worldQ[outfit.bones[thigh].p]);
      set(shin, worldQ[thigh]);
      worldQ[foot].copy(footTurn);
      set(foot, worldQ[shin]);
    });
  }

  // 坐著的那隻腳：照自己的腿長算，寫進 foot
  #sitLeg(k, groundUnder, foot) {
    const [thigh, shin, ankle] = this.hipLegs[k].map(i => this.restAt[i]);
    const x = ankle.x + 0.02 * SIDES[k][1];
    const leg = sittingLeg(this.seat, {
      sign: SIDES[k][1],
      hip: hipOver(this.seat),
      thigh: thigh.distanceTo(shin),
      shin: shin.distanceTo(ankle),
      ankle: ankle.y,
      x,
      time: this.time,
      groundAt: z => (groundUnder ? groundUnder(x, z) : 0),
    });
    foot.fromArray(leg.foot);
    return leg;
  }

  // 沒人在旁邊時，隔幾秒看一眼別處
  #wander(dt) {
    this.until = (this.until ?? 1.5 + ((this.seed * 5.3) % 3)) - dt;
    if (this.until < 0) {
      const looksAway = !this.aside;
      this.aside = looksAway ? (Math.random() < 0.5 ? -1 : 1) * (0.25 + 0.4 * Math.random()) : 0;
      this.until = looksAway ? 1.2 + 1.8 * Math.random() : 3 + 5 * Math.random();
    }
    return this.aside ?? 0;
  }

  // 居民的披風：每條骨鏈慢半拍跟著，走路時離開腿一點。比旅人的簡單，但不用算碰撞
  #makeCape() {
    const chains = [];
    for (let c = 0; this.index.has(`Cape_${c}_0`); c++) {
      const chain = [];
      for (let s = 0; this.index.has(`Cape_${c}_${s}`); s++) chain.push(this.index.get(`Cape_${c}_${s}`));
      chains.push(chain);
    }
    let lag = 0,
      lagSpeed = 0,
      last = 0;
    return dt => {
      const step = Math.min(dt, 0.033);
      const push = clamp((this.pace - last) / Math.max(step, 0.001), -12, 12);
      last = this.pace;
      const wanted = 0.05 * this.moving + 0.09 * smoothstep(1.5, 6, this.pace);
      lagSpeed += (52 * (wanted - lag) - 8 * lagSpeed + push * 0.25) * step;
      lag = clamp(lag + lagSpeed * step, 0, 0.5);
      chains.forEach((chain, c) => {
        chain.forEach((bone, s) => {
          const wave =
            0.018 * Math.sin(this.time * 1.7 + c * 0.9 - s * 0.8 + this.seed) +
            0.03 * this.moving * Math.sin(this.phase * 12.57 - s * 0.7);
          this.list[bone].quaternion
            .copy(this.restLocal[bone].q)
            .premultiply(
              t.q.setFromAxisAngle(
                t.a.set(1, 0, 0).applyQuaternion(t.s.copy(this.restWorld[this.outfit.bones[bone].p]).invert()),
                (s ? 0.45 : 1) * lag + wave,
              ),
            );
        });
      });
    };
  }
}
