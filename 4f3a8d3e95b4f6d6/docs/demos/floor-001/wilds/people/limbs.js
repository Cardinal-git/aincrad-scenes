// 旅人用：把 poses.js 的姿勢搬到他的骨架上，再讓兩隻腳貼地。居民的同一套算法在 kit-body.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, lerp, smoothstep } from '../lib/math.js';
import { FOLLOWS, alignTo } from './kit-body.js';
import { PersonBody } from './person-body.js';
import { SEATED, hipOver, sittingLeg } from './sitting.js';
import { JOINTS, SIDES } from './skeleton.js';

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const t = { a: V(), b: V(), c: V(), d: V(), e: V(), q: Q(), r: Q(), s: Q() };
const X = new THREE.Vector3(1, 0, 0);
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // 底模背對遊戲的正面

export class Limbs {
  // root：擺在場景裡的那個物件；rig：骨頭名字 → 骨頭；rest：骨頭名字 → 靜止時的反矩陣（壓縮前存的）
  constructor({ root, rig, rest, material }) {
    Object.assign(this, { root, rig });
    this.rest = new Map();
    Object.entries(rest).forEach(([name, inverse]) => {
      const at = V(),
        turn = Q();
      new THREE.Matrix4().fromArray(inverse).invert().decompose(at, turn, V());
      this.rest.set(name, { at: at.applyQuaternion(FLIP), turn: turn.premultiply(FLIP) });
    });
    const place = name => this.rest.get(name).at;
    const empty = new THREE.BufferGeometry();
    empty.userData.skirt = 0;
    this.mime = new PersonBody({ geometry: empty, material });
    this.follows = Object.entries(FOLLOWS).map(([name, [one, two, share]]) => ({
      name,
      one,
      two,
      share,
      align: alignTo(name, place),
      isLeg: /Leg|Foot|Hips/.test(name),
      isArm: /Shoulder|Arm|Hand/.test(name),
    }));
    this.sockets = {};
    for (const [side] of SIDES) {
      const name = `J_Bip_${side}_Hand`,
        socket = new THREE.Object3D();
      socket.quaternion.copy(
        this.follows
          .find(f => f.name === name)
          .align.clone()
          .multiply(this.rest.get(name).turn)
          .invert(),
      );
      rig[name].add(socket);
      this.sockets[`Hand${side}`] = socket;
    }
  }

