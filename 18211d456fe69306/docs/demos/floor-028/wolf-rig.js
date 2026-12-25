// 第 028 層：把 wolf-body.js 的程序化步態套到有骨架的外部狼模型上（目前用於朔牙的 Tripo 模型）。
// AI-assisted（Claude），human_curator: @clktease。
//
// 骨架在 Blender 以腳本建立（hips→spine→chest→neck→head→jaw、tail1–4、四條腿各 up／lo／paw 三節），
// 權重由 bone heat 自動計算。這裡不播動畫片段：每幀讀程序化狼的狀態——身體姿勢（bodyPoint）、四個腳掌的落點、
// 頸／頭／下顎的旋轉、尾巴每節的方向——換算成每根骨頭在狼身座標裡的位置與朝向，腿用兩段式 IK（膝蓋彎向沿用模型原本的彎法），
// 再寫回骨頭的局部變換交給 GPU 蒙皮。所以 Boss 的每一招、每個預警的時間點都跟程序化狼王完全一樣。
import * as THREE from '../../../vendor/three/build/three.module.js';

const LEGS = [['LH', 'hips'], ['LF', 'chest'], ['RH', 'hips'], ['RF', 'chest']];   // 與 wolf-body.js legs 的順序一致
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4'];
// 程序化尾巴「不擺、不翹」時的方向（wolf-body.js：bend = −0.55）；尾巴骨只取相對於它的轉動
const TAIL_NEUTRAL = new THREE.Vector3(0, Math.sin(-0.55), -Math.cos(-0.55)).normalize();

/**
 * @param {THREE.Object3D} root   已放進狼身 group 的模型根（含對齊用的縮放與位移）
 * @param {THREE.Object3D} group  wolf-body.js 的 group（狼身座標＝它的局部座標）
 * @param {{ restTips: Record<string, number[]> }} cfg  模型四個腳掌尖端（著地點）的靜止位置（狼身座標），鍵為 LH／LF／RH／RF
 */
