// 第 028 層「狼王舊巢」（第五階段，2026-12）【本計畫原創】：東北角岩壁腳的洞穴。
// 洞口在森林裡（CAVE），按 E 進洞——洞內是地圖外另一處獨立的空間（跟黑石要塞塔的大廳一樣），走到入口再按 E 回森林。
// 照本部「狼王舊巢草圖」：洞口往下約三十步到岔路廳；左邊（北）有水聲＝地下水池，右邊（南）是黑岩鋼礦脈（可敲礦），
// 往東再下一段是舊巢石室：腐爛的乾草床、骨頭、牆上數不清的爪痕、調查隊畫的紅色「×」與留下的手記（故事線索）。
// 洞室是帶雜訊的穹頂、通道是帶雜訊的管子（從內側看，BackSide），地面壓平；鐘乳石與石筍、蝙蝠群、滴水、礦脈的藍光。
// 走得到的範圍＝各洞室的圓＋通道的膠囊；地面高度在通道裡沿坡內插。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries, mergeVertices } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt as worldHeight, CAVE, registerLevel, setCaveSurface } from './world.js';
import { paintRock, pebbleGeometry, canvasTexture, woodTexture, clothTexture } from './paint.js';
import { T, at, boxG, prep } from './town.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 洞內空間的原點（地圖外，北邊 1400 m 是狼王大廳，這裡放在南邊 900 m）。洞內 +x＝往裡走。 */
export const CAVE_O = Object.freeze({ x: 0, z: 900, y: -20 });
// 節點：[x, z, 地面高, 洞室半徑（0＝只是通道轉折）, 穹頂高]
// 2026-12 試玩回饋「洞穴寬度要大一點」：整體放大——位置 ×1.3、洞室半徑 ×1.35、穹頂 ×1.25、通道半徑 2.3 → 3.4 m
const SP = 1.3, SR = 1.35, SH = 1.25;
const NODES0 = {
  mouth: [0, 0, 0, 3.4, 4.2],
  bend: [14, 2, -3, 0, 0],
  fork: [27, 0, -5.5, 6.0, 7.5],
  poolPass: [31, -13, -6.3, 0, 0],
  pool: [35, -26, -7, 7.8, 7],
  orePass: [33, 12, -6, 0, 0],
  ore: [39, 22, -6.4, 6.6, 6.5],
  deepPass: [42, 1, -8, 0, 0],
  den: [57, -3, -10, 9.5, 8.5]
};
const NODES = Object.fromEntries(Object.entries(NODES0).map(([k, [x, z, y, r, h]]) => [k, [x * SP, z * SP, y, r * SR, h * SH]]));
const LINKS = [['mouth', 'bend'], ['bend', 'fork'], ['fork', 'poolPass'], ['poolPass', 'pool'], ['fork', 'orePass'], ['orePass', 'ore'], ['fork', 'deepPass'], ['deepPass', 'den']];
const TUBE_R = 3.4;
const TUBE_LIFT = 1.7;                // 通道斷面中心離地多高（越大越高）
const WALL_MIN = 0.76;                // 雜訊推擠後牆面最近可到半徑的幾成（通道 1−0.16−0.08；洞室 1−0.18−0.05 ≈ 0.77）
const W = (n) => [CAVE_O.x + NODES[n][0], CAVE_O.z + NODES[n][1]];
const FY = (n) => CAVE_O.y + NODES[n][2];

