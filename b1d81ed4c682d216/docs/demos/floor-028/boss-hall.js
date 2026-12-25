// 第 028 層守層 Boss 房「狼王的大廳」【本計畫原創】（floors/floor-028/boss.md §2、environment.yaml floor-028-wolf-king-hall）：
// 直徑 48 m 的黑石圓廳、淨空 22 m；北側 1.5 m 高的王座台（兩側上台階梯、台後鐵門）；東、南、西、北偏東四座鐵柵狼欄（欄口火盆＋絞盤鐵鍊）；
// 西南入口鐵柵；屋頂中央直徑 10 m 的開口，雨柱落在中央濕地（深色水痕）。
// 全部程序化幾何；同材質的靜態零件合併成一個網格。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintRock, weatherStone, woodTexture, noiseTexture, canvasTexture, flameMaterial, pebbleGeometry, clothTexture } from './paint.js';
import { ashlarTexture } from './town-paint.js';
import { T, at, boxG, prep } from './town.js';

// 大廳放在狼之原地圖外很遠的地方（要塞塔內部，從城裡用「挑戰守層 Boss」進場）
export const HALL = Object.freeze({ x: 0, z: -1400, y: 0, r: 24, clearance: 22, dais: 1.5, wetR: 5 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** 角度 a（弧度，0＝北、π/2＝東）在半徑 r 處的世界座標。 */
export const polar = (a, r) => [HALL.x + Math.sin(a) * r, HALL.z - Math.cos(a) * r];
const D = Math.PI / 180;
// 四座狼欄（boss.md §2：東、西、南、北偏東）、西南入口、北側王座台後的鐵門
export const PENS = [
  { id: 'E', name: '東欄', a: 90 * D }, { id: 'S', name: '南欄', a: 180 * D },
  { id: 'W', name: '西欄', a: 270 * D }, { id: 'NE', name: '北偏東欄', a: 45 * D }
].map((p) => ({ ...p, door: polar(p.a, HALL.r), inside: polar(p.a, HALL.r + 3.2), out: polar(p.a, HALL.r - 3) }));
export const ENTRY = { a: 225 * D, inside: polar(225 * D, HALL.r - 3.5), door: polar(225 * D, HALL.r) };
export const THRONE = { x: HALL.x, z: HALL.z - 19.6, y: HALL.y + HALL.dais };
const OPEN_W = { pen: 5.2, entry: 4.2, door: 4.6 }, OPEN_H = { pen: 4.6, entry: 5.0, door: 6.2 };

export function inHall(x, z) { return Math.hypot(x - HALL.x, z - HALL.z) < 34; }

/** 大廳地面高度：平地、王座台（1.5 m）、兩側階梯。 */
export function hallHeight(x, z) {
  const lx = x - HALL.x, lz = z - HALL.z, ax = Math.abs(lx);
  if (lz < -15 && ax < 10) return HALL.y + HALL.dais;
  if (lz >= -15 && lz < -10 && ax > 6 && ax < 10) {
    const k = (-10 - lz) / 5;                                   // 6 階，每階 0.25 m
    return HALL.y + Math.min(HALL.dais, (Math.floor(k * 6 + 0.35) / 6) * HALL.dais * 0.4 + k * HALL.dais * 0.6);
  }
  return HALL.y;
}

// 不可穿越的線段（王座台正面、階梯兩側的擋牆、台側緣）
const SEGS = [[-6, -15, 6, -15], [-6, -15, -6, -10], [6, -15, 6, -10], [-10, -15, -10, -10], [10, -15, 10, -10],
  [-10, -15, -10, -22.5], [10, -15, 10, -22.5]].map(([a, b, c, d]) => [a + HALL.x, b + HALL.z, c + HALL.x, d + HALL.z]);
/** 把圓（x,z,半徑 rad）推出牆與擋牆。回傳新位置。 */
export function hallCollide(x, z, rad = 0.45, wallR = HALL.r - 0.6) {
  for (const [ax, az, bx, bz] of SEGS) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + dx * t, pz = az + dz * t, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
    if (d < rad && d > 1e-5) { x = px + ex / d * rad; z = pz + ez / d * rad; }
  }
  const rx = x - HALL.x, rz = z - HALL.z, r = Math.hypot(rx, rz), lim = wallR - rad + 0.45;
  if (r > lim) { x = HALL.x + rx / r * lim; z = HALL.z + rz / r * lim; }
  return [x, z];
}

// ---------------- 貼圖 ----------------
let rs = 7;
const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
/** 大石板地：不規則接縫、鑿痕、磨亮的走道。一張 = 3 m。 */
const flagTexture = (() => { let t = null; return () => t || (t = canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#26231f'; c.fillRect(0, 0, w, h);
  const cols = [0, 150, 330, 512], rows = [0, 190, 350, 512];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const x0 = cols[i] + 4, x1 = cols[i + 1] - 4, y0 = rows[j] + 4, y1 = rows[j + 1] - 4;
    const v = 96 + rnd() * 34, tint = (rnd() - 0.5) * 10;
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgb(${v + 10 + tint | 0},${v + 8 | 0},${v + 4 - tint | 0})`);
    g.addColorStop(1, `rgb(${v - 12 + tint | 0},${v - 13 | 0},${v - 16 - tint | 0})`);
    c.fillStyle = g; c.beginPath();
    const j1 = () => (rnd() - 0.5) * 8;
    c.moveTo(x0 + j1(), y0 + j1()); c.lineTo(x1 + j1(), y0 + j1()); c.lineTo(x1 + j1(), y1 + j1()); c.lineTo(x0 + j1(), y1 + j1()); c.closePath(); c.fill();
    for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '15,14,13' : '200,196,186'},${rnd() * 0.09})`; c.fillRect(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), 2 + rnd() * 14, 1 + rnd() * 2); }
    if (rnd() < 0.45) {                                         // 裂紋
      c.strokeStyle = 'rgba(12,10,9,0.7)'; c.lineWidth = 1.4; c.beginPath();
      let px = x0 + rnd() * (x1 - x0), py = y0; c.moveTo(px, py);
      for (let s = 0; s < 7; s++) { px += (rnd() - 0.5) * 30; py += (y1 - y0) / 7; c.lineTo(px, py); }
      c.stroke();
    }
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x0, y1 - 5, x1 - x0, 5);
    c.fillStyle = 'rgba(255,250,240,0.08)'; c.fillRect(x0, y0, x1 - x0, 3);
  }
  // 爪痕（狼王在這裡走了很多年）
  c.strokeStyle = 'rgba(210,205,195,0.14)'; c.lineWidth = 2;
  for (let k = 0; k < 4; k++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6; for (let s = 0; s < 4; s++) { c.beginPath(); c.moveTo(x + s * 9 * Math.cos(a + 1.57), y + s * 9 * Math.sin(a + 1.57)); c.lineTo(x + s * 9 * Math.cos(a + 1.57) + Math.cos(a) * 70, y + s * 9 * Math.sin(a + 1.57) + Math.sin(a) * 70); c.stroke(); } }
})); })();