export function createRigDriver(root, group, cfg) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const need = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', ...TAIL, ...LEGS.flatMap(([k]) => [k + '_up', k + '_lo', k + '_paw'])];
  for (const n of need) if (!bones[n]) throw new Error(`骨架缺少 ${n}`);
  const toGroup = (o) => {
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    return { p, q, s: s.x };
  };
  const rest = {};
  for (const n of need) rest[n] = toGroup(bones[n]);
  const armParent = toGroup(bones.hips.parent);
  const S = armParent.s;                                  // 骨頭在狼身座標裡的統一縮放
  const tip = {};
  for (const [k] of LEGS) tip[k] = new THREE.Vector3().fromArray(cfg.restTips[k]);

  // 每條腿的靜止彎曲面：法線與膝蓋在哪一側
  const legRest = {};
  for (const [k] of LEGS) {
    const H = rest[k + '_up'].p, K = rest[k + '_lo'].p, A = rest[k + '_paw'].p;
    const u = A.clone().sub(H).normalize();
    let N = K.clone().sub(H).cross(A.clone().sub(K));
    if (N.lengthSq() < 1e-10) N.set(1, 0, 0);
    N.normalize();
    const side = Math.sign(K.clone().sub(H).dot(new THREE.Vector3().crossVectors(N, u))) || 1;
    legRest[k] = { N, side, L1: K.distanceTo(H), L2: A.distanceTo(K), ankleFromTip: A.clone().sub(tip[k]) };
  }

  // 暫存
  const pose = {};                         // name → { p, q }（狼身座標）
  for (const n of need) pose[n] = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const tipT = new THREE.Vector3(), heelFrom = new THREE.Vector3(), heelTo = new THREE.Vector3();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), P3 = [0, 0, 0];
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
  const AX = new THREE.Vector3(1, 0, 0);
  const pt = (bodyPoint, v, out) => { bodyPoint(v.x, v.y, v.z, P3); return out.set(P3[0], P3[1], P3[2]); };
  // 子骨頭的位置：跟著父骨頭（父的靜止→目前轉動）
  const chain = (child, parent) => {
    qd.copy(pose[parent].q).multiply(qb.copy(rest[parent].q).invert());
    pose[child].p.copy(rest[child].p).sub(rest[parent].p).applyQuaternion(qd).add(pose[parent].p);
  };
  // 讓骨頭從靜止方向轉到 dir（最小轉動），再繞 dir 轉 roll
  const aim = (name, restDir, dir, roll = 0) => {
    qa.setFromUnitVectors(restDir, dir);
    if (roll) qa.premultiply(qb.setFromAxisAngle(dir, roll));
    pose[name].q.copy(qa).multiply(rest[name].q);
  };
  // 用「方向＋彎曲面法線」兩個軸對齊（腿用，避免扭轉）
  const bx = new THREE.Vector3(), bz = new THREE.Vector3();
  const basis = (Y, Z, out) => { bx.crossVectors(Y, Z).normalize(); bz.crossVectors(bx, Y).normalize(); return out.makeBasis(bx, Y, bz); };
  const aimPlane = (name, restY, restN, Y, N) => {
    basis(restY, restN, m1);
    basis(Y, N, m2);
    m2.multiply(m1.transpose());
    qa.setFromRotationMatrix(m2);
    pose[name].q.copy(qa).multiply(rest[name].q);
  };
  const restDir = (a, b) => rest[b].p.clone().sub(rest[a].p).normalize();
  const dirs = { hips: restDir('hips', 'spine'), spine: restDir('spine', 'chest'), chest: restDir('chest', 'neck') };

  // 寫回骨頭的局部變換
  const apply = () => {
    for (const n of need) {
      const b = bones[n], parent = b.parent;
      let pp, pq;
      if (parent === bones.hips.parent) { pp = armParent.p; pq = armParent.q; }
      else { pp = pose[parent.name].p; pq = pose[parent.name].q; }
      qa.copy(pq).invert();
      b.quaternion.copy(qa).multiply(pose[n].q);
      b.position.copy(pose[n].p).sub(pp).applyQuaternion(qa).divideScalar(S);
    }
  };

  /**
   * @param {object} st  { B, bodyPoint, pawB: [x,y,z,lift][]（腳掌著地點，已是這個模型自己的腳位）, neckQ, headQ, jawX, tailDirs: [x,y,z][] }
   */
  function update(st) {
    const { bodyPoint, pawB } = st;
    // 軀幹：三節脊椎跟著身體的俯仰、彎曲與側傾
    pt(bodyPoint, rest.hips.p, pose.hips.p);
    aim('hips', dirs.hips, pt(bodyPoint, rest.spine.p, v1).sub(pose.hips.p).normalize(), st.B.roll);
    chain('spine', 'hips');
    aim('spine', dirs.spine, pt(bodyPoint, rest.chest.p, v1).sub(pose.spine.p).normalize(), st.B.roll);
    chain('chest', 'spine');
    aim('chest', dirs.chest, pt(bodyPoint, rest.neck.p, v1).sub(pose.chest.p).normalize(), st.B.roll);
    // 頸、頭、下顎：直接用程序化頭部樞紐的轉動
    chain('neck', 'chest');
    pose.neck.q.copy(st.neckQ).multiply(rest.neck.q);
    chain('head', 'neck');
    qd.copy(st.neckQ).multiply(st.headQ);
    pose.head.q.copy(qd).multiply(rest.head.q);
    chain('jaw', 'head');
    pose.jaw.q.copy(qd).multiply(qb.setFromAxisAngle(AX, Math.max(0, st.jawX - 0.05) * 0.6)).multiply(rest.jaw.q);
    // 尾巴：每節取程序化尾巴對應那一段的方向，相對於「不擺不翹」的方向轉
    for (let i = 0; i < TAIL.length; i++) {
      chain(TAIL[i], i ? TAIL[i - 1] : 'hips');
      const d = st.tailDirs, n = d.length, k0 = Math.floor(i * n / TAIL.length), k1 = Math.floor((i + 1) * n / TAIL.length) - 1;
      v1.set(0, 0, 0);
      for (let k = k0; k <= k1; k++) v1.x += d[k][0], v1.y += d[k][1], v1.z += d[k][2];
      v1.normalize();
      qa.setFromUnitVectors(TAIL_NEUTRAL, v1);
      pose[TAIL[i]].q.copy(qa).multiply(rest[TAIL[i]].q);
    }
    // 腿：兩段式 IK 到腳踝；腿伸不到時腳跟離地（腳掌繞著地點轉起來），抬腳時腳掌往後捲
    for (let li = 0; li < LEGS.length; li++) {
      const [k, parent] = LEGS[li], R = legRest[k], pb = pawB[li];
      const up = k + '_up', lo = k + '_lo', paw = k + '_paw';
      chain(up, parent);
      const H = pose[up].p;
      // 腳踝目標＝程序化步態給的著地點＋模型靜止時腳踝離著地點的位移
      const T = tipT.set(pb[0], tip[k].y + pb[1], pb[2]);
      const maxD = (R.L1 + R.L2) * 0.999, minD = Math.abs(R.L1 - R.L2) + 1e-3, reach = maxD * 0.97;
      const A = v1.copy(T).add(R.ankleFromTip);
      if (A.distanceTo(H) > reach) {
        // 腳跟離地：腳踝沿著以著地點為圓心的球面，往髖部的方向轉到剛好搆得到
        const r = R.ankleFromTip.length();
        heelTo.copy(H).sub(T).normalize();
        let lo2 = 0, hi2 = 1;
        for (let it = 0; it < 7; it++) {
          const m = (lo2 + hi2) / 2;
          A.copy(heelFrom.copy(R.ankleFromTip).normalize().lerp(heelTo, m).normalize()).multiplyScalar(r).add(T);
          if (A.distanceTo(H) > reach) lo2 = m; else hi2 = m;
        }
        A.copy(heelFrom.copy(R.ankleFromTip).normalize().lerp(heelTo, hi2).normalize()).multiplyScalar(r).add(T);
      }
      qd.copy(pose[parent].q).multiply(qb.copy(rest[parent].q).invert());
      const N = v2.copy(R.N).applyQuaternion(qd).normalize();
      const HA = A.clone().sub(H);
      let d = HA.length();
      d = Math.min(maxD, Math.max(minD, d));
      const u = HA.normalize();
      const a = (R.L1 * R.L1 - R.L2 * R.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, R.L1 * R.L1 - a * a));
      const w = new THREE.Vector3().crossVectors(N, u).normalize().multiplyScalar(R.side);
      const K = H.clone().addScaledVector(u, a).addScaledVector(w, h);
      const Aend = H.clone().addScaledVector(u, d);
      const Nn = new THREE.Vector3().crossVectors(K.clone().sub(H), Aend.clone().sub(K));
      if (Nn.lengthSq() < 1e-12) Nn.copy(N); Nn.normalize();
      if (Nn.dot(N) < 0) Nn.negate();
      const restUpY = rest[lo].p.clone().sub(rest[up].p).normalize(), restLoY = rest[paw].p.clone().sub(rest[lo].p).normalize();
      aimPlane(up, restUpY, R.N, K.clone().sub(H).normalize(), Nn);
      pose[lo].p.copy(K);
      aimPlane(lo, restLoY, R.N, Aend.clone().sub(K).normalize(), Nn);
      pose[paw].p.copy(Aend);
      // 腳掌：從靜止的「腳踝→著地點」方向轉到現在的方向（著地時保持貼地、不跟著身體俯仰），抬腳時再往後捲
      qa.setFromUnitVectors(heelFrom.copy(R.ankleFromTip).negate().normalize(), heelTo.copy(T).sub(Aend).normalize());
      pose[paw].q.copy(qb.setFromAxisAngle(N, -(pb[3] || 0) * 2.2)).multiply(qa).multiply(rest[paw].q);
    }
    apply();
  }
  return { update, bones };
}
