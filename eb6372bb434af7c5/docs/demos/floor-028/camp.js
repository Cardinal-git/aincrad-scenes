// 第 028 層「狼之原」機制原型：遺跡哨營地的細節版——綁繩橫木的風化木柵、帆布垂墜與拉繩木樁的帳篷、
// 石圈營火（炭床、劈柴、程序火焰、火星與煙）、鐵旗桿（箍環、滑輪拉繩、風向箭）與帶紋樣的旗面。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt } from './world.js';
import {
  woodTexture, clothTexture, ropeTexture, barkTexture, ringTexture, flagTexture, flameMaterial, pebbleGeometry, paintRock, noiseTexture
} from './paint.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 兩點間下垂的繩子（多條合併成一個網格）。 */
export function ropeGeometry(a, b, sag = 0.1, r = 0.014) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; const p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); pts.push(p); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 5);
  const uv = g.attributes.uv; const len = a.distanceTo(b);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 8, uv.getY(i));
  return g;
}
export function ropeMaterial() {
  const t = ropeTexture();
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
}

export function buildCamp(scene, { center, colliders, anim, rand, uTime }) {
  const [cx, cz] = center;
  const camp = {};
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const ropes = [];
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.95 });
  const cutMat = new THREE.MeshStandardMaterial({ map: ringTexture(), color: 0xd8c2a0, roughness: 0.9 });
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
  const ropeMat = ropeMaterial();

  // ================= 木柵：粗細不一的原木樁、削尖的切面、兩道橫木與綁繩 =================
  {
    const log = new THREE.CylinderGeometry(0.12, 0.15, 2.2, 9, 6); log.translate(0, 1.1, 0);
    { const p = log.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.07 * Math.sin(a * 3 + y * 2.3) + 0.05 * Math.sin(y * 5.1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } log.computeVertexNormals(); }
    const uv = log.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * 2.2);
    const tip = new THREE.ConeGeometry(0.135, 0.42, 5, 1); tip.translate(0, 2.2 + 0.21, 0);
    const N = 58, posts = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      if (Math.sin(a) < -0.93 || Math.sin(a) > 0.95) { posts.push(null); continue; }   // 北、南兩側入口
      const r = 10 + (rand() - 0.5) * 0.25;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      posts.push({ x, z, y: heightAt(x, z) - 0.15, s: 0.85 + rand() * 0.35, rx: (rand() - 0.5) * 0.08, rz: (rand() - 0.5) * 0.08, ry: rand() * 6 });
    }
    const list = posts.filter(Boolean);
    const logs = new THREE.InstancedMesh(log, woodMat, list.length), tips = new THREE.InstancedMesh(tip, cutMat, list.length);
    list.forEach((p, i) => {
      m4.compose(pv.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, p.rz)), sv.set(1, p.s, 1));
      logs.setMatrixAt(i, m4); tips.setMatrixAt(i, m4);
      colliders.push({ x: p.x, z: p.z, r: 0.35 });
    });
    [logs, tips].forEach((m) => { m.castShadow = m.receiveShadow = true; scene.add(m); });
    // 橫木（相鄰兩根之間）＋綁繩環
    const rail = new THREE.CylinderGeometry(0.06, 0.07, 1, 7); rail.rotateZ(Math.PI / 2);
    const lash = new THREE.TorusGeometry(0.16, 0.022, 5, 12); lash.rotateX(Math.PI / 2);
    const railM = [], lashM = [];
    for (let i = 0; i < posts.length; i++) {
      const a = posts[i], b = posts[(i + 1) % posts.length];
      if (!a || !b) continue;
      for (const h of [0.55, 1.55]) {
        const A = V(a.x, a.y + h * a.s, a.z), B = V(b.x, b.y + h * b.s, b.z);
        const mid = A.clone().add(B).multiplyScalar(0.5), len = A.distanceTo(B) + 0.3;
        q.setFromUnitVectors(V(1, 0, 0), B.clone().sub(A).normalize());
        railM.push(new THREE.Matrix4().compose(mid, q.clone(), V(len, 1, 1)));
        for (const P of [A, B]) lashM.push(new THREE.Matrix4().compose(P.clone().setY(P.y + (rand() - 0.5) * 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.4, 0, (rand() - 0.5) * 0.4)), V(1, 1, 1)));
      }
    }
    const rails = new THREE.InstancedMesh(rail, barkMat, railM.length); railM.forEach((m, i) => rails.setMatrixAt(i, m));
    const lashes = new THREE.InstancedMesh(lash, ropeMat, lashM.length); lashM.forEach((m, i) => lashes.setMatrixAt(i, m));
    rails.castShadow = rails.receiveShadow = true; lashes.receiveShadow = true;
    scene.add(rails, lashes);
  }

  // ================= 帳篷：脊桿＋前後立桿，兩片下垂帆布，入口一邊捲起綁住，拉繩到木樁 =================
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTexture(), roughness: 0.95, side: THREE.DoubleSide });
  clothMat.userData.rainRoof = true;
  const pegGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.35, 5); pegGeo.translate(0, 0.1, 0);
  const pegs = [];
  function tent(dx, dz, ry, L = 3.0, W = 1.55, H = 1.75) {
    const x0 = cx + dx, z0 = cz + dz, y0 = heightAt(x0, z0) - 0.04;
    const g = new THREE.Group(); g.position.set(x0, y0, z0); g.rotation.y = ry; scene.add(g);
    const toW = (p) => p.clone().applyAxisAngle(V(0, 1, 0), ry).add(V(x0, y0, z0));
    // 兩片坡面：u 沿脊（-L/2..L/2），v 從脊到地；中間與下緣下垂、表面細皺
    for (const side of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(1, 1, 16, 10);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i), v = 1 - uv.getY(i);
        const z = (u - 0.5) * L, sagU = Math.sin(Math.PI * u);
        let x = side * W * v, y = H * (1 - v);
        // 帆布在兩根桿之間下垂、下緣在木樁之間呈扇形
        const sag = 0.1 * sagU * Math.sin(Math.PI * Math.min(1, v * 1.2)) + 0.06 * v * Math.abs(Math.sin(u * Math.PI * 3));
        x -= side * sag * 0.6; y -= sag;
        const wr = 0.012 * Math.sin(u * 37 + v * 9) * Math.sin(v * 21);
        p.setXYZ(i, x + side * wr, y + wr, z + (u < 0.02 || u > 0.98 ? 0 : 0.03 * Math.sin(v * 13 + u * 4)));
        uv.setXY(i, u * 1.4, v * 0.9);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, clothMat); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    // 背面三角封口、正面左半片垂下、右半片捲起
    const tri = (pts) => { const gg = new THREE.BufferGeometry().setFromPoints(pts); gg.setIndex([0, 1, 2]); gg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); gg.computeVertexNormals(); const m = new THREE.Mesh(gg, clothMat); m.castShadow = true; g.add(m); };
    tri([V(-W, 0, -L / 2), V(W, 0, -L / 2), V(0, H, -L / 2)]);
    tri([V(-W, 0, L / 2), V(-0.05, 0, L / 2 + 0.05), V(0, H, L / 2)]);
    const roll = new THREE.CylinderGeometry(0.07, 0.09, H * 1.05, 8); const rm = new THREE.Mesh(roll, clothMat);
    rm.position.set(W * 0.62, H * 0.47, L / 2 - 0.02); rm.rotation.z = Math.atan2(W, H) * 0.98; rm.castShadow = true; g.add(rm);
    // 桿
    const pole = new THREE.CylinderGeometry(0.035, 0.045, H + 0.25, 6); pole.translate(0, (H + 0.25) / 2, 0);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(pole, woodMat); m.position.set(0, 0, s * (L / 2 + 0.02)); m.castShadow = true; g.add(m); }
    const ridge = new THREE.CylinderGeometry(0.03, 0.03, L + 0.3, 6); ridge.rotateX(Math.PI / 2);
    const rmesh = new THREE.Mesh(ridge, woodMat); rmesh.position.y = H + 0.02; g.add(rmesh);
    // 拉繩：桿頂往前後的木樁；坡面下緣四角往外的木樁
    for (const s of [-1, 1]) {
      const top = V(0, H + 0.2, s * (L / 2 + 0.02)), peg = V(0, 0.08, s * (L / 2 + 1.5));
      ropes.push(ropeGeometry(toW(top), toW(peg), 0.04));
      pegs.push(toW(peg));
      for (const w of [-1, 1]) {
        const corner = V(w * W * 0.98, 0.12, s * L * 0.42), pg = V(w * (W + 0.7), 0.06, s * L * 0.5);
        ropes.push(ropeGeometry(toW(corner), toW(pg), 0.02, 0.011)); pegs.push(toW(pg));
      }
    }
    // 入口前的鋪蓋捲與木箱
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x5b4a3a, map: clothTexture(), roughness: 1 }));
    bed.rotation.z = Math.PI / 2; bed.position.set(-0.5, 0.17, L / 2 - 0.5); bed.castShadow = true; g.add(bed);
    colliders.push({ x: x0, z: z0, r: 1.6 });
  }
  tent(-4, 3, 0.4);
  tent(3.5, -4, 2.2);
  {
    const pm = new THREE.InstancedMesh(pegGeo, woodMat, pegs.length);
    pegs.forEach((p, i) => { m4.compose(V(p.x, heightAt(p.x, p.z) - 0.02, p.z), q.setFromEuler(e.set(0.3 * (rand() - 0.5), 0, 0.3 * (rand() - 0.5))), V(1, 1, 1)); pm.setMatrixAt(i, m4); });
    pm.castShadow = true; scene.add(pm);
  }

  // ================= 營火：石圈、炭床、劈柴、火焰、火星、煙、吊鍋三腳架、坐木 =================
  {
    const fx = cx + 2, fz = cz + 1, fy = heightAt(fx, fz);
    const stoneMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x6e6862, roughness: 0.9 }), { scale: 0.9, moss: 0.25, mossFrom: 0.7, wet: 0.5 });
    const stoneGeo = pebbleGeometry(2, 3, 0.22, 0.7);
    const ring = new THREE.InstancedMesh(stoneGeo, stoneMat, 13);
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * Math.PI * 2 + rand() * 0.1, r = 0.78 + rand() * 0.06, s = 0.16 + rand() * 0.07;
      m4.compose(V(fx + Math.cos(a) * r, fy + s * 0.45, fz + Math.sin(a) * r), q.setFromEuler(e.set((rand() - 0.5) * 0.4, rand() * 6, (rand() - 0.5) * 0.4)), V(s * 1.15, s * 1.25, s));
      ring.setMatrixAt(i, m4);
    }
    ring.castShadow = ring.receiveShadow = true; scene.add(ring);
    // 炭床
    const emberU = { uTime, uNoise: { value: noiseTexture() } };
    const ember = new THREE.Mesh(new THREE.CircleGeometry(0.66, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: emberU,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vP;
        void main(){
          float r = length(vP) / 0.66;
          float n = texture2D(uNoise, vP * 0.9 + vec2(uTime * 0.03, 0.0)).r;
          float n2 = texture2D(uNoise, vP * 2.7 - vec2(0.0, uTime * 0.05)).g;
          float heat = smoothstep(0.95, 0.1, r) * (0.4 + 0.9 * n * n2 + 0.25 * sin(uTime * 3.0 + n * 9.0));
          vec3 ash = vec3(0.09, 0.08, 0.07) * (0.6 + n);
          vec3 glow = mix(vec3(0.9, 0.18, 0.02), vec3(1.6, 0.7, 0.2), heat);
          gl_FragColor = vec4(mix(ash, glow, smoothstep(0.35, 0.8, heat)), 1.0);
        }`
    }));
    ember.position.set(fx, fy + 0.04, fz); scene.add(ember);
    // 劈柴（帳篷式架起，末端燒黑）
    const logG = new THREE.CylinderGeometry(0.06, 0.08, 1.05, 7, 3); logG.translate(0, 0.52, 0);
    const charMat = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
    charMat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
      sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.12, 1.0, smoothstep(0.75, 0.25, vH));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * smoothstep(0.85, 1.05, vH) * 0.8;');
    };
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + rand() * 0.2;
      const m = new THREE.Mesh(logG, charMat);
      const base = V(fx + Math.cos(a) * 0.5, fy + 0.02, fz + Math.sin(a) * 0.5), apex = V(fx + Math.cos(a + 2.2) * 0.06, fy + 0.85, fz + Math.sin(a + 2.2) * 0.06);
      m.position.copy(base); m.quaternion.setFromUnitVectors(V(0, 1, 0), apex.sub(base).normalize());
      m.castShadow = true; scene.add(m);
    }
    // 火焰
    const fMat = flameMaterial(uTime);
    const fl = new THREE.PlaneGeometry(1.1, 1.8); fl.translate(0, 0.9, 0);
    const flG = mergeGeometries([fl, fl.clone().rotateY(Math.PI / 3), fl.clone().rotateY(-Math.PI / 3)]);
    const flame = new THREE.Mesh(flG, fMat); flame.position.set(fx, fy + 0.1, fz); flame.renderOrder = 2; scene.add(flame);
    // 火星：往上飄、隨風偏、熄滅後重生
    const sparkTex = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,220,150,0.8)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c; })());
    const NS = 46, sp = new Float32Array(NS * 3), sv = [];
    for (let i = 0; i < NS; i++) sv.push({ t: rand() * 2, life: 1.2 + rand() * 1.4, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
    const sparksGeo = new THREE.BufferGeometry(); sparksGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparks = new THREE.Points(sparksGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.05, map: sparkTex, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    sparks.frustumCulled = false; scene.add(sparks);
    // 煙：柔和的雜訊面片，往上並往下風飄
    const smokeTex = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; })());
    const smokes = [];
    for (let i = 0; i < 7; i++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x77706a, transparent: true, depthWrite: false, opacity: 0 }));
      sm.userData.t = i / 7 * 4; scene.add(sm); smokes.push(sm);
    }
    // 吊鍋三腳架
    const stick = new THREE.CylinderGeometry(0.025, 0.035, 2.05, 5); stick.translate(0, 1.02, 0);
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + 0.4;
      const m = new THREE.Mesh(stick, woodMat);
      const base = V(fx + Math.cos(a) * 0.95, fy, fz + Math.sin(a) * 0.95), apex = V(fx, fy + 1.75, fz);
      m.position.copy(base); m.quaternion.setFromUnitVectors(V(0, 1, 0), apex.sub(base).normalize()); m.castShadow = true; scene.add(m);
    }
    const iron = new THREE.MeshStandardMaterial({ color: 0x262321, roughness: 0.5, metalness: 0.8 });
    const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.18, 0.02], [0.24, 0.12], [0.23, 0.26], [0.2, 0.3], [0.21, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), 16), iron);
    pot.position.set(fx, fy + 0.95, fz); pot.castShadow = true; scene.add(pot);
    ropes.push(ropeGeometry(V(fx, fy + 1.7, fz), V(fx, fy + 1.27, fz), 0, 0.01));
    // 坐木
    const seat = new THREE.CylinderGeometry(0.2, 0.22, 1.5, 9); seat.rotateZ(Math.PI / 2);
    for (const [a, d] of [[2.2, 1.9], [4.1, 2.0]]) {
      const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
      const m = new THREE.Mesh(seat, [barkMat, cutMat, cutMat]);
      m.position.set(x, heightAt(x, z) + 0.17, z); m.rotation.y = -a + Math.PI / 2; m.castShadow = m.receiveShadow = true; scene.add(m);
    }
    const fireLight = new THREE.PointLight(0xff9a4a, 14, 18, 2);
    fireLight.position.set(fx, fy + 1.2, fz); scene.add(fireLight);
    camp.fireLight = fireLight;
    colliders.push({ x: fx, z: fz, r: 1.1 });
    anim.push((t, ctx) => {
      const storm = ctx.stormAmt > 0.5;
      fMat.userData.uniforms.uStorm.value = storm ? 1 : 0;
      flame.rotation.y = Math.sin(t * 0.7) * 0.4;
      flame.scale.set(1, 1 + 0.12 * Math.sin(t * 9) * Math.sin(t * 4.3), 1);
      fireLight.intensity = (storm ? 4 : 14) + Math.sin(t * 17) * 2 + Math.sin(t * 29) * 1.2;
      const dt = ctx.dt || 0.016, [wx, wz] = ctx.windFrom || [0, -1], ws = (ctx.windSpeed || 4) * 0.12;
      sv.forEach((s, i) => {
        s.t += dt;
        if (s.t > s.life) { s.t = 0; s.x = fx + (rand() - 0.5) * 0.5; s.y = fy + 0.4; s.z = fz + (rand() - 0.5) * 0.5; s.vx = (rand() - 0.5) * 0.4; s.vy = 1.2 + rand() * 1.4; s.vz = (rand() - 0.5) * 0.4; }
        s.x += (s.vx - wx * ws) * dt; s.y += s.vy * dt; s.z += (s.vz - wz * ws) * dt; s.vy *= 0.99;
        sp[i * 3] = s.x; sp[i * 3 + 1] = storm ? -100 : s.y; sp[i * 3 + 2] = s.z;
      });
      sparksGeo.attributes.position.needsUpdate = true;
      smokes.forEach((sm) => {
        sm.userData.t = (sm.userData.t + dt) % 4;
        const k = sm.userData.t / 4;
        sm.position.set(fx - wx * ws * k * 8, fy + 1.4 + k * 4.5, fz - wz * ws * k * 8);
        const sc = 0.7 + k * 2.6; sm.scale.set(sc, sc, 1);
        sm.material.opacity = Math.sin(Math.PI * k) * (storm ? 0.15 : 0.45);
      });
    });
  }

  // ================= 鐵旗桿：石座、箍環、頂端滑輪、拉繩繫在羊角樁；風旗桿頂有隨風轉的風向箭 =================
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.42, metalness: 0.85 });
  const baseMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x8b857a, roughness: 0.9 }), { scale: 0.6, moss: 0.6, mossFrom: 0.6 });
  const mkPole = (dx, dz, h, vane) => {
    const x = cx + dx, z = cz + dz, y = heightAt(x, z) + 0.45;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.6, 8), baseMat);
    base.position.set(x, y - 0.15, z); base.castShadow = base.receiveShadow = true; scene.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, h, 10), ironMat);
    pole.position.set(x, y + h / 2, z); pole.castShadow = true; scene.add(pole);
    const band = new THREE.TorusGeometry(0.085, 0.02, 6, 14); band.rotateX(Math.PI / 2);
    for (let k = 0.6; k < h - 0.3; k += 1.3) { const b = new THREE.Mesh(band, ironMat); b.position.set(x, y + k, z); b.scale.setScalar(1 - k / h * 0.35); scene.add(b); }
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 12), ironMat); pulley.position.set(x + 0.08, y + h - 0.1, z); scene.add(pulley);
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), ironMat); cleat.position.set(x + 0.08, y + 1.2, z); scene.add(cleat);
    ropes.push(ropeGeometry(V(x + 0.12, y + h - 0.12, z), V(x + 0.11, y + 1.25, z), 0.02, 0.009));
    let vaneObj = null;
    if (vane) {
      vaneObj = new THREE.Group(); vaneObj.position.set(x, y + h + 0.05, z); scene.add(vaneObj);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 5).rotateZ(Math.PI / 2), ironMat); vaneObj.add(shaft);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4).rotateZ(-Math.PI / 2), ironMat); head.position.x = 0.62; vaneObj.add(head);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.012), ironMat); tail.position.x = -0.45; vaneObj.add(tail);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), ironMat); ball.position.y = -0.05; vaneObj.add(ball);
    } else {
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 4), ironMat); spear.position.set(x, y + h + 0.16, z); scene.add(spear);
    }
    colliders.push({ x, z, r: 0.6 });
    return { x, y, z, h, vane: vaneObj };
  };
  const windPole = mkPole(-6.0, -6.5, 7.5, true);
  const blackPole = mkPole(-8.0, -4.0, 6.0, false);
  camp.windFlag = makeFlag(scene, windPole, 7.1, 'wind', 1.8, 1.0);
  camp.blackFlag = makeFlag(scene, blackPole, 0.9, 'black', 1.5, 0.95);
  camp.blackFlagPole = blackPole;
  camp.blackFlagHoist = 0;
  anim.push((t, ctx) => {
    if (windPole.vane && ctx.windFrom) { const target = Math.atan2(-ctx.windFrom[1], ctx.windFrom[0]); let d = target - windPole.vane.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); windPole.vane.rotation.y += d * Math.min(1, (ctx.dt || 0.016) * 2); }   // 箭頭指向風的來向
  });

  const rope = new THREE.Mesh(mergeGeometries(ropes), ropeMat); rope.castShadow = true; scene.add(rope);
  return camp;
}

/** 旗面：帶紋樣、邊緣撕裂（alphaTest），細分夠多讓擺動平順。 */
export function makeFlag(scene, pole, anchorY, kind, w, h) {
  const g = new THREE.PlaneGeometry(w, h, 18, 8);
  g.translate(w / 2, -h / 2, 0);
  const base = g.attributes.position.array.slice();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: flagTexture(kind), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide }));
  m.castShadow = true;
  m.position.set(pole.x, pole.y + anchorY, pole.z);
  scene.add(m);
  return { mesh: m, base, w, pole, anchorY: pole.y + anchorY };
}
