// 第 028 層：針葉人狼森林裡的住民（2026-12 第二輪試玩回饋「森林可以加一些小木屋、可以有 NPC」）【本計畫原創】。
//  ・樵夫小屋（埃納爾）：圓木屋、劈柴墩與斧頭、柴堆、鋸木架、樹樁；
//  ・獵人小屋（希爾德）：圓木屋、晾皮架、門楣上的鹿角、弓架；
//  ・避雨小屋：林中給旅人躲暴風雨的空屋，門口有長凳與木牌。
// 小屋位置在 terrain.js 的 CABINS（forestClear 會讓樹避開空地）；兩位 NPC 站在屋前，按 E 交談（main.js 的 folkCard）。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundHeight, CABINS } from './world.js';
import { paintRock, woodTexture, canvasTexture, pebbleGeometry } from './paint.js';
import { T, at, boxG, prep } from './town.js';
import { makeFigure, attachProp, PROP_MAT, FIG_K as K } from './npcs.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 木瓦屋頂：一排排錯開的深色木瓦
const shingleTexture = () => canvasTexture(256, 256, (c, w, h) => {
  const r = mulberry(31);
  c.fillStyle = '#3e3024'; c.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row++) {
    const y = row * 32, off = (row % 2) * 16;
    for (let x = -off; x < w; x += 32) {
      const k = 40 + r() * 30;
      c.fillStyle = `rgb(${k + 30},${k + 16},${k})`; c.fillRect(x + 1, y + 1, 30, 30);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 1, y + 26, 30, 5);
    }
  }
});
// 木牌字
const plankSign = (lines) => canvasTexture(256, 128, (c, w, h) => {
  c.fillStyle = '#6a4c30'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 4; i++) c.fillRect(0, i * 32 + 30, w, 2);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach(([t, size, col], i) => { c.font = `bold ${size}px "Noto Serif TC","PMingLiU",serif`; c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(t, w / 2 + 2, h / (lines.length + 1) * (i + 1) + 2); c.fillStyle = col || '#f0e2c0'; c.fillText(t, w / 2, h / (lines.length + 1) * (i + 1)); });
});

function einarFigure() {
  const axe = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.9, 6), PROP_MAT.wood); h.position.y = 0.05; axe.add(h);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.17), PROP_MAT.iron || PROP_MAT.wood); head.position.set(0, 0.46, 0.06); axe.add(head);
  const o = {
    bw: 1.12, sw: 1.1, aw: 1.08, skin: 0xc48a68, pants: 0x4a4436, boots: 0x3a2a1c, tunic: 0x8a3a2a, sleeve: 0x7a3426, belt: 0x3a2a18, iris: 0x4a6a5a,
    brow: 0x8a5a30, lips: 0x9a5a4a, jw: 1.08,
    hair: (hh) => { hh.ell([0, 0.13, -0.025], [0.1, 0.08, 0.098], 0x8a5a30, K.HAIR, 0); hh.ell([0, 0.17, 0.0], [0.108, 0.06, 0.112], 0x3a4a3a, K.CLOTH, 0.02); hh.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },
    beard: (hh) => { hh.ell([0, -0.01, 0.06], [0.075, 0.08, 0.055], 0x8a5a30, K.HAIR, 0.03); },
    props: { R: attachProp(axe, { y: -0.3, z: 0.02 }) }
  };
  return makeFigure(o, (b) => {
    b.setLayer(1);
    b.ell([0, 1.18, 0], [0.215, 0.27, 0.15], 0x5a4a34, K.LEATHER, 0.03);                   // 皮背心
    b.cutBox([0, 1.2, 0.16], [0.07, 0.24, 0.08], 0.02, 0.02);
  });
}
function hildeFigure() {
  const bow = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.014, 5, 16, Math.PI * 0.9), PROP_MAT.wood); arc.rotation.z = Math.PI / 2 + 0.16; arc.position.y = 0.2; bow.add(arc);
  const o = {
    bw: 0.96, sw: 0.94, skin: 0xd8a888, pants: 0x3e4a36, boots: 0x4a3420, tunic: 0x4e5a3a, sleeve: 0x5a6644, belt: 0x4a3018, iris: 0x6a5a3a,
    brow: 0x3a2a1c, lips: 0xb06a5a,
    hair: (hh) => { hh.ell([0, 0.12, -0.03], [0.102, 0.09, 0.1], 0x3a2a1c, K.HAIR, 0); hh.ell([0, 0.0, -0.11], [0.04, 0.12, 0.035], 0x3a2a1c, K.HAIR, 0.01); hh.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },
    props: { L: attachProp(bow, { y: -0.3 }) }
  };
  return makeFigure(o, (b) => {
    b.setLayer(1);
    b.cap([0, 1.44, -0.02], [0, 0.8, -0.04], 0.19, 0.24, 0x3e4a30, K.CLOTH, 0.04);            // 斗篷
    b.cutBox([0, 1.05, 0.2], [0.15, 0.45, 0.12], 0.03, 0.03);
    b.box([0.12, 1.25, -0.22], [0.07, 0.4, 0.07], 0.02, 0x5a3a22, K.LEATHER, 0.02);        // 箭袋
    for (const dx of [-0.015, 0.015]) b.box([0.12 + dx, 1.5, -0.22], [0.006, 0.12, 0.006], 0.002, 0xd8d0c0, K.CLOTH, 0.001);
  });
}

