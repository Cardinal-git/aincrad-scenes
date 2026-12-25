// 第 028 層：溪上的三座橋（2026-12 試玩回饋「河的兩邊要有橋」）【本計畫原創】。
//  ・溪口石橋：碎石路過溪處，砌石單拱橋＋矮護牆（取代原本的涉水踏石）；
//  ・西段木橋（瞭望塔與狼穴之間）、林中木橋（森林裡往林間空地）：木板橋面、橋柱、扶手、水中的支柱。
// 橋的位置、方向與橋面高度在 terrain.js（bridges／bridgeDeckY），heightAt 與 surfaceAt 都認得橋面；
// 這裡只放網格與兩側護欄的碰撞圓。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { bridges, bridgeDeckY, groundHeight } from './world.js';
import { paintRock, woodTexture } from './paint.js';
import { ashlarTexture } from './town-paint.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const C = new THREE.Color();
/** 給一個幾何體上單一顏色（合併後每塊石頭／木板深淺不同）。 */
function tint(g, hex, jitter = 0.12, rnd = Math.random) {
  C.set(hex); const k = 1 - jitter + rnd() * jitter * 2; C.multiplyScalar(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** 一個方塊：中心 (u, y, v)、尺寸 (a 沿橋, b 高, c 橫向)、繞 v 軸傾斜 tilt（順著橋面坡度）。 */
function box(list, a, b, c, u, y, v, tilt = 0, yaw = 0, col = 0xffffff, jit = 0.1, rnd = Math.random) {
  const g = new THREE.BoxGeometry(a, b, c);
  g.applyMatrix4(M.compose(P.set(u, y, v), Q.setFromEuler(E.set(0, yaw, tilt)), S));
  list.push(tint(g, col, jit, rnd));
}
const slopeAt = (b, u) => Math.atan2(bridgeDeckY(b, u + 0.05) - bridgeDeckY(b, u - 0.05), 0.1);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 側面輪廓擠出：top(u) 到 bot(u) 之間的實心板，厚 depth，置中在 v＝v0。 */
function profile(b, u0, u1, top, bot, depth, v0, n = 40, hole = null) {
  const s = new THREE.Shape();
  s.moveTo(u0, bot(u0));
  for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; s.lineTo(u, top(u)); }
  s.lineTo(u1, bot(u1));
  if (hole) {                                    // 拱洞：從右下沿半橢圓繞回左下
    const [h0, h1, base, crown] = hole;
    s.lineTo(h1, base);
    for (let i = 1; i < 24; i++) { const a = Math.PI * i / 24, u = (h0 + h1) / 2 + Math.cos(a) * (h1 - h0) / 2; s.lineTo(u, base + Math.sin(a) * (crown - base)); }
    s.lineTo(h0, base);
  }
  s.lineTo(u0, bot(u0));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, v0 - depth / 2);
  return g;
}

