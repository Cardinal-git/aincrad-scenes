// 拿劍的手。旅人的模型沒有揮劍的動作檔，所以由程式算：劍在一個斜的圓面上掃過去，手跟著劍，肘再反推回來，腰和肩先轉。
// 劍光（fight/effects.js）用同一個圓面，所以光永遠貼著劍。腿照原本的走和跑，邊跑邊揮才不會滑。
// 身體自己的座標：+z 前面、+x 左手邊。
import { FEEL } from '../fight/feel.js';
import { LANDS_AT } from '../fight/moves.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, lerp, smoothstep } from '../lib/math.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const DEGREE = Math.PI / 180;
// 骨頭此刻在世界的哪裡、朝哪。three 的 getWorldPosition 每問一次就從頭算一遍上面的骨頭；這裡的矩陣都剛算好，直接讀
const placeOf = bone => V().setFromMatrixPosition(bone.matrixWorld);
const spare = { at: V(), size: V() };
const turnOf = bone => {
  const turn = Q();
  bone.matrixWorld.decompose(spare.at, turn, spare.size);
  return turn;
};

// 每一招：from、to 手從哪個角度掃到哪個角度（0 是正前方，負的在右邊）；trails 劍尖比手多繞多少；
// twist 腰轉多少、lean 往前壓多少、drop 蹲多低；both 兩手握
const SWINGS = {
  basic: { from: -98, to: 70, reach: 0.5, trails: 0.42, twist: 0.62, lean: 0.14, drop: 0.05 },
  0: { from: -118, to: 98, reach: 0.54, trails: 0.4, twist: 0.95, lean: 0.1, drop: 0.09 },
  1: { from: -112, to: 78, reach: 0.54, trails: 0.42, twist: 0.74, lean: 0.22, drop: 0.09 },
  2: { from: -118, to: 44, reach: 0.52, trails: 0.3, twist: 0.08, lean: 0.4, drop: 0.14, both: true },
};
const PIVOT = V(-0.04, 1.27, 0.06);
const READY = { hand: V(-0.24, 1.0, 0.3), blade: V(0.3, 0.55, 0.78).normalize(), edge: V(0.1, -0.8, 0.58) };
const BLADE_TILT = 0.42; // 劍在手裡往下偏多少，和 held.js 的 sword 一致

// 一招做到第幾成（share）→ 手在哪、劍指哪。mirrored：從左邊揮回來
// sweep 0 收在後面、1 揮完；into 進到揮劍的樣子多少，剩下的是平常拿劍的樣子
export function swingAt(key, share, { low = false, roll, mirrored = false, chained = false, chains = false }) {
  const move = SWINGS[key];
  const { wind, finish, drop, pitch } = FEEL.aim;
  // 命中那格劍尖對準前方，不讓慢一格的手機也掃過頭
  const middle = -move.from / (move.to - move.from);
  const start = smoothstep(wind, finish, LANDS_AT);
  const at = smoothstep(wind, finish, share);
  const sweep = at < start ? middle * at / start : middle + (1 - middle) * (at - start) / (1 - start);
  const turn = lerp(move.from, move.to, sweep) * DEGREE;
  const into = (chained ? 1 : smoothstep(0, 0.17, share)) * (chains ? 1 : 1 - smoothstep(0.74, 1, share));
  const side = mirrored ? -1 : 1;
  const [flat, up] = [Math.cos(roll * DEGREE), Math.sin(roll * DEGREE)];
  const on = angle => V(Math.sin(angle) * flat * side, Math.sin(angle) * up, Math.cos(angle));
  const blade = on(turn * (1 + move.trails));
  const hand = on(turn).multiplyScalar(move.reach).add(PIVOT);
  if (low) {
    const near = Math.max(0, Math.cos(turn));
    hand.y -= drop * near;
    blade.y -= pitch * near;
    if (mirrored) blade.x += FEEL.aim.back * near;
    blade.normalize();
  }
  return {
    into,
    hand,
    blade,
    edge: on(turn * (1 + move.trails) + Math.PI / 2), // 刀口朝揮過去的方向
    twist: move.twist * lerp(-0.85, 1, sweep) * side * into,
    lean: move.lean * lerp(-0.35, 1, sweep) * into,
    drop: move.drop * lerp(0.4, 1, sweep) * into,
    both: move.both ? into : 0,
    step: sweep * into, // 前腳踏出去多少
  };
}

export class SwordArm {
  // body：rigged-body.js 的身體
  constructor({ mesh, rig, limbs }) {
    Object.assign(this, { root: mesh, rig, socket: limbs.sockets.HandR });
    this.basis = new THREE.Matrix4();
    this.tilt = Q().setFromAxisAngle(V(1, 0, 0), BLADE_TILT).invert();
    // 握劍的手指。軸是手攤平時身體的前後方向
    this.fingers = Object.keys(rig).filter(name => /_R_(Index|Little|Thumb)[123]$/.test(name)).map(name => ({
      bone: rig[name],
      rest: rig[name].quaternion.clone(),
      axis: V(0, 0, 1).applyQuaternion(limbs.rest.get(name).turn.clone().invert()),
      most: name.includes('Thumb') ? 0.4 : 1.15,
    }));
  }