export function buildForestFolk(scene, { colliders = [], boxes = [] } = {}) {
  const root = new THREE.Group(); root.name = 'forest-folk'; scene.add(root);
  const rand = mulberry(2828);
  const B = new Map();
  const put = (mat, g, M) => { const gg = prep(g); gg.applyMatrix4(M); if (!B.has(mat)) B.set(mat, []); B.get(mat).push(gg); };
  const circ = (F, lx, lz, r) => { const p = V(lx, 0, lz).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r }); };
  const logM = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x9a7450, roughness: 0.9 });
  const logEnd = new THREE.MeshStandardMaterial({ color: 0xc09a70, roughness: 0.95 });
  const darkWood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x5a4430, roughness: 0.9 });
  const roofM = new THREE.MeshStandardMaterial({ map: shingleTexture(), roughness: 0.95, side: THREE.DoubleSide });
  roofM.userData.rainRoof = true;
  const stone = paintRock(new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.92 }), { scale: 0.4, moss: 0.9, mossFrom: 0.35, wet: 0.35 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.8 });
  const hideM = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1, side: THREE.DoubleSide });
  const glow = [];                                          // 夜裡亮起的窗與燈籠

  /** 圓木小屋：寬 w（本地 x）、深 d（本地 z），門在 +z 面；F＝地基頂的座標系。 */
  function cabin(F, w, d, { door = 0, win = true, chimney = true } = {}) {
    const R = 0.15, H = 2.3, n = Math.round(H / (R * 1.85));
    put(stone, boxG(w + 0.5, 0.7, d + 0.5), at(F, 0, -0.32, 0));                          // 石基（坡地上往下埋）
    for (let i = 0; i < n; i++) {
      const y = R + i * R * 1.85, odd = i % 2;
      // 兩對牆交錯疊：長邊（沿 x）與短邊（沿 z）高度差半根，角落伸出去交叉
      for (const sz of [-1, 1]) {
        const z = sz * d / 2, yy = y + (odd ? 0 : R * 0.92);
        const doorGap = sz > 0 && yy < 1.95;
        const segs = doorGap ? [[-w / 2 - 0.35, door - 0.55], [door + 0.55, w / 2 + 0.35]] : (sz > 0 && win && yy > 0.95 && yy < 1.6) ? [[-w / 2 - 0.35, door - 0.55], [door + 0.55, w / 2 - 1.6], [w / 2 - 0.75, w / 2 + 0.35]] : [[-w / 2 - 0.35, w / 2 + 0.35]];
        for (const [a, b] of segs) { if (b - a < 0.2) continue; put(logM, new THREE.CylinderGeometry(R, R, b - a, 9), at(F, (a + b) / 2, yy, z, 0, 0, Math.PI / 2)); }
      }
      for (const sx of [-1, 1]) {
        const x = sx * w / 2, yy = y + (odd ? R * 0.92 : 0);
        const segs = (sx < 0 && win && yy > 0.95 && yy < 1.6) ? [[-d / 2 - 0.35, -0.5], [0.5, d / 2 + 0.35]] : [[-d / 2 - 0.35, d / 2 + 0.35]];
        for (const [a, b] of segs) put(logM, new THREE.CylinderGeometry(R, R, b - a, 9), at(F, x, yy, (a + b) / 2, 0, Math.PI / 2));
      }
    }
    // 山牆：一根根往上縮短的圓木
    const ridge = H + 1.35;
    for (const sx of [-1, 1]) for (let y = H + R; y < ridge - 0.1; y += R * 1.85) {
      const half = (d / 2 + 0.1) * (1 - (y - H) / (ridge - H)); if (half < 0.15) continue;
      put(logM, new THREE.CylinderGeometry(R * 0.95, R * 0.95, half * 2, 8), at(F, sx * w / 2, y, 0, 0, Math.PI / 2));
    }
    // 屋頂：兩片木瓦斜板＋屋脊圓木
    const slope = Math.atan2(ridge - H, d / 2 + 0.1), sl = Math.hypot(ridge - H, d / 2 + 0.1) + 0.55;
    for (const sz of [-1, 1]) {
      const g = boxG(w + 1.1, 0.1, sl, 0.5, 0.5);
      put(roofM, g, at(F, 0, (H + ridge) / 2 + 0.12, sz * (d / 4 + 0.05) + sz * 0.22, 0, -sz * slope));
    }
    put(darkWood, new THREE.CylinderGeometry(0.13, 0.13, w + 1.2, 8), at(F, 0, ridge + 0.17, 0, 0, 0, Math.PI / 2));
    // 門、門框、門前的石階；窗（夜裡亮）與窗板
    put(darkWood, boxG(1.0, 1.85, 0.08), at(F, door + 0.25, 0.95, d / 2 + 0.1, -0.9));    // 半開的門
    for (const sx of [-1, 1]) put(darkWood, boxG(0.12, 2.0, 0.2), at(F, door + sx * 0.58, 1.0, d / 2));
    put(darkWood, boxG(1.3, 0.14, 0.24), at(F, door, 2.02, d / 2));
    put(stone, boxG(1.3, 0.25, 0.7), at(F, door, -0.05, d / 2 + 0.55));
    const dark = new THREE.MeshStandardMaterial({ color: 0x140e0a, roughness: 1 });
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.85), dark); inside.applyMatrix4(at(F, door, 0.95, d / 2 - 0.05)); root.add(inside);
    if (win) {
      const wm = new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffa040, emissiveIntensity: 0 });
      for (const [x, z, ry] of [[w / 2 - 1.18, d / 2 - 0.02, 0], [-w / 2 + 0.02, 0, -Math.PI / 2]]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), wm); p.applyMatrix4(at(F, x, 1.28, z, ry)); root.add(p);
        put(darkWood, boxG(0.06, 0.62, 0.06), at(F, x, 1.28, z, ry));                       // 窗櫺
        for (const s of [-1, 1]) put(darkWood, boxG(0.36, 0.6, 0.04), at(F, x, 1.28, z, ry).multiply(T(s * 0.58, 0, 0.08, s * 0.5)));   // 窗板
      }
      glow.push(wm);
    }
    if (chimney) {
      put(stone, boxG(0.7, ridge + 0.9, 0.7), at(F, -w / 2 - 0.42, (ridge + 0.9) / 2 - 0.4, -d / 4));
      put(stone, boxG(0.85, 0.15, 0.85), at(F, -w / 2 - 0.42, ridge + 0.55, -d / 4));
    }
    // 碰撞：屋身＋煙囪
    const c0 = V(-w / 2 - 0.3, 0, -d / 2 - 0.3).applyMatrix4(F), c1 = V(w / 2 + 0.3, 0, d / 2 + 0.3).applyMatrix4(F);
    boxes.push({ x0: Math.min(c0.x, c1.x), x1: Math.max(c0.x, c1.x), z0: Math.min(c0.z, c1.z), z1: Math.max(c0.z, c1.z) });
    if (chimney) circ(F, -w / 2 - 0.42, -d / 4, 0.5);
  }
  const lantern = (F, x, y, z) => {
    put(iron, boxG(0.18, 0.26, 0.18), at(F, x, y, z));
    const m = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffb060, emissiveIntensity: 0 });
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.13), m); g.applyMatrix4(at(F, x, y, z)); root.add(g); glow.push(m);
  };
  const woodpile = (F, x, z, len = 2.4, rows = 4, ry = 0) => {
    for (let r = 0; r < rows; r++) for (let k = 0; k < Math.round(len / 0.26) - r; k++) {
      const lx = -len / 2 + 0.13 + k * 0.26 + r * 0.13, ly = 0.13 + r * 0.22;
      put(logM, new THREE.CylinderGeometry(0.12, 0.13, 0.55, 7), at(F, x, 0, z, ry).multiply(T(lx, ly, 0, 0, Math.PI / 2)));
      put(logEnd, new THREE.CircleGeometry(0.115, 7), at(F, x, 0, z, ry).multiply(T(lx, ly, 0.28)));
    }
    const p = V(x, 0, z).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r: len / 2 });
  };
  const stump = (F, x, z, r = 0.32, h = 0.5) => { put(logM, new THREE.CylinderGeometry(r, r * 1.15, h, 9), at(F, x, h / 2 - 0.05, z)); put(logEnd, new THREE.CircleGeometry(r, 9), at(F, x, h - 0.04, z, 0, -Math.PI / 2)); circ(F, x, z, r + 0.1); };

  const folk = {};
  for (const c of CABINS) {
    const [cx, cz] = c.pos;
    let gy = -1e9; for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) gy = Math.max(gy, groundHeight(cx + dx, cz + dz));
    const F = T(cx, gy + 0.08, cz, c.yaw);
    const G = (lx, lz) => { const p = V(lx, 0, lz).applyMatrix4(F); return T(p.x, groundHeight(p.x, p.z), p.z, c.yaw); };   // 貼地的屋外小物
    if (c.id === 'wood') {
      cabin(F, 5.2, 4.2, { door: -0.6 });
      lantern(F, 0.4, 2.0, 2.4);
      woodpile(F, 3.9, -0.6, 2.6, 5, Math.PI / 2);
      // 劈柴墩＋插在上面的斧頭、劈開的柴
      const Fb = G(1.8, 4.6); stump(Fb, 0, 0, 0.4, 0.55);
      put(darkWood, new THREE.CylinderGeometry(0.02, 0.025, 0.85, 6), at(Fb, 0.05, 0.85, 0.05, 0, 0.5, 0.3));
      put(iron, boxG(0.03, 0.14, 0.2), at(Fb, -0.04, 0.56, -0.02, 0, 0.5, 0.3));
      for (let k = 0; k < 7; k++) { const a = rand() * 6.28, d = 0.7 + rand() * 0.9; put(logM, new THREE.CylinderGeometry(0.07, 0.09, 0.45, 5, 1, false, 0, Math.PI), at(Fb, Math.cos(a) * d, 0.05, Math.sin(a) * d, rand() * 6, Math.PI / 2, 0)); }
      // 鋸木架與一根架上的圓木
      const Fs = G(-3.6, 4.0);
      for (const s of [-1, 1]) for (const t of [-1, 1]) put(darkWood, boxG(0.08, 1.1, 0.08), at(Fs, s * 0.9, 0.45, t * 0.22, 0, t * 0.35));
      put(logM, new THREE.CylinderGeometry(0.2, 0.22, 3.0, 9), at(Fs, 0, 0.85, 0, 0, 0, Math.PI / 2)); circ(Fs, -0.8, 0, 0.5); circ(Fs, 0.8, 0, 0.5);
      for (const [x, z] of [[-6, -3], [5, 6], [-2, 7.5], [7, -4], [-7.5, 3]]) stump(G(x, z), 0, 0, 0.3 + rand() * 0.15, 0.3 + rand() * 0.3);
      const fig = einarFigure(); fig.group.scale.setScalar(1.82 / 1.75);
      const p = V(1.0, 0, 5.4).applyMatrix4(F); fig.group.position.set(p.x, groundHeight(p.x, p.z), p.z); fig.group.rotation.y = c.yaw + 0.5;
      root.add(fig.group); colliders.push({ x: p.x, z: p.z, r: 0.4 });
      folk.einar = { fig, x: p.x, z: p.z };
    } else if (c.id === 'hunt') {
      cabin(F, 4.6, 4.0, { door: 0.5 });
      lantern(F, 1.4, 2.0, 2.2);
      // 門楣上的鹿角
      for (const s of [-1, 1]) { put(logEnd, new THREE.CylinderGeometry(0.025, 0.035, 0.5, 5), at(F, 0.5 + s * 0.18, 2.35, 2.1, 0, 0, s * 0.6)); put(logEnd, new THREE.CylinderGeometry(0.02, 0.025, 0.25, 5), at(F, 0.5 + s * 0.32, 2.55, 2.1, 0, 0.4, s * 0.2)); }
      // 晾皮架（兩張皮）、弓架、水桶
      const Fr = G(3.6, 3.6);
      for (const s of [-1, 1]) put(darkWood, boxG(0.1, 2.0, 0.1), at(Fr, s * 1.2, 0.95, 0));
      put(darkWood, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), at(Fr, 0, 1.9, 0, 0, 0, Math.PI / 2));
      for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.9, 1.2, 3, 3); const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.sin(pp.getX(i) * 3) * 0.05); put(hideM, g, at(Fr, s * 0.55, 1.25, 0.02, 0, 0, s * 0.04)); }
      circ(Fr, -1.2, 0, 0.3); circ(Fr, 1.2, 0, 0.3);
      const Fq = G(-1.6, 2.7);
      put(darkWood, boxG(1.2, 0.08, 0.1), at(Fq, 0, 1.4, 0)); for (const s of [-1, 1]) put(darkWood, boxG(0.08, 1.45, 0.08), at(Fq, s * 0.55, 0.72, 0));
      for (let k = 0; k < 3; k++) put(darkWood, new THREE.TorusGeometry(0.5, 0.012, 4, 12, Math.PI * 0.85), at(Fq, -0.35 + k * 0.35, 0.95, 0.08, 0, 0, Math.PI / 2 + 0.2));
      circ(Fq, 0, 0, 0.6);
      woodpile(F, -3.3, 0.6, 1.8, 3, Math.PI / 2);
      stump(G(2.2, 5.6), 0, 0, 0.36, 0.42);
      const fig = hildeFigure(); fig.group.scale.setScalar(1.68 / 1.75);
      const p = V(-0.2, 0, 4.6).applyMatrix4(F); fig.group.position.set(p.x, groundHeight(p.x, p.z), p.z); fig.group.rotation.y = c.yaw - 0.4;
      root.add(fig.group); colliders.push({ x: p.x, z: p.z, r: 0.4 });
      folk.hilde = { fig, x: p.x, z: p.z };
    } else {
      cabin(F, 4.0, 3.6, { door: 0, win: false, chimney: false });
      // 門口長凳＋木牌
      const Fb = G(1.9, 2.7); put(darkWood, boxG(1.6, 0.08, 0.4), at(Fb, 0, 0.45, 0)); for (const s of [-1, 1]) put(darkWood, boxG(0.1, 0.45, 0.35), at(Fb, s * 0.65, 0.22, 0)); circ(Fb, 0, 0, 0.6);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshStandardMaterial({ map: plankSign([['避雨小屋', 46], ['鐘響了就待在這裡', 22, '#e8d4a0']]), roughness: 0.9 }));
      sg.applyMatrix4(at(F, 0, 2.3, 1.9)); root.add(sg);
      woodpile(F, 2.7, -0.4, 1.5, 3, Math.PI / 2);
    }
  }
  for (const [mat, list] of B) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }

  let near = true;
  const tmp = V(0, 0, 0);
  return {
    root, folk,
    /** 玩家附近可以交談的人（'einar'、'hilde'），沒有就 null。 */
    nearest(px, pz) {
      for (const [k, o] of Object.entries(folk)) if (Math.hypot(px - o.x, pz - o.z) < 2.4) return k;
      return null;
    },
    update(t, dt, ctx) {
      // 遠處整組隱藏（省畫）；夜裡窗戶與燈籠亮起；人物看向走近的玩家
      const d = Math.min(...CABINS.map((c) => Math.hypot(ctx.camX - c.pos[0], ctx.camZ - c.pos[1])));
      const vis = d < 160;
      if (vis !== near) { root.visible = vis; near = vis; }
      if (!vis) return;
      for (const m of glow) m.emissiveIntensity = 1.6 * ctx.night;
      for (const [k, o] of Object.entries(folk)) {
        const dd = Math.hypot(ctx.px - o.x, ctx.pz - o.z);
        if (dd > 60) continue;
        if (dd < 7) o.fig.lookAt(o.fig.group.worldToLocal(tmp.set(ctx.px, ctx.py + 1.5, ctx.pz))); else o.fig.lookAt(V(0, 1.5, 1));
        const A = o.fig.arms;
        if (k === 'einar') { A[1].target.set(0.24, 1.0, 0.18); A[0].target.set(-0.24, 0.62, 0.05 + 0.02 * Math.sin(t * 1.1)); }
        else { A[0].target.set(-0.22, 1.0, 0.2); A[1].target.set(0.24, 0.62, 0.05); }
        o.fig.pose(dt);
      }
    }
  };
}