// ---------------- 走得到的範圍與地面高度（純函式） ----------------
const rooms = Object.entries(NODES).filter(([, v]) => v[3] > 0).map(([k, v]) => ({ k, x: CAVE_O.x + v[0], z: CAVE_O.z + v[1], y: CAVE_O.y + v[2], r: v[3], h: v[4] }));
const segs = LINKS.map(([a, b]) => {
  const [ax, az] = W(a), [bx, bz] = W(b), ra = NODES[a][3], rb = NODES[b][3];
  return { a, b, ax, az, bx, bz, ya: FY(a), yb: FY(b), ra: ra * 0.75, rb: rb * 0.75, len: Math.hypot(bx - ax, bz - az) };
});
const BOUNDS = (() => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const r of rooms) { x0 = Math.min(x0, r.x - r.r); x1 = Math.max(x1, r.x + r.r); z0 = Math.min(z0, r.z - r.r); z1 = Math.max(z1, r.z + r.r); } return { x0: x0 - 4, x1: x1 + 4, z0: z0 - 4, z1: z1 + 4 }; })();
export const inCaveBox = (x, z) => x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1;
function segInfo(s, x, z) {
  const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (s.len * s.len)));
  return { t, d: Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) };
}
const segFloor = (s, t) => { const sl = t * s.len, u = Math.max(0, Math.min(1, (sl - s.ra) / Math.max(0.1, s.len - s.ra - s.rb))); return s.ya + (s.yb - s.ya) * (u * u * (3 - 2 * u)); };
/** 地面高度：洞室內是平的，通道沿坡內插（從洞室邊緣起算，接得上不會有台階）。 */
export function caveFloor(x, z) {
  if (!inCaveBox(x, z)) return null;
  for (const r of rooms) if (Math.hypot(x - r.x, z - r.z) < r.r * 0.75) return r.y;
  let best = null, bd = 1e9;
  for (const s of segs) { const { t, d } = segInfo(s, x, z); if (d < bd) { bd = d; best = segFloor(s, t); } }
  for (const r of rooms) if (Math.hypot(x - r.x, z - r.z) < r.r + 1) { const d = Math.hypot(x - r.x, z - r.z) - r.r * 0.75; if (d < bd) { bd = d; best = r.y; } }
  return best;
}
/** 走得到嗎（洞室圓內縮 1.1 m、通道膠囊半徑 TUBE_R − 1.1 m）。 */
export function caveWalkable(x, z, pad = 0) {
  if (!inCaveBox(x, z)) return false;
  for (const r of rooms) if (Math.hypot(x - r.x, z - r.z) < r.r - 1.1 - pad) return true;
  for (const s of segs) if (segInfo(s, x, z).d < TUBE_R - 1.1 - pad) return true;
  return false;
}
/** 相機位置安全嗎：在某個洞室的穹頂內，或某條通道的管壁內（都用最窄的牆面再內縮 0.5 m）。 */
function camInside(x, y, z) {
  if (!inCaveBox(x, z)) return false;
  for (const r of rooms) {
    const R = r.r * WALL_MIN - 0.5, d = Math.hypot(x - r.x, z - r.z);
    if (d < R && y > r.y + 0.3 && y < r.y + r.h * WALL_MIN * Math.sqrt(Math.max(0, 1 - (d / (r.r * WALL_MIN)) ** 2)) - 0.4) return true;
  }
  for (const s of segs) {
    const { t, d } = segInfo(s, x, z), R = TUBE_R * WALL_MIN - 0.5;
    if (d < R) { const f = segFloor(s, t), top = f + TUBE_LIFT + 1.1 * Math.sqrt(R * R - d * d); if (y > f + 0.3 && y < top - 0.2) return true; }
  }
  return false;
}

// ---------------- 貼圖 ----------------
const clawTexture = () => canvasTexture(256, 256, (c, w, h) => {
  const r = mulberry(31);
  for (let set = 0; set < 3; set++) {
    const ox = 30 + set * 70 + r() * 20, oy = 30 + r() * 60, a = -0.35 + r() * 0.3;
    for (let k = 0; k < 4; k++) {
      c.save(); c.translate(ox + k * 13, oy + k * 3); c.rotate(a);
      const g = c.createLinearGradient(-6, 0, 6, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(10,8,8,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-2, 0); c.quadraticCurveTo(-5, 70, 0, 150 + r() * 30); c.quadraticCurveTo(5, 70, 2, 0); c.fill();
      c.fillStyle = 'rgba(200,190,170,0.25)'; c.fillRect(3, 6, 1.5, 120);
      c.restore();
    }
  }
}, { repeat: false });
const crossTexture = () => canvasTexture(256, 256, (c) => {
  c.strokeStyle = 'rgba(150,20,14,0.92)'; c.lineCap = 'round';
  for (const [a, b, d, e] of [[40, 40, 216, 210], [210, 36, 46, 214]]) { c.lineWidth = 26; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); c.lineWidth = 8; c.strokeStyle = 'rgba(110,10,8,0.8)'; c.beginPath(); c.moveTo(a + 6, b + 10); c.lineTo(d - 4, e - 2); c.stroke(); c.strokeStyle = 'rgba(150,20,14,0.92)'; }
  for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(140,18,12,0.8)'; c.fillRect(60 + i * 18, 200 + (i % 3) * 8, 4, 20 + (i % 4) * 10); }   // 往下流的漆
}, { repeat: false });
const mouthTexture = () => canvasTexture(64, 128, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(0.8, '#06070a'); g.addColorStop(1, '#141210');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}, { repeat: false });