  // isOn：握緊或放開
  grip(isOn) {
    if (isOn === this.isGripping) return;
    this.isGripping = isOn;
    for (const { bone, rest, axis, most } of this.fingers) {
      bone.quaternion.copy(rest);
      if (isOn) bone.quaternion.multiply(Q().setFromAxisAngle(axis, most));
    }
  }

  // isFresh：每根骨頭的矩陣都是剛算好的。swing：swingAt 的結果，沒在揮就是 null；ready：0～1，手臂多像拿著劍站好的樣子（跑步時放掉，照原本的擺臂）
  apply({ swing, ready }, isFresh = false) {
    const into = swing?.into ?? 0;
    const share = Math.max(ready, into);
    if (share < 0.004) return;
    const { root, rig } = this;
    if (!isFresh) root.updateMatrixWorld(true);
    this.turn = turnOf(root);
    if (swing) {
      // 臉仍朝前：脖子轉回來
      for (const [name, share] of [['Spine', 0.5], ['UpperChest', 0.5], ['Neck', -0.6]]) this.#rotate(rig[`J_Bip_C_${name}`], swing.lean * share, swing.twist * share);
      rig.J_Bip_C_Spine.updateMatrixWorld(true);
    }
    const hand = READY.hand.clone();
    const aim = this.#facing(READY.blade, READY.edge);
    if (into) {
      hand.lerp(swing.hand, into);
      aim.slerp(this.#facing(swing.blade, swing.edge), into);
    }
    this.#reach('R', hand, V(-0.55, -0.75, -0.35), share);
    const { J_Bip_R_Hand: wrist } = rig;
    const held = this.turn.clone().multiply(aim).multiply(this.tilt).multiply(this.socket.quaternion.clone().invert());
    this.#setWorld(wrist, turnOf(wrist).slerp(held, share));
    // 左手：垂直斬一起握著，其他時候往後收，幫身體平衡
    const both = swing?.both ?? 0;
    const grip = root.worldToLocal(placeOf(this.socket)).add(V(0.05, -0.07, 0));
    const rest = V(0.27, 1.05, 0.16).lerp(V(0.36, 1.06, -0.16), into);
    this.#reach('L', rest.lerp(grip, both), V(0.7, -0.6, -0.4), Math.max(ready * 0.6, into));
  }

  // 劍指 blade、刀口朝 edge 時，手的方向
  #facing(blade, edge) {
    const back = V().copy(edge).addScaledVector(blade, -edge.dot(blade)).normalize().negate();
    return Q().setFromRotationMatrix(this.basis.makeBasis(V().crossVectors(back, blade), back, blade));
  }

  #setWorld(bone, turn) {
    bone.quaternion.copy(turnOf(bone.parent).invert().multiply(turn));
    bone.updateMatrixWorld(true);
  }

  // 繞著身體的軸往前壓、往左轉。只更新自己這一根，轉完三根再一起算下面的
  #rotate(bone, lean, twist) {
    bone.parent.updateWorldMatrix(true, false);
    const turn = Q().setFromAxisAngle(V(1, 0, 0).applyQuaternion(this.turn), lean).multiply(Q().setFromAxisAngle(V(0, 1, 0).applyQuaternion(this.turn), twist));
    const parent = turnOf(bone.parent);
    bone.quaternion.copy(parent.clone().invert().multiply(turn).multiply(parent).multiply(bone.quaternion));
  }

  // 手要到 target（身體座標），肘往 pole 那邊彎。share：0 照原本的手臂，1 完全照這裡
  #reach(side, target, pole, share) {
    const { root, rig } = this;
    const [upper, lower, hand] = ['UpperArm', 'LowerArm', 'Hand'].map(name => rig[`J_Bip_${side}_${name}`]);
    const before = [upper, lower].map(bone => bone.quaternion.clone());
    const shoulder = placeOf(upper);
    const [long, short] = [shoulder.distanceTo(placeOf(lower)), placeOf(lower).distanceTo(placeOf(hand))];
    const way = root.localToWorld(target.clone()).sub(shoulder);
    const far = clamp(way.length(), Math.abs(long - short) + 0.02, long + short - 0.004);
    way.normalize();
    const bend = pole.applyQuaternion(this.turn);
    bend.addScaledVector(way, -bend.dot(way)).normalize();
    const cos = clamp((long * long + far * far - short * short) / (2 * long * far), -1, 1);
    const elbow = shoulder.clone().addScaledVector(way, long * cos).addScaledVector(bend, long * Math.sqrt(1 - cos * cos));
    const goal = shoulder.clone().addScaledVector(way, far);
    const point = (bone, tip, to) => {
      const from = placeOf(bone);
      const turn = Q().setFromUnitVectors(placeOf(tip).sub(from).normalize(), to.clone().sub(from).normalize());
      this.#setWorld(bone, turn.multiply(turnOf(bone)));
    };
    point(upper, lower, elbow);
    point(lower, hand, goal);
    if (share >= 1) return;
    [upper, lower].forEach((bone, i) => bone.quaternion.copy(before[i].slerp(bone.quaternion.clone(), share)));
    upper.updateMatrixWorld(true);
  }
}
