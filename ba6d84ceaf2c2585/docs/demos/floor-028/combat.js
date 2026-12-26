// 第 028 層「狼之原」機制原型：戰鬥特效（劍光弧、多邊形碎裂粒子、傷害數字、狼的 HP 條）。
// AI-assisted（Claude），human_curator: @clktease。全部程序生成，不用貼圖。
import * as THREE from '../../../vendor/three/build/three.module.js';

// ---------------- 劍光弧：ShaderMaterial 扇形帶，沿弧度掃過 ----------------
const SLASH_VS = /* glsl */`
attribute float aA;
attribute float aR;
varying float vA;
varying float vR;
void main() {
  vA = aA; vR = aR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SLASH_FS = /* glsl */`
uniform float uProg;
uniform float uFade;
uniform vec3 uTint;
varying float vA;
varying float vR;
void main() {
  float head = uProg;
  if (vA > head) discard;
  float tail = smoothstep(head - 0.55, head, vA);
  float edge = smoothstep(0.0, 0.35, vR) * (1.0 - smoothstep(0.75, 1.0, vR));
  float core = pow(1.0 - abs(vR - 0.72) * 2.2, 3.0);
  float a = tail * edge * (1.0 - uFade);
  vec3 col = mix(uTint, vec3(1.0), clamp(core, 0.0, 1.0) * 0.8);
  gl_FragColor = vec4(col * 1.6, a * 0.85);
}`;

function slashGeometry(arcDeg, r0, r1, seg = 40) {
  const pos = [], aA = [], aR = [], idx = [];
  const half = (arcDeg * Math.PI) / 360;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const ang = half - u * half * 2;            // 從右側掃向左側（面向 +Z）
    for (let j = 0; j < 2; j++) {
      const r = j ? r1 : r0;
      pos.push(Math.sin(ang) * r, 0, Math.cos(ang) * r);
      aA.push(u); aR.push(j);
    }
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 1));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 1));
  g.setIndex(idx);
  return g;
}

const MOST_SLASHES = 12;                                       // 劍光最多幾片。滿了：自己的換掉最舊的，別的玩家的就不畫

export function createCombatFx(scene, camera) {
  // ---- 劍光弧 ----
  const geoCache = new Map();
  const slashes = [];
  function slash({ x, y, z, heading, roll, arcDeg, range, dur, tint, others = false }) {
    const key = `${arcDeg}|${range}`;
    if (!geoCache.has(key)) geoCache.set(key, slashGeometry(Math.max(60, arcDeg), 0.55, range));
    let s = slashes.find((o) => !o.live);
    if (!s && slashes.length >= MOST_SLASHES) { if (others) return; s = slashes.reduce((a, b) => (b.t / b.dur > a.t / a.dur ? b : a)); }
    if (!s) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SLASH_VS, fragmentShader: SLASH_FS,
        uniforms: { uProg: { value: 0 }, uFade: { value: 0 }, uTint: { value: new THREE.Color() } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
      });
      const mesh = new THREE.Mesh(geoCache.get(key), mat);
      mesh.frustumCulled = false;
      const outer = new THREE.Group(); outer.add(mesh); scene.add(outer);
      s = { outer, mesh, mat, live: false, t: 0, dur: 0 };
      slashes.push(s);
    }
    s.mesh.geometry = geoCache.get(key);
    s.outer.position.set(x, y, z);
    s.outer.rotation.set(0, heading, 0);
    s.mesh.rotation.set(0, 0, (roll * Math.PI) / 180);
    s.mat.uniforms.uTint.value.set(tint);
    s.mat.uniforms.uProg.value = 0; s.mat.uniforms.uFade.value = 0;
    s.live = true; s.t = 0; s.dur = dur; s.outer.visible = true;
  }

  // ---- 多邊形碎裂（SAO 風格：死亡時碎成發光多邊形）與受擊火花 ----
  const MAX = 260;
  const shardGeo = new THREE.TetrahedronGeometry(0.09);
  const shardMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, MAX);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.frustumCulled = false;
  shards.count = 0;
  scene.add(shards);
  const parts = [];
  const col = new THREE.Color();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function burst(x, y, z, n, { color = '#9feaff', speed = 4, life = 0.9, size = 1, up = 2 } = {}) {
    for (let i = 0; i < n; i++) {
      if (parts.length >= MAX) parts.shift();
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      parts.push({
        x, y, z, vx: Math.cos(a) * s, vy: up * (0.3 + Math.random()), vz: Math.sin(a) * s,
        rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 16,
        life, max: life, size: size * (0.6 + Math.random() * 0.9), color: col.set(color).clone()
      });
    }
  }
  function shatter(x, y, z, big) {
    burst(x, y + 0.7, z, big ? 90 : 60, { color: '#7fe3ff', speed: 3.2, life: 1.3, size: big ? 1.6 : 1.2, up: 2.4 });
    burst(x, y + 0.7, z, 20, { color: '#ffffff', speed: 1.6, life: 1.0, size: 0.8, up: 3.5 });
  }

  // ---- 傷害數字（DOM，跟著世界座標投影） ----
  const layer = document.getElementById('fxLayer');
  const nums = [];
  function number(x, y, z, text, kind = '') {
    const el = document.createElement('div');
    el.className = `dmg ${kind}`;
    el.textContent = text;
    layer.appendChild(el);
    nums.push({ el, x, y, z, t: 0, dx: (Math.random() - 0.5) * 30 });
  }

  // ---- 狼的 HP 條 ----
  const bars = new Map();
  function barFor(w) {
    let b = bars.get(w);
    if (!b) {
      const el = document.createElement('div');
      el.className = 'whp' + (w.leader ? ' leader' : '');
      el.innerHTML = `<span>${w.name}<i>Lv.${w.level}</i></span><div><b></b></div>`;
      el.style.display = 'none';                         // 先藏起來，等第一次算出螢幕座標才顯示（避免卡在左上角）
      layer.appendChild(el);
      b = { el, fill: el.querySelector('b'), shown: false, last: -1 };
      bars.set(w, b);
    }
    return b;
  }

  const proj = new THREE.Vector3();
  function toScreen(x, y, z) {
    proj.set(x, y, z).project(camera);
    if (proj.z > 1 || proj.z < -1) return null;
    return [(proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight];
  }

  function update(dt, { wolves, player, now }) {
    for (const s of slashes) {
      if (!s.live) continue;
      s.t += dt;
      const p = s.t / s.dur;
      s.mat.uniforms.uProg.value = Math.min(1.25, p * 1.6);
      s.mat.uniforms.uFade.value = Math.max(0, (p - 0.65) / 0.45);
      if (p >= 1.1) { s.live = false; s.outer.visible = false; }
    }
    // 粒子
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy -= 3.2 * dt; p.vx *= 1 - dt * 1.4; p.vz *= 1 - dt * 1.4;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
    }
    for (const p of parts) {
      const k = p.life / p.max;
      e.set(p.rx, p.ry, 0); q.setFromEuler(e);
      sc.setScalar(p.size * (0.3 + 0.7 * k));
      m4.compose(v.set(p.x, p.y, p.z), q, sc);
      shards.setMatrixAt(n, m4);
      shards.setColorAt(n, col.copy(p.color).multiplyScalar(0.4 + k));
      n++;
    }
    shards.count = n;
    shards.instanceMatrix.needsUpdate = true;
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
    // 傷害數字
    for (let i = nums.length - 1; i >= 0; i--) {
      const d = nums[i];
      d.t += dt;
      const s = toScreen(d.x, d.y + d.t * 0.9, d.z);
      if (d.t > 0.95 || !s) { d.el.remove(); nums.splice(i, 1); continue; }
      d.el.style.transform = `translate(${s[0] + d.dx * d.t}px,${s[1]}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.25 - d.t) * 2})`;
      d.el.style.opacity = String(Math.min(1, (0.95 - d.t) / 0.3));
    }
    // HP 條：受傷、或正在追你且在 30 m 內才顯示
    for (const w of wolves) {
      const alive = w.active && !w.dead;
      const dist = Math.hypot(w.x - player.x, w.z - player.z);
      const show = alive && dist < 30 && (w.hp < w.maxHp || now - w.lastHit < 6 || w.state === 'hunt' || w.state === 'track');
      const b = (show || bars.has(w)) ? barFor(w) : null;
      if (!b) continue;
      const s = show ? toScreen(w.x, (w.mesh.group.position.y || 0) + (w.leader ? 2.1 : 1.65), w.z) : null;
      if (!s) { if (b.shown) { b.el.style.display = 'none'; b.shown = false; } continue; }
      if (!b.shown) { b.el.style.display = ''; b.shown = true; }
      b.el.style.transform = `translate(${s[0]}px,${s[1]}px) translate(-50%,-100%)`;
      const pct = Math.round((w.hp / w.maxHp) * 1000) / 10;
      if (pct !== b.last) {
        b.last = pct;
        b.fill.style.width = pct + '%';
        b.fill.className = pct <= 20 ? 'red' : pct <= 50 ? 'amber' : '';
      }
    }
  }

  function clear() {
    parts.length = 0;
    nums.forEach((d) => d.el.remove()); nums.length = 0;
    slashes.forEach((s) => { s.live = false; s.outer.visible = false; });
  }

  return { slash, burst, shatter, number, update, clear };
}