// ---------------- 幾何 ----------------
/** 從內側看的穹頂：二十面體細分、雜訊推擠、底下壓平成地面；挖掉通道穿過的地方。 */
function domeGeo(room, rand, holes) {
  const g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv');
  const p = g.attributes.position, v = new THREE.Vector3();
  const o = [rand() * 10, rand() * 10, rand() * 10];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 4.1 + o[0]) * Math.sin(v.y * 3.7 + o[1]) * Math.sin(v.z * 4.3 + o[2]) * 0.18 + Math.sin(v.x * 9 + v.z * 7 + o[0]) * 0.05;
    let x = v.x * room.r * (1 + n), y = v.y * room.h * (1 + n * 0.6), z = v.z * room.r * (1 + n);
    if (y < 0) y = Math.max(y, -0.3) * 0.3;                         // 地面：壓平，留一點起伏
    p.setXYZ(i, x, y, z);
  }
  let out = g.index ? g.toNonIndexed() : g;
  const q = out.attributes.position, keep = [];
  for (let i = 0; i < q.count; i += 3) {
    const cx = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3 + room.x, cy = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, cz = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3 + room.z;
    if (cy > 0.05 && holes.some((s) => { const { t, d } = segInfo(s, cx, cz); return t > 0.02 && t < 0.98 && d < TUBE_R * 0.95 && cy < TUBE_R * 1.1 + TUBE_LIFT + 0.6 && Math.hypot(cx - room.x, cz - room.z) > room.r * 0.55; })) continue;   // 牆上挖洞，地面留著
    keep.push(i);
  }
  const pos = new Float32Array(keep.length * 9);
  keep.forEach((i, k) => { for (let j = 0; j < 3; j++) { pos[k * 9 + j * 3] = q.getX(i + j); pos[k * 9 + j * 3 + 1] = q.getY(i + j); pos[k * 9 + j * 3 + 2] = q.getZ(i + j); } });
  out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.translate(room.x, room.y, room.z);
  return out;
}
/** 通道：沿線段的管子，雜訊推擠、底部壓平沿坡；伸進洞室的部分挖掉。 */
function tubeGeo(s, rand) {
  const RS = 16, LS = Math.max(4, Math.ceil(s.len / 1.2));
  const pos = [], idx = [];
  const dx = (s.bx - s.ax) / s.len, dz = (s.bz - s.az) / s.len, nx = -dz, nz = dx;
  const o = rand() * 10;
  for (let j = 0; j <= LS; j++) {
    const t = j / LS, fy = segFloor(s, t), cx = s.ax + (s.bx - s.ax) * t, cz = s.az + (s.bz - s.az) * t;
    for (let i = 0; i <= RS; i++) {
      const a = (i / RS) * Math.PI * 2, n = 1 + 0.16 * Math.sin(a * 3 + t * 9 + o) + 0.08 * Math.sin(a * 7 - t * 17);
      const r = TUBE_R * n;
      let y = Math.sin(a) * r * 1.1 + TUBE_LIFT;
      if (y < 0) y = y * 0.15 - 0.04;
      pos.push(cx + nx * Math.cos(a) * r, fy + y, cz + nz * Math.cos(a) * r);
    }
  }
  for (let j = 0; j < LS; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i, b = a + RS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g = g.toNonIndexed();
  const q = g.attributes.position, keep = [];
  for (let i = 0; i < q.count; i += 3) {
    const cx = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, cz = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3;
    if (rooms.some((r) => Math.hypot(cx - r.x, cz - r.z) < r.r * 0.72)) continue;
    keep.push(i);
  }
  const out = new Float32Array(keep.length * 9);
  keep.forEach((i, k) => { for (let j = 0; j < 9; j++) out[k * 9 + j] = q.array[i * 3 + j]; });
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return r;
}

export function buildCave(scene, { colliders = [], uTime = { value: 0 } } = {}) {
  const rand = mulberry(7128);
  const root = new THREE.Group(); root.name = 'cave'; scene.add(root);
  const updaters = [];
  // 洞內岩面：暗玄武岩＋苔、地面潮濕；頂點色在地面附近壓暗
  const rockMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x4e5458, roughness: 0.74, side: THREE.BackSide, vertexColors: true }), { scale: 0.55, moss: 0.25, mossFrom: 0.7, mossColor: 0x34422a, wet: 0.9 });
  // 背後一層黑殼：穹頂與通道接縫的小縫看出去是黑的（不是天空）
  const back = new THREE.Mesh(new THREE.SphereGeometry(90, 16, 10), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, fog: false }));
  back.position.set(CAVE_O.x + 30, CAVE_O.y, CAVE_O.z); root.add(back);
  const shell = [];
  for (const room of rooms) shell.push(domeGeo(room, rand, segs.filter((s) => s.a === room.k || s.b === room.k)));
  for (const s of segs) shell.push(tubeGeo(s, rand));
  const caveGeo = mergeVertices(mergeGeometries(shell), 0.02);
  caveGeo.computeVertexNormals();
  { const p = caveGeo.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const f = caveFloor(p.getX(i), p.getZ(i)) ?? p.getY(i); const k = Math.min(1, Math.max(0, (p.getY(i) - f) / 3)); const c = 0.55 + 0.45 * k; col[i * 3] = c; col[i * 3 + 1] = c * 0.97; col[i * 3 + 2] = c * 0.94; } caveGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const cave = new THREE.Mesh(caveGeo, rockMat); cave.receiveShadow = true; root.add(cave);

  // 鐘乳石與石筍（實例化圓錐，帶一點彎）
  const stoneMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.55 }), { scale: 0.5, moss: 0.1, wet: 1 });
  const coneG = new THREE.ConeGeometry(1, 1, 7, 3); coneG.translate(0, 0.5, 0);
  { const p = coneG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + 0.15 * Math.sin(y * 9))); p.setZ(i, p.getZ(i) * (1 + 0.15 * Math.cos(y * 7))); } coneG.computeVertexNormals(); }
  const tips = [];
  for (const room of rooms) {
    const n = Math.round(room.r * 3.2);
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.283, d = Math.sqrt(rand()) * room.r * 0.8, x = room.x + Math.cos(a) * d, z = room.z + Math.sin(a) * d;
      const ceil = room.y + room.h * Math.sqrt(Math.max(0, 1 - (d / room.r) ** 2)) * 0.95;
      const len = Math.min(room.h * 0.22, 0.4 + rand() * 1.6), w = 0.08 + rand() * 0.18;
      tips.push([x, ceil + 0.2, z, w, -len]);                       // 鐘乳石（往下）
      if (rand() < 0.45 && d > room.r * 0.45 && room.k !== 'mouth') { const l2 = 0.3 + rand() * 1.4; tips.push([x + (rand() - 0.5) * 0.4, room.y - 0.05, z + (rand() - 0.5) * 0.4, w * 1.4, l2]); if (l2 > 0.8) colliders.push({ x, z, r: w * 1.4 + 0.2 }); }
    }
  }
  const tipIm = new THREE.InstancedMesh(coneG, stoneMat, tips.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  tips.forEach(([x, y, z, w, l], i) => { tipIm.setMatrixAt(i, m4.compose(V(x, y, z), q.setFromEuler(e.set(l < 0 ? Math.PI : 0, rand() * 6, (rand() - 0.5) * 0.15)), V(w, Math.abs(l), w))); });
  tipIm.castShadow = true; root.add(tipIm);

  // 散落的落石
  const pebble = pebbleGeometry(1, 3, 0.3, 0.7);
  const rocks = [];
  for (const room of rooms) for (let i = 0; i < room.r * 2; i++) { const a = rand() * 6.283, d = room.r * (0.55 + rand() * 0.35); rocks.push([room.x + Math.cos(a) * d, room.y, room.z + Math.sin(a) * d, 0.2 + rand() * 0.6]); }
  const rockIm = new THREE.InstancedMesh(pebble, stoneMat, rocks.length);
  rocks.forEach(([x, y, z, r], i) => rockIm.setMatrixAt(i, m4.compose(V(x, y + r * 0.2, z), q.setFromEuler(e.set(rand(), rand() * 6, rand())), V(r * 1.3, r * 0.8, r))));
  root.add(rockIm);

  // ---------- 地下水池（左／北） ----------
  const P = rooms.find((r) => r.k === 'pool');
  const poolC = V(P.x + 1.5, P.y + 0.08, P.z - 1.5);
  {
    const wg = new THREE.CircleGeometry(4.6, 40); wg.rotateX(-Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({ color: 0x0e2228, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.9, emissive: 0x06181e });
    wm.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;\nuniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float rr = sin(length(vP - vec2(1.2, 0.8)) * 7.0 - uTime * 2.2) * exp(-length(vP - vec2(1.2, 0.8)) * 0.5) + 0.6 * sin(length(vP + vec2(1.5, 0.4)) * 6.0 - uTime * 1.7) * exp(-length(vP + vec2(1.5, 0.4)) * 0.6);
          normal = normalize(normal + vec3(rr * 0.05, 0.0, rr * 0.04));`);
    };
    const w = new THREE.Mesh(wg, wm); w.position.copy(poolC); root.add(w);
    colliders.push({ x: poolC.x, z: poolC.z, r: 4.3 });
    // 水池邊的石灰華台階
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr = 4.7 + rand() * 0.4; const g = pebbleGeometry(1, 40 + k, 0.2, 0.4); const mm = new THREE.Mesh(g, stoneMat); mm.position.set(poolC.x + Math.cos(a) * rr, P.y + 0.05, poolC.z + Math.sin(a) * rr); mm.scale.set(1.1, 0.35, 0.7); mm.rotation.y = a; root.add(mm); }
  }
  // 滴水：從鐘乳石尖落下的水滴（重複播放的小線段）
  const drips = [];
  {
    const dm = new THREE.MeshBasicMaterial({ color: 0xa8d0e0, transparent: true, opacity: 0.7 });
    const dg = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 4);
    const src = tips.filter((t) => t[4] < 0 && Math.hypot(t[0] - poolC.x, t[2] - poolC.z) < 4.2).slice(0, 5);
    for (const [x, y, z, , l] of src) { const d = new THREE.Mesh(dg, dm); d.userData = { x, z, top: y + l, bottom: P.y + 0.1, ph: rand() * 3 }; root.add(d); drips.push(d); }
    updaters.push((t) => { for (const d of drips) { const u = ((t + d.userData.ph) % 2.6) / 0.7; d.visible = u < 1; d.position.set(d.userData.x, d.userData.top - (d.userData.top - d.userData.bottom) * u * u, d.userData.z); } });
  }

  // ---------- 黑岩鋼礦脈（右／南）：可敲礦 ----------
  const O = rooms.find((r) => r.k === 'ore');
  const oreMat = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.25, metalness: 0.85, emissive: 0x18406a, emissiveIntensity: 0.9 });
  const gathers = [];
  for (const [a, rr] of [[0.6, 0.78], [2.5, 0.8], [4.4, 0.74]]) {
    const x = O.x + Math.cos(a) * O.r * rr, z = O.z + Math.sin(a) * O.r * rr;
    const g = new THREE.Group();
    const base = new THREE.Mesh(pebbleGeometry(1, 77, 0.3, 0.8), stoneMat); base.scale.set(1.2, 1.0, 0.9); base.position.y = 0.5; g.add(base);
    const full = new THREE.Group();
    for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 + rand() * 0.18, 0), oreMat); c.position.set((rand() - 0.5) * 1.2, 0.5 + rand() * 0.9, (rand() - 0.3) * 0.8); c.scale.y = 1.8 + rand(); c.rotation.set(rand() - 0.5, rand() * 6, rand() - 0.5); full.add(c); }
    g.add(full);
    g.position.set(x, O.y, z); g.rotation.y = Math.atan2(O.x - x, O.z - z);
    root.add(g);
    colliders.push({ x, z, r: 0.9 });
    const dx = O.x - x, dz = O.z - z, d = Math.hypot(dx, dz);
    gathers.push({ kind: 'iron', cave: true, label: '黑岩鋼礦脈', x: x + dx / d * 1.5, z: z + dz / d * 1.5, full, readyAt: 0, setFull(on) { full.visible = on; } });
  }
  const oreLight = new THREE.PointLight(0x5aa0ff, 6, 14, 1.6); oreLight.position.set(O.x, O.y + 2.2, O.z); root.add(oreLight);

  // ---------- 舊巢石室（最深處） ----------
  const D = rooms.find((r) => r.k === 'den');
  const note = { x: D.x + 5.2, z: D.z + 3.0 };
  {
    const B = new Map(); const put = (mat, g, M) => { const gg = prep(g); gg.applyMatrix4(M); if (!B.has(mat)) B.set(mat, []); B.get(mat).push(gg); };
    const bone = new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.7 });
    const straw = new THREE.MeshStandardMaterial({ color: 0x4a4030, roughness: 1 });
    const fur = new THREE.MeshStandardMaterial({ color: 0x1e1c1c, roughness: 1 });
    const leather = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0x6a4a2a, roughness: 0.9 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xd8cca8, roughness: 0.9 });
    const F = T(D.x - 1.5, D.y, D.z - 1, 0.3);
    // 乾草床：大片壓平的草墊與黑色獸毛團
    const bed = new THREE.CylinderGeometry(3.4, 3.8, 0.22, 18, 1); bed.translate(0, 0.1, 0);
    { const p = bed.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.12 * Math.sin(a * 5) + 0.06 * Math.sin(a * 11); p.setX(i, p.getX(i) * k * 1.25); p.setZ(i, p.getZ(i) * k); } }
    put(straw, bed, F);
    for (let k = 0; k < 16; k++) { const a = rand() * 6.283, d = rand() * 3; put(fur, pebbleGeometry(1, 90 + k, 0.4, 0.4), at(F, Math.cos(a) * d * 1.2, 0.3, Math.sin(a) * d, rand() * 6, 0, 0, 0.35 + rand() * 0.3, 0.18, 0.25 + rand() * 0.2)); }
    // 骨頭：長骨、肋骨、頭骨（車削）
    for (let k = 0; k < 18; k++) {
      const a = rand() * 6.283, d = 2.5 + rand() * 4.5, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const L = 0.4 + rand() * 0.6, M = at(F, x, 0.05, z, rand() * 6), g = new THREE.CylinderGeometry(0.035, 0.035, L, 5); g.rotateZ(Math.PI / 2);
      put(bone, g, M);
      for (const e of [-1, 1]) put(bone, new THREE.SphereGeometry(0.055, 6, 4), M.clone().multiply(T(e * L / 2, 0, 0, 0, 0, 0, 1.2, 0.8, 1)));   // 兩頭的關節
    }
    for (let k = 0; k < 7; k++) { const g = new THREE.TorusGeometry(0.45, 0.03, 4, 10, Math.PI * 0.9); put(bone, g, at(F, 4 + k * 0.18, 0.02, -2.4, 0, 0, Math.PI / 2 + 0.2)); }   // 一副肋骨
    const skullG = new THREE.LatheGeometry([[0, 0], [0.12, 0.02], [0.2, 0.12], [0.18, 0.26], [0.1, 0.34], [0, 0.36]].map(([a, b]) => new THREE.Vector2(a, b)), 9);
    skullG.rotateX(Math.PI / 2); skullG.scale(1, 0.8, 1.6);
    put(bone, skullG, at(F, -3.8, 0.12, 2.2, 0.7)); put(bone, skullG, at(F, 3.2, 0.1, 3.6, -1.9));
    // 調查隊留下的東西：皮背包、攤開的手記、插在地上的短木樁與紅布條
    const N = T(note.x, D.y, note.z, -2.2);
    put(leather, new THREE.LatheGeometry([[0, 0], [0.22, 0.02], [0.26, 0.2], [0.22, 0.42], [0.08, 0.5], [0, 0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 8), at(N, -0.5, 0, 0.2, 0, 0, 0, 1, 1, 0.7));
    put(paper, boxG(0.42, 0.02, 0.3), at(N, 0.2, 0.03, 0, 0.3));
    put(paper, boxG(0.4, 0.02, 0.3), at(N, 0.32, 0.04, 0.08, -0.4));
    put(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x6a5038 }), new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6), at(N, 0.8, 0.55, -0.4));
    put(new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.9, side: THREE.DoubleSide }), new THREE.PlaneGeometry(0.12, 0.5), at(N, 0.86, 0.8, -0.4, 0.4, 0, 0.3));
    for (const [mat, list] of B) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }
    colliders.push({ x: D.x - 1.5, z: D.z - 1, r: 2.8 });
    // 牆上的爪痕（多組）與紅色「×」
    const clawMat = new THREE.MeshBasicMaterial({ map: clawTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const crossMat = new THREE.MeshBasicMaterial({ map: crossTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: 0xb0a0a0 });
    const wallAt = (a, y, s, mat) => {
      const d = D.r * 0.93, x = D.x + Math.cos(a) * d, z = D.z + Math.sin(a) * d;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat); pl.position.set(x, D.y + y, z); pl.lookAt(D.x, D.y + y, D.z); root.add(pl);
    };
    for (let k = 0; k < 9; k++) wallAt(k / 9 * 6.283 + rand() * 0.3, 1.2 + rand() * 1.8, 1.6 + rand() * 0.9, clawMat);
    wallAt(0.5, 1.8, 1.4, crossMat);
    const denLight = new THREE.PointLight(0xff9a5a, 3, 12, 1.8); denLight.position.set(note.x, D.y + 1.4, note.z); root.add(denLight);   // 背包旁的油燈（調查隊留下、還有一點油）
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff8a30, emissiveIntensity: 2 }));
    lamp.position.set(note.x - 0.3, D.y + 0.1, note.z + 0.45); root.add(lamp);
    updaters.push((t) => { denLight.intensity = 2.6 + Math.sin(t * 7) * 0.25 + Math.sin(t * 13.1) * 0.15; });
  }

  // ---------- 入口：往外的天光 ----------
  const M0 = rooms.find((r) => r.k === 'mouth');
  const exitAt = { x: M0.x - 1.4, z: M0.z };
  {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ color: 0xd8e8f0, fog: false }));
    glow.position.set(M0.x - M0.r * 0.95, M0.y + 1.7, M0.z); glow.rotation.y = Math.PI / 2; root.add(glow);
    const day = new THREE.PointLight(0xc8d8e0, 10, 16, 1.4); day.position.set(M0.x - 1, M0.y + 2.4, M0.z); root.add(day);
    updaters.push((t, ctx) => { const k = (1 - (ctx.night || 0) * 0.85) * (1 - 0.5 * (ctx.stormAmt || 0)); glow.material.color.setRGB(0.85 * k + 0.05, 0.9 * k + 0.05, 0.95 * k + 0.08); day.intensity = 10 * k; });
  }

  // ---------- 蝙蝠：岔路廳與舊巢頂上繞圈，有人走近就散開 ----------
  const bats = [];
  {
    const bm = new THREE.MeshStandardMaterial({ color: 0x1a1618, roughness: 0.9, side: THREE.DoubleSide });
    const body = new THREE.ConeGeometry(0.05, 0.16, 5); body.rotateX(Math.PI / 2);
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.05, 0.28, 0, 0.02, 0.22, 0, -0.08, 0, 0, 0.05, 0.22, 0, -0.08, 0.06, 0, -0.06], 3)); wing.computeVertexNormals();
    for (const k of ['fork', 'den', 'pool']) {
      const R = rooms.find((r) => r.k === k);
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group(); g.add(new THREE.Mesh(body, bm));
        const wl = new THREE.Mesh(wing, bm), wr = new THREE.Mesh(wing, bm); wr.scale.x = -1; g.add(wl, wr);
        g.userData = { R, a: rand() * 6.28, r: R.r * (0.3 + rand() * 0.4), h: R.h * (0.55 + rand() * 0.25), sp: 0.6 + rand() * 0.5, wl, wr, ph: rand() * 6 };
        root.add(g); bats.push(g);
      }
    }
    updaters.push((t, ctx) => {
      for (const b of bats) {
        const u = b.userData, near = Math.hypot(ctx.px - u.R.x, ctx.pz - u.R.z) < u.R.r + 2;
        u.a += (near ? u.sp * 2.4 : u.sp * 0.6) * (ctx.dt || 0.016);
        const rr = u.r * (near ? 1.25 : 1), y = u.R.y + u.h + Math.sin(t * 2 + u.ph) * 0.4;
        b.position.set(u.R.x + Math.cos(u.a) * rr, y, u.R.z + Math.sin(u.a) * rr);
        b.rotation.y = -u.a;
        const f = Math.sin(t * (near ? 30 : 18) + u.ph) * 0.9; u.wl.rotation.z = f; u.wr.rotation.z = -f;
      }
    });
  }

  // 跟著玩家的手提燈光（洞裡不然太暗）
  const lantern = new THREE.PointLight(0xffe0bc, 0, 13, 1.5); root.add(lantern);

  registerLevel({ heightAt: (x, z) => caveFloor(x, z) });
  setCaveSurface((x, z) => inCaveBox(x, z));
  root.visible = false;

  // ---------- 森林裡的洞口（岩壁、黑暗的開口、爪痕、樹根） ----------
  const mouthOut = { x: CAVE[0] - 3.2, z: CAVE[1] };   // 洞口前站的位置（西側）
  {
    const outRock = paintRock(new THREE.MeshStandardMaterial({ color: 0x5e5a56, roughness: 0.85 }), { scale: 0.15, moss: 1, mossFrom: 0.35, mossColor: 0x4a5a2a, wet: 0.3 });
    const [cx, cz] = CAVE, gy = worldHeight(cx, cz);
    const F = T(cx, gy, cz, -Math.PI / 2);   // 局部 +z 朝西（洞口面向小徑）
    const B = [];
    // 拱：兩側大石柱＋頂上橫石，後面一圈堆疊的岩塊
    const rk = (lx, ly, lz, sx, sy, sz, seed, ry = 0) => { const g = pebbleGeometry(2, seed, 0.16, 0.95); g.applyMatrix4(at(F, lx, ly, lz, ry, 0, 0, sx, sy, sz)); B.push(prep(g)); };
    rk(-3.5, 1.7, 0, 1.15, 2.6, 1.5, 11, 0.1); rk(3.5, 1.6, 0, 1.2, 2.5, 1.6, 12, -0.1);   // 兩側石柱（開口約 4 m 寬）
    rk(0, 4.9, -0.2, 4.4, 1.2, 1.9, 13);                                                     // 頂上的橫石
    rk(-5.6, 1.4, -1.2, 1.8, 2.0, 2.0, 14, 0.5); rk(5.6, 1.3, -1.2, 1.9, 1.9, 2.1, 15, -0.4);
    for (let k = 0; k < 12; k++) { const a = (k / 11 - 0.5) * 2.4, r = 6.5 + rand() * 1.6; rk(Math.sin(a) * r, 1.5 + rand() * 4, -Math.cos(a) * r * 0.5 - 6.2, 2 + rand() * 1.4, 1.8 + rand() * 1.4, 2 + rand() * 1.2, 20 + k, rand() * 6); }
    for (let k = 0; k < 7; k++) rk((rand() - 0.5) * 10, 6 + rand() * 2, -4 - rand() * 4, 2.6, 1.7, 2.6, 40 + k, rand() * 6);
    const m = new THREE.Mesh(mergeGeometries(B), outRock); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    // 黑暗的開口：往內的短管（BackSide）＋最裡面的黑幕
    const stub = new THREE.CylinderGeometry(2.1, 2.0, 6, 14, 1, true); stub.rotateX(Math.PI / 2); stub.scale(1, 1.2, 1);
    const sm = new THREE.Mesh(stub, new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 1, side: THREE.BackSide })); sm.applyMatrix4(at(F, 0, 1.9, -2.6)); scene.add(sm);
    const black = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.2), new THREE.MeshBasicMaterial({ map: mouthTexture(), fog: false })); black.applyMatrix4(at(F, 0, 1.9, -5.4)); scene.add(black);
    // 洞口上方的爪痕
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: clawTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    cm.applyMatrix4(at(F, 2.9, 2.4, 1.45, -0.35)); scene.add(cm);
    for (const lx of [-3.6, -2.2, 0, 2.2, 3.6]) colliders.push({ ...(() => { const p = V(lx, 0, lx === 0 ? -2.4 : -0.6).applyMatrix4(F); return { x: p.x, z: p.z }; })(), r: 1.3 });
    for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.4, p = V(Math.sin(a) * 6, 0, -Math.cos(a) * 3.6 - 1.5).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r: 2.4 }); }
  }

  let inside = false;
  return {
    root, gathers, note, exitAt, mouthOut,
    get inside() { return inside; },
    /** 進洞／出洞：切換顯示（洞內在地圖外，平常不畫）。 */
    setInside(on) { inside = on; root.visible = on; lantern.intensity = on ? 7 : 0; },
    entryPoint: { x: M0.x + 1.4, z: M0.z, heading: Math.PI / 2 },
    nearMouth: (x, z) => Math.hypot(x - mouthOut.x, z - mouthOut.z) < 3.2,
    nearExit: (x, z) => inside && Math.hypot(x - exitAt.x, z - exitAt.z) < 2.2,
    nearNote: (x, z) => inside && Math.hypot(x - note.x, z - note.z) < 2.4,
    walkable: caveWalkable,
    /** 出界就推回最近的洞室圓／通道膠囊邊上（貼著牆滑，不會卡住）。 */
    clamp(x, z, ox, oz) {
      if (caveWalkable(x, z)) return [x, z];
      let best = [ox, oz], bd = 1e9;
      for (const r of rooms) { const R = r.r - 1.15, dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz) || 1, q = [r.x + dx / d * R, r.z + dz / d * R], e = Math.hypot(q[0] - x, q[1] - z); if (e < bd) { bd = e; best = q; } }
      for (const s of segs) { const { t } = segInfo(s, x, z), px = s.ax + (s.bx - s.ax) * t, pz = s.az + (s.bz - s.az) * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1, R = TUBE_R - 1.15, q = [px + dx / d * Math.min(d, R), pz + dz / d * Math.min(d, R)], e = Math.hypot(q[0] - x, q[1] - z); if (e < bd) { bd = e; best = q; } }
      return bd < 1.5 && caveWalkable(best[0], best[1]) ? best : [ox, oz];
    },
    /** 相機：從頭部往相機方向退，退到牆或頂之前停下。 */
    camClamp(px, py, pz, cx, cy, cz) {
      // 相機必須在「雜訊推擠後最窄的牆」之內再留 0.5 m（近裁面與鏡頭寬度），否則會看穿岩壁、看到洞外
      let k = 1;
      for (let i = 0; i < 16; i++) { const x = px + (cx - px) * k, z = pz + (cz - pz) * k, y = py + (cy - py) * k; if (camInside(x, y, z)) break; k *= 0.85; }
      return [px + (cx - px) * k, py + (cy - py) * k, pz + (cz - pz) * k];
    },
    update(t, ctx) {
      if (!inside) return;
      lantern.position.set(ctx.px, ctx.py + 2.2, ctx.pz);
      for (const u of updaters) u(t, ctx);
    }
  };
}