export function buildBridges(scene, { colliders = [] } = {}) {
  // 石橋：一塊塊砌石（頂點色深淺不一）＋暗色灰縫的芯；木橋：木板各自深淺、縱樑、斜撐
  const stone = paintRock(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.93 }), { scale: 0.35, moss: 0.55, mossFrom: 0.45, wet: 0.35 });
  const mortar = paintRock(new THREE.MeshStandardMaterial({ color: 0x4d4943, roughness: 0.97 }), { scale: 0.5, moss: 0.6, mossFrom: 0.3, wet: 0.5 });
  const plank = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, vertexColors: true, roughness: 0.86 });
  const beam = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, vertexColors: true, roughness: 0.9 });
  const root = new THREE.Group(); root.name = 'bridges';
  for (const b of bridges()) {
    const rnd = mulberry(Math.round(b.cx * 13 + b.cz * 7));
    const g = new THREE.Group();
    g.position.set(b.cx, 0, b.cz);
    g.rotation.y = Math.atan2(-b.uz, b.ux);      // 本地 x＝沿橋（u），本地 z＝橫向（v）
    const L = b.L, half = L / 2, w = b.w, deck = (u) => bridgeDeckY(b, u);
    const gAt = (u, v = 0) => groundHeight(b.cx + b.ux * u - b.uz * v, b.cz + b.uz * u + b.ux * v);
    const low = Math.min(b.water - 1.2, ...[-half, -3, 0, 3, half].map((u) => gAt(u) - 0.8));
    const parts = { stone: [], mortar: [], plank: [], beam: [] };
    const B = (list, a, bb, c, u, y, v, tilt = 0, yaw = 0, col = 0xffffff, jit = 0.1) => box(list, a, bb, c, u, y, v, tilt, yaw, col, jit, rnd);
    if (b.kind === 'stone') {
      const STONE = [0x8f8a80, 0x7f7a71, 0x9a9387, 0x878275, 0x726e66];
      const sc = () => STONE[Math.floor(rnd() * STONE.length)];
      const span0 = b.w0 - 0.6, span1 = b.w1 + 0.6, uc = (span0 + span1) / 2, ra = (span1 - span0) / 2;
      const crown = Math.min(deck(0) - 0.75, b.water + 1.0);
      const inArch = (u, y, pad = 0) => { const x = (u - uc) / (ra + pad); return Math.abs(x) < 1 && y < low + Math.sqrt(1 - x * x) * (crown - low + pad); };
      // 芯：暗色灰縫，比砌石面內縮一點；石塊之間的縫看起來就是灰縫
      parts.mortar.push(profile(b, -half, half, (u) => deck(u) - 0.06, () => low, w - 0.1, 0, 48, [span0, span1, low, crown]));
      // 拱圈：楔形拱石沿半橢圓排一圈，兩面各一層，凸出牆面
      const NV = 17;
      for (let i = 0; i < NV; i++) {
        const a0 = Math.PI * i / NV, a1 = Math.PI * (i + 1) / NV, am = (a0 + a1) / 2;
        const px = uc + Math.cos(am) * (ra + 0.22), py = low + Math.sin(am) * (crown - low + 0.22);
        const tx = -Math.sin(am) * ra, ty = Math.cos(am) * (crown - low), tl = Math.hypot(tx, ty);
        const len = tl * (a1 - a0) - 0.035, rot = Math.atan2(ty, tx);
        for (const sv of [-1, 1]) B(parts.stone, len, 0.46, 0.2, px, py, sv * (w / 2 - 0.02), rot, 0, i === (NV >> 1) ? 0x9c968a : sc(), 0.06);
      }
      // 拱腹：拱洞下方一層薄石殼，看得到石縫
      for (let i = 0; i < NV; i++) {
        const am = Math.PI * (i + 0.5) / NV;
        const px = uc + Math.cos(am) * (ra - 0.02), py = low + Math.sin(am) * (crown - low - 0.02);
        const tx = -Math.sin(am) * ra, ty = Math.cos(am) * (crown - low), len = Math.hypot(tx, ty) * Math.PI / NV - 0.04;
        for (let v = -w / 2 + 0.35; v < w / 2 - 0.3; v += 0.62) B(parts.stone, len, 0.08, 0.58, px, py, v + (i % 2) * 0.3 - 0.15, Math.atan2(ty, tx), 0, sc(), 0.08);
      }
      // 拱肩牆面：一層層錯縫砌石，避開拱圈；上緣跟著橋面坡度
      const top = (u) => deck(u) - 0.34;
      const y0 = Math.max(low, b.water - 0.45), H = 0.34;
      for (const sv of [-1, 1]) {
        const vf = sv * (w / 2 - 0.01);
        for (let r = 0; y0 + r * H < deck(0); r++) {
          const ya = y0 + r * H;
          let u = -half + 0.05 - (r % 2) * 0.3;
          while (u < half - 0.05) {
            const len = 0.5 + rnd() * 0.45, ua = Math.max(u, -half + 0.05), ub = Math.min(u + len, half - 0.05);
            u += len;
            if (ub - ua < 0.18) continue;
            const t = Math.min(top(ua), top(ub)), hh = Math.min(H, t - ya);
            if (hh < 0.12) continue;
            if ([ua, ub].some((x) => inArch(x, ya, 0.48) || inArch(x, ya + hh, 0.48))) continue;
            B(parts.stone, ub - ua - 0.04, hh - 0.04, 0.14, (ua + ub) / 2, ya + hh / 2, vf, 0, 0, sc(), 0.1);
          }
        }
        // 束帶石：橋面下緣一條凸出的石帶（順坡分段）
        for (let u = -half + 0.05; u < half - 0.05; u += 0.7) { const um = Math.min(u + 0.35, half - 0.4); B(parts.stone, 0.68, 0.16, 0.22, um, deck(um) - 0.26, sv * (w / 2 + 0.02), slopeAt(b, um), 0, 0x6f6b63, 0.06); }
      }
      // 橋面鋪石：錯縫石板，兩側留給護牆
      const inner = w - 0.8;
      for (let u = -half + 0.02, r = 0; u < half - 0.3; u += 0.56, r++) {
        const um = u + 0.27;
        let v = -inner / 2 - (r % 2) * 0.3;
        while (v < inner / 2) {
          const wd = 0.45 + rnd() * 0.35, va = Math.max(v, -inner / 2), vb = Math.min(v + wd, inner / 2); v += wd;
          if (vb - va < 0.15) continue;
          B(parts.stone, 0.52, 0.07, vb - va - 0.04, um, deck(um) - 0.03 + (rnd() - 0.5) * 0.012, (va + vb) / 2, slopeAt(b, um), 0, [0x96908a, 0x8a857d, 0xa29c92, 0x807b74][Math.floor(rnd() * 4)], 0.07);
        }
      }
      // 護牆：兩層錯縫石塊＋蓋石，兩端各一根方柱（柱頂四角錐）
      for (const sv of [-1, 1]) {
        const v0 = sv * (w / 2 - 0.2), uEnd = half - 0.55;
        for (let row = 0; row < 2; row++) {
          let u = -uEnd - (row % 2) * 0.25;
          while (u < uEnd) {
            const len = 0.45 + rnd() * 0.4, ua = Math.max(u, -uEnd), ub = Math.min(u + len, uEnd); u += len;
            if (ub - ua < 0.15) continue;
            const um = (ua + ub) / 2;
            B(parts.stone, ub - ua - 0.035, 0.27, 0.36, um, deck(um) + 0.13 + row * 0.29, v0, slopeAt(b, um), 0, sc(), 0.1);
          }
        }
        for (let u = -uEnd; u < uEnd - 0.05; u += 0.55) { const ub = Math.min(u + 0.55, uEnd), um = (u + ub) / 2; B(parts.stone, ub - u - 0.03, 0.1, 0.46, um, deck(um) + 0.66, v0, slopeAt(b, um), 0, 0xa09a8f, 0.05); }
        for (const su of [-1, 1]) {
          const u = su * (half - 0.3);
          B(parts.stone, 0.56, 1.0, 0.56, u, deck(u) + 0.42, v0, 0, 0, 0x8a857c, 0.04);
          B(parts.stone, 0.66, 0.1, 0.66, u, deck(u) + 0.97, v0, 0, 0, 0x9d978c, 0.03);
          const cone = new THREE.ConeGeometry(0.4, 0.28, 4); cone.rotateY(Math.PI / 4); cone.translate(u, deck(u) + 1.16, v0); parts.stone.push(tint(cone, 0x8c877d, 0.03, rnd));
          // 翼牆：從橋頭柱斜向岸邊、往下收的石牆，把橋接進兩岸
          const ang = 0.6, dx = su * Math.cos(ang), dz = sv * Math.sin(ang);
          for (let k = 0; k < 5; k++) {
            const d = 0.55 + k * 0.5, uu = u + dx * d, vv = v0 + dz * d, gy = gAt(uu, vv), hgt = Math.max(0.25, 0.95 - k * 0.17);
            const yb = Math.min(gy, deck(u)) - 0.5;
            const g2 = new THREE.BoxGeometry(0.52, hgt + (gy - yb), 0.4);
            g2.applyMatrix4(M.compose(P.set(uu, (yb + gy + hgt) / 2, vv), Q.setFromEuler(E.set(0, -Math.atan2(dz, dx), 0)), S));
            parts.stone.push(tint(g2, sc(), 0.1, rnd));
            colliders.push(world(b, uu, vv, 0.32));
          }
        }
        for (let u = -half + 0.6; u <= half - 0.6; u += 0.5) colliders.push(world(b, u, sv * (w / 2 - 0.18), 0.3));
      }
      // 拱腳下的護岸石塊
      for (const u of [span0 - 0.4, span1 + 0.4]) for (const sv of [-1, 1]) B(parts.stone, 1.1, 0.7, 0.9, u, b.water + 0.1, sv * (w / 2 + 0.3), 0, 0.3 * sv, 0x77736b, 0.08);
    } else {
      const WOOD = [0x9a7552, 0x8c6844, 0xa47f58, 0x7f5e3e, 0x94704c];
      const wc = () => WOOD[Math.floor(rnd() * WOOD.length)];
      const DARK = 0x5c4530;
      // 木板橋面：一片片橫向木板順著拱度排，深淺、長短、微斜各不相同
      for (let u = -half + 0.2; u <= half - 0.2; u += 0.34) B(parts.plank, 0.3, 0.07, w + (rnd() - 0.5) * 0.12, u, deck(u) - 0.035 + (rnd() - 0.5) * 0.01, (rnd() - 0.5) * 0.05, slopeAt(b, u), (rnd() - 0.5) * 0.035, wc(), 0.1);
      // 兩根縱樑（分段跟著拱度）
      for (const sv of [-1, 1]) for (let u = -half; u < half - 0.01; u += 1) {
        const um = u + 0.5; B(parts.beam, 1.02, 0.22, 0.2, um, deck(um) - 0.18, sv * (w / 2 - 0.25), slopeAt(b, um), 0, DARK, 0.06);
      }
      // 水中的支柱（每側兩根）＋橫撐＋X 斜撐＋柱腳的護樁石
      for (const u of [b.w0 + 0.9, b.w1 - 0.9]) {
        for (const sv of [-1, 1]) {
          const top = deck(u) - 0.25, bot = gAt(u, sv * (w / 2 - 0.25)) - 0.4;
          B(parts.beam, 0.24, top - bot, 0.24, u, (top + bot) / 2, sv * (w / 2 - 0.25), 0, 0, DARK, 0.05);
          B(parts.stone, 0.6, 0.35, 0.6, u, b.water + 0.02, sv * (w / 2 - 0.25), 0, rnd(), 0x6e6a62, 0.08);
          // 斜撐：柱子往外撐到縱樑
          for (const su of [-1, 1]) { const ub = u + su * 0.55; B(parts.beam, 0.09, 0.85, 0.09, ub - su * 0.25, deck(u) - 0.62, sv * (w / 2 - 0.25), su * 0.62, 0, DARK, 0.05); }
        }
        B(parts.beam, 0.16, 0.16, w - 0.3, u, deck(u) - 0.45, 0, 0, 0, DARK, 0.05);
        const yA = deck(u) - 0.5, yB = b.water + 0.25, hy = (yA + yB) / 2, dy = yA - yB, dv = w - 0.5, ln = Math.hypot(dy, dv);
        for (const s2 of [-1, 1]) { const g2 = new THREE.BoxGeometry(0.08, 0.08, ln); g2.applyMatrix4(M.compose(P.set(u + 0.15, hy, 0), Q.setFromEuler(E.set(s2 * Math.atan2(dy, dv), 0, 0)), S)); parts.beam.push(tint(g2, DARK, 0.05, rnd)); }
      }
      // 兩端的橋台：石塊墊底＋一根橫放的枕木，橋頭不懸空
      for (const su of [-1, 1]) {
        const u = su * (half - 0.35), gy = Math.min(gAt(u, 0), deck(u));
        B(parts.stone, 0.9, deck(u) - gy + 0.4, w + 0.4, u, (deck(u) - 0.12 + gy - 0.5) / 2, 0, 0, 0, 0x76726a, 0.06);
        const log = new THREE.CylinderGeometry(0.16, 0.16, w + 0.5, 8); log.rotateX(Math.PI / 2); log.translate(u, deck(u) - 0.2, 0); parts.beam.push(tint(log, DARK, 0.05, rnd));
      }
      // 扶手：每段柱子，柱頂架橫木、中間一道橫條；兩端的柱子粗一點、有柱帽
      for (const sv of [-1, 1]) {
        const v0 = sv * (w / 2 - 0.08);
        const posts = []; for (let u = -half + 0.4; u <= half - 0.39; u += (L - 0.8) / 8) posts.push(u);
        posts.forEach((u, i) => {
          const end = i === 0 || i === posts.length - 1, t = end ? 0.2 : 0.14, hgt = end ? 1.2 : 1.05;
          B(parts.beam, t, hgt, t, u, deck(u) + hgt / 2 - 0.08, v0, 0, 0, DARK, 0.06);
          if (end) B(parts.beam, 0.26, 0.06, 0.26, u, deck(u) + hgt - 0.05, v0, 0, 0, 0x4a3726, 0.04);
        });
        for (let i = 0; i < posts.length - 1; i++) {
          const ua = posts[i], ub = posts[i + 1], ya = deck(ua) + 0.92, yb = deck(ub) + 0.92, um = (ua + ub) / 2;
          B(parts.plank, Math.hypot(ub - ua, yb - ya) + 0.06, 0.09, 0.13, um, (ya + yb) / 2, v0, Math.atan2(yb - ya, ub - ua), 0, wc(), 0.08);
          const yc = (ya + yb) / 2 - 0.42; B(parts.beam, Math.hypot(ub - ua, yb - ya), 0.06, 0.06, um, yc, v0, Math.atan2(yb - ya, ub - ua), 0, DARK, 0.05);
        }
        for (let u = -half + 0.5; u <= half - 0.5; u += 0.5) colliders.push(world(b, u, sv * (w / 2 - 0.05), 0.24));
      }
    }
    for (const [k, mat] of [['stone', stone], ['mortar', mortar], ['plank', plank], ['beam', beam]]) {
      if (!parts[k].length) continue;
      const list = parts[k].map((x) => { const y = x.index ? x.toNonIndexed() : x; if (!y.attributes.color) tint(y, 0xffffff, 0); if (y.attributes.uv === undefined) y.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(y.attributes.position.count * 2), 2)); return y; });
      const geo = mergeGeometries(list, false);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    root.add(g);
  }
  scene.add(root);
  return { root, list: bridges() };
}
/** 本地 (u, v) → 世界座標的碰撞圓。 */
function world(b, u, v, r) { return { x: b.cx + b.ux * u - b.uz * v, z: b.cz + b.uz * u + b.ux * v, r, bridge: b.id }; }
