// 第 028 層「風信祠」【本計畫原創】：遺跡哨北邊小丘上的主視覺地標（參考第 41 層「出生點正前方一個精緻焦點」的構圖）。
// 乾砌石台＋七根立石圍成一圈，中央木桅頂端是隨風轉的狼形風標；長飄帶與經幡繩一律往下風飄——
// 它同時是玩法提示：站在遺跡哨就看得到現在的風往哪吹。
// 全部程序化幾何；石塊、立石、經幡三角旗、燈籠都用 InstancedMesh（每個實例自帶顏色）。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintRock, weatherStone, woodTexture, pebbleGeometry, flameMaterial } from './paint.js';
import { ropeGeometry, ropeMaterial } from './camp.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 經幡與飄帶配色：鐵鏽紅、番紅花黃、靛藍、青綠、生麻白（高飽和互補色，參考第 41 層彩旗）
const PALETTE = [0xc23a2e, 0xe8a33a, 0x2f4f9a, 0x2e8c83, 0xf2e6c8];

/**
 * 石台與台階的尺寸和可站的高度（只依地面高度；world.js 的 heightAt 與 buildWindShrine 共用，兩邊算出來一致）。
 * floorAt(x, z)：站在台面或某一級台階上時回傳那一面的高度，否則 null。
 */
