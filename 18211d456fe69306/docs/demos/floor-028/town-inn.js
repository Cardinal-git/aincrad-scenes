// 旅店「狼燈亭」【本計畫原創】：擴建後移到東側市場街（從北城門往南走的左手邊，正面朝西），改成兩層的民宿。
// 一樓是酒吧：L 形吧台（赫爾嘉）、背牆酒架與酒桶、吧台高腳凳、壁爐、圓桌、布告板、吊燈。
// 二樓是客房：沿正面牆的四張床（布簾與木板隔開）、你的床與床尾的寄物箱、衣櫃、洗臉台、小桌。
// 外觀：石砌一樓＋木構二樓、門廊、長凳、酒桶、柴堆、門口的暴風雨燈（三聲鐘之後點亮）。
// 樓層邏輯見 storey.js，互動見 inn.js。AI-assisted（Claude），human_curator: @clktease。

import { flameMaterial } from './paint.js';
import { levelKit, makeStorey } from './storey.js';

/** 布告板上釘著的幾張紙（純裝飾）。 */
function innBoardTexture(THREE) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d');
  g.fillStyle = '#6b5236'; g.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + Math.random() * 40},${28 + Math.random() * 25},15,${0.25 + Math.random() * 0.3})`; g.fillRect(Math.random() * 512, Math.random() * 320, 2 + Math.random() * 3, 2); }
  const notes = [[30, 26, 150, 120, '#e8dfc4'], [200, 18, 120, 150, '#ddd2b0'], [345, 34, 140, 104, '#efe6cf'], [44, 168, 130, 128, '#e2d6b6'], [214, 190, 150, 110, '#ebe1c6'], [384, 160, 104, 136, '#d9cba6']];
  for (const [x, y, w, h, col] of notes) {
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((Math.random() - 0.5) * 0.12);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
    g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#4a3a2a'; for (let k = 0; k < 6; k++) g.fillRect(-w / 2 + 12, -h / 2 + 18 + k * (h - 30) / 6, (w - 24) * (0.5 + Math.random() * 0.5), 3);
    g.fillStyle = '#7a2a1c'; g.beginPath(); g.arc(0, -h / 2 + 7, 4, 0, 7); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** 攤開的狼皮輪廓（身體、四條腿、頭、尾），寬 w、長 h；UV 依外框正規化。 */
function peltGeo(THREE, w, h) {
  const P = [[0, 0.5], [0.09, 0.42], [0.13, 0.46], [0.16, 0.36], [0.3, 0.33], [0.42, 0.38], [0.48, 0.22], [0.38, 0.1], [0.36, -0.05], [0.44, -0.2], [0.5, -0.38],
    [0.36, -0.34], [0.22, -0.3], [0.08, -0.38], [0.04, -0.5]];
  const pts = P.map(([x, y]) => new THREE.Vector2(x * w, y * h));
  const full = [...pts, ...pts.slice().reverse().map((v) => new THREE.Vector2(-v.x, v.y))];
  const g = new THREE.ShapeGeometry(new THREE.Shape(full));
  const uv = g.attributes.uv, pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
}

export function buildInn(K) {
  const { THREE, scene, Y, M, put, T, at, V, boxG, beam, toWorld, spot, roof, chimney, windowAt, wallLantern, signMat, barrel, crate, woodpile, colliders, anim, rand, uTime, out } = K;
  const PI = Math.PI, E = PI / 2;
  const { OX = 47.6, OZ = 203, RY = -E } = K;               // 2026-12 第二版：移到東側市場街（城的左側），正面朝西對著東街
  const F = T(OX, Y, OZ, RY);
  const w = 13, d = 10, TW = 0.45, ix = w / 2 - TW, iz = d / 2 - TW, zf = d / 2;
  const FY1 = 0.05, h1 = 3.6, yT1 = 0.35 + h1, FY2 = yT1 + 0.2, h2 = 3.1, yT2 = FY2 + h2;
  const GAP = 1.6, DH = 2.62;
  const SX0 = 0.4, SX1 = -4.6, SZ = -3.1, NSTEP = 10, RAILX = -0.7;   // 樓梯沿後牆，由 SX0（底）往西爬到 SX1（頂）
  const fz = 1.7;                                                  // 壁爐（西牆）
  const { seg, wBox, wall, lvBox, lvCirc, L1, L2 } = levelKit(K, F);
  const lights = [];
  const mug = new THREE.CylinderGeometry(0.045, 0.04, 0.11, 10);
  const bottle = new THREE.MeshStandardMaterial({ color: 0x2c4630, roughness: 0.18, metalness: 0.1 });
  const blanket = new THREE.MeshStandardMaterial({ map: M.cloth.map, color: 0x4f6a8e, roughness: 0.95 });
  const object = (o, x, y, z, ry = 0) => { at(F, x, y, z, ry).decompose(o.position, o.quaternion, o.scale); o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); scene.add(o); return o; };

  // ---------------- 外殼：基座、石砌一樓（門洞）、木構二樓、角石、腰線、屋頂 ----------------
  const XO = w / 2 + 0.25, ZO = d / 2 + 0.25, g0 = -GAP / 2, g1 = GAP / 2;
  for (const [x0, x1, z0, z1] of [[-XO, XO, -ZO, -iz], [-XO, -ix, -iz, iz], [ix, XO, -iz, iz], [-XO, g0, iz, ZO], [g1, XO, iz, ZO]]) seg(M.wall, x0, x1, z0, z1, -0.35, 0.35);
  for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, -d / 2, -iz], [-w / 2, -ix, -iz, iz], [ix, w / 2, -iz, iz], [-w / 2, g0, iz, d / 2], [g1, w / 2, iz, d / 2]]) seg(M.wall, x0, x1, z0, z1, 0.35, yT1);
  seg(M.wall, g0, g1, iz, d / 2, DH, yT1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0, y = 0.6; y < yT1 - 0.2; y += 0.44, k++) {
    const a = k % 2 ? 0.42 : 0.66, b = k % 2 ? 0.66 : 0.42;
    put(M.quoin, boxG(a, 0.4, b), at(F, sx * (w / 2 - a / 2 + 0.04), y, sz * (d / 2 - b / 2 + 0.04)));
  }
  for (const s of [-1, 1]) { put(M.quoin, boxG(w + 0.24, 0.22, 0.12), at(F, 0, yT1 + 0.1, s * (d / 2 + 0.06))); put(M.quoin, boxG(0.12, 0.22, d), at(F, s * (w / 2 + 0.06), yT1 + 0.1, 0)); }
  // 二樓：木板牆（同樣 0.45 m 厚）＋外側的木骨架（柱、上下橫樑、兩端斜撐）
  for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, -d / 2, -iz], [-w / 2, w / 2, iz, d / 2], [-w / 2, -ix, -iz, iz], [ix, w / 2, -iz, iz]]) seg(M.plank, x0, x1, z0, z1, yT1 + 0.21, yT2, 0.77);
  for (const [cx, cz, tx, tz, L] of [[0, d / 2, 1, 0, w], [0, -d / 2, 1, 0, w], [w / 2, 0, 0, 1, d], [-w / 2, 0, 0, 1, d]]) {
    const nx = Math.sign(cx), nz = Math.sign(cz), o = 0.07, y0 = yT1 + 0.21;
    const P = (s, y) => V(cx + tx * s + nx * o, y, cz + tz * s + nz * o);
    const n = Math.max(2, Math.round(L / 1.8)), sAt = (i) => -L / 2 + 0.1 + (L - 0.2) * i / n;
    for (let i = 0; i <= n; i++) beam(F, M.beam, P(sAt(i), y0), P(sAt(i), yT2), 0.2, 0.2);
    beam(F, M.beam, P(-L / 2, y0 + 0.1), P(L / 2, y0 + 0.1), 0.22, 0.22);
    beam(F, M.beam, P(-L / 2, yT2 - 0.1), P(L / 2, yT2 - 0.1), 0.22, 0.22);
    beam(F, M.beam, P(sAt(0), y0 + 0.2), P(sAt(1), yT2 - 0.2), 0.16, 0.16);
    beam(F, M.beam, P(sAt(n), y0 + 0.2), P(sAt(n - 1), yT2 - 0.2), 0.16, 0.16);
  }
  const ridgeY = roof(F, w + 0.3, d + 0.3, yT2 + 0.05, 0.72, 0.55);
  wall(-XO, XO, -ZO, -iz); wall(-XO, -ix, -iz, iz); wall(ix, XO, -iz, iz); wall(-XO, g0, iz, ZO); wall(g1, XO, iz, ZO);

  // ---------------- 地板、二樓樓板（留樓梯井）、天花與橫樑、護牆板 ----------------
  seg(M.plank, -ix, ix, -iz, iz, -0.05, FY1);
  seg(M.plank, g0, g1, iz, ZO, -0.05, FY1);
  seg(M.plank, -ix, ix, SZ, iz, yT1, FY2); seg(M.plank, SX0, ix, -iz, SZ, yT1, FY2); seg(M.plank, -ix, SX1, -iz, SZ, yT1, FY2);
  for (const z of [-1.6, 0.2, 2.0, 3.8]) seg(M.beam, -ix, ix, z - 0.12, z + 0.12, yT1 - 0.34, yT1);
  seg(M.beam, SX1, SX0, SZ - 0.1, SZ + 0.1, yT1 - 0.34, FY2);
  seg(M.plank, -ix, ix, -iz, iz, yT2 - 0.12, yT2 - 0.08);
  for (let x = -ix + 0.9; x < ix; x += 1.7) seg(M.beam, x - 0.11, x + 0.11, -iz, iz, yT2 - 0.36, yT2 - 0.12);
  for (const [y0, gg0, gg1] of [[FY1, g0, g1], [FY2, 0, 0]]) {
    const parts = gg0 === gg1 ? [[-ix, ix, -iz, -iz + 0.04], [-ix, -ix + 0.04, -iz, iz], [ix - 0.04, ix, -iz, iz], [-ix, ix, iz - 0.04, iz]]
      : [[-ix, ix, -iz, -iz + 0.04], [-ix, -ix + 0.04, -iz, iz], [ix - 0.04, ix, -iz, iz], [-ix, gg0, iz - 0.04, iz], [gg1, ix, iz - 0.04, iz]];
    for (const [x0, x1, z0, z1] of parts) seg(M.plank, x0, x1, z0, z1, y0, y0 + 1.0, 1);
    for (const [x0, x1, z0, z1] of parts) seg(M.beam, x0, x1, z0, z1, y0 + 0.98, y0 + 1.06);
  }

  // ---------------- 窗（外側 windowAt＋室內透光窗格） ----------------
  const inWin = (x, y, z, ry) => {
    const G = at(F, x, y, z, ry);
    put(M.pane, new THREE.PlaneGeometry(0.86, 1.1), G);
    for (const s of [-1, 1]) { put(M.beam, boxG(1.04, 0.12, 0.1), at(G, 0, s * 0.6, 0.03)); put(M.beam, boxG(0.12, 1.3, 0.1), at(G, s * 0.49, 0, 0.03)); }
    put(M.beam, boxG(0.05, 1.1, 0.04), at(G, 0, 0, 0.02)); put(M.beam, boxG(0.86, 0.05, 0.04), at(G, 0, 0.05, 0.02));
    put(M.beam, boxG(1.1, 0.06, 0.22), at(G, 0, -0.62, 0.1));
  };
  const y1w = 0.35 + h1 * 0.55, y2w = FY2 + 1.7;
  for (const x of [-4.6, -2.3, 2.3, 4.6]) { windowAt(F, x, y1w, d / 2 + 0.02, 0, true); inWin(x, y1w, iz - 0.01, PI); }
  for (const x of [-4.6, -1.7, 1.7, 4.6]) { windowAt(F, x, y2w, d / 2 + 0.09, 0, rand() < 0.7, rand() < 0.5); inWin(x, y2w, iz - 0.01, PI); }
  for (const x of [2.6, 4.6]) { windowAt(F, x, y2w, -d / 2 - 0.09, PI, true, false); inWin(x, y2w, -iz + 0.01, 0); }
  windowAt(F, -w / 2 - 0.02, y1w, -1.4, -E, true, false); inWin(-ix + 0.01, y1w, -1.4, E);
  windowAt(F, w / 2 + 0.02, y1w, 1.6, E, true, false); inWin(ix - 0.01, y1w, 1.6, -E);
  for (const s of [-1, 1]) { windowAt(F, s * (w / 2 + 0.09), y2w, -1.3, s * E, true, false); inWin(s * (ix - 0.01), y2w, -1.3, -s * E); }

  // ---------------- 門（左鉸鏈、向內開）、門框、店招 ----------------
  let door;
  {
    for (const s of [-1, 1]) put(M.beam, boxG(0.22, DH + 0.1, 0.26, 1.6, 0.4), at(F, s * (GAP / 2 + 0.1), (DH + 0.1) / 2, zf + 0.06));
    put(M.beam, boxG(GAP + 0.66, 0.28, 0.3), at(F, 0, DH + 0.12, zf + 0.07));
    put(M.quoin, boxG(GAP + 0.6, 0.08, 0.8), at(F, 0, 0.04, zf + 0.4));
    const hinge = new THREE.Group(); at(F, -GAP / 2 + 0.03, 0.05, iz + TW * 0.45).decompose(hinge.position, hinge.quaternion, hinge.scale);
    const leaf = new THREE.Group(); hinge.add(leaf);
    const LW = GAP - 0.06, LH = DH - 0.08;
    const slab = new THREE.Mesh(boxG(LW, LH, 0.08, 0.77, 0.38), M.door); slab.position.set(LW / 2, LH / 2, 0); leaf.add(slab);
    for (const yy of [0.45, LH - 0.45, LH / 2]) for (const sz of [-1, 1]) { const b = new THREE.Mesh(boxG(LW * 0.86, 0.07, 0.02), M.iron); b.position.set(LW * 0.45, yy, sz * 0.05); leaf.add(b); }
    for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 12), M.iron); r.position.set(LW - 0.22, LH * 0.47, sz * 0.07); leaf.add(r); }
    leaf.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(hinge);
    const col = { ...wBox(g0, g1, iz - 0.05, d / 2 + 0.05, 0), off: false };
    col.z0 -= 0.15; col.z1 += 0.15; K.boxes.push(col);
    door = { leaf, col, pos: toWorld(F, 0, 1.2, zf), outside: toWorld(F, 0, 0, zf + 1.2), inside: toWorld(F, 0, 0, iz - 1.2) };
    wallLantern(F, 1.15, 2.35, zf);
    const sx = -1.6;
    beam(F, M.iron, V(sx, 3.0, zf - 0.05), V(sx, 3.0, zf + 1.35), 0.06);
    beam(F, M.iron, V(sx, 2.4, zf), V(sx, 3.0, zf + 0.9), 0.04);
    put(signMat('inn'), boxG(1.3, 0.62, 0.06), at(F, sx, 2.5, zf + 0.95, E));
    for (const s of [-1, 1]) beam(F, M.iron, V(sx, 2.81, zf + 0.95 + s * 0.5), V(sx, 3.0, zf + 0.95 + s * 0.5), 0.02);
  }

  // ---------------- 一樓：壁爐（西牆），煙囪穿過二樓 ----------------
  {
    const f0 = -ix, f1 = -ix + 0.75;
    seg(M.quoin, f0, f0 + 1.2, fz - 1.3, fz + 1.3, 0, 0.1);
    for (const s of [-1, 1]) seg(M.wall, f0, f1, fz + s * 0.72 - (s < 0 ? 0.38 : 0), fz + s * 0.72 + (s > 0 ? 0.38 : 0), 0.1, 1.32);
    seg(M.wall, f0, f1 - 0.1, fz - 1.0, fz + 1.0, 1.44, yT1 - 0.34);
    seg(M.wall, f0, f1 - 0.15, fz - 0.9, fz + 0.9, FY2, yT2 - 0.36);
    seg(M.beam, f0, f1 + 0.14, fz - 1.28, fz + 1.28, 1.3, 1.46);
    seg(M.slit, f0, f0 + 0.12, fz - 0.72, fz + 0.72, 0.1, 1.3);
    seg(M.slit, f0, f1 - 0.12, fz - 0.72, fz + 0.72, 1.24, 1.3);
    for (const s of [-1, 1]) seg(M.slit, f0, f1 - 0.05, fz + s * 0.7 - 0.02, fz + s * 0.7 + 0.02, 0.1, 1.24);
    const log = new THREE.CylinderGeometry(0.075, 0.085, 0.8, 7).rotateX(E);
    put(M.bark, log, at(F, f0 + 0.32, 0.2, fz, 0.25)); put(M.bark, log, at(F, f0 + 0.48, 0.2, fz, -0.3)); put(M.bark, log, at(F, f0 + 0.4, 0.33, fz, 0.05, 0, 0.15));
    for (const s of [-1, 1]) { seg(M.iron, f0 + 0.12, f0 + 0.66, fz + s * 0.42 - 0.025, fz + s * 0.42 + 0.025, 0.1, 0.15); seg(M.iron, f0 + 0.62, f0 + 0.67, fz + s * 0.42 - 0.025, fz + s * 0.42 + 0.025, 0.1, 0.42); }
    chimney(F, -ix + 0.05, fz, ridgeY + 1.3, 1, yT2 - 0.3);
    put(M.pelt, peltGeo(THREE, 1.25, 1.0).rotateZ(E), at(F, f1 - 0.09, 2.42, fz, E));
    woodpile(at(F, -ix + 0.45, 0.05, fz + 1.75, 0), 10);
    put(M.cloth, new THREE.PlaneGeometry(2.0, 1.4), at(F, -4.3, 0.065, fz, 0, -E));
    const fireMat = flameMaterial(uTime);
    for (let k = 0; k < 3; k++) for (const r of [0, E]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42 - Math.abs(k - 1) * 0.1, 0.62 - Math.abs(k - 1) * 0.16), fireMat);
      at(F, f0 + 0.4, 0.5 - Math.abs(k - 1) * 0.08, fz + (k - 1) * 0.2, r + k * 0.4).decompose(m.position, m.quaternion, m.scale);
      m.renderOrder = 2; scene.add(m);
    }
    const fire = new THREE.PointLight(0xff7a30, 0, 11, 1.7); fire.position.copy(toWorld(F, f0 + 1.0, 0.75, fz)); scene.add(fire);
    lights.push({ light: fire, base: 7, flicker: 1, lv: 1 });
    out._innFireMat = fireMat;
    lvBox(1, f0, f0 + 1.2, fz - 1.3, fz + 1.3, 0.15); lvBox(2, f0, f1 - 0.15, fz - 0.9, fz + 0.9, 0.15);
  }

  // ---------------- 一樓酒吧：L 形吧台、背牆酒架、酒桶、高腳凳 ----------------
  {
    const c0 = 2.5;
    seg(M.plank, c0, ix, -0.95, -0.35, 0.05, 1.02); seg(M.door, c0 - 0.08, ix, -1.02, -0.26, 1.02, 1.1);
    seg(M.plank, c0, c0 + 0.6, -2.3, -0.95, 0.05, 1.02); seg(M.door, c0 - 0.08, c0 + 0.68, -2.38, -1.02, 1.02, 1.1);
    for (let x = c0 + 0.2; x < ix; x += 0.72) seg(M.beam, x - 0.05, x + 0.05, -0.35, -0.3, 0.05, 1.02);
    seg(M.iron, c0, ix, -0.3, -0.26, 0.22, 0.26);                     // 腳踏鐵條
    lvBox(1, c0, ix, -0.95, -0.35, 0.22); lvBox(1, c0, c0 + 0.6, -2.3, -0.95, 0.22);
    for (const [x, z] of [[3.0, -0.6], [3.16, -0.72], [5.5, -0.58], [4.1, -0.62]]) put(M.bronze, mug, at(F, x, 1.155, z));
    put(M.paper, boxG(0.32, 0.03, 0.24), at(F, 5.0, 1.115, -0.66, 0.2));
    put(M.lamp, boxG(0.05, 0.12, 0.05), at(F, 3.7, 1.16, -0.55));
    for (const x of [3.3, 4.6, 5.95]) seg(M.beam, x - 0.05, x + 0.05, -iz, -iz + 0.36, 0.05, 2.65);
    for (const y of [1.2, 1.7, 2.2]) {
      seg(M.plank, 3.25, ix, -iz, -iz + 0.36, y, y + 0.05);
      for (let x = 3.45; x < 5.85; x += 0.17 + rand() * 0.12) if (rand() < 0.75) {
        const h = 0.18 + rand() * 0.12;
        put(rand() < 0.75 ? bottle : M.bronze, new THREE.CylinderGeometry(0.04, 0.045, h, 8), at(F, x, y + 0.05 + h / 2, -iz + 0.18 + (rand() - 0.5) * 0.08));
      }
    }
    // 吧台後的橫放酒桶架（兩層三桶，木塞龍頭）
    const keg = new THREE.CylinderGeometry(0.3, 0.3, 0.7, 12).rotateX(E);
    for (let k = 0; k < 3; k++) {
      put(M.door, keg, at(F, ix - 0.45, 0.42, -2.6 + k * 0.7)); put(M.iron, new THREE.TorusGeometry(0.3, 0.02, 4, 14).rotateY(E), at(F, ix - 0.45, 0.42, -2.6 + k * 0.7 - 0.25));
      put(M.beam, boxG(0.06, 0.06, 0.14), at(F, ix - 0.82, 0.42, -2.6 + k * 0.7, E));
    }
    seg(M.beam, ix - 0.9, ix, -3.0, -0.9, 0.05, 0.12);
    lvBox(1, ix - 0.85, ix, -3.0, -0.9, 0.1);
    for (const [x, z] of [[5.4, -3.35]]) { const p = toWorld(F, x, 0, z); barrel(p.x, p.z, 0.85); L1.push(colliders[colliders.length - 1]); colliders[colliders.length - 1].r0 = colliders[colliders.length - 1].r; }
    spot('helga', F, 4.25, -1.7, 0); out.spots.helga.y = Y + FY1;
    out.spots.helga.lamp = toWorld(F, 4.25, 1.12, -0.66); out.spots.helga.wipe = true;
    // 高腳凳
    for (const x of [3.2, 4.3, 5.4]) {
      put(M.door, new THREE.CylinderGeometry(0.2, 0.19, 0.05, 12), at(F, x, 0.74, 0.2));
      for (let l = 0; l < 3; l++) { const b = l / 3 * PI * 2; beam(F, M.beam, V(x + Math.cos(b) * 0.1, 0.72, 0.2 + Math.sin(b) * 0.1), V(x + Math.cos(b) * 0.17, 0.05, 0.2 + Math.sin(b) * 0.17), 0.035); }
      put(M.iron, new THREE.TorusGeometry(0.14, 0.012, 4, 12).rotateX(E), at(F, x, 0.3, 0.2));
      lvCirc(1, x, 0.2, 0.32);
    }
  }

  // ---------------- 一樓：布告板（後牆）、桌椅、吊燈 ----------------
  const nb = 1.6, nbz = -iz + 0.07;
  put(new THREE.MeshStandardMaterial({ map: innBoardTexture(THREE), roughness: 0.95 }), new THREE.PlaneGeometry(1.7, 1.06), at(F, nb, 1.75, nbz));
  seg(M.beam, nb - 0.95, nb + 0.95, -iz, nbz + 0.04, 2.28, 2.4); seg(M.beam, nb - 0.95, nb + 0.95, -iz, nbz + 0.04, 1.1, 1.22);
  for (const s of [-1, 1]) seg(M.beam, nb + s * 0.9 - 0.06, nb + s * 0.9 + 0.06, -iz, nbz + 0.04, 0.05, 2.4);
  seg(M.plank, nb - 1.05, nb + 1.05, -iz, nbz + 0.28, 2.4, 2.46);
  const tableAt = (x, z) => {
    put(M.door, new THREE.CylinderGeometry(0.58, 0.56, 0.06, 18), at(F, x, 0.78, z));
    put(M.beam, new THREE.CylinderGeometry(0.07, 0.09, 0.72, 8), at(F, x, 0.41, z));
    for (const r of [0, E]) put(M.beam, boxG(0.8, 0.06, 0.1), at(F, x, 0.08, z, r));
    put(M.lamp, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), at(F, x + 0.12, 0.86, z - 0.05));
    put(M.bronze, mug, at(F, x - 0.2, 0.865, z + 0.15));
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * PI * 2 + x, sx = x + Math.cos(a) * 0.85, sz = z + Math.sin(a) * 0.85;
      put(M.door, new THREE.CylinderGeometry(0.19, 0.18, 0.05, 12), at(F, sx, 0.47, sz));
      for (let l = 0; l < 3; l++) { const b = l / 3 * PI * 2; beam(F, M.beam, V(sx + Math.cos(b) * 0.12, 0.45, sz + Math.sin(b) * 0.12), V(sx + Math.cos(b) * 0.17, 0.05, sz + Math.sin(b) * 0.17), 0.04); }
    }
    lvCirc(1, x, z, 0.95);
  };
  const TA = [-2.7, 1.9], TB = [-3.0, -1.1], TC = [3.7, 2.3];
  tableAt(...TA); tableAt(...TB); tableAt(...TC);
  {
    const hx = 0.4, hz = 0.7;
    beam(F, M.iron, V(hx, yT1 - 0.34, hz), V(hx, 3.1, hz), 0.025);
    put(M.lamp, boxG(0.24, 0.32, 0.24), at(F, hx, 2.94, hz));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(M.iron, boxG(0.03, 0.36, 0.03), at(F, hx + sx * 0.125, 2.94, hz + sz * 0.125));
    put(M.iron, new THREE.ConeGeometry(0.22, 0.16, 4).rotateY(PI / 4), at(F, hx, 3.18, hz));
    const hang = new THREE.PointLight(0xffb468, 0, 13, 1.5); scene.add(hang);
    lights.push({ light: hang, base: 6.5, flicker: 0.25, pos1: toWorld(F, hx, 2.7, hz), pos2: toWorld(F, 0.5, FY2 + 2.3, 0.8) });
    hang.position.copy(lights[lights.length - 1].pos1);
  }

  // ---------------- 樓梯（10 階、實心）＋扶手；二樓樓梯井欄杆；樓梯頂端下方的櫥櫃 ----------------
  {
    const rise = (FY2 - FY1) / NSTEP, run = (SX0 - SX1) / NSTEP;
    for (let i = 0; i < NSTEP; i++) {
      const x1 = SX0 - i * run, x0 = x1 - run, top = FY1 + (i + 1) * rise;
      seg(M.beam, x0, x1, -iz, SZ, FY1, top - 0.06);
      seg(M.plank, x0, x1 + 0.03, -iz, SZ + 0.03, top - 0.06, top);
    }
    beam(F, M.beam, V(SX0, FY1 + 0.3, SZ + 0.06), V(SX1, FY2 + 0.1, SZ + 0.06), 0.1, 0.22);
    for (let i = 0; i <= NSTEP; i += 2) { const x = SX0 - i * run - 0.12, y = FY1 + i * rise; beam(F, M.beam, V(x, y, SZ + 0.08), V(x, y + 1.0, SZ + 0.08), 0.06); }
    beam(F, M.beam, V(SX0 - 0.12, FY1 + 1.0, SZ + 0.08), V(SX1, FY2 + 0.95, SZ + 0.08), 0.07);
    for (let x = SX1 + 0.3; x < SX0; x += 0.55) put(M.beam, boxG(0.06, 0.95, 0.06), at(F, x, FY2 + 0.47, SZ + 0.13));
    put(M.beam, boxG(SX0 - SX1, 0.08, 0.12), at(F, (SX0 + SX1) / 2, FY2 + 0.98, SZ + 0.13));
    for (let z = -iz + 0.3; z < SZ; z += 0.55) put(M.beam, boxG(0.06, 0.95, 0.06), at(F, SX0 + 0.06, FY2 + 0.47, z));
    put(M.beam, boxG(0.12, 0.08, SZ + iz), at(F, SX0 + 0.06, FY2 + 0.98, (SZ - iz) / 2));
    wall(SX1, RAILX, SZ - 0.05, SZ + 0.12, 0.12);                       // 樓梯內側（兩層都擋）
    lvBox(2, RAILX, SX0 + 0.12, SZ - 0.05, SZ + 0.12, 0.12);              // 二樓：樓梯井下段的欄杆
    lvBox(2, SX0 - 0.05, SX0 + 0.14, -iz, SZ, 0.12);                      // 二樓：樓梯底端那一側
    // 樓梯頂端下方（一樓）：擺滿杯盤的木櫥櫃
    seg(M.beam, -ix, SX1, -iz, SZ, FY1, yT1 - 0.34);
    for (const y of [0.9, 1.6, 2.3]) { seg(M.plank, -ix + 0.05, SX1, SZ - 0.02, SZ + 0.04, y, y + 0.04); for (let k = 0; k < 4; k++) put(M.bronze, mug, at(F, -ix + 0.3 + k * 0.32, y + 0.1, SZ + 0.12)); }
    lvBox(1, -ix, SX1, -iz, SZ, 0.12);
  }

  // ---------------- 二樓客房：四張床（布簾、木板隔間）、寄物箱、衣櫃、洗臉台、小桌 ----------------
  const Y2 = FY2;
  const bedAt = (cx, mine) => {
    const b0 = cx - 0.6, b1 = cx + 0.6, z0 = iz - 2.15, z1 = iz;
    seg(M.beam, b0, b1, z0, z1 - 0.05, Y2 + 0.22, Y2 + 0.36);
    for (const x of [b0 + 0.06, b1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.1]) seg(M.beam, x - 0.06, x + 0.06, z - 0.06, z + 0.06, Y2, Y2 + 0.3);
    seg(M.beam, b0, b1, z1 - 0.1, z1, Y2, Y2 + 1.1); seg(M.beam, b0, b1, z0, z0 + 0.08, Y2, Y2 + 0.7);
    seg(M.paper, b0 + 0.06, b1 - 0.06, z0 + 0.1, z1 - 0.12, Y2 + 0.36, Y2 + 0.54);
    seg(mine ? M.cloth : blanket, b0 + 0.02, b1 - 0.02, z0 + 0.09, z1 - 0.78, Y2 + 0.47, Y2 + 0.6);
    seg(M.paper, b0 + 0.18, b1 - 0.18, z1 - 0.56, z1 - 0.16, Y2 + 0.54, Y2 + 0.67);
    lvBox(2, b0, b1, z0, z1, 0.15);
  };
  bedAt(-4.6, false); bedAt(-1.7, false); bedAt(1.7, false); bedAt(4.6, true);
  for (const x of [-3.15, 3.15]) {                                    // 布簾隔間
    beam(F, M.iron, V(x, Y2 + 2.3, iz - 2.3), V(x, Y2 + 2.3, iz), 0.03);
    put(M.cloth, new THREE.PlaneGeometry(1.3, 2.1), at(F, x, Y2 + 1.2, iz - 0.75, E));
    lvBox(2, x - 0.06, x + 0.06, iz - 1.45, iz, 0.1);
  }
  seg(M.plank, -0.05, 0.05, iz - 2.3, iz, Y2, Y2 + 1.8); seg(M.beam, -0.08, 0.08, iz - 2.35, iz, Y2 + 1.8, Y2 + 1.88);
  lvBox(2, -0.06, 0.06, iz - 2.3, iz, 0.12);
  put(M.pelt, peltGeo(THREE, 1.0, 1.6), at(F, 4.6, Y2 + 0.016, iz - 2.9, 0.25 + E, -E));
  // 寄物箱（你的床尾）：木箱、鐵條、鎖扣；箱蓋可以打開
  const chest = new THREE.Group(), lid = new THREE.Group();
  { const base = new THREE.Mesh(boxG(0.9, 0.42, 0.52, 0.77, 0.38), M.door); base.position.y = 0.21; chest.add(base);
    const inner = new THREE.Mesh(boxG(0.84, 0.02, 0.46), M.slit); inner.position.y = 0.405; chest.add(inner);
    for (const x of [-0.3, 0.3]) { const b = new THREE.Mesh(boxG(0.05, 0.44, 0.54), M.iron); b.position.set(x, 0.21, 0); chest.add(b); }
    lid.position.set(0, 0.42, -0.26); chest.add(lid);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.9, 12, 1, false, -E, PI).rotateZ(E).rotateX(-E).scale(1, 0.45, 1), M.door); top.position.set(0, 0, 0.26); lid.add(top);
    for (const x of [-0.3, 0.3]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 12, 1, false, -E, PI).rotateZ(E).rotateX(-E).scale(1, 0.45, 1), M.iron); b.position.set(x, 0, 0.26); lid.add(b); }
    const lock = new THREE.Mesh(boxG(0.1, 0.13, 0.03), M.bronze); lock.position.set(0, -0.02, 0.535); lid.add(lock); }
  const CHZ = iz - 2.55;
  object(chest, 4.6, Y2, CHZ, PI);
  lvBox(2, 4.15, 5.05, CHZ - 0.26, CHZ + 0.26, 0.15);
  // 衣櫃（東牆）、洗臉台（後牆）、小桌與凳子、燭台、地毯
  seg(M.door, ix - 0.6, ix, -2.6, -1.1, Y2, Y2 + 2.1); seg(M.beam, ix - 0.64, ix, -2.65, -1.05, Y2 + 2.1, Y2 + 2.2);
  seg(M.iron, ix - 0.62, ix - 0.6, -1.9, -1.8, Y2 + 0.9, Y2 + 1.2);
  lvBox(2, ix - 0.64, ix, -2.65, -1.05, 0.15);
  { const G = at(F, 3.2, Y2, -iz + 0.35);
    for (const s of [-1, 1]) put(M.beam, boxG(0.06, 0.85, 0.06), at(G, s * 0.3, 0.42, 0));
    put(M.plank, boxG(0.75, 0.05, 0.45), at(G, 0, 0.85, 0));
    put(M.bronze, new THREE.CylinderGeometry(0.22, 0.14, 0.12, 14, 1, true), at(G, 0, 0.93, 0));
    put(M.water, new THREE.CircleGeometry(0.2, 14).rotateX(-E), at(G, 0, 0.96, 0));
    put(M.bronze, new THREE.CylinderGeometry(0.06, 0.08, 0.26, 10), at(G, 0.4, 0.98, 0.05));
    put(M.pane, new THREE.PlaneGeometry(0.5, 0.65), at(G, 0, 1.6, -0.2));
    seg(M.beam, 2.9, 3.5, -iz, -iz + 0.05, Y2 + 1.25, Y2 + 1.95);
    lvBox(2, 2.8, 3.6, -iz, -iz + 0.6, 0.12); }
  { const x = 2.4, z = -1.6;
    put(M.door, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), at(F, x, Y2 + 0.72, z));
    put(M.beam, new THREE.CylinderGeometry(0.06, 0.08, 0.7, 8), at(F, x, Y2 + 0.36, z));
    put(M.lamp, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), at(F, x + 0.1, Y2 + 0.81, z));
    put(M.bronze, mug, at(F, x - 0.15, Y2 + 0.8, z + 0.1));
    lvCirc(2, x, z, 0.7);
    for (const a of [0.6, 2.9]) { const sx = x + Math.cos(a) * 0.75, sz = z + Math.sin(a) * 0.75; put(M.door, new THREE.CylinderGeometry(0.18, 0.17, 0.05, 10), at(F, sx, Y2 + 0.45, sz)); for (let l = 0; l < 3; l++) { const b = l / 3 * PI * 2; beam(F, M.beam, V(sx + Math.cos(b) * 0.1, Y2 + 0.43, sz + Math.sin(b) * 0.1), V(sx + Math.cos(b) * 0.15, Y2, sz + Math.sin(b) * 0.15), 0.035); } lvCirc(2, sx, sz, 0.28); } }
  put(M.cloth, new THREE.PlaneGeometry(4.2, 1.2).rotateX(-E), at(F, 0, Y2 + 0.012, iz - 3.05));
  for (const x of [-2.6, 2.6]) { put(M.iron, boxG(0.06, 0.06, 0.3), at(F, x, Y2 + 2.1, -iz + 0.15)); put(M.lamp, boxG(0.14, 0.2, 0.14), at(F, x, Y2 + 2.22, -iz + 0.28)); }

  // ---------------- 門廊、長凳、酒桶、柴堆、暴風雨燈 ----------------
  for (const s of [-1, 1]) { beam(F, M.beam, V(s * 1.7, 0.35, zf + 1.7), V(s * 1.7, 3.05, zf + 1.7), 0.24); beam(F, M.beam, V(s * 1.7, 2.6, zf + 1.7), V(s * 1.7, 3.05, zf + 1.2), 0.12); }
  beam(F, M.beam, V(-2.0, 3.05, zf + 1.7), V(2.0, 3.05, zf + 1.7), 0.2);
  put(M.roof, boxG(4.6, 0.14, 2.25, 0.5, 0.5), at(F, 0, 3.4, zf + 1.0, 0, 0.36, 0));
  for (const s of [-1, 1]) { put(M.door, boxG(1.8, 0.08, 0.42, 0.77, 0.38), at(F, s * 3.6, 0.5, zf + 0.45)); for (const k of [-1, 1]) put(M.beam, boxG(0.08, 0.45, 0.36), at(F, s * 3.6 + k * 0.75, 0.25, zf + 0.45)); }
  for (const [x, z] of [[-5.6, zf + 0.7], [-6.2, zf + 1.4], [5.9, zf + 0.9]]) { const p = toWorld(F, x, 0, z); barrel(p.x, p.z, 0.95); }
  woodpile(at(F, w / 2 + 0.6, 0, 0, E), 15);
  {
    const lx = 2.0, ly = 1.66, lz = zf + 0.62;
    beam(F, M.iron, V(lx, 2.75, zf), V(lx, 2.75, lz + 0.05), 0.06);
    beam(F, M.iron, V(lx, 2.25, zf), V(lx, 2.75, lz - 0.25), 0.04);
    beam(F, M.iron, V(lx, 2.75, lz), V(lx, ly + 0.3, lz), 0.015);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xd8c8a8, emissive: 0xffa040, emissiveIntensity: 0, roughness: 0.15, transparent: true, opacity: 0.85 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.36, 6), glassMat); glass.position.copy(toWorld(F, lx, ly, lz)); scene.add(glass);
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; put(M.iron, boxG(0.025, 0.42, 0.025), at(F, lx + Math.cos(a) * 0.15, ly, lz + Math.sin(a) * 0.15)); }
    put(M.iron, new THREE.ConeGeometry(0.22, 0.2, 6), at(F, lx, ly + 0.3, lz));
    put(M.iron, new THREE.CylinderGeometry(0.17, 0.12, 0.06, 6), at(F, lx, ly - 0.21, lz));
    put(M.iron, new THREE.TorusGeometry(0.06, 0.012, 5, 10), at(F, lx, ly + 0.45, lz));
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0 });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.8, 1), flameMat); flame.position.copy(glass.position); scene.add(flame);
    const lampLight = new THREE.PointLight(0xffa850, 0, 12, 2); lampLight.position.copy(toWorld(F, lx, ly, lz + 0.3)); scene.add(lampLight);
    out.stormLamp = { pos: glass.position.clone(), lit: 0 };
    anim.push((t, ctx) => {
      const want = ctx.stormPhase && ctx.stormPhase !== 'clear' ? 1 : 0;
      out.stormLamp.lit += (want - out.stormLamp.lit) * Math.min(1, (ctx.dt || 0.016) * 1.5);
      const k = out.stormLamp.lit * (0.9 + 0.1 * Math.sin(t * 11) * Math.sin(t * 5.3));
      glassMat.emissiveIntensity = 3.2 * k; flameMat.opacity = k; lampLight.intensity = 9 * k;
    });
  }

  // ---------------- 互動點、NPC 站位、樓層控制 ----------------
  const storey = makeStorey({
    Y, FY1, FY2, OX, OZ, RY, ix, iz,
    inStairs: (lx, lz) => lz < SZ && lx >= SX1 && lx <= SX0,
    ramp: (lx) => FY1 + Math.max(0, Math.min(1, (SX0 - lx) / (SX0 - SX1))) * (FY2 - FY1),
    upper: (lx) => lx < (SX0 + SX1) / 2
  });
  out.levels.push(storey);
  const npcAt = (x, z, lx, lz) => { const p = toWorld(F, x, 0, z), q = toWorld(F, lx, 0, lz); return { x: p.x, y: Y + FY1, z: p.z, ry: Math.atan2(q.x - p.x, q.z - p.z) }; };
  const wakeP = toWorld(F, 3.4, 0, iz - 2.9), wakeQ = toWorld(F, 0, 0, iz - 3.1);
  out.inn = {
    ix, iz, y: Y, ceil: Y + yT1 - 0.42, ceil1: Y + yT1 - 0.42, ceil2: Y + yT2 - 0.42, FY1: Y + FY1, FY2: Y + FY2,
    door, lights, fireMat: out._innFireMat, chestLid: lid, paneMat: M.pane, storey, L1, L2,
    toLocal: storey.toLocal,
    centre: toWorld(F, 0, 0, 0),
    points: {
      bed: { p: toWorld(F, 4.6, 0, iz - 1.1), reach: 1.75, lv: 2 },
      chest: { p: toWorld(F, 4.6, 0, CHZ), reach: 1.45, lv: 2 },
      board: { p: toWorld(F, nb, 0, -iz), reach: 2.0, lv: 1 },
      door: { p: toWorld(F, 0, 0, iz + 0.225), reach: 2.1, lv: 1 }
    },
    wake: { p: wakeP, ry: Math.atan2(wakeQ.x - wakeP.x, wakeQ.z - wakeP.z), level: 2 },
    npcSpots: {
      fire: npcAt(-ix + 1.75, fz + 0.5, -ix, fz),
      tableA: npcAt(TA[0] + 1.3, TA[1] + 0.3, ...TA),
      tableA2: npcAt(TA[0], TA[1] - 1.3, ...TA),
      tableB: npcAt(TB[0] + 1.3, TB[1] + 0.2, ...TB),
      tableC: npcAt(TC[0] - 1.3, TC[1] - 0.2, ...TC),
      doorIn: npcAt(0, iz - 1.4, 0, 0)
    }
  };
  delete out._innFireMat;
}