/** 破舊的黑色垂旗（底緣撕裂，透明裁切）。 */
const bannerTex = (() => { let t = null; return () => t || (t = canvasTexture(128, 384, (c, w, h) => {
  c.fillStyle = '#17141a'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(255,255,255,${0.015 + rnd() * 0.03})`; c.fillRect(0, y, w, 1); }
  c.fillStyle = '#5a4a3a'; c.fillRect(8, 8, w - 16, 5); c.fillRect(8, h * 0.62, w - 16, 3);
  // 狼牙紋（三道往下的楔形）
  c.fillStyle = '#6e5e4c';
  for (let i = 0; i < 3; i++) { const x = 30 + i * 34; c.beginPath(); c.moveTo(x - 9, 60); c.lineTo(x + 9, 60); c.lineTo(x, 150 + (i === 1 ? 40 : 0)); c.closePath(); c.fill(); }
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) c.lineTo(x, h - 20 - rnd() * 70);
  c.lineTo(w, h); c.closePath(); c.fill();
  for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(rnd() * w, h * 0.3 + rnd() * h * 0.5, 3 + rnd() * 6, 4 + rnd() * 10, rnd(), 0, 7); c.fill(); }
  c.globalCompositeOperation = 'source-over';
}, { repeat: false })); })();

// ---------------- 建造 ----------------
export function buildHall(scene, { uTime }) {
  const root = new THREE.Group(); root.name = 'wolf-king-hall'; scene.add(root);
  const buckets = new Map();
  const put = (mat, geo, m) => { let l = buckets.get(mat); if (!l) buckets.set(mat, (l = [])); l.push(prep(geo).applyMatrix4(m)); };
  const H0 = T(HALL.x, HALL.y, HALL.z);
  const ash = ashlarTexture();
  const uRain = { value: 0 }, uDark = { value: 0 };
  const M = {
    wall: weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x66625f, roughness: 0.92 }), { tex: ash, scale: 0.42, moss: 0.25, mossFrom: 0.6, wet: 0.55, mossColor: 0x323a26 }), { base: HALL.y, streak: 1.3 }),
    dark: weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x3e3c40, roughness: 0.95 }), { tex: ash, scale: 0.5, moss: 0.1, mossFrom: 0.7, wet: 0.6 }), { base: HALL.y }),
    trim: weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x86807a, roughness: 0.9 }), { tex: ash, scale: 0.9, moss: 0.3, mossFrom: 0.65, wet: 0.35, mossColor: 0x323a26 }), { base: HALL.y, warmCool: 0.6 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.45, metalness: 0.85 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x4a362c, roughness: 0.62, metalness: 0.55 }),
    beam: new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x4a3c32, roughness: 0.9 }),
    pelt: new THREE.MeshStandardMaterial({ map: noiseTexture(), color: 0x3a332e, roughness: 1, side: THREE.DoubleSide }),
    bone: new THREE.MeshStandardMaterial({ color: 0x8a7e68, roughness: 0.85 }),
    void: new THREE.MeshBasicMaterial({ color: 0x050405 }),
    coal: new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff5a1a, emissiveIntensity: 1.4, roughness: 0.9 })
  };
  // 地面：大石板＋中央濕地（深色水痕；灌雨時整片發亮、起漣漪）
  const floorMat = new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.82, color: 0xb0aaa2 });
  floorMat.map.repeat.set(48.6 / 3, 48.6 / 3);
  floorMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRain, uDark, uTime, uNoise: { value: noiseTexture() } });
    sh.vertexShader = 'varying vec3 vHallW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHallW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vHallW; uniform float uRain; uniform float uDark; uniform float uTime; uniform sampler2D uNoise;\nfloat gWet = 0.0;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 d = vHallW.xz - vec2(${HALL.x.toFixed(1)}, ${HALL.z.toFixed(1)});
        float r = length(d);
        float n = texture2D(uNoise, vHallW.xz * 0.11).r;
        float edge = ${HALL.wetR.toFixed(1)} + (n - 0.5) * 1.6;
        float wet = 1.0 - smoothstep(edge - 0.8, edge + 0.4, r);
        float streak = smoothstep(0.55, 0.8, texture2D(uNoise, vec2(atan(d.y, d.x) * 1.3, r * 0.05)).g) * (1.0 - smoothstep(edge, edge + 3.5, r));
        gWet = clamp(max(wet * (0.65 + 0.35 * uRain), streak * 0.5), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - 0.5 * gWet - 0.35 * uDark * wet;
        float wall = smoothstep(${(HALL.r - 3).toFixed(1)}, ${HALL.r.toFixed(1)}, r);
        diffuseColor.rgb *= 1.0 - 0.35 * wall;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, gWet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uRain > 0.01 && gWet > 0.3) {
        vec2 q = vHallW.xz * 1.7;
        float a = texture2D(uNoise, q * 0.31 + vec2(0.0, uTime * 0.9)).r - texture2D(uNoise, q * 0.29 - vec2(uTime * 0.7, 0.0)).g;
        normal = normalize(normal + vec3(a, 0.0, -a) * 0.35 * uRain);
      }`);
  };
  floorMat.customProgramCacheKey = () => 'hall-floor';
  const floor = new THREE.Mesh(new THREE.CircleGeometry(HALL.r + 0.3, 96).rotateX(-Math.PI / 2), floorMat);
  floor.position.set(HALL.x, HALL.y, HALL.z); floor.receiveShadow = true; root.add(floor);

  // ---- 圓牆（開口處留洞）----
  const openings = [
    ...PENS.map((p) => ({ a: p.a, w: OPEN_W.pen, h: OPEN_H.pen, kind: 'pen' })),
    { a: ENTRY.a, w: OPEN_W.entry, h: OPEN_H.entry, kind: 'entry' },
    { a: 0, w: OPEN_W.door, h: OPEN_H.door, kind: 'door', y0: HALL.dais }
  ].sort((a, b) => a.a - b.a);
  const R = HALL.r, WALL_H = HALL.clearance + 2;
  /** 圓牆的一段（內面），角度 a0→a1、高度 y0→y1。 */
  function wallStrip(a0, a1, y0, y1, r = R, inward = true) {
    const segs = Math.max(2, Math.ceil((a1 - a0) / (2 * D))), pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (a1 - a0) * i / segs, x = Math.sin(a) * r, z = -Math.cos(a) * r;
      pos.push(x, y0, z, x, y1, z); uv.push(a * r / 3, y0 / 3, a * r / 3, y1 / 3);
    }
    for (let i = 0; i < segs; i++) { const k = i * 2; if (inward) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }
  for (let i = 0; i < openings.length; i++) {
    const o = openings[i], n = openings[(i + 1) % openings.length];
    const ha = o.w / 2 / R, hb = n.w / 2 / R;
    const a0 = o.a + ha, a1 = n.a - hb + (i === openings.length - 1 ? Math.PI * 2 : 0);
    put(M.wall, wallStrip(a0, a1, 0, WALL_H), H0);
    put(M.wall, wallStrip(o.a - ha, o.a + ha, (o.y0 || 0) + o.h, WALL_H), H0);                // 開口上方
    if (o.y0) put(M.wall, wallStrip(o.a - ha, o.a + ha, 0, o.y0), H0);
  }
  // 牆腳石台、10 m 處的腰線、牆頂的托臂
  put(M.trim, wallStrip(0, Math.PI * 2, 0, 0.55, R - 0.45), H0);
  put(M.trim, new THREE.RingGeometry(R - 0.45, R, 96, 1).rotateX(-Math.PI / 2), T(HALL.x, HALL.y + 0.55, HALL.z));
  put(M.trim, wallStrip(0, Math.PI * 2, 10.0, 10.45, R - 0.3), H0);
  put(M.trim, new THREE.RingGeometry(R - 0.3, R, 96, 1).rotateX(Math.PI / 2), T(HALL.x, HALL.y + 10.0, HALL.z));
  put(M.trim, new THREE.RingGeometry(R - 0.3, R, 96, 1).rotateX(-Math.PI / 2), T(HALL.x, HALL.y + 10.45, HALL.z));
  const banners = [];
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 1, side: THREE.DoubleSide, alphaTest: 0.5 });
  // 16 根壁柱（開口處跳過）
  const nearOpening = (a, pad) => openings.some((o) => Math.abs(Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))) < o.w / 2 / R + pad);
  for (let k = 0; k < 16; k++) {
    const a = (k + 0.5) / 16 * Math.PI * 2;
    if (nearOpening(a, 0.07)) continue;
    const F = at(H0, Math.sin(a) * (R - 0.35), 0, -Math.cos(a) * (R - 0.35), -a + Math.PI);
    put(M.trim, boxG(1.5, 0.9, 1.0, 0.5), at(F, 0, 0.45, 0));
    put(M.wall, boxG(1.15, WALL_H - 1.6, 0.7, 0.45), at(F, 0, (WALL_H - 1.6) / 2 + 0.9, 0));
    put(M.trim, boxG(1.5, 0.5, 1.1, 0.5), at(F, 0, WALL_H - 1.2, -0.15));
    put(M.trim, boxG(1.0, 1.1, 1.6, 0.5), at(F, 0, WALL_H - 2.0, -0.35, 0, 0.5));          // 托臂石
    // 牆上的鐵環與一截斷鍊（要塞養狼的痕跡）
    if (k % 3 === 0) { put(M.iron, new THREE.TorusGeometry(0.22, 0.045, 6, 14), at(F, 0, 2.4, -0.4)); }
    // 每隔一根掛一面破舊的黑旗
    if (k % 2 === 1) {
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.6, 1, 6), bannerMat);
      const bp = V(0, 7.2, -0.42).applyMatrix4(F); bm.position.copy(bp); bm.rotation.y = -a + Math.PI; bm.userData.a = a;
      bm.castShadow = true; root.add(bm); banners.push(bm);
      put(M.iron, boxG(2.5, 0.08, 0.08), at(F, 0, 10.55, -0.45));
    }
  }
  // ---- 屋頂：牆頂往中央升起的錐形頂，中央直徑 10 m 開口；16 根放射狀的鐵箍木梁 ----
  {
    const g = new THREE.CylinderGeometry(5.2, R, 4.5, 64, 1, true); g.translate(0, WALL_H + 2.25, 0);
    put(M.dark, g, T(HALL.x, HALL.y, HALL.z, 0, 0, 0, 1, 1, 1));
    const ring = new THREE.TorusGeometry(5.25, 0.32, 8, 48).rotateX(Math.PI / 2); put(M.iron, ring, T(HALL.x, HALL.y + WALL_H + 4.5, HALL.z));
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2;
      const p0 = V(Math.sin(a) * (R - 0.6), WALL_H - 1.4, -Math.cos(a) * (R - 0.6)), p1 = V(Math.sin(a) * 5.6, WALL_H + 4.1, -Math.cos(a) * 5.6);
      const dir = p1.clone().sub(p0), len = dir.length(); dir.normalize();
      const m = new THREE.Matrix4().compose(p0.clone().add(p1).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1));
      put(M.beam, boxG(0.55, len, 0.7, 1.6, 0.4), H0.clone().multiply(m));
      for (let s = 0.15; s < 1; s += 0.28) {
        const c = p0.clone().lerp(p1, s);
        const mm = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1));
        put(M.iron, boxG(0.62, 0.12, 0.77), H0.clone().multiply(mm));
      }
    }
  }
  // ---- 王座台（北側，高 1.5 m）＋兩側六階階梯＋擋牆 ----
  {
    const top = HALL.dais;
    // 台身（圓牆裡的部分被牆蓋住）
    put(M.wall, boxG(20, top, 10, 0.4), at(H0, 0, top / 2, -20));
    put(M.trim, boxG(12.4, 0.22, 0.6, 0.6), at(H0, 0, top + 0.02, -15.1));                   // 正面壓頂石
    for (let x = -5; x <= 5; x += 2.5) put(M.trim, boxG(0.7, top, 0.35, 0.6), at(H0, x, top / 2, -14.95));   // 正面浮雕框柱
    const topMat = new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.85, color: 0x9a948c, polygonOffset: true, polygonOffsetFactor: -1 });
    const tg = new THREE.PlaneGeometry(20, 10).rotateX(-Math.PI / 2);
    { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 20 / 3, uv.getY(i) * 10 / 3); }
    const tm = new THREE.Mesh(tg, topMat); tm.position.set(HALL.x, HALL.y + top + 0.005, HALL.z - 20); tm.receiveShadow = true; root.add(tm);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const h = (i + 1) * top / 6, z0 = -10 - i * 5 / 6;
        put(M.trim, boxG(3.8, h, 5 / 6 + 0.02, 0.6), at(H0, sx * 8, h / 2, z0 - 5 / 12));
      }
      // 擋牆（內外兩道）
      for (const xx of [6, 10]) {
        put(M.wall, boxG(0.5, top + 0.75, 5.2, 0.4), at(H0, sx * xx, (top + 0.75) / 2, -12.5));
        put(M.trim, boxG(0.62, 0.16, 5.3, 0.6), at(H0, sx * xx, top + 0.82, -12.5));
      }
      // 台側的石欄（台緣到牆）
      put(M.wall, boxG(0.5, 0.75, 7.0, 0.4), at(H0, sx * 10, top + 0.38, -18.6));
      // 兩根高大的柱與火盆（照亮王座）
      put(M.trim, boxG(1.6, 0.6, 1.6, 0.5), at(H0, sx * 4.2, top + 0.3, -22.2));
      put(M.wall, new THREE.CylinderGeometry(0.62, 0.7, 7.6, 12), at(H0, sx * 4.2, top + 4.4, -22.2));
      put(M.trim, boxG(1.7, 0.55, 1.7, 0.5), at(H0, sx * 4.2, top + 8.4, -22.2));
    }
    // 皮毛、骨頭與兩條固定在台上的粗鐵鍊（戰獸被鎖過的痕跡）
    const rng = (a, b) => a + rnd() * (b - a);
    for (let i = 0; i < 9; i++) {
      const pg = new THREE.CircleGeometry(1, 9); const pp = pg.attributes.position;
      for (let k = 1; k < pp.count; k++) { pp.setXY(k, pp.getX(k) * rng(0.7, 1.2), pp.getY(k) * rng(0.6, 1.1)); pp.setZ(k, rng(-0.05, 0.1)); }
      pg.computeVertexNormals(); pg.rotateX(-Math.PI / 2);
      put(M.pelt, pg, at(H0, rng(-6, 6), top + 0.04 + i * 0.006, rng(-23, -17), rng(0, 6), 0, 0, rng(1.1, 1.7), 1, rng(0.9, 1.4)));
    }
    const boneGeo = (L) => {                                     // 長骨：骨幹＋兩端各兩顆骨節
      const r = 0.032 + L * 0.012, parts = [prep(new THREE.CylinderGeometry(r, r * 1.15, L, 7))];
      for (const e of [-1, 1]) for (const o of [-1, 1]) parts.push(prep(new THREE.SphereGeometry(r * 1.55, 7, 5)).translate(o * r * 0.9, e * L / 2, 0));
      return mergeGeometries(parts).rotateZ(Math.PI / 2);
    };
    for (let i = 0; i < 12; i++) {
      const L = rng(0.35, 0.8);
      put(M.bone, boneGeo(L), at(H0, rng(-7, 7), top + 0.05, rng(-22.5, -16.5), rng(0, 6), 0, rng(-0.2, 0.2)));
    }
    const link = new THREE.TorusGeometry(0.11, 0.032, 6, 12).scale(1, 1.45, 1);
    for (const sx of [-1, 1]) {
      // 鐵鍊從台後的錨座拖向前方，鏈環一平一立交錯扣住
      const ax = sx * 6.6, az = -23.1, ex = sx * 2.6, ez = -18.4, n = 30;
      const dir = Math.atan2(ex - ax, ez - az);
      for (let k = 0; k < n; k++) {
        const u = k / (n - 1), sw = Math.sin(u * Math.PI * 1.6) * 0.35;
        const x = ax + (ex - ax) * u + Math.cos(dir) * sw, z = az + (ez - az) * u - Math.sin(dir) * sw;
        const g = link.clone().rotateX(Math.PI / 2);              // 平躺：環長軸沿 Z
        if (k % 2) g.rotateZ(Math.PI / 2);                        // 立起的那一環
        put(M.iron, g, at(H0, x, top + (k % 2 ? 0.13 : 0.035), z, dir));
      }
      put(M.iron, boxG(0.5, 0.6, 0.5), at(H0, sx * 6.6, top + 0.3, -23.1));
    }
  }
  // ---- 開口：狼欄（深 5 m 的石室＋鐵柵）、入口、北側鐵門 ----
  const pens = [];
  const gateGeo = (w, h) => {                                    // 鐵柵：豎條＋三道橫條＋下緣尖刺
    const parts = [];
    for (let x = -w / 2 + 0.18; x < w / 2; x += 0.36) { parts.push(prep(boxG(0.09, h, 0.09)).translate(x, h / 2, 0)); parts.push(prep(new THREE.ConeGeometry(0.07, 0.25, 4)).rotateX(Math.PI).translate(x, -0.12, 0)); }
    for (const y of [0.5, h * 0.5, h - 0.35]) parts.push(prep(boxG(w, 0.12, 0.14)).translate(0, y, 0));
    return mergeGeometries(parts);
  };
  for (const o of openings) {
    const F = at(H0, Math.sin(o.a) * R, o.y0 || 0, -Math.cos(o.a) * R, -o.a);    // +Z 朝廳內
    const w = o.w, h = o.h, depth = o.kind === 'door' ? 3 : 5.5;
    // 門框（拱石）與內側石室
    for (const s of [-1, 1]) put(M.trim, boxG(0.7, h + 0.4, 1.4, 0.5), at(F, s * (w / 2 + 0.3), (h + 0.4) / 2, 0));
    put(M.trim, boxG(w + 1.3, 0.9, 1.5, 0.5), at(F, 0, h + 0.45, 0));
    put(M.trim, boxG(0.9, 1.1, 1.55, 0.5), at(F, 0, h + 0.5, 0.02));                             // 拱心石
    for (const s of [-1, 1]) put(M.dark, boxG(0.5, h, depth, 0.5), at(F, s * (w / 2 + 0.25), h / 2, -depth / 2 - 0.5));
    put(M.dark, boxG(w + 1, 0.5, depth, 0.5), at(F, 0, h + 0.25, -depth / 2 - 0.5));
    put(M.void, new THREE.PlaneGeometry(w, h), at(F, 0, h / 2, -depth - 0.4));
    put(M.dark, new THREE.PlaneGeometry(w, depth).rotateX(-Math.PI / 2), at(F, 0, 0.01, -depth / 2 - 0.5));
    if (o.kind === 'door') {
      // 通往上層的階梯（鐵門升起後看得到）
      for (let i = 0; i < 8; i++) put(M.trim, boxG(w - 0.2, 0.3 * (i + 1), 0.4), at(F, 0, 0.15 * (i + 1), -1.0 - i * 0.38 - 0.2));
    }
    const gate = new THREE.Mesh(gateGeo(w, h), M.iron); gate.castShadow = true;
    gate.position.copy(V(0, 0, -0.1).applyMatrix4(F)); gate.rotation.y = -o.a; root.add(gate);
    const rec = { o, F, gate, base: gate.position.y, h, lift: 0, target: 0 };
    if (o.kind === 'door') { const plate = new THREE.Mesh(prep(boxG(w, h, 0.18, 0.6)), M.rust); plate.position.z = -0.12; gate.add(plate); }
    if (o.kind === 'pen') {
      // 欄口兩側的火盆（三腳鐵架＋鐵碗＋火焰＋點光）與絞盤鐵鍊
      const bz = 1.3, bx = w / 2 + 1.2;
      const p = PENS.find((q) => Math.abs(q.a - o.a) < 1e-4);
      const B = at(F, bx, 0, bz);
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; put(M.iron, boxG(0.07, 1.25, 0.07), at(B, Math.cos(a) * 0.28, 0.6, Math.sin(a) * 0.28, 0, Math.sin(a) * 0.25, -Math.cos(a) * 0.25)); }
      put(M.iron, new THREE.CylinderGeometry(0.48, 0.28, 0.35, 12, 1, true), at(B, 0, 1.3, 0));
      put(M.coal, new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), at(B, 0, 1.38, 0));
      const fl = flameMaterial(uTime);
      const fg = new THREE.Group(); fg.position.copy(V(0, 1.42, 0).applyMatrix4(B));
      for (let k = 0; k < 3; k++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.4).translate(0, 0.7, 0), fl); pl.rotation.y = k * Math.PI / 3; fg.add(pl); }
      root.add(fg);
      const light = new THREE.PointLight(0xff8a3a, 6, 16, 1.6); light.position.copy(fg.position).add(V(0, 0.9, 0)); root.add(light);
      // 絞盤（欄口上方）
      const W = at(F, -w / 2 - 0.9, h + 1.4, 0.75);
      put(M.beam, new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12).rotateZ(Math.PI / 2), W);
      for (const s of [-1, 1]) put(M.iron, new THREE.CylinderGeometry(0.42, 0.42, 0.07, 14).rotateZ(Math.PI / 2), at(W, s * 0.48, 0, 0));
      const chain = new THREE.Group(); chain.position.copy(V(0, h + 1.2, 0.35).applyMatrix4(F)); chain.rotation.y = -o.a; root.add(chain);
      const lg = new THREE.TorusGeometry(0.09, 0.025, 5, 8);
      for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(lg, M.iron); l.position.set(-w / 2 + 0.3, -k * 0.15, 0); l.rotation.y = (k % 2) * Math.PI / 2; chain.add(l); }
      // 欄裡黑暗中的眼睛（成對、會眨）
      const eyes = [];
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff7a30 });
      for (let k = 0; k < 3; k++) {
        const e = new THREE.Group(); e.position.copy(V((k - 1) * 1.3 + (rnd() - 0.5) * 0.4, 0.55 + rnd() * 0.3, -2.4 - rnd() * 1.8).applyMatrix4(F));
        e.rotation.y = -o.a;
        for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeMat); m.position.x = s * 0.075; m.scale.y = 0.6; e.add(m); }
        root.add(e); eyes.push(e);
      }
      Object.assign(rec, { pen: p, flame: fg, flameMat: fl, light, chain, eyes, flare: 0 });
      pens.push(rec);
    }
    if (o.kind === 'entry') rec.entry = true;
    if (o.kind === 'door') rec.door = true;
    openings.find((x) => x === o).rec = rec;
  }
  // 王座兩側的火盆（柱頂）
  const throneLights = [];
  for (const sx of [-1, 1]) {
    const B = at(H0, sx * 4.2, HALL.dais + 8.7, -22.2);
    put(M.iron, new THREE.CylinderGeometry(0.75, 0.42, 0.45, 12, 1, true), B);
    put(M.coal, new THREE.CylinderGeometry(0.66, 0.66, 0.06, 12), at(B, 0, 0.12, 0));
    const fl = flameMaterial(uTime);
    const fg = new THREE.Group(); fg.position.copy(V(0, 0.16, 0).applyMatrix4(B));
    for (let k = 0; k < 3; k++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.0).translate(0, 1.0, 0), fl); pl.rotation.y = k * Math.PI / 3; fg.add(pl); }
    root.add(fg);
    const light = new THREE.PointLight(0xff9a50, 9, 26, 1.5); light.position.copy(fg.position).add(V(0, 1.2, 1.2)); root.add(light);
    throneLights.push(light);
  }
  // 屋頂開口垂下的四條鐵鍊（灌雨前震響）
  const chains = [];
  {
    const lg = new THREE.TorusGeometry(0.16, 0.045, 6, 10);
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) / 4 * Math.PI * 2;
      const g = new THREE.Group(); g.position.set(HALL.x + Math.sin(a) * 5.4, HALL.y + WALL_H + 4.2, HALL.z - Math.cos(a) * 5.4);
      const n = 26 + (k % 2) * 6;
      for (let i = 0; i < n; i++) { const l = new THREE.Mesh(lg, M.iron); l.position.y = -i * 0.27; l.rotation.y = (i % 2) * Math.PI / 2; l.castShadow = i % 3 === 0; g.add(l); }
      const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.6, 8), M.iron); weight.position.y = -n * 0.27 - 0.2; g.add(weight);
      root.add(g); chains.push(g);
    }
  }
  // ---- 雨柱（從屋頂開口落下）與中央的冷光 ----
  const RAIN_N = 1400;
  const rainGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array(RAIN_N * 6), seed = new Float32Array(RAIN_N * 2);
    for (let i = 0; i < RAIN_N; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (HALL.wetR - 0.2), x = HALL.x + Math.cos(a) * r, z = HALL.z + Math.sin(a) * r, s = rnd();
      pos.set([x, 0, z, x, 1, z], i * 6); seed.set([s, s], i * 2);
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rainGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  }
  const rainMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uRain, uTop: { value: HALL.y + WALL_H + 4.5 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime; uniform float uTop; varying float vA, vEnd;
      void main() {
        vec3 p = position;
        float y = uTop - mod(uTime * (7.0 + seed * 2.0) + seed * 97.0, uTop + 1.0);
        float top = position.y;
        vEnd = top;
        p.y = y + top * (7.0 + seed * 2.0) * 0.035;
        p.x += (p.y - 10.) * 0.012;
        vA = smoothstep(0.0, 1.0, y) * (0.35 + 0.65 * fract(seed * 13.7));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uRain; varying float vA, vEnd; void main(){ gl_FragColor = vec4(vec3(0.62, 0.7, 0.8) * 0.5, vA * uRain * 0.45 * (1.0 - smoothstep(0.2, 1.0, abs(vEnd * 2.0 - 1.0)))); }`
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; root.add(rain);
  // 光柱：開口投下的冷光（加算混合的圓錐，雨時更亮）
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uRain, uTime, uDark },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uRain; uniform float uTime; uniform float uDark; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ float h = clamp(vP.y / 28.0, 0.0, 1.0); float a = (0.03 + 0.045 * uRain) * (0.4 + 0.6 * h) * (1.0 - 0.7 * uDark);
        float facing = abs(dot(normalize(vN), normalize(vV)));
        a *= facing * facing * smoothstep(0.0, 3.0, vP.y);
        a *= 0.75 + 0.25 * sin(vP.y * 0.7 + uTime * 1.3 + atan(vP.z, vP.x) * 3.0);
        gl_FragColor = vec4(vec3(0.7, 0.78, 0.9) * a, 1.0); }`
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.6, WALL_H + 4.5, 32, 1, true).translate(0, (WALL_H + 4.5) / 2, 0), shaftMat);
  shaft.position.set(HALL.x, HALL.y, HALL.z); root.add(shaft);
  const sky = new THREE.SpotLight(0xb8c8e8, 60, 40, 0.3, 0.6, 1.2);
  sky.position.set(HALL.x, HALL.y + WALL_H + 6, HALL.z); sky.target.position.set(HALL.x, HALL.y, HALL.z); root.add(sky, sky.target);
  // 濺起的水花（雨中，在中央濕地）
  const splashN = 120, splash = new THREE.InstancedMesh(new THREE.RingGeometry(0.05, 0.09, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x9fb0c0, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }), splashN);
  splash.frustumCulled = false; splash.count = 0; root.add(splash);
  const splashes = Array.from({ length: splashN }, () => ({ x: 0, z: 0, t: 99 }));

  // ---- 合併靜態幾何 ----
  for (const [mat, list] of buckets) {
    const g = mergeGeometries(list);
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mat !== M.void && mat !== M.pelt; mesh.receiveShadow = true;
    root.add(mesh);
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  /**
   * st: { rain 0..1, chainShake 0..1, dark 0..1, pens: { id: { open, flare } }, door 0..1, entry 0..1（1＝鐵柵落下） }
   */
  function update(t, dt, st) {
    uRain.value = st.rain; uDark.value = st.dark;
    rain.visible = true;                              // 一直掛著（uRain=0 時透明），避免第一次灌雨才編譯著色器而卡頓
    sky.intensity = 40 + 60 * st.rain - 25 * st.dark;
    // 鐵柵：上升／落下（落下比較快、最後一下撞地）
    for (const o of openings) {
      const r = o.rec;
      const want = o.kind === 'pen' ? (st.pens[r.pen.id]?.open ? 1 : 0) : o.kind === 'door' ? st.door : 1 - st.entry;
      const sp = want > r.lift ? 0.55 : 2.2;
      r.lift += Math.sign(want - r.lift) * Math.min(Math.abs(want - r.lift), dt * sp);
      r.gate.position.y = r.base + r.lift * (r.h - 0.3);
      if (o.kind === 'pen') {
        const fs = st.pens[r.pen.id]?.flare || 0;
        r.flare += (fs - r.flare) * Math.min(1, dt * 8);
        const flick = 0.85 + 0.15 * Math.sin(t * 13 + r.o.a * 7) * Math.sin(t * 7.3 + r.o.a);
        r.light.intensity = (5 + 16 * r.flare) * flick;
        r.flame.scale.setScalar(1 + r.flare * 0.9);
        r.chain.rotation.z = Math.sin(t * 30) * 0.06 * (st.pens[r.pen.id]?.winch || 0);
        r.chain.position.y += 0;
        r.eyes.forEach((e, k) => { e.visible = r.lift < 0.3 && Math.sin(t * 0.6 + k * 2.1 + r.o.a * 3) > -0.92; });
      }
    }
    for (const l of throneLights) l.intensity = 8.5 * (0.88 + 0.12 * Math.sin(t * 11 + l.position.x) * Math.sin(t * 6.1));
    // 屋頂鐵鍊：灌雨前震響
    chains.forEach((g, k) => {
      const s = st.chainShake;
      g.rotation.x = Math.sin(t * 23 + k) * 0.05 * s + Math.sin(t * 0.7 + k) * 0.01;
      g.rotation.z = Math.cos(t * 19 + k * 2) * 0.05 * s + Math.sin(t * 0.5 + k) * 0.01;
    });
    // 垂旗：輕微擺動；灌雨時被風吹起
    for (const b of banners) b.rotation.x = Math.sin(t * 0.8 + b.userData.a * 5) * 0.03 + st.rain * 0.06 * Math.sin(t * 3 + b.userData.a);
    // 水花
    if (st.rain > 0.05) for (let k = 0; k < 6; k++) {
      const s = splashes.find((o) => o.t > 0.35); if (!s) break;
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (HALL.wetR - 0.3);
      s.x = HALL.x + Math.cos(a) * r; s.z = HALL.z + Math.sin(a) * r; s.t = 0;
    }
    let n = 0;
    for (const s of splashes) {
      if (s.t > 0.35) continue;
      s.t += dt;
      const k = s.t / 0.35;
      m4.compose(pv.set(s.x, HALL.y + 0.03, s.z), q, sc.setScalar(1 + k * 3.5));
      splash.setMatrixAt(n++, m4);
    }
    splash.count = n; splash.instanceMatrix.needsUpdate = true;
    splash.material.opacity = 0.18 * st.rain;
  }

  return { root, update, pens, throneLights, floor, gates: openings.map((o) => o.rec) };
}