export function shrineLayout([cx, cz], ground) {
  const R = 5.6, toRoad = 2.5;                             // 石台半徑；台階朝西南（角度 a → 方向 (cos a, sin a)）
  let lo = Infinity, hi = -Infinity;
  for (let a = 0; a < 6.28; a += 0.3) for (const r of [0, R * 0.5, R]) {
    const h = ground(cx + Math.cos(a) * r, cz + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const top = hi + 0.55;                                   // 台面高度（坡地上取最高點再墊高）
  const ux = Math.cos(toRoad), uz = Math.sin(toRoad);
  const drop = (top - ground(cx + ux * (R + 2.6), cz + uz * (R + 2.6))) / 4.2;   // 每級台階下降的高度
  const STEP_HALF_W = 1.1;
  function floorAt(x, z) {
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz <= (R + 0.05) ** 2) return top;
    const along = dx * ux + dz * uz, lat = -dx * uz + dz * ux;
    if (Math.abs(lat) > STEP_HALF_W || along < R || along > R + 2.3) return null;
    const k = Math.max(0, Math.min(3, Math.floor((along - R - 0.05) / 0.55)));
    return Math.max(ground(x, z), top - k * drop);        // 第 k 級的踏面
  }
  return { R, toRoad, lo, hi, top, drop, floorAt };
}

export function buildWindShrine(scene, { center, heightAt, colliders, anim, rand, uTime }) {
  const [cx, cz] = center;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  // heightAt 要傳不含石台的地面高度（world.js 傳 groundHeight）
  const L = shrineLayout(center, heightAt), { R, lo, top, toRoad } = L;
  const group = new THREE.Group(); group.position.set(cx, 0, cz); scene.add(group);

  // ----- 石材（共用岩面著色：三平面岩紋＋頂面苔＋底部濕暗） -----
  const stoneMat = weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x9c9a96, roughness: 0.92 }), { scale: 0.22, moss: 0.55, mossColor: 0x5d6b2c, wet: 0.35, mossFrom: 0.55 }), { base: lo, warmCool: 0.5, bleach: 0.25 });
  // 切石：方塊加輕微雜訊推擠（不是圓卵石），稜角保留
  const cutStone = (seed) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 3, 2, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 9.1 + seed) * Math.sin(y * 7.3 + z * 5.7 + seed * 2.1);
      p.setXYZ(i, x * (1 + 0.06 * n), y * (1 + 0.08 * n), z * (1 + 0.05 * n));
    }
    g.computeVertexNormals(); return g;
  };

  // ----- 石台：芯體＋外圈兩層乾砌石塊＋台面放射狀石板 -----
  {
    const coreH = top - lo + 0.6;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.25, R + 0.1, coreH, 40, 1), stoneMat);
    core.position.set(0, lo - 0.6 + coreH / 2, 0); core.receiveShadow = true; group.add(core);
    const blocks = [];
    for (let course = 0; course < 3; course++) {
      const y = top - 0.22 - course * 0.42, n = 30 + course * 2, off = course * 0.5;
      for (let i = 0; i < n; i++) {
        const a = (i + off + (rand() - 0.5) * 0.25) / n * Math.PI * 2;
        blocks.push({ a, y, r: R + 0.05 + rand() * 0.08, w: (Math.PI * 2 * R / n) * (0.5 + rand() * 0.1), h: 0.2 + rand() * 0.04, d: 0.32 + rand() * 0.1 });
      }
    }
    const bg = cutStone(3);
    const im = new THREE.InstancedMesh(bg, stoneMat, blocks.length);
    blocks.forEach((b, i) => {
      m4.compose(v.set(Math.cos(b.a) * b.r, b.y, Math.sin(b.a) * b.r), q.setFromEuler(e.set(0, -b.a + Math.PI / 2, (rand() - 0.5) * 0.06)), s.set(b.w, b.h, b.d));
      im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.07 + rand() * 0.5, 0.04 + rand() * 0.05, 0.5 + rand() * 0.2));
    });
    im.castShadow = im.receiveShadow = true; group.add(im);
    // 台面石板：三圈放射排列，中央留給木桅與石堆
    const slabs = [];
    for (const [r, n] of [[1.7, 10], [2.95, 16], [4.25, 22], [5.25, 26]]) {
      for (let i = 0; i < n; i++) slabs.push({ a: (i + rand() * 0.3) / n * Math.PI * 2, r: r + (rand() - 0.5) * 0.12, w: Math.PI * 2 * r / n * 0.46, d: 0.56 });
    }
    const sg = cutStone(7);
    const sm = new THREE.InstancedMesh(sg, stoneMat, slabs.length);
    slabs.forEach((b, i) => {
      m4.compose(v.set(Math.cos(b.a) * b.r, top - 0.04, Math.sin(b.a) * b.r), q.setFromEuler(e.set(0, -b.a + Math.PI / 2, 0)), s.set(b.w * 1.9, 0.12, b.d * 1.05));
      sm.setMatrixAt(i, m4); sm.setColorAt(i, col.setHSL(0.07 + rand() * 0.05, 0.06 + rand() * 0.1, 0.58 + rand() * 0.2));
    });
    sm.receiveShadow = true; group.add(sm);
    // 朝路的三級台階
    const steps = [];
    for (let k = 0; k < 4; k++) {
      const r = R + 0.35 + k * 0.55, y = top - 0.18 - k * L.drop;
      steps.push(new THREE.BoxGeometry(0.6, 0.36, 2.6 - k * 0.12).translate(r, y, 0));
    }
    const st = new THREE.Mesh(mergeGeometries(steps).rotateY(-toRoad), stoneMat);
    st.castShadow = st.receiveShadow = true; group.add(st);
  }

  // ----- 七根立石（上窄下寬、頂面斜削、略微外傾；台階那側留缺口） -----
  const stones = [];
  {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 6, 2).translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 - 0.38 * y;
      const n = Math.sin(x * 7.1 + y * 5.3) * Math.sin(z * 6.7 - y * 3.1);
      p.setXYZ(i, x * k * (1 + 0.08 * n), y + (y > 0.99 ? x * 0.22 : 0), z * k * (1 + 0.08 * n));
    }
    g.computeVertexNormals();
    const N = 7;
    for (let i = 0; i < N; i++) {
      const a = toRoad + (i + 0.5) / (N + 0.6) * Math.PI * 2 + 0.28;
      stones.push({ a, r: R - 0.75, h: 2.7 + rand() * 1.5, w: 0.85 + rand() * 0.25, d: 0.55 + rand() * 0.15, lean: 0.04 + rand() * 0.05 });
    }
    const im = new THREE.InstancedMesh(g, stoneMat, N);
    stones.forEach((st, i) => {
      m4.compose(v.set(Math.cos(st.a) * st.r, top - 0.1, Math.sin(st.a) * st.r),
        q.setFromEuler(e.set(0, -st.a + Math.PI / 2, st.lean, 'YXZ')), s.set(st.w, st.h, st.d));
      im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.58, 0.03 + rand() * 0.04, 0.46 + rand() * 0.12));
      st.tip = V(cx + Math.cos(st.a) * (st.r + st.h * st.lean * 0.6), top + st.h - 0.15, cz + Math.sin(st.a) * (st.r + st.h * st.lean * 0.6));
    });
    im.castShadow = im.receiveShadow = true; group.add(im);
  }

  // ----- 中央木桅：鐵箍、橫木、頂端狼形風標 -----
  const MAST_H = 10.5, mastTop = top + MAST_H;
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x9a7a5c, roughness: 0.88 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.55, metalness: 0.6 });
  {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.26, MAST_H, 10), wood);
    mast.position.set(0, top + MAST_H / 2, 0); mast.castShadow = true; group.add(mast);
    const bands = [];
    for (const y of [0.4, 2.6, 5.2, 7.6, 9.6]) bands.push(new THREE.TorusGeometry(0.255 - y * 0.0095, 0.035, 6, 14).rotateX(Math.PI / 2).translate(0, top + y, 0));
    bands.push(new THREE.BoxGeometry(2.8, 0.12, 0.12).translate(0, top + 7.6, 0));
    bands.push(new THREE.BoxGeometry(0.12, 0.12, 2.8).translate(0, top + 7.6, 0));
    const b = new THREE.Mesh(mergeGeometries(bands.map((g) => g.index ? g.toNonIndexed() : g)), iron); b.castShadow = true; group.add(b);
  }
  // 狼形風標：側面剪影擠出成薄鐵片，鼻尖指向風的來向
  const vane = new THREE.Group(); vane.position.set(0, mastTop + 0.15, 0); group.add(vane);
  {
    const sh = new THREE.Shape();
    const P = [[1.25, 0.18], [1.05, 0.32], [0.86, 0.36], [0.74, 0.62], [0.66, 0.4], [0.5, 0.34], [-0.2, 0.3], [-0.55, 0.38], [-0.9, 0.62], [-1.05, 0.6], [-0.78, 0.3],
      [-0.7, 0.02], [-0.78, -0.32], [-0.64, -0.32], [-0.5, -0.04], [-0.1, -0.02], [0.3, -0.04], [0.42, -0.32], [0.56, -0.32], [0.52, 0.0], [0.78, 0.06], [1.08, 0.04]];
    sh.moveTo(P[0][0], P[0][1]); for (const [x, y] of P.slice(1)) sh.lineTo(x, y);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025);
    const wolf = new THREE.Mesh(g, iron); wolf.position.y = 0.55; wolf.castShadow = true; vane.add(wolf);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), iron); rod.position.y = 0.4; vane.add(rod);
  }

  // ----- 長飄帶：四條 7 m 的布帶從桅頂往下風拖曳（CPU 每幀更新 80 個頂點） -----
  const streamers = [];
  {
    const tex = woodTexture();   // 只借細紋當布料纖維
    PALETTE.slice(0, 4).forEach((c, i) => {
      const L = 6 + i * 0.6, W = 0.34;
      const g = new THREE.PlaneGeometry(L, W, 40, 1).translate(L / 2, -W / 2, 0);
      const base = g.attributes.position.array.slice();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide, map: tex }));
      m.castShadow = true;
      const holder = new THREE.Group(); holder.position.set(0, mastTop - 0.35 - i * 0.28, 0); holder.add(m); group.add(holder);
      streamers.push({ m, holder, base, L, ph: i * 1.7 });
    });
  }

  // ----- 經幡繩：桅上 7.6 m 往每根立石頂拉一條，掛三角小旗（InstancedMesh，頂點著色器飄動） -----
  {
    const ropes = [], flags = [];
    const anchor = V(cx, top + 7.6, cz);
    for (const st of stones) {
      const a = anchor.clone(), b = st.tip.clone();
      const len = a.distanceTo(b), sag = 0.5 + len * 0.04;
      ropes.push(ropeGeometry(a.clone().sub(V(cx, 0, cz)), b.clone().sub(V(cx, 0, cz)), sag, 0.016));
      const n = Math.floor(len / 0.48);
      for (let k = 1; k < n; k++) {
        const t = k / n, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t);
        flags.push({ p, yaw: Math.atan2(b.x - a.x, b.z - a.z), c: PALETTE[(k + flags.length) % PALETTE.length] });
      }
    }
    const rope = new THREE.Mesh(mergeGeometries(ropes), ropeMaterial()); group.add(rope);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.42, 0], 3));
    tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    const pennantMat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    const pu = { uTime, uWind: { value: new THREE.Vector2(0, 1) }, uAmp: { value: 0.3 } };
    pennantMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, pu);
      sh.vertexShader = 'uniform float uTime; uniform vec2 uWind; uniform float uAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float hang = -position.y;               // 0 在繩上、0.42 在旗尖
          vec2 root = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float ph = uTime * 6.5 + root.x * 1.7 + root.y * 1.3;
          vec3 wl = inverse(mat3(instanceMatrix)) * vec3(uWind.x, 0.0, uWind.y);
          transformed += normalize(wl + 1e-4) * hang * uAmp * (0.8 + 0.35 * sin(ph));
          transformed.z += sin(ph * 1.3 + hang * 4.0) * 0.06 * hang;
          transformed.y += hang * uAmp * 0.25;
        }`);
    };
    const im = new THREE.InstancedMesh(tri, pennantMat, flags.length);
    flags.forEach((f, i) => {
      m4.compose(v.copy(f.p).sub(V(cx, 0, cz)), q.setFromEuler(e.set(0, f.yaw + Math.PI / 2, 0)), s.set(1, 1, 1));
      im.setMatrixAt(i, m4); im.setColorAt(i, col.set(f.c).multiplyScalar(0.9 + rand() * 0.2));
    });
    im.frustumCulled = false; group.add(im);
    anim.push((t, ctx) => {
      const [fx, fz] = ctx.windFrom;
      pu.uWind.value.set(-fx, -fz).normalize();
      pu.uAmp.value = 0.22 + 0.25 * ctx.windSpeed / 9 + ctx.stormAmt * 0.3;
    });
  }

  // ----- 燈籠：三根立石上掛鐵籠燈（玻璃自發光，讓共用管線的柔光吃到） -----
  {
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa050, emissiveIntensity: 2.6, roughness: 0.4 });
    const frame = [], glass = [];
    for (const i of [0, 3, 5]) {
      const st = stones[i], a = st.a;
      const p = V(Math.cos(a) * (st.r - 0.62), top + st.h * 0.62, Math.sin(a) * (st.r - 0.62));
      const hook = new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(0, 0.32, 0.2).rotateY(-a - Math.PI / 2).translate(p.x, p.y, p.z);
      frame.push(hook);
      frame.push(new THREE.ConeGeometry(0.2, 0.16, 4).rotateY(Math.PI / 4).translate(p.x, p.y + 0.24, p.z).toNonIndexed());
      frame.push(new THREE.BoxGeometry(0.3, 0.04, 0.3).translate(p.x, p.y - 0.17, p.z).toNonIndexed());
      for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) frame.push(new THREE.BoxGeometry(0.03, 0.34, 0.03).translate(p.x + dx, p.y, p.z + dz).toNonIndexed());
      glass.push(new THREE.BoxGeometry(0.22, 0.3, 0.22).translate(p.x, p.y, p.z));
    }
    const fm = new THREE.Mesh(mergeGeometries(frame.map((g) => g.index ? g.toNonIndexed() : g)), iron); fm.castShadow = true; group.add(fm);
    group.add(new THREE.Mesh(mergeGeometries(glass), glassMat));
  }

  // ----- 桅腳：堆石、青銅火盆與小火（唯一一盞點光，不投影） -----
  {
    const cairn = [];
    for (let i = 0; i < 9; i++) {
      const a = rand() * 6.28, r = 0.55 + rand() * 0.35, sc = 0.22 + rand() * 0.18;
      cairn.push({ p: V(Math.cos(a) * r, top + 0.08 + sc * 0.4 + (i > 5 ? 0.25 : 0), Math.sin(a) * r), sc });
    }
    const g = pebbleGeometry(1, 11, 0.22, 0.65);
    const im = new THREE.InstancedMesh(g, stoneMat, cairn.length);
    cairn.forEach((c, i) => { m4.compose(c.p, q.setFromEuler(e.set(rand(), rand() * 6, rand())), s.set(c.sc * 1.2, c.sc, c.sc)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.08, 0.1, 0.45 + rand() * 0.2)); });
    im.castShadow = true; group.add(im);
    const bronze = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.45, metalness: 0.75 });
    const bowlPos = V(1.6, top, -1.2).applyAxisAngle(V(0, 1, 0), -toRoad + Math.PI);
    colliders.push({ x: cx + bowlPos.x, z: cz + bowlPos.z, r: 0.5 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.18, 0.3, 14, 1, true), bronze); bowl.position.copy(bowlPos).add(V(0, 0.85, 0)); group.add(bowl);
    const legs = [];
    for (let k = 0; k < 3; k++) { const a = k * 2.094; legs.push(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5).rotateZ(0.2).rotateY(a).translate(bowlPos.x + Math.cos(a) * 0.2, top + 0.4, bowlPos.z + Math.sin(a) * 0.2)); }
    const lm = new THREE.Mesh(mergeGeometries(legs), iron); lm.castShadow = true; group.add(lm);
    const fmat = flameMaterial(uTime);
    for (const r of [0, Math.PI / 2]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9).translate(0, 0.45, 0), fmat);
      f.position.copy(bowlPos).add(V(0, 0.92, 0)); f.rotation.y = r; group.add(f);
    }
    const light = new THREE.PointLight(0xffa050, 5, 12, 1.6); light.position.copy(bowlPos).add(V(0, 1.6, 0)); group.add(light);
  }

  // 碰撞：沿台緣一圈小圓（台階那側留缺口，走台階上下），台上的木桅＋堆石、七根立石、火盆各一個圓
  for (let a = 0; a < Math.PI * 2; a += 0.15) {
    if (Math.abs(Math.atan2(Math.sin(a - toRoad), Math.cos(a - toRoad))) < 0.34) continue;
    colliders.push({ x: cx + Math.cos(a) * (R + 0.25), z: cz + Math.sin(a) * (R + 0.25), r: 0.7 });
  }
  colliders.push({ x: cx, z: cz, r: 1.4 });
  for (const st of stones) colliders.push({ x: cx + Math.cos(st.a) * st.r, z: cz + Math.sin(st.a) * st.r, r: 0.55 + st.w * 0.25 });

  // 風標與飄帶：轉向風的來向（緩慢跟上，不瞬間跳），飄帶往下風拖、隨風速抬高
  let vaneYaw = 0;
  anim.push((t, ctx) => {
    const [fx, fz] = ctx.windFrom;
    const want = Math.atan2(-fz, fx);                     // 鼻尖（+X）指向風的來向
    let d = want - vaneYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    vaneYaw += d * Math.min(1, ctx.dt * 1.5) + Math.sin(t * 2.3) * 0.004;
    vane.rotation.y = vaneYaw;
    const lift = Math.min(1, ctx.windSpeed / 9) * (1 - ctx.stormAmt * 0.3);
    for (const sm of streamers) {
      sm.holder.rotation.y = vaneYaw + Math.PI;            // 往下風
      const p = sm.m.geometry.attributes.position, b = sm.base;
      for (let i = 0; i < p.count; i++) {
        const x = b[i * 3], y = b[i * 3 + 1], k = x / sm.L;
        const wave = Math.sin(x * 1.6 - t * (5 + ctx.windSpeed * 0.6) + sm.ph);
        p.setXYZ(i, x * (0.96 - 0.05 * k), y - k * k * (2.6 - 2.2 * lift) + wave * 0.12 * k, wave * (0.35 + 0.2 * lift) * k + Math.sin(y * 9 + t * 7) * 0.03 * k);
      }
      p.needsUpdate = true; sm.m.geometry.computeVertexNormals();
    }
  });

  return { x: cx, z: cz, top };
}

/** 碎石路兩側的路標石堆：三到四塊疊石、細木樁、頂端一面小三角旗（全部 InstancedMesh）。 */
export function buildCairns(scene, { spots, heightAt, rand, anim }) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const stoneMat = paintRock(new THREE.MeshStandardMaterial({ color: 0xa89a86, roughness: 0.95 }), { scale: 0.3, moss: 0.6, mossColor: 0x5d6b2c, mossFrom: 0.5 });
  const stones = [], poles = [], flags = [];
  for (const [x, z] of spots) {
    const y0 = heightAt(x, z);
    let y = y0 - 0.05;
    const n = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k++) {
      const sc = (0.42 - k * 0.07) * (0.85 + rand() * 0.3);
      stones.push([x + (rand() - 0.5) * 0.08, y + sc * 0.4, z + (rand() - 0.5) * 0.08, sc]);
      y += sc * 0.68;
    }
    if (rand() < 0.75) { poles.push([x + 0.28, y0, z - 0.1, 1.5 + rand() * 0.5]); flags.push([x + 0.28, y0 + poles[poles.length - 1][3] - 0.05, z - 0.1]); }
  }
  const g = pebbleGeometry(1, 21, 0.2, 0.62);
  const im = new THREE.InstancedMesh(g, stoneMat, stones.length);
  stones.forEach(([x, y, z, sc], i) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3)), s.set(sc * 1.25, sc, sc * 1.1)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHSL(0.08, 0.08 + rand() * 0.08, 0.42 + rand() * 0.22)); });
  im.castShadow = im.receiveShadow = true; scene.add(im);
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x8a6a4c, roughness: 0.9 }), poles.length);
  poles.forEach(([x, y, z, h], i) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set((rand() - 0.5) * 0.08, 0, (rand() - 0.5) * 0.08)), s.set(1, h, 1)); pm.setMatrixAt(i, m4); });
  pm.castShadow = true; scene.add(pm);
  // 小旗：長三角形，頂點著色器往下風飄
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.3, 0, 0.62, -0.12, 0], 3));
  tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const pu = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 1) } };
  const fmat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  fmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, pu);
    sh.vertexShader = 'uniform float uTime; uniform vec2 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec2 root = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        float k = position.x / 0.62;
        transformed.z += sin(uTime * 7.0 + root.x + root.y - k * 3.0) * 0.09 * k;
      }`);
  };
  const fm = new THREE.InstancedMesh(tri, fmat, flags.length);
  const place = (wx, wz) => {
    const yaw = Math.atan2(-wz, wx);                     // 旗面 +X 指向下風
    flags.forEach(([x, y, z], i) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw + Math.sin(i * 1.7) * 0.15, 0)), s.set(1, 1, 1)); fm.setMatrixAt(i, m4); });
    fm.instanceMatrix.needsUpdate = true;
  };
  flags.forEach((f, i) => fm.setColorAt(i, col.set(PALETTE[i % PALETTE.length])));
  place(0, 1);
  fm.frustumCulled = false; scene.add(fm);
  let wx = 0, wz = 1;
  anim.push((t, ctx) => {
    pu.uTime.value = t;
    const [fx, fz] = ctx.windFrom, k = Math.min(1, ctx.dt * 1.2);
    const nx = wx + (-fx - wx) * k, nz = wz + (-fz - wz) * k;
    if (Math.abs(nx - wx) + Math.abs(nz - wz) > 1e-3) { wx = nx; wz = nz; place(wx, wz); }
  });
  return { count: spots.length };
}
