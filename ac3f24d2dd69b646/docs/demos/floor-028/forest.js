// 第 028 層「針葉人狼森林」（第四階段，2026-12）【本計畫原創】：東側往外延伸的林地。
// 雲杉在 scenery.js（同一套針葉樹冠，往東種滿）；這裡補上讓森林有變化的東西：
// 高瘦的赤松、林緣與空地邊的白樺、枯立木（夜裡貓頭鷹停在上面）、蕨叢、菇、苔石、倒木與樹樁；
// 林間空地（野花草叢、夜裡的螢火蟲）、溪水源頭的水潭（蘆葦、睡蓮葉）、燒炭人的炭窯（土窯冒煙、柴堆、小屋）、
// 倒下的老杉（巨大樹幹與翻起的根盤）、林間小徑的路牌與爪痕標記、白天從樹冠縫隙落下的光柱。
// 全部程序化；樹、蕨、菇、石用 InstancedMesh，地標零件依材質合併。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, distToPolyline, noise2, FOREST, POND, POND_LEVEL, GLADE, KILN, CAVE, OLD_TREE, TRAIL, STREAM, WATER_HALF_W, forestClear, forestK } from './world.js';
import { paintRock, barkTexture, ringTexture, needleTexture, fernTexture, woodTexture, clothTexture, blobTexture, pebbleGeometry, canvasTexture } from './paint.js';
import { addSway } from './art.js';
import { Q } from './quality.js';
import { T, at, boxG, prep } from './town.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------- 貼圖 ----------------
const birchBark = () => canvasTexture(128, 512, (c, w, h) => {
  const r = mulberry(77);
  c.fillStyle = '#e4e0d4'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${150 + r() * 60},${150 + r() * 50},${140 + r() * 40},0.25)`; c.fillRect(r() * w, r() * h, 2 + r() * 6, 1); }
  for (let i = 0; i < 46; i++) {                       // 橫向的黑色皮孔與裂紋
    const y = r() * h, x = r() * w, l = 8 + r() * 40;
    c.fillStyle = `rgba(20,18,16,${0.55 + r() * 0.4})`; c.beginPath(); c.ellipse(x, y, l / 2, 1.2 + r() * 2.5, 0, 0, 7); c.fill();
  }
  for (let i = 0; i < 6; i++) { const y = r() * h; c.fillStyle = 'rgba(30,26,22,0.8)'; c.beginPath(); c.moveTo(r() * w * 0.3, y); c.lineTo(w * 0.5, y - 10 - r() * 10); c.lineTo(w * 0.7 + r() * 30, y); c.closePath(); c.fill(); }
});
const leafClump = (seed, warm) => canvasTexture(256, 256, (c) => {
  const r = mulberry(seed);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 300; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.9;
    c.save(); c.translate(x, y); c.rotate(r() * 6.283);
    const L = 7 + r() * 6;
    c.fillStyle = pass ? `hsl(${(warm ? 62 : 82) + r() * 22},${45 + r() * 20}%,${36 + r() * 18}%)` : `hsl(${92 + r() * 18},${35 + r() * 15}%,${22 + r() * 10}%)`;
    c.beginPath(); c.ellipse(0, 0, L, L * 0.6, 0, 0, 7); c.fill(); c.restore();
  }
}, { repeat: false });
const meadowTexture = () => canvasTexture(256, 256, (c, w, h) => {
  const r = mulberry(515);
  for (let i = 0; i < 140; i++) {                       // 草葉
    const x = 20 + r() * 216, top = 40 + r() * 150;
    c.strokeStyle = `hsl(${78 + r() * 30},${40 + r() * 20}%,${26 + r() * 22}%)`; c.lineWidth = 1.5 + r() * 2;
    c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + (r() - 0.5) * 30, (h + top) / 2, x + (r() - 0.5) * 40, top); c.stroke();
  }
  const cols = ['#f3efe2', '#f5d24a', '#c78ad8', '#e86a6a', '#8fb2f0'];
  for (let i = 0; i < 26; i++) {                        // 小花
    const x = 24 + r() * 208, y = 50 + r() * 120, col = cols[Math.floor(r() * cols.length)], s = 3 + r() * 3;
    c.strokeStyle = '#4d6a2a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 8, h); c.stroke();
    c.fillStyle = col; for (let k = 0; k < 5; k++) { const b = k / 5 * 6.283; c.beginPath(); c.arc(x + Math.cos(b) * s, y + Math.sin(b) * s, s * 0.75, 0, 7); c.fill(); }
    c.fillStyle = '#e0a020'; c.beginPath(); c.arc(x, y, s * 0.5, 0, 7); c.fill();
  }
}, { repeat: false });
const reedTexture = () => canvasTexture(128, 256, (c, w, h) => {
  const r = mulberry(919);
  for (let i = 0; i < 26; i++) {
    const x = 10 + r() * 108, top = 10 + r() * 90;
    c.strokeStyle = `hsl(${60 + r() * 25},${30 + r() * 20}%,${30 + r() * 18}%)`; c.lineWidth = 2 + r() * 2;
    c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + (r() - 0.5) * 14, (h + top) / 2, x + (r() - 0.5) * 22, top); c.stroke();
    if (r() < 0.35) { c.fillStyle = '#5a3a20'; c.beginPath(); c.ellipse(x + (r() - 0.5) * 6, top + 22, 3.5, 14, 0, 0, 7); c.fill(); }   // 香蒲的穗
  }
}, { repeat: false });
const signTexture = (lines, w = 512, h = 256) => canvasTexture(w, h, (c) => {
  c.fillStyle = '#6b4a2c'; c.fillRect(0, 0, w, h);
  const r = mulberry(lines[0].length * 31);
  for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(40,24,10,${0.15 + r() * 0.25})`; c.lineWidth = 1 + r() * 2; const y = r() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w / 3, y + (r() - 0.5) * 12, w * 2 / 3, y + (r() - 0.5) * 12, w, y + (r() - 0.5) * 8); c.stroke(); }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach(([t, size, col], i) => {
    c.font = `bold ${size}px "Noto Serif TC","PMingLiU",serif`;
    const y = h / (lines.length + 1) * (i + 1);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(t, w / 2 + 2, y + 2);
    c.fillStyle = col || '#efe3c4'; c.fillText(t, w / 2, y);
  });
  c.strokeStyle = '#2e1e10'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
}, { repeat: false });
const rayTexture = () => canvasTexture(64, 256, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,240,200,0)'); g.addColorStop(0.25, 'rgba(255,240,200,0.9)'); g.addColorStop(1, 'rgba(255,240,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const g2 = c.createLinearGradient(0, 0, w, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, w, h);
}, { repeat: false });