/**
 * 黑岩山道登山口【本計畫原創】：狼之原北側崖壁缺口、碎石路盡頭的石造關門。兩根砌石門柱＋門楣、左右接到崖壁的翼牆、
 * 放下的鐵柵（柵後看得到往北爬升的石階）、門前兩座火盆與一盞點光、指向「黑石要塞塔」的木牌。
 * 主頁用它當 Boss 戰入口（走近按 E）；回傳 { x, z, colliders, update }。
 */
export function buildTrailhead(scene, heightAt, { uTime } = {}) {
  const x = 0, z = -127.6, y = heightAt(x, z) - 0.05;
  const root = new THREE.Group(); root.name = 'trailhead'; scene.add(root);
  const buckets = new Map();
  const put = (mat, geo, m) => { let l = buckets.get(mat); if (!l) buckets.set(mat, (l = [])); l.push(prep(geo).applyMatrix4(m)); };
  const ash = ashlarTexture();
  const M = {
    wall: weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x66625f, roughness: 0.92 }), { tex: ash, scale: 0.42, moss: 0.45, mossFrom: 0.5, wet: 0.4, mossColor: 0x3a4628 }), { base: y }),
    trim: weatherStone(paintRock(new THREE.MeshStandardMaterial({ color: 0x86807a, roughness: 0.9 }), { tex: ash, scale: 0.9, moss: 0.4, mossFrom: 0.55, wet: 0.3, mossColor: 0x3a4628 }), { base: y, warmCool: 0.6 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.45, metalness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x5a4636, roughness: 0.9 }),
    void: new THREE.MeshBasicMaterial({ color: 0x0b0a0c }),
    coal: new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff5a1a, emissiveIntensity: 1.4, roughness: 0.9 })
  };
  const F = T(x, y, z);
  // 門柱（勒腳＋柱身＋柱頭）與門楣、楔形拱心石
  for (const s of [-1, 1]) {
    put(M.trim, boxG(1.7, 0.6, 1.7, 0.5), at(F, s * 2.95, 0.3, 0));
    put(M.wall, boxG(1.3, 5.0, 1.3, 0.5), at(F, s * 2.95, 3.1, 0));
    put(M.trim, boxG(1.6, 0.4, 1.6, 0.5), at(F, s * 2.95, 5.6, 0));
    // 翼牆：從門柱往外接到崖壁，頂上一排雉堞
    put(M.wall, boxG(8.6, 3.6, 1.0, 0.5), at(F, s * 8.0, 1.8, -0.4, s * 0.08));
    for (let k = 0; k < 4; k++) put(M.trim, boxG(1.0, 0.7, 1.1, 0.5), at(F, s * (4.6 + k * 2.1), 3.95, -0.4 - (4.6 + k * 2.1 - 8) * 0.08, s * 0.08));
  }
  put(M.trim, boxG(7.4, 0.95, 1.5, 0.5), at(F, 0, 6.25, 0));
  put(M.trim, new THREE.CylinderGeometry(0.5, 0.32, 1.1, 4).rotateY(Math.PI / 4), at(F, 0, 6.3, 0.78, 0, Math.PI / 2));
  // 門洞內：深色背板、往北爬升的石階
  put(M.void, new THREE.PlaneGeometry(4.6, 5.6).translate(0, 2.8, 0), at(F, 0, 0, -3.6));
  for (let i = 0; i < 9; i++) put(M.trim, boxG(4.4, 0.32 * (i + 1), 0.45), at(F, 0, 0.16 * (i + 1), -0.9 - i * 0.42));
  // 鐵柵（放下）：豎條＋三道橫條＋下緣尖刺
  const gw = 4.4, gh = 5.2, parts = [];
  for (let gx = -gw / 2 + 0.2; gx < gw / 2; gx += 0.4) { parts.push(prep(boxG(0.09, gh, 0.09)).translate(gx, gh / 2, 0)); parts.push(prep(new THREE.ConeGeometry(0.07, 0.25, 4)).rotateX(Math.PI).translate(gx, -0.05, 0)); }
  for (const gy of [0.6, gh * 0.5, gh - 0.35]) parts.push(prep(boxG(gw, 0.12, 0.14)).translate(0, gy, 0));
  put(M.iron, mergeGeometries(parts), at(F, 0, 0.15, -0.2));
  // 木牌：門柱旁的柱子＋指向北方的箭形牌面
  const signTex = canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = '#3a2c20'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1e1610'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#e8d6b4'; c.font = 'bold 54px "Microsoft JhengHei", sans-serif'; c.textBaseline = 'middle';
    c.fillText('黑岩山道 ▲ 黑石要塞塔', 28, h / 2 + 2);
  }, { repeat: false });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 });
  put(M.wood, new THREE.CylinderGeometry(0.09, 0.11, 2.4, 8), at(F, 4.4, 1.2, 1.6));
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.08), [M.wood, M.wood, M.wood, M.wood, signMat, M.wood]);
  sign.position.copy(new THREE.Vector3(4.4, 2.05, 1.66).applyMatrix4(F)); sign.rotation.y = -0.25; sign.castShadow = true; root.add(sign);
  // 火盆（三腳鐵架＋鐵碗＋火焰）
  const flames = [];
  for (const s of [-1, 1]) {
    const B = at(F, s * 2.95, 0, 1.6);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; put(M.iron, boxG(0.06, 1.15, 0.5), at(B, Math.cos(a) * 0.25, 0.55, Math.sin(a) * 0.25, 0, Math.sin(a) * 0.25, -Math.cos(a) * 0.25)); }
    put(M.iron, new THREE.CylinderGeometry(0.42, 0.25, 0.32, 12, 1, true), at(B, 0, 1.2, 0));
    put(M.coal, new THREE.CylinderGeometry(0.37, 0.37, 0.05, 12), at(B, 0, 1.28, 0));
    if (uTime) {
      const fl = flameMaterial(uTime), fg = new THREE.Group();
      fg.position.copy(new THREE.Vector3(0, 1.3, 0).applyMatrix4(B));
      for (let k = 0; k < 3; k++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.2).translate(0, 0.6, 0), fl); pl.rotation.y = k * Math.PI / 3; fg.add(pl); }
      root.add(fg); flames.push(fg);
    }
  }
  const light = new THREE.PointLight(0xff8a3a, 9, 16, 1.8);
  light.position.copy(new THREE.Vector3(0, 2.2, 1.9).applyMatrix4(F)); root.add(light);
  for (const [mat, list] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mat !== M.void; mesh.receiveShadow = true; root.add(mesh);
  }
  const colliders = [];
  for (const s of [-1, 1]) { colliders.push({ x: x + s * 2.95, z, r: 1.0 }); for (let k = 0; k < 5; k++) colliders.push({ x: x + s * (4.4 + k * 1.9), z: z - 0.4, r: 1.0 }); }
  for (let k = -2; k <= 2; k++) colliders.push({ x: x + k * 0.9, z: z - 0.2, r: 0.6 });
  return {
    x, z: z + 1.6, colliders,
    update(t) { light.intensity = 9 * (0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 6.3)); }
  };
}