  // 骨頭在 root 裡的方向和位置
  #turnOf(bone, into) {
    return bone.getWorldQuaternion(into).premultiply(t.s.copy(this.rootTurn).invert());
  }
  #placeOf(bone, into) {
    return this.root.worldToLocal(bone.getWorldPosition(into));
  }
  #setTurn(bone, turn) {
    const parent = this.#turnOf(bone.parent, Q());
    bone.quaternion.copy(parent.invert().multiply(turn));
    bone.updateMatrixWorld(true);
  }

  // posed：0～1，姿勢占多少；moving：0～1，走動占多少；planted：左右腳此刻該不該踩著地
  // seat：坐在多高的地方，見 sitting.js
  apply(dt, { hit, poseName, posed, moving, groundUnder, seat = null }) {
    const { rig, root, mime, rest } = this;
    this.time = (this.time ?? 0) + dt;
    if (seat || posed < 0.05 || (poseName !== 'stand' && !SEATED.has(poseName) && poseName !== 'greet')) this.seat = seat;
    if (!posed && !groundUnder && !hit) return;
    root.updateMatrixWorld(true);
    this.rootTurn = root.getWorldQuaternion(this.rootTurn ?? Q());
    const lower = posed * (1 - moving);
    if (posed) {
      mime.update(dt, 0, poseName, { groundUnder });
      mime.mesh.updateMatrixWorld(true);
      for (const f of this.follows) {
        const share = f.isArm ? posed : lower;
        if (!share) continue;
        const bone = rig[f.name];
        const there = mime.bones[f.one].getWorldQuaternion(t.q);
        if (f.two) there.slerp(mime.bones[f.two].getWorldQuaternion(t.r), f.share);
        const wanted = there.multiply(f.align).multiply(rest.get(f.name).turn);
        this.#setTurn(bone, this.#turnOf(bone, Q()).slerp(wanted, share));
        if (f.name === 'J_Bip_C_Hips' && lower) {
          const at = this.#placeOf(bone, V()),
            to = rest.get(f.name).at.clone();
          to.x += mime.bones.hips.position.x;
          to.y += this.seat ? hipOver(this.seat) - rest.get('J_Bip_L_UpperLeg').at.y : mime.bones.hips.position.y - mime.hipsRest;
          this.#move(bone, to.sub(at).multiplyScalar(lower));
        }
      }
    }
    if (hit) {
      const spine = rig.J_Bip_C_Spine;
      const tilt = hit.tilt * hit.force;
      const turn = Q().setFromAxisAngle(t.a.set(hit.ahead, 0, -hit.left).normalize(), tilt);
      this.#setTurn(spine, this.#turnOf(spine, Q()).premultiply(turn));
      this.#move(rig.J_Bip_C_Hips, t.a.set(0, -hit.force * hit.sink, 0));
    }
    this.#plant(groundUnder, lower, hit);
  }

  #move(bone, by) {
    // by：root 裡的位移
    bone.position.add(by.applyQuaternion(this.#turnOf(bone.parent, Q()).invert()));
    bone.updateMatrixWorld(true);
  }

  #plant(groundUnder, lower, hit) {
    const { rig, root, rest, mime } = this;
    this.previousFeet ??= {};
    const sits = {};
    const feet = SIDES.map(([side, sign]) => {
      const name = `J_Bip_${side}_Foot`,
        still = rest.get(name).at,
        at = this.#placeOf(rig[name], V());
      const height = dz => (groundUnder ? clamp(groundUnder(at.x, at.z + dz), -0.25, 0.25) : 0);
      const up = height(0.03),
        slope = groundUnder ? Math.atan((height(0.12) - height(-0.06)) / 0.18) : 0;
      const lifted = smoothstep(0.02, 0.1, at.y - still.y);
      at.y += up;
      if (lower) {
        const theirs = mime.bones[`Foot${side}`].getWorldPosition(V());
        theirs.y += still.y - JOINTS.FootL.at[1];
        theirs.x = lerp(theirs.x, still.x + 0.02 * sign, 0.5);
        if (this.seat) {
          const [thigh, shin] = ['UpperLeg', 'LowerLeg'].map(k => rest.get(`J_Bip_${side}_${k}`).at);
          const x = still.x + 0.02 * sign;
          sits[side] = sittingLeg(this.seat, {
            sign,
            hip: hipOver(this.seat),
            thigh: thigh.distanceTo(shin),
            shin: shin.distanceTo(still),
            ankle: still.y,
            x,
            time: this.time,
            groundAt: z => (groundUnder ? groundUnder(x, z) : 0),
          });
          theirs.fromArray(sits[side].foot);
        } else if (groundUnder) theirs.y += clamp(groundUnder(theirs.x, theirs.z), -0.25, 0.25);
        at.lerp(theirs, lower);
      }
      if (hit) {
        const first = side === (hit.left > .1 ? 'L' : 'R');
        hit.feet ??= {};
        const start = hit.feet[side] ??= (this.previousFeet[side] ?? at).clone();
        // 拔劍也會換站姿：這隻腳抬起來才換
        const progress = hit.shift + hit.offset * (first ? 1 : -1);
        at.lerp(start, 1 - progress);
        const by = hit.distance * hit.offset * (first ? 1 : -1);
        at.x += hit.left * by;
        at.z += hit.ahead * by;
        at.y += hit.step * (first ? hit.first : hit.second) + hit.force * hit.sink * (1 - lower);
      }
      (this.previousFeet[side] ??= V()).copy(at);
      return { side, at, up, slope: slope * (1 - 0.7 * lifted) * (1 - lower) };
    });
    const sink = Math.min(0, feet[0].up, feet[1].up) * (1 - lower);
    if (sink) this.#move(rig.J_Bip_C_Hips, t.a.set(0, sink, 0));
    for (const { side, at, slope } of feet) {
      const [thigh, shin, foot] = ['UpperLeg', 'LowerLeg', 'Foot'].map(k => rig[`J_Bip_${side}_${k}`]);
      const hip = this.#placeOf(thigh, V()),
        knee = this.#placeOf(shin, V()),
        ankle = this.#placeOf(foot, V());
      const l1 = hip.distanceTo(knee),
        l2 = knee.distanceTo(ankle);
      const way = V().subVectors(at, hip),
        far = clamp(way.length(), 0.14, l1 + l2 - 0.002);
      way.normalize();
      const out = V().subVectors(knee, hip);
      if (sits[side]) out.lerp(t.c.fromArray(sits[side].knee), lower);
      out.addScaledVector(way, -out.dot(way));
      if (out.lengthSq() < 4e-4) out.z += 0.05;
      out.addScaledVector(way, -out.dot(way)).normalize();
      const cos = clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1);
      const newKnee = V()
        .copy(hip)
        .addScaledVector(way, l1 * cos)
        .addScaledVector(out, l1 * Math.sqrt(1 - cos * cos));
      const newFoot = V().copy(hip).addScaledVector(way, far);
      const swing = (a, b, c, d) => Q().setFromUnitVectors(V().subVectors(b, a).normalize(), V().subVectors(d, c).normalize());
      const turns = [thigh, shin, foot].map(bone => this.#turnOf(bone, Q()));
      this.#setTurn(thigh, turns[0].premultiply(swing(hip, knee, hip, newKnee)));
      this.#setTurn(shin, turns[1].premultiply(swing(knee, ankle, newKnee, newFoot)));
      this.#setTurn(foot, turns[2].premultiply(t.q.setFromAxisAngle(X, -slope)));
    }
  }
}