// ---------------- 幾何 ----------------
/** 一層下垂的針葉枝層（同 scenery.js 的雲杉做法；R＝半徑、y0＝枝層底、hgt＝高）。 */
function tierGeo(R, y0, hgt, seg, rot, ox = 0, oz = 0) {
  const pos = [], uv = [], idx = [];
  pos.push(ox, y0 + hgt, oz); uv.push(0.5, 0.5);
  for (const [rr, yy] of [[0.5, y0 + hgt * 0.42], [1, y0 - 0.25]]) for (let j = 0; j < seg; j++) {
    const a = (j / seg) * 6.283 + rot, jag = 1 + 0.1 * Math.sin(j * 5.3 + rot * 3);
    pos.push(ox + Math.cos(a) * R * rr * jag, yy - (rr === 1 ? 0.1 * Math.sin(j * 2.1 + rot) : 0), oz + Math.sin(a) * R * rr * jag);
    uv.push(0.5 + Math.cos(a - rot) * rr * 0.5, 0.5 + Math.sin(a - rot) * rr * 0.5);
  }
  for (let j = 0; j < seg; j++) { const j1 = (j + 1) % seg; idx.push(0, 1 + j1, 1 + j, 1 + j, 1 + j1, 1 + seg + j, 1 + j1, 1 + seg + j1, 1 + seg + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g.toNonIndexed();
}
/** 赤松：光禿的高樹幹，樹冠是頂上幾團扁平的針葉。 */
function pineGeos() {
  const r = mulberry(4401), pads = [];
  const pad = (y, R, ox, oz) => { pads.push(tierGeo(R, y, 0.7, 14, r() * 6, ox, oz)); pads.push(tierGeo(R * 0.65, y + 0.55, 0.6, 12, r() * 6, ox, oz)); };
  pad(10.6, 1.9, 0, 0); pad(9.6, 1.6, 1.3, 0.4); pad(9.2, 1.5, -1.1, 0.7); pad(8.6, 1.4, 0.2, -1.3); pad(11.4, 1.3, -0.4, -0.3);
  const crown = mergeGeometries(pads); crown.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.13, 0.3, 11.4, 8); trunk.translate(0, 5.7, 0);
  const b1 = new THREE.CylinderGeometry(0.05, 0.09, 1.8, 5); b1.rotateZ(1.0); b1.translate(0.7, 9.4, 0.2);
  const b2 = new THREE.CylinderGeometry(0.05, 0.09, 1.6, 5); b2.rotateZ(-1.0); b2.rotateY(0.6); b2.translate(-0.6, 8.9, 0.4);
  const b3 = new THREE.CylinderGeometry(0.05, 0.08, 1.5, 5); b3.rotateX(1.0); b3.translate(0.1, 8.6, -0.6);
  const stem = mergeGeometries([trunk, b1, b2, b3].map((g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 5); return prep(g); }));
  return { crown, stem };
}
/** 白樺：細長白幹、上半段幾根斜枝，樹冠是一團團交叉的葉片卡。 */
function birchGeos() {
  const r = mulberry(5150);
  const trunk = new THREE.CylinderGeometry(0.09, 0.2, 8.5, 8); trunk.translate(0, 4.25, 0);
  const parts = [trunk];
  for (let k = 0; k < 5; k++) { const b = new THREE.CylinderGeometry(0.03, 0.06, 2.2, 5); b.translate(0, 1.1, 0); b.rotateZ(0.7 + r() * 0.3); b.rotateY(k * 1.3); b.translate(0, 4.6 + k * 0.6, 0); parts.push(b); }
  const stem = mergeGeometries(parts.map((g) => prep(g)));
  const cards = [];
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, d = k === 0 ? 0 : 0.9 + r() * 0.9, y = 5.6 + r() * 3.4, s = 1.7 + r() * 1.0;
    for (let q = 0; q < 3; q++) { const p = new THREE.PlaneGeometry(s, s); p.rotateY(q * Math.PI / 3 + r()); p.rotateX((r() - 0.5) * 0.5); p.translate(Math.cos(a) * d, y, Math.sin(a) * d); cards.push(p); }
  }
  const crown = mergeGeometries(cards); crown.computeVertexNormals();
  return { stem, crown };
}
/** 枯立木：斷頂的灰白樹幹與幾根斷枝。 */
function snagGeo() {
  const r = mulberry(6060);
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 7.5, 8, 4); trunk.translate(0, 3.75, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 7.4) p.setY(i, 7.5 - 1.1 * Math.max(0, Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 2 + 1)));   // 斷口參差
  const parts = [trunk];
  for (let k = 0; k < 4; k++) { const b = new THREE.CylinderGeometry(0.03, 0.07, 1 + r() * 1.2, 5); b.translate(0, 0.5, 0); b.rotateZ(1.1 + r() * 0.4); b.rotateY(k * 1.7 + r()); b.translate(0, 3.2 + k * 0.9, 0); parts.push(b); }
  return mergeGeometries(parts.map((g) => prep(g)));
}
/** 蕨叢：6～8 片蕨葉從中心往外拱。 */
function fernGeo() {
  const fr = [];
  for (let k = 0; k < 7; k++) {
    const p = new THREE.PlaneGeometry(0.45, 1.1, 1, 3); p.translate(0, 0.55, 0);
    const a = p.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setZ(i, a.getZ(i) + y * y * 0.45); }
    p.rotateX(-0.55); p.rotateY(k / 7 * 6.283 + (k % 2) * 0.3); fr.push(p);
  }
  const g = mergeGeometries(fr); g.computeVertexNormals(); return g;
}
/** 菇：柄＋傘（車削），一叢三朵。 */
function mushroomGeo(cap = [1, 1, 1]) {
  const one = (s, x, z, tilt) => {
    const stem = new THREE.LatheGeometry([V(0.0, 0, 0), V(0.035, 0, 0), V(0.028, 0.1, 0), V(0.024, 0.16, 0), V(0, 0.16, 0)].map((v) => new THREE.Vector2(v.x, v.y)), 7);
    const cap = new THREE.LatheGeometry([[0, 0.155], [0.02, 0.155], [0.095, 0.15], [0.1, 0.17], [0.08, 0.21], [0.04, 0.235], [0, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 10);   // 由下往上，法線朝外
    const st = prep(stem), cp = prep(cap);
    const cc = new Float32Array(cp.attributes.position.count * 3), sc = new Float32Array(st.attributes.position.count * 3);
    for (let i = 0; i < sc.length; i += 3) { sc[i] = 0.92; sc[i + 1] = 0.88; sc[i + 2] = 0.78; }
    for (let i = 0; i < cp.attributes.position.count; i++) { const under = cp.attributes.position.getY(i) < 0.158; cc[i * 3] = under ? 0.9 : cap[0]; cc[i * 3 + 1] = under ? 0.85 : cap[1]; cc[i * 3 + 2] = under ? 0.72 : cap[2]; }   // 傘下的褶是淺色
    st.setAttribute('color', new THREE.BufferAttribute(sc, 3)); cp.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const g = mergeGeometries([st, cp]); g.applyMatrix4(T(x, 0, z, 0, tilt, 0, s, s, s)); return g;
  };
  return mergeGeometries([one(1, 0, 0, 0.05), one(0.7, 0.12, 0.06, -0.2), one(0.55, -0.08, 0.1, 0.25)]);
}

export function buildForest(scene, { colliders = [], uTime = { value: 0 } } = {}) {
  const rand = mulberry(2804);
  const root = new THREE.Group(); root.name = 'forest'; scene.add(root);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const updaters = [];
  const inF = (x, z, m = 0) => x > FOREST.x0 + m && x < FOREST.x1 + 30 && Math.abs(z) < FOREST.z1 + 20 - m;
  const nearStream = (x, z) => distToPolyline(x, z, STREAM).d;
  const pick = (n, test, tries = n * 30) => { const out = []; for (let i = 0; i < tries && out.length < n; i++) { const x = FOREST.x0 - 4 + rand() * (FOREST.x1 + 26 - FOREST.x0), z = (rand() * 2 - 1) * (FOREST.z1 + 16); if (test(x, z)) out.push([x, z]); } return out; };
  const farCull = [];   // [InstancedMesh, cx, cz, maxDist]：林床小物只在相機附近畫
  const instanced = (geo, mat, list, place, { shadow = true, cull = 40, far = 0 } = {}) => {
    const cells = new Map();
    list.forEach((it) => { const k = Math.floor(it[0] / cull) * 1000 + Math.floor((it[1] + 500) / cull); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); });
    for (const L of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach((it, i) => { place(it, m4, i, im); im.setMatrixAt(i, m4); });
      im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
      if (far) farCull.push([im, im.boundingSphere.center.x, im.boundingSphere.center.z, far + im.boundingSphere.radius]);
    }
  };
  updaters.push((t, ctx) => { const cx = ctx.camPos.x, cz = ctx.camPos.z; for (const [im, x, z, d] of farCull) im.visible = Math.abs(cx - x) < d && Math.abs(cz - z) < d && Math.hypot(cx - x, cz - z) < d; });
  const used = [];   // 已種下的樹幹（避免疊在一起）
  const free = (x, z, r) => !used.some(([a, b, rr]) => Math.abs(a - x) < r + rr && Math.abs(b - z) < r + rr && Math.hypot(a - x, b - z) < r + rr);

  // ---------- 赤松（林內較乾的高處）、白樺（林緣、空地與水潭邊）、枯立木 ----------
  const crownMat = addSway(new THREE.MeshStandardMaterial({ map: needleTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, color: 0xb6c49a }), 0.0016, false);
  const pineBark = new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0xb0704a, roughness: 1 });
  const pine = pineGeos();
  const pines = pick(100, (x, z) => inF(x, z, 6) && forestClear(x, z, 3) && nearStream(x, z) > 8 && noise2(x * 0.02 + 40, z * 0.02) > 0.42 && free(x, z, 2.6));
  pines.forEach(([x, z]) => { used.push([x, z, 1.2]); colliders.push({ x, z, r: 0.45 }); });
  // 每棵樹的變換只算一次，樹冠與樹幹共用（it[3]）
  const fixTree = (list, sMin, sVar) => list.forEach((it) => {
    const [x, z] = it, sc = sMin + rand() * sVar;
    it[3] = new THREE.Matrix4().compose(V(x, heightAt(x, z) - 0.2, z), new THREE.Quaternion().setFromEuler(e.set((rand() - 0.5) * 0.05, rand() * 6.28, (rand() - 0.5) * 0.05)), V(sc, sc * (0.9 + rand() * 0.25), sc));
  });
  const placeTree = (it, M, i, im, tint) => {
    M.copy(it[3]);
    if (tint) im.setColorAt(i, c.setHSL(tint[0] + rand() * tint[1], tint[2], tint[3] + rand() * tint[4], THREE.SRGBColorSpace));
  };
  fixTree(pines, 0.85, 0.35);
  instanced(pine.crown, crownMat, pines, (it, M, i, im) => placeTree(it, M, i, im, [0.24, 0.08, 0.35, 0.55, 0.2]));
  instanced(pine.stem, pineBark, pines, (it, M, i, im) => placeTree(it, M, i, im));

  const birch = birchGeos();
  const birchBarkMat = new THREE.MeshStandardMaterial({ map: birchBark(), roughness: 0.85 });
  const leafMats = [false, true].map((warm, k) => addSway(new THREE.MeshStandardMaterial({ map: leafClump(700 + k, warm), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), 0.004, true));
  const birches = pick(170, (x, z) => {
    if (!inF(x, z, -10) || !forestClear(x, z, 1.5) || !free(x, z, 2)) return false;
    const gl = Math.hypot(x - GLADE.pos[0], z - GLADE.pos[1]), pd = Math.hypot(x - POND[0], z - POND[1]);
    return x < FOREST.x0 + 22 || (gl > GLADE.r - 2 && gl < GLADE.r + 10) || (pd > 11 && pd < 22) || (nearStream(x, z) < 14 && nearStream(x, z) > 6) || rand() < 0.05;
  }, 9000);
  birches.forEach(([x, z]) => { used.push([x, z, 1]); colliders.push({ x, z, r: 0.32 }); });
  birches.forEach((b, i) => { b[2] = i % 2; });
  fixTree(birches, 0.8, 0.45);
  instanced(birch.stem, birchBarkMat, birches, (it, M, i, im) => placeTree(it, M, i, im));
  for (const k of [0, 1]) instanced(birch.crown, leafMats[k], birches.filter((b) => b[2] === k), (it, M, i, im) => placeTree(it, M, i, im, [0.2, 0.06, 0.4, 0.62, 0.15]));

  const snagMat = paintRock(new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0x9a948a, roughness: 1 }), { strength: 0, moss: 0.7, mossFrom: 0.55, mossColor: 0x58682e, wet: 0.1 });
  const snags = pick(26, (x, z) => inF(x, z, 8) && forestClear(x, z, 2) && free(x, z, 2));
  snags.forEach(([x, z]) => { used.push([x, z, 1]); colliders.push({ x, z, r: 0.45 }); });
  const snagTops = [];
  instanced(snagGeo(), snagMat, snags, ([x, z], M) => { const sc = 0.9 + rand() * 0.4, y = heightAt(x, z) - 0.2; M.compose(v.set(x, y, z), q.setFromEuler(e.set(0, rand() * 6.28, (rand() - 0.5) * 0.08)), s.set(sc, sc, sc)); snagTops.push({ x, z, y: y + 6.3 * sc }); });

  // ---------- 林床：蕨、菇、苔石、倒木、樹樁 ----------
  const fernMat = addSway(new THREE.MeshStandardMaterial({ map: fernTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), 0.12, true);
  const ferns = pick(Math.round(900 * Q.ferns), (x, z) => inF(x, z, -6) && forestClear(x, z, 0.4) && nearStream(x, z) > WATER_HALF_W + 0.6 && Math.hypot(x - POND[0], z - POND[1]) > 10 && noise2(x * 0.07, z * 0.07 + 12) > 0.38, 20000);
  instanced(fernGeo(), fernMat, ferns, ([x, z], M, i, im) => { const sc = 0.7 + rand() * 0.8; M.compose(v.set(x, heightAt(x, z) - 0.05, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, sc * (0.8 + rand() * 0.4), sc)); im.setColorAt(i, c.setHSL(0.22 + rand() * 0.06, 0.45, 0.55 + rand() * 0.25, THREE.SRGBColorSpace)); }, { shadow: false, far: 75 });

  const mushMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const mush = pick(170, (x, z) => inF(x, z, 2) && forestClear(x, z, 0.3), 8000);
  [[0.75, 0.16, 0.12], [0.55, 0.36, 0.2], [0.85, 0.78, 0.6]].forEach((cap, k) => instanced(mushroomGeo(cap), mushMat, mush.filter((_, i) => i % 3 === k), ([x, z], M) => { const sc = 0.8 + rand() * 1.4; M.compose(v.set(x, heightAt(x, z) - 0.02, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, sc, sc)); }, { shadow: false, far: 55 }));

  const mossRock = paintRock(new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.9, flatShading: false }), { scale: 0.4, moss: 1, mossFrom: 0.2, mossColor: 0x4a6a24, wet: 0.3 });
  const rockGeo = pebbleGeometry(2, 28, 0.3, 0.7);
  const rocks = pick(140, (x, z) => inF(x, z, -4) && forestClear(x, z, 1) && nearStream(x, z) > WATER_HALF_W + 1.5 && free(x, z, 1.2), 8000);
  instanced(rockGeo, mossRock, rocks, ([x, z], M) => {
    const r = 0.4 + Math.pow(rand(), 2.2) * 1.8;
    M.compose(v.set(x, heightAt(x, z) - r * 0.25, z), q.setFromEuler(e.set(rand() * 0.4, rand() * 6.28, rand() * 0.4)), s.set(r * (1 + rand() * 0.5), r * (0.7 + rand() * 0.4), r));
    if (r > 0.75) colliders.push({ x, z, r: r * 0.95 });
  }, { far: 130 });

  const bark = paintRock(new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 }), { strength: 0, moss: 0.9, mossFrom: 0.45, mossColor: 0x56692c, wet: 0.25 });
  const rings = new THREE.MeshStandardMaterial({ map: ringTexture(), roughness: 0.9 });
  const logGeo = new THREE.CylinderGeometry(1, 1.06, 1, 12, 3); logGeo.rotateZ(Math.PI / 2);
  { const u = logGeo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 1.5); }
  const logs = pick(46, (x, z) => inF(x, z, 0) && forestClear(x, z, 3) && nearStream(x, z) > WATER_HALF_W + 3 && free(x, z, 3), 6000);
  instanced(logGeo, [bark, rings, rings], logs, ([x, z], M) => {
    const len = 4 + rand() * 6, rr = 0.25 + rand() * 0.22, a = rand() * 6.28, dx = Math.cos(a) * len / 2, dz = -Math.sin(a) * len / 2;
    const y = (heightAt(x + dx, z + dz) + heightAt(x - dx, z - dz)) / 2;
    M.compose(v.set(x, y + rr * 0.55, z), q.setFromEuler(e.set(0, a, (rand() - 0.5) * 0.06)), s.set(len, rr, rr));
    for (let t = -0.4; t <= 0.41; t += 0.2) colliders.push({ x: x + dx * 2 * t, z: z + dz * 2 * t, r: rr + 0.18 });
  }, { far: 130 });
  const stumpGeo = new THREE.CylinderGeometry(1, 1.25, 1, 12, 1); stumpGeo.translate(0, 0.5, 0);
  const stumps = pick(70, (x, z) => inF(x, z, -4) && forestClear(x, z, 0.5) && free(x, z, 0.8), 5000);
  instanced(stumpGeo, [bark, rings, rings], stumps, ([x, z], M) => { const rr = 0.25 + rand() * 0.25; M.compose(v.set(x, heightAt(x, z) - 0.05, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(rr, 0.3 + rand() * 0.5, rr)); colliders.push({ x, z, r: rr + 0.1 }); }, { far: 110 });

  // ---------- 林間空地：野花草叢 ----------
  const meadowMat = addSway(new THREE.MeshStandardMaterial({ map: meadowTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), 0.25, true);
  const tuft = (() => { const ps = []; for (let k = 0; k < 3; k++) { const p = new THREE.PlaneGeometry(1.1, 0.75); p.translate(0, 0.37, 0); p.rotateY(k * Math.PI / 3); ps.push(p); } return mergeGeometries(ps); })();
  const tufts = [];
  for (let i = 0; i < 4000 && tufts.length < 420 * Q.tufts; i++) {
    const a = rand() * 6.283, d = Math.sqrt(rand()) * (GLADE.r + 1), x = GLADE.pos[0] + Math.cos(a) * d, z = GLADE.pos[1] + Math.sin(a) * d;
    tufts.push([x, z]);
  }
  for (let i = 0; i < 3000 && tufts.length < 560 * Q.tufts; i++) {   // 林緣的零星草叢
    const x = FOREST.x0 - 6 + rand() * 18, z = (rand() * 2 - 1) * FOREST.z1; if (forestClear(x, z, 0)) tufts.push([x, z]);
  }
  instanced(tuft, meadowMat, tufts, ([x, z], M, i, im) => { const sc = 0.7 + rand() * 0.6; M.compose(v.set(x, heightAt(x, z) - 0.03, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, sc * (0.8 + rand() * 0.5), sc)); im.setColorAt(i, c.setHSL(0.2 + rand() * 0.06, 0.3, 0.7 + rand() * 0.25, THREE.SRGBColorSpace)); }, { shadow: false, far: 90 });

  // ---------- 水潭：水面、蘆葦、睡蓮葉、潭邊石 ----------
  {
    const wg = new THREE.CircleGeometry(11.5, 48); wg.rotateX(-Math.PI / 2);
    const wp = wg.attributes.position; for (let i = 1; i < wp.count; i++) { const a = Math.atan2(wp.getZ(i), wp.getX(i)); const k = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7); wp.setX(i, wp.getX(i) * k); wp.setZ(i, wp.getZ(i) * k); }
    const wmat = new THREE.MeshStandardMaterial({ color: 0x2a4a48, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.86, envMapIntensity: 1.4 });
    wmat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPw;\nuniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float r1 = sin(length(vPw - vec2(2.0, -3.0)) * 4.0 - uTime * 1.6) * 0.5 + sin(vPw.x * 1.7 + uTime * 0.6) * sin(vPw.y * 1.3 - uTime * 0.4);
          normal = normalize(normal + vec3(r1 * 0.025, 0.0, r1 * 0.02));`);
    };
    const water = new THREE.Mesh(wg, wmat); water.position.set(POND[0], POND_LEVEL, POND[1]); water.userData.rainWater = true; water.receiveShadow = true; root.add(water);
    const reedMat = addSway(new THREE.MeshStandardMaterial({ map: reedTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), 0.08, true);
    const reedG = (() => { const ps = []; for (let k = 0; k < 2; k++) { const p = new THREE.PlaneGeometry(1.2, 1.9); p.translate(0, 0.95, 0); p.rotateY(k * Math.PI / 2); ps.push(p); } return mergeGeometries(ps); })();
    const reeds = [];
    for (let i = 0; i < 70; i++) { const a = rand() * 6.283; if (Math.abs(Math.sin(a * 1.5)) < 0.25) continue; const d = 8.2 + rand() * 2.8; reeds.push([POND[0] + Math.cos(a) * d, POND[1] + Math.sin(a) * d]); }
    instanced(reedG, reedMat, reeds, ([x, z], M) => { const sc = 0.7 + rand() * 0.5; M.compose(v.set(x, Math.max(POND_LEVEL - 0.3, heightAt(x, z) - 0.1), z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, sc, sc)); }, { shadow: false, far: 90 });
    const padG = new THREE.CircleGeometry(0.42, 14, 0.25, 5.9); padG.rotateX(-Math.PI / 2);
    const pads = []; for (let i = 0; i < 26; i++) { const a = rand() * 6.283, d = 2 + Math.sqrt(rand()) * 5.5; pads.push([POND[0] + Math.cos(a) * d, POND[1] + Math.sin(a) * d]); }
    instanced(padG, new THREE.MeshStandardMaterial({ color: 0x3f6a2a, roughness: 0.5, side: THREE.DoubleSide }), pads, ([x, z], M, i, im) => { const sc = 0.7 + rand() * 0.8; M.compose(v.set(x, POND_LEVEL + 0.02, z), q.setFromEuler(e.set(0, rand() * 6.28, 0)), s.set(sc, 1, sc)); if (rand() < 0.3) im.setColorAt(i, c.set(0xf2e6ee)); else im.setColorAt(i, c.setHSL(0.27, 0.4, 0.7 + rand() * 0.2)); }, { shadow: false, far: 90 });
    const stones = []; for (let i = 0; i < 18; i++) { const a = rand() * 6.283, d = 9.5 + rand() * 2; stones.push([POND[0] + Math.cos(a) * d, POND[1] + Math.sin(a) * d]); }
    instanced(rockGeo, mossRock, stones, ([x, z], M) => { const r = 0.35 + rand() * 0.6; M.compose(v.set(x, heightAt(x, z) - r * 0.3, z), q.setFromEuler(e.set(rand(), rand() * 6.28, rand())), s.set(r * 1.3, r * 0.7, r)); });
  }

  // ---------- 地標零件（依材質合併） ----------
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x9a7a5a, roughness: 0.9 });
  const darkWood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x5a4636, roughness: 0.95 });
  const earthMat = paintRock(new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 1 }), { scale: 0.3, moss: 0.8, mossFrom: 0.55, mossColor: 0x4a5a26, wet: 0.2 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1c1a19, roughness: 0.75, metalness: 0.1 });
  const sackMat = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0x9a8a68, roughness: 1 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.5, metalness: 0.7 });
  const B = new Map();
  const put = (mat, g, M) => { const gg = prep(g); gg.applyMatrix4(M); if (!B.has(mat)) B.set(mat, []); B.get(mat).push(gg); };
  const Fr = (x, z, ry = 0, yOff = 0) => T(x, heightAt(x, z) + yOff, z, ry);
  const circ = (F, lx, lz, r) => { const p = V(lx, 0, lz).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r }); };

  // 炭窯：土蓋的圓窯、窯口、頂上的排煙孔；兩堆井字柴垛；斜頂小屋；炭袋；劈柴墩與斧頭
  const smokeVents = [];
  {
    const [kx, kz] = KILN, F = Fr(kx, kz, 0.4, -0.1);
    const prof = [[0, 2.5], [0.9, 2.42], [1.8, 2.05], [2.6, 1.35], [3.1, 0.6], [3.3, 0.1], [3.4, -0.3]].map(([a, b]) => new THREE.Vector2(a, b));
    const dome = new THREE.LatheGeometry(prof.reverse(), 22);
    { const p = dome.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.04 * Math.sin(p.getX(i) * 3 + p.getZ(i) * 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
    put(earthMat, dome, F);
    put(woodMat, boxG(1.3, 1.1, 0.2), at(F, 0, 0.55, 3.15, 0, -0.25));            // 窯口的木板門
    put(earthMat, boxG(1.8, 0.4, 0.6), at(F, 0, 1.25, 3.0, 0, -0.3));
    for (const [a, r] of [[0, 1.2], [2.1, 1.5], [4.2, 1.3]]) {                     // 排煙孔
      const lx = Math.cos(a) * r, lz = Math.sin(a) * r, y = 2.5 - r * r * 0.12;
      put(coalMat, new THREE.CylinderGeometry(0.16, 0.2, 0.3, 8), at(F, lx, y, lz));
      smokeVents.push(V(lx, y + 0.15, lz).applyMatrix4(F));
    }
    circ(F, 0, 0, 3.3);
    // 柴垛（井字堆）
    const billet = new THREE.CylinderGeometry(0.09, 0.09, 1.6, 6); billet.rotateZ(Math.PI / 2);
    for (const [ox, oz] of [[-6.2, -1.2], [-5.6, 3.2]]) {
      for (let layer = 0; layer < 6; layer++) for (let k = 0; k < 7; k++) {
        const across = layer % 2, off = (k - 3) * 0.2;
        put(bark, billet, at(F, ox + (across ? off : 0), 0.1 + layer * 0.18, oz + (across ? 0 : off), across ? Math.PI / 2 : 0));
      }
      circ(F, ox, oz, 1.1);
    }
    // 小屋：四根柱、斜頂、背牆木板、長凳
    const H = at(F, 6.2, 0, -2.4, -0.5);
    for (const [px, pz, h] of [[-1.6, -1.2, 2.4], [1.6, -1.2, 2.4], [-1.6, 1.2, 1.7], [1.6, 1.2, 1.7]]) put(darkWood, new THREE.CylinderGeometry(0.09, 0.11, h, 6), at(H, px, h / 2, pz));
    for (let k = 0; k < 9; k++) put(woodMat, boxG(0.42, 0.06, 2.9), at(H, -1.7 + k * 0.42, 2.12, 0, 0, -0.28, 0));
    for (let k = 0; k < 6; k++) put(darkWood, boxG(3.4, 0.36, 0.06), at(H, 0, 0.2 + k * 0.36, -1.25));
    put(woodMat, boxG(2.6, 0.08, 0.5), at(H, 0, 0.5, -0.8)); put(darkWood, boxG(0.1, 0.5, 0.4), at(H, -1.1, 0.25, -0.8)); put(darkWood, boxG(0.1, 0.5, 0.4), at(H, 1.1, 0.25, -0.8));
    const sack = new THREE.LatheGeometry([[0, 0], [0.28, 0.02], [0.34, 0.3], [0.3, 0.6], [0.16, 0.74], [0.06, 0.8], [0, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)), 10);
    for (const [sx, sz] of [[-0.9, 0.2], [-0.3, 0.4], [0.4, 0.1]]) put(sackMat, sack, at(H, sx, 0, sz, rand() * 6));
    put(coalMat, new THREE.ConeGeometry(0.7, 0.4, 9), at(H, 0.9, 0.2, 0.6));
    circ(H, 0, -0.4, 1.9);
    // 劈柴墩、斧頭
    put(bark, new THREE.CylinderGeometry(0.42, 0.48, 0.6, 10), at(F, 2.6, 0.3, 5.2));
    put(darkWood, new THREE.CylinderGeometry(0.035, 0.04, 0.85, 6), at(F, 2.6, 0.85, 5.15, 0, 0.5));
    put(ironMat, boxG(0.05, 0.2, 0.26), at(F, 2.6, 0.62, 4.98, 0, 0.5));
  }
  // 倒下的老杉：巨大樹幹（中段斷裂）、翻起的根盤與土塊、樹幹上的苔與小蕨
  {
    const [ox, oz] = OLD_TREE, F = Fr(ox, oz, 0.15, 0);
    const trunk = new THREE.CylinderGeometry(0.85, 1.25, 22, 16, 6); trunk.rotateZ(Math.PI / 2);
    { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.06 * Math.sin(p.getX(i) * 1.3 + Math.atan2(p.getZ(i), p.getY(i)) * 3); p.setY(i, p.getY(i) * k); p.setZ(i, p.getZ(i) * k); } const u = trunk.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 4, u.getY(i) * 6); }
    put(bark, trunk, at(F, 0, 1.05, 0, 0, 0, 0.04));
    const plate = new THREE.CylinderGeometry(3.4, 3.0, 0.9, 16, 1); plate.rotateZ(Math.PI / 2);
    put(earthMat, plate, at(F, 11.4, 2.2, 0, 0, 0.1));
    for (let k = 0; k < 14; k++) {                              // 根
      const a = k / 14 * 6.283, rr = 2.6 + rand() * 0.9;
      const g = new THREE.ConeGeometry(0.22, 1.6 + rand() * 1.2, 5); g.rotateZ(-Math.PI / 2);
      put(bark, g, at(F, 12.2, 2.2 + Math.sin(a) * rr, Math.cos(a) * rr, 0, 0, Math.sin(a) * 0.5));
    }
    put(earthMat, pebbleGeometry(1, 5, 0.3, 0.6), at(F, 13.6, 0.3, 0, 0, 0, 0, 2.6, 1.2, 3.0));   // 根下翻起的坑邊土堆
    const stub = new THREE.CylinderGeometry(1.2, 1.3, 1.6, 14, 1); stub.translate(0, 0.8, 0);
    { const p = stub.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.5) p.setY(i, 1.6 + 0.7 * Math.max(0, Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3))); }
    put(bark, stub, at(F, -12.8, -0.2, 1.8));                   // 斷頭那端的殘段
    for (let t = -10; t <= 10.5; t += 1.6) circ(F, t, 0, 1.35);
    circ(F, 12, 0, 3.2); circ(F, -12.8, 1.8, 1.4);
  }
  // 小徑：入口路牌、林緣警告牌、沿路刻了爪痕的標記樁
  const signs = [];
  {
    const sign = (x, z, ry, lines, w, h) => {
      const F = Fr(x, z, ry, 0);
      put(darkWood, new THREE.CylinderGeometry(0.08, 0.1, 2.3, 6), at(F, -w / 2 + 0.1, 1.15, 0));
      put(darkWood, new THREE.CylinderGeometry(0.08, 0.1, 2.3, 6), at(F, w / 2 - 0.1, 1.15, 0));
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTexture(lines), roughness: 0.9 }));
      pl.applyMatrix4(at(F, 0, 1.55, 0.09)); pl.castShadow = true; root.add(pl);
      put(darkWood, boxG(w + 0.1, h + 0.1, 0.12), at(F, 0, 1.55, 0));
      put(woodMat, boxG(w + 0.4, 0.06, 0.4), at(F, 0, 1.6 + h / 2, 0.05, 0, -0.15));
      circ(F, 0, 0, 0.5); signs.push([x, z]);
    };
    const tAt = (k) => { const [ax, az] = TRAIL[k], [bx, bz] = TRAIL[k + 1]; return [ax, az, Math.atan2(bx - ax, bz - az)]; };
    { const [ax, az] = tAt(0); sign(ax + 2.6, az + 3.2, -Math.PI / 2 + 0.35, [['針葉人狼森林 →', 52], ['林間小徑・約 200 m', 30, '#d8c89a']], 1.7, 0.85); }
    sign(FOREST.x0 - 1, -33.8, -Math.PI / 2 + 0.2, [['⚠ 狼的地盤', 50, '#f0c27a'], ['林內氣味加重一半（×1.5）', 30], ['鐵爪聯隊', 26, '#c8b890']], 1.8, 1.0);
    // 標記樁：每 26 m 一根，頂上削尖、刷一道紅漆、刻三道爪痕
    const paint = new THREE.MeshStandardMaterial({ color: 0x8a2a20, roughness: 0.8 });
    for (let k = 1; k < TRAIL.length - 1; k++) {
      const [ax, az] = TRAIL[k], [bx, bz] = TRAIL[k + 1], len = Math.hypot(bx - ax, bz - az);
      for (let d = 6; d < len; d += 26) {
        const t = d / len, x = ax + (bx - ax) * t, z = az + (bz - az) * t, nx = -(bz - az) / len, nz = (bx - ax) / len;
        const px = x + nx * 1.9, pz = z + nz * 1.9, F = Fr(px, pz, Math.atan2(bx - ax, bz - az));
        put(darkWood, new THREE.CylinderGeometry(0.1, 0.12, 1.2, 6), at(F, 0, 0.6, 0));
        put(darkWood, new THREE.ConeGeometry(0.1, 0.18, 6), at(F, 0, 1.29, 0));
        put(paint, new THREE.CylinderGeometry(0.105, 0.105, 0.12, 6), at(F, 0, 1.0, 0));
        for (let j = -1; j <= 1; j++) put(coalMat, boxG(0.02, 0.32, 0.02), at(F, j * 0.04, 0.72, 0.105, 0, 0, 0.25));
      }
    }
  }
  for (const [mat, list] of B) { const g = mergeGeometries(list); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }

  // ---------- 炭窯的煙 ----------
  {
    const smokeMat = new THREE.SpriteMaterial({ map: blobTexture(), color: 0x8a8680, transparent: true, depthWrite: false, opacity: 0.35 });
    const puffs = [];
    smokeVents.forEach((p, i) => { for (let k = 0; k < 9; k++) { const sp = new THREE.Sprite(smokeMat.clone()); sp.userData = { base: p, ph: k / 9 + i * 0.13 }; root.add(sp); puffs.push(sp); } });
    updaters.push((t, ctx) => {
      const near = Math.hypot(ctx.camPos.x - KILN[0], ctx.camPos.z - KILN[1]) < 160;
      const wind = ctx.windFrom ? [-ctx.windFrom[0], -ctx.windFrom[1]] : [0, 1];
      for (const sp of puffs) {
        sp.visible = near; if (!near) continue;
        const u = (t * 0.09 + sp.userData.ph) % 1, b = sp.userData.base;
        sp.position.set(b.x + wind[0] * u * 4 * (0.4 + (ctx.windSpeed || 4) / 10), b.y + u * 7, b.z + wind[1] * u * 4 * (0.4 + (ctx.windSpeed || 4) / 10));
        const sz = 0.6 + u * 3.2; sp.scale.set(sz, sz, 1);
        sp.material.opacity = 0.32 * Math.sin(u * Math.PI) * (1 - 0.7 * (ctx.stormAmt || 0));
      }
    });
  }

  // ---------- 光柱：白天從樹冠縫隙斜斜落下（低畫質不做） ----------
  if (Q.rays) {
    const rayMat = new THREE.MeshBasicMaterial({ map: rayTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0, fog: false });
    const rg = new THREE.PlaneGeometry(2.4, 16); rg.translate(0, 8, 0);
    const rays = pick(22, (x, z) => inF(x, z, 14) && forestClear(x, z, 0), 4000);
    const ims = new THREE.InstancedMesh(rg, rayMat, rays.length * 2);
    rays.forEach(([x, z], i) => { for (let k = 0; k < 2; k++) { ims.setMatrixAt(i * 2 + k, m4.compose(v.set(x, heightAt(x, z) - 0.5, z), q.setFromEuler(e.set(0.32, -1.25 + k * 1.57 * 0.6, 0.1, 'YXZ')), s.set(0.8 + rand() * 0.8, 1, 1))); } });
    ims.renderOrder = 5; root.add(ims);
    updaters.push((t, ctx) => { rayMat.opacity = 0.16 * (1 - (ctx.night || 0)) * (1 - (ctx.stormAmt || 0)) * (0.8 + 0.2 * Math.sin(t * 0.3)); ims.visible = rayMat.opacity > 0.005; });
  }

  // ---------- 螢火蟲：夜裡在空地、水潭與溪邊 ----------
  {
    const N = 220, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = rand(); let x, z;
      if (r < 0.45) { const a = rand() * 6.283, d = Math.sqrt(rand()) * GLADE.r; x = GLADE.pos[0] + Math.cos(a) * d; z = GLADE.pos[1] + Math.sin(a) * d; }
      else if (r < 0.75) { const a = rand() * 6.283, d = 6 + rand() * 9; x = POND[0] + Math.cos(a) * d; z = POND[1] + Math.sin(a) * d; }
      else { const k = 9 + Math.floor(rand() * 3), [ax, az] = STREAM[k], [bx, bz] = STREAM[k + 1], t = rand(); x = ax + (bx - ax) * t + (rand() - 0.5) * 12; z = az + (bz - az) * t + (rand() - 0.5) * 12; }
      pos[i * 3] = x; pos[i * 3 + 1] = heightAt(x, z) + 0.4 + rand() * 1.6; pos[i * 3 + 2] = z; seed[i] = rand() * 100;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const uni = { uTime, uNight: { value: 0 }, uPx: { value: 2 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.6 + aSeed) * 0.9, sin(uTime * 0.9 + aSeed * 1.7) * 0.4, cos(uTime * 0.5 + aSeed * 2.3) * 0.9);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = pow(max(0.0, sin(uTime * 1.6 + aSeed * 3.1)), 3.0);
          gl_PointSize = uPx * 90.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uNight; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * uNight; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * a * 1.6, a); }`
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; root.add(pts);
    updaters.push((t, ctx) => { uni.uNight.value = Math.max(0, (ctx.night || 0) - 0.35) / 0.65 * (1 - (ctx.stormAmt || 0)); pts.visible = uni.uNight.value > 0.01; uni.uPx.value = Math.min(2, devicePixelRatio || 1); });
  }

  return {
    root, snagTops, signs, pines, birches,
    update(t, ctx) { for (const u of updaters) u(t, ctx); }
  };
}
