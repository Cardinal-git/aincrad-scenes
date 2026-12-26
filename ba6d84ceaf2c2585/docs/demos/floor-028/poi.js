// 第 028 層「草原地標」（第六階段，2026-12）【本計畫原創】：狼之原上四個新的去處。
//  ・第一守望者像（城門外碎石路西側）：鐵爪聯隊前身「守望隊」的哈爾瓦德，提燈持矛的石像，台座銘牌 E 閱讀；
//  ・旅商驛站（碎石路北段東側）：篷車、布篷攤子、營火、路牌；旅商佩爾以物易物（E）；
//  ・半倒的瞭望塔（西北的溪邊高地）：沿外牆繞一圈半的石階走得上去，塔頂看得到整片狼之原；
//  ・牧羊人小屋（西南）：石牆草頂小屋、木柵羊圈、乾草堆與水槽、一群羊；牧羊人歐林託你找回走失的小羊。
// 人物沿用 npcs.js 的身體雕塑；羊與小羊是車削軀幹＋樞紐腿（同 animals.js 的作法）。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { mergeGeometries } from '../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundHeight, POIS, LAMB_START, ROAD, distToPolyline, registerLevel } from './world.js';
import { paintRock, pebbleGeometry, canvasTexture, woodTexture, clothTexture, flameMaterial } from './paint.js';
import { T, at, boxG, prep } from './town.js';
import { ashlarTexture } from './town-paint.js';
import { makeFigure, attachProp, PROP_MAT, FIG_K as K } from './npcs.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const signTexture = (lines, w = 512, h = 256) => canvasTexture(w, h, (c) => {
  c.fillStyle = '#6b4a2c'; c.fillRect(0, 0, w, h);
  const r = mulberry(lines[0][0].length * 37);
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
const plaqueTexture = () => canvasTexture(512, 256, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#7a6a48'); g.addColorStop(1, '#5a4c32'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(60,90,70,0.35)'; for (let i = 0; i < 30; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 18, 0, 6.3); c.fill(); }   // 銅綠
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2a2014';
  c.font = 'bold 54px "Noto Serif TC","PMingLiU",serif'; c.fillText('第一守望者', w / 2, 80);
  c.font = 'bold 34px "Noto Serif TC","PMingLiU",serif'; c.fillText('哈爾瓦德', w / 2, 140);
  c.font = '26px "Noto Serif TC","PMingLiU",serif'; c.fillText('燈不熄，人會回來', w / 2, 196);
  c.strokeStyle = '#3a2e1c'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
}, { repeat: false });
const stripeTexture = (a, b) => canvasTexture(128, 128, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * w / 8, 0, w / 8, h); } c.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 200; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2); });
const thatchTexture = () => canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#8a7444'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { const x = Math.random() * w, y = Math.random() * h; c.strokeStyle = `rgba(${60 + Math.random() * 90},${50 + Math.random() * 60},${20 + Math.random() * 30},0.6)`; c.lineWidth = 1 + Math.random(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 4, y + 10 + Math.random() * 16); c.stroke(); }
  for (let y = 0; y < h; y += 32) { c.fillStyle = 'rgba(30,20,8,0.35)'; c.fillRect(0, y, w, 3); }
});

// 人物外觀：旅商佩爾（寬簷帽、綠斗篷、背著大背架）、牧羊人歐林（灰鬍子、羊毛背心、牧杖）
function pellFigure() {
  const pack = new THREE.Group();
  const o = {
    bw: 1.05, sw: 1.02, skin: 0xd8a888, pants: 0x4a3c2c, boots: 0x3a2818, tunic: 0x3e5a4a, sleeve: 0x48604e, belt: 0x5a3a20, iris: 0x2e4a3a,
    brow: 0x5a3a24, lips: 0xa05a4a,
    hair: (h) => {
      h.ell([0, 0.12, -0.02], [0.1, 0.085, 0.1], 0x5a3a24, K.HAIR, 0);
      h.ell([0, 0.19, 0], [0.24, 0.018, 0.24], 0x4a3a28, K.LEATHER, 0.01);                 // 寬簷帽
      h.ell([0, 0.235, -0.005], [0.105, 0.07, 0.105], 0x4a3a28, K.LEATHER, 0.01);
      h.ell([0, 0.205, 0], [0.108, 0.016, 0.108], 0x8a2a20, K.CLOTH, 0.004);              // 帽帶
      h.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02);
    },
    beard: (h) => { h.ell([0, 0.01, 0.07], [0.06, 0.04, 0.04], 0x5a3a24, K.HAIR, 0.02); },
    props: { R: attachProp(pack, { y: -0.3 }) }
  };
  return makeFigure(o, (b) => {
    b.setLayer(1);
    b.cap([0, 1.42, -0.02], [0, 0.62, -0.05], 0.2, 0.27, 0x2e4a3a, K.CLOTH, 0.04);          // 斗篷
    b.cutBox([0, 1.0, 0.2], [0.16, 0.5, 0.12], 0.03, 0.03);
    b.box([0, 1.15, -0.27], [0.2, 0.3, 0.1], 0.03, 0x6a4a2a, K.LEATHER, 0.02);              // 背架上的貨包
    b.box([0, 1.5, -0.27], [0.17, 0.1, 0.09], 0.02, 0x8a7a5a, K.CLOTH, 0.02);
    b.ell([0.1, 0.95, 0.15], [0.05, 0.06, 0.03], 0x6a4a2a, K.LEATHER, 0.01);                // 錢袋
  });
}
function orinFigure() {
  const crook = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.6, 6), PROP_MAT.wood); sh.position.y = 0.3; crook.add(sh);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 5, 10, Math.PI * 1.2), PROP_MAT.wood); hook.position.set(0.07, 1.1, 0); crook.add(hook);
  const o = {
    bw: 1.0, sw: 0.98, skin: 0xc89878, pants: 0x5a5044, boots: 0x3a2a1c, tunic: 0x7a6a50, sleeve: 0x8a7a5e, belt: 0x3a2a18, iris: 0x4a5a6a,
    brow: 0xb0aaa0, lips: 0x9a6a5a, jw: 1.02,
    hair: (h) => { h.ell([0, 0.13, -0.025], [0.1, 0.08, 0.098], 0xb8b2a8, K.HAIR, 0); h.ell([0, 0.17, 0.0], [0.105, 0.05, 0.11], 0x6a5a40, K.CLOTH, 0.02); h.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },
    beard: (h) => { h.ell([0, 0.0, 0.06], [0.07, 0.07, 0.05], 0xc8c2b8, K.HAIR, 0.03); h.ell([0, 0.045, 0.09], [0.05, 0.016, 0.03], 0xc8c2b8, K.HAIR, 0.01); },
    props: { R: attachProp(crook, { y: -0.3, z: 0.02 }) }
  };
  return makeFigure(o, (b) => {
    b.setLayer(1);
    b.ell([0, 1.18, 0], [0.205, 0.26, 0.14], 0xe0d8c4, K.FUR, 0.05);                          // 羊毛背心
    b.cutBox([0, 1.2, 0.16], [0.07, 0.24, 0.08], 0.02, 0.02);
  });
}

// ---------------- 羊 ----------------
function sheepParts(lamb) {
  const s = lamb ? 0.62 : 1;
  const wool = new THREE.MeshStandardMaterial({ color: lamb ? 0xf2ede0 : 0xe8e0cc, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 });
  // 毛團身體：好幾顆壓扁的球疊起來（毛絨絨的輪廓），合併成一個網格
  const parts = [];
  const r = mulberry(lamb ? 9 : 5);
  for (let k = 0; k < 9; k++) { const g = new THREE.IcosahedronGeometry(0.26, 1); g.scale(1, 0.85, 1); g.translate((r() - 0.5) * 0.28, 0.62 + (r() - 0.5) * 0.12, -0.32 + k * 0.08); parts.push(g); }
  const body = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g)); body.scale(s, s, s); body.computeVertexNormals();
  const headG = new THREE.ConeGeometry(0.09, 0.28, 7); headG.rotateX(Math.PI / 2 + 0.3); headG.translate(0, 0, 0.12); headG.scale(s, s, s);
  const earG = new THREE.ConeGeometry(0.04, 0.14, 5); earG.rotateZ(Math.PI / 2); earG.scale(s, s, s);
  const legG = new THREE.CylinderGeometry(0.032, 0.026, 0.44, 5); legG.translate(0, -0.22, 0); legG.scale(s, s, s);
  return { wool, dark, body, headG, earG, legG, s };
}
function makeSheep(P, lamb) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(P.body, P.wool); body.castShadow = true; g.add(body);   // 只有身體投影
  const head = new THREE.Group(); head.position.set(0, 0.7 * P.s, 0.42 * P.s); g.add(head);
  const hm = new THREE.Mesh(P.headG, P.dark); head.add(hm);
  const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08 * P.s, 1), P.wool); tuft.position.set(0, 0.07 * P.s, 0.02 * P.s); head.add(tuft);
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(P.earG, P.dark); e.position.set(sd * 0.09 * P.s, 0.02 * P.s, 0); e.rotation.z = sd * 0.4; e.scale.x = sd; head.add(e); }
  const legs = [];
  for (const [x, z] of [[-0.12, 0.28], [0.12, 0.28], [-0.12, -0.26], [0.12, -0.26]]) { const l = new THREE.Mesh(P.legG, P.dark); l.position.set(x * P.s, 0.44 * P.s, z * P.s); g.add(l); legs.push(l); }
  return { g, head, legs };
}

/** 旅商佩爾的以物易物（每次一份；不收 Col）。 */
export const TRADES = [
  { id: 'resin', give: { hide: 2 }, get: { resin: 1 }, note: '「北邊霧杉的脂，我路上刮了一些。」' },
  { id: 'iron', give: { fang: 1 }, get: { iron: 2 }, note: '「狼牙在第二十層的工匠那邊很好賣。」' },
  { id: 'fang', give: { iron: 3 }, get: { fang: 1 }, note: '「上個月跟獵人換的，品相普通。」' },
  { id: 'hide', give: { resin: 2 }, get: { hide: 1 }, note: '「鞣過的，比你剛剝的好用。」' }
];
export function buildPOI(scene, { colliders = [], boxes = [], uTime = { value: 0 } } = {}) {
  const root = new THREE.Group(); root.name = 'poi'; scene.add(root);
  const rand = mulberry(28028);
  const B = new Map();
  const put = (mat, g, M) => { const gg = prep(g); gg.applyMatrix4(M); if (!B.has(mat)) B.set(mat, []); B.get(mat).push(gg); };
  const Fr = (x, z, ry = 0, y = null) => T(x, y ?? groundHeight(x, z), z, ry);
  const circ = (F, lx, lz, r) => { const p = V(lx, 0, lz).applyMatrix4(F); colliders.push({ x: p.x, z: p.z, r }); };
  const stone = paintRock(new THREE.MeshStandardMaterial({ color: 0x8e8982, roughness: 0.9 }), { tex: ashlarTexture(), scale: 0.5, moss: 0.7, mossFrom: 0.5, wet: 0.3 });   // 砌石（同黑岩關城牆）
  const darkStone = paintRock(new THREE.MeshStandardMaterial({ color: 0x5e5a54, roughness: 0.9 }), { scale: 0.3, moss: 0.9, mossFrom: 0.4, wet: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x8a6a48, roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x5a4430, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.8 });
  const canvasM = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0xe0d4b4, roughness: 0.95, side: THREE.DoubleSide });
  canvasM.userData.rainRoof = true;
  const fireMat = flameMaterial(uTime);
  const lights = [];
  const sign = (x, z, ry, lines, w = 1.6, h = 0.8) => {
    const F = Fr(x, z, ry);
    put(darkWood, new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), at(F, 0, 1.1, -0.06));
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTexture(lines), roughness: 0.9 }));
    pl.applyMatrix4(at(F, 0, 1.6, 0.03)); pl.castShadow = true; root.add(pl);
    put(darkWood, boxG(w + 0.08, h + 0.08, 0.06), at(F, 0, 1.6, -0.02));
    circ(F, 0, 0, 0.35);
  };
  const roadSide = (k, off) => {   // 碎石路上 k（0～1）處、往右 off m 的點與路的方向
    const pts = ROAD; let L = 0; const seg = []; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(l); L += l; }
    let d = k * L, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], t = d / seg[i], dx = (bx - ax) / seg[i], dz = (bz - az) / seg[i];
    return [ax + (bx - ax) * t - dz * off, az + (bz - az) * t + dx * off, Math.atan2(dx, dz)];
  };

  // ================= 第一守望者像 =================
  const ST = POIS.statue.pos, stY = groundHeight(...ST);
  const statue = { x: ST[0], z: ST[1], read: { x: ST[0] + 2.9, z: ST[1] } };
  {
    const F = T(ST[0], stY - 0.1, ST[1], Math.PI / 2);   // 局部 +z 朝東（面向碎石路）
    const oct = (r0, r1, h, y) => { const g = new THREE.CylinderGeometry(r1, r0, h, 8); g.rotateY(Math.PI / 8); put(stone, g, at(F, 0, y + h / 2, 0)); };
    oct(2.3, 2.2, 0.35, 0); oct(1.75, 1.65, 0.4, 0.35); oct(1.15, 1.05, 1.7, 0.75); oct(1.3, 1.3, 0.16, 2.45);
    const pq = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshStandardMaterial({ map: plaqueTexture(), roughness: 0.5, metalness: 0.6 }));
    pq.applyMatrix4(at(F, 0, 1.55, 1.105)); root.add(pq);
    colliders.push({ x: ST[0], z: ST[1], r: 2.4 });
    // 石像：同一套人物雕塑，換成風化的石材；右手持矛、左手提燈，看向北方的原野
    const fig = makeFigure({ bw: 1.12, sw: 1.1, aw: 1.1, skin: 0, pants: 0, boots: 0, tunic: 0, sleeve: 0, belt: 0, iris: 0, brow: 0, bootTop: 0.4,
      hair: (h) => { h.ell([0, 0.14, -0.01], [0.105, 0.09, 0.105], 0, K.METAL, 0); h.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },   // 頭盔
      beard: (h) => h.ell([0, 0.01, 0.07], [0.06, 0.04, 0.035], 0, K.HAIR, 0.02),
      props: (() => {
        const spear = new THREE.Group(); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 2.4, 6)); sh.position.y = 0.55; spear.add(sh);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.3, 4)); tip.position.y = 1.9; spear.add(tip);
        const lamp = new THREE.Group(); const bx = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.2, 6)); bx.position.y = -0.18; lamp.add(bx);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.08, 6)); cap.position.y = -0.04; lamp.add(cap);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 4, 8)); ring.position.y = 0.02; lamp.add(ring);
        return { R: attachProp(spear, { y: -0.3, rx: -0.15 }), L: attachProp(lamp, { y: -0.31 }) };
      })()
    }, (b) => {
      b.setLayer(1);
      b.cap([0, 1.4, -0.05], [0, 0.5, -0.12], 0.22, 0.3, 0, K.CLOTH, 0.04);   // 披風
      b.cutBox([0, 1.0, 0.22], [0.2, 0.55, 0.12], 0.03, 0.03);
      b.ell([0, 1.3, 0.03], [0.2, 0.17, 0.13], 0, K.METAL, 0.03);              // 胸甲
    });
    const stoneFig = paintRock(new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.8 }), { scale: 1.2, moss: 0.7, mossFrom: 0.62, wet: 0.15 });
    const [Lm, Rm] = fig.arms;
    Rm.target.set(0.26, 1.08, 0.12); Rm.pole.set(1, -0.4, -0.6);
    Lm.target.set(-0.16, 1.25, 0.36); Lm.pole.set(-1, -0.6, -0.2);
    fig.lookAt(V(-0.4, 1.7, 1.0)); fig.pose(10, 100); fig.pose(10, 100);
    fig.group.traverse((m) => { if (m.isMesh) { m.material = stoneFig; m.castShadow = true; m.receiveShadow = true; } });
    fig.group.scale.setScalar(1.75);
    fig.group.applyMatrix4(at(F, 0, 2.6, 0, -0.35));
    root.add(fig.group);
    // 台座前的花圈、蠟燭與燈座（有人一直在點）
    const flowers = new THREE.MeshStandardMaterial({ color: 0xc8b44a, roughness: 0.9 }), leaf = new THREE.MeshStandardMaterial({ color: 0x3e5a2a, roughness: 1 });
    const wreath = new THREE.TorusGeometry(0.32, 0.07, 6, 14); put(leaf, wreath, at(F, 0.6, 0.85, 1.9, 0, -1.2));
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28; put(flowers, new THREE.IcosahedronGeometry(0.05, 0), at(F, 0.6 + Math.cos(a) * 0.32, 0.85 + Math.sin(a) * 0.32 * 0.36, 1.9 + Math.sin(a) * 0.3)); }
    const wax = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.6 });
    for (const [lx, lz, h] of [[-0.7, 1.95, 0.18], [-0.45, 2.05, 0.12], [-0.9, 1.85, 0.24]]) {
      put(wax, new THREE.CylinderGeometry(0.035, 0.035, h, 6), at(F, lx, 0.35 + h / 2, lz));
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.12), fireMat); fl.applyMatrix4(at(F, lx, 0.35 + h + 0.05, lz)); fl.userData.bill = true; root.add(fl);
    }
    sign(...(() => { const [x, z, a] = roadSide(0.07, -3.6); return [x, z, a - Math.PI / 2]; })(), [['第一守望者像', 50], ['哈爾瓦德・守望隊', 28, '#d8c89a']], 1.5, 0.7);
  }

  // ================= 旅商驛站 =================
  const PO = POIS.post.pos;
  const post = { x: PO[0], z: PO[1], pell: null, fire: null };
  {
    const F = Fr(PO[0], PO[1], -Math.PI / 2 - 0.15);   // 局部 +z 朝西（面向碎石路）
    // 篷車（車身、四個輪子、帆布篷、車轅）
    const W = at(F, -3.2, 0, -1.2, 0.2);
    put(wood, boxG(1.9, 0.5, 3.6), at(W, 0, 0.95, 0));
    put(darkWood, boxG(2.0, 0.12, 3.7), at(W, 0, 0.66, 0));
    for (const [x, z] of [[-1.05, 1.2], [1.05, 1.2], [-1.05, -1.2], [1.05, -1.2]]) {
      const wh = new THREE.TorusGeometry(0.5, 0.05, 6, 18); wh.rotateY(Math.PI / 2); put(darkWood, wh, at(W, x, 0.52, z));
      for (let k = 0; k < 6; k++) { const sp = new THREE.CylinderGeometry(0.02, 0.02, 0.96, 4); put(darkWood, sp, at(W, x, 0.52, z, 0, k / 6 * Math.PI)); }
      put(iron, new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), at(W, x, 0.52, z, 0, 0, Math.PI / 2));
    }
    const hood = new THREE.CylinderGeometry(1.0, 1.0, 3.3, 16, 1, true, -Math.PI / 2, Math.PI); hood.rotateX(Math.PI / 2); hood.scale(1, 1.15, 1);
    put(canvasM, hood, at(W, 0, 1.2, 0));
    for (const z of [-1.5, -0.5, 0.5, 1.5]) { const hoop = new THREE.TorusGeometry(1.0, 0.035, 4, 12, Math.PI); hoop.scale(1, 1.15, 1); put(darkWood, hoop, at(W, 0, 1.2, z)); }
    for (const s of [-1, 1]) put(darkWood, new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), at(W, s * 0.5, 0.6, 3.0, 0, Math.PI / 2 - 0.12));
    { const p = V(0, 0, 0).applyMatrix4(W); boxes.push({ x0: p.x - 2.0, x1: p.x + 2.0, z0: p.z - 1.25, z1: p.z + 1.25 }); }
    // 布篷攤子：四根柱、條紋布篷、櫃台、木箱、麻袋、陶罐、掛著的毛皮與燈籠
    const S = at(F, 1.4, 0, 0.6);
    const stripe = new THREE.MeshStandardMaterial({ map: stripeTexture('#8a2a24', '#d8c8a0'), roughness: 0.95, side: THREE.DoubleSide });
    stripe.userData.rainRoof = true;
    for (const [x, z] of [[-1.6, -1.1], [1.6, -1.1], [-1.6, 1.1], [1.6, 1.1]]) put(darkWood, new THREE.CylinderGeometry(0.06, 0.07, z > 0 ? 2.3 : 2.7, 6), at(S, x, z > 0 ? 1.15 : 1.35, z));
    const aw = new THREE.PlaneGeometry(3.6, 2.6, 6, 1); aw.rotateX(-Math.PI / 2);
    { const p = aw.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -p.getZ(i) * 0.18 + 0.04 * Math.sin(p.getX(i) * 3)); aw.computeVertexNormals(); }
    put(stripe, aw, at(S, 0, 2.5, 0));
    for (let k = 0; k < 9; k++) { const fl = new THREE.PlaneGeometry(0.4, 0.22); put(stripe, fl, at(S, -1.6 + k * 0.4, 2.15, 1.32)); }   // 垂下的布邊
    put(wood, boxG(3.0, 0.9, 0.7), at(S, 0, 0.45, 0.9));
    put(darkWood, boxG(3.1, 0.06, 0.8), at(S, 0, 0.92, 0.9));
    const crate = (x, y, z, s, ry = 0) => put(wood, boxG(s, s * 0.8, s), at(S, x, y + s * 0.4, z, ry));
    crate(-2.2, 0, 1.4, 0.7, 0.3); crate(-2.25, 0.56, 1.35, 0.5, -0.2); crate(2.2, 0, 1.6, 0.6, 0.5); crate(1.5, 0, -0.6, 0.8); crate(-1.2, 0, -0.6, 0.7, 0.2);
    const sack = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0xb09a6a, roughness: 1 });
    for (const [x, z] of [[2.0, 0.6], [2.3, 0.2], [-2.0, 0.4]]) put(sack, pebbleGeometry(1, 3 + x * 10, 0.15, 1.2), at(S, x, 0.35, z, rand() * 3, 0, 0, 0.32, 0.4, 0.28));
    const clay = new THREE.MeshStandardMaterial({ color: 0xa05a3a, roughness: 0.7 });
    const jar = new THREE.LatheGeometry([[0, 0], [0.1, 0.01], [0.14, 0.12], [0.12, 0.26], [0.06, 0.32], [0.07, 0.36], [0, 0.36]].map(([a, b]) => new THREE.Vector2(a, b)), 10);
    for (const x of [-1.1, -0.7, 0.9, 1.25]) put(clay, jar, at(S, x, 0.95, 0.85, 0, 0, 0, 1, 0.8 + rand() * 0.6, 1));
    const fur = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 1, side: THREE.DoubleSide });
    for (const x of [-0.9, 0.0, 0.9]) { const fg = new THREE.PlaneGeometry(0.55, 0.8, 2, 3); put(fur, fg, at(S, x, 1.75, -1.05, 0.1 * x)); }
    put(darkWood, new THREE.CylinderGeometry(0.03, 0.03, 3.2, 5), at(S, 0, 2.2, -1.05, 0, 0, Math.PI / 2));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff9a40, emissiveIntensity: 1.5 }));
    lamp.applyMatrix4(at(S, 1.5, 2.0, 1.1)); root.add(lamp);
    const postLight = new THREE.PointLight(0xffb070, 0, 12, 1.6); postLight.visible = false; postLight.position.copy(V(1.5, 1.9, 1.1).applyMatrix4(S)); root.add(postLight); lights.push(['night', postLight, 3]);
    { const p = V(0, 0, 0.9).applyMatrix4(S); boxes.push({ x0: p.x - 0.45, x1: p.x + 0.45, z0: p.z - 1.55, z1: p.z + 1.55 }); }
    // 營火（石圈、柴、火焰）與兩根原木座
    const FC = at(F, 1.0, 0, 4.4);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; put(darkStone, pebbleGeometry(1, 60 + k, 0.2, 0.7), at(FC, Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55, a, 0, 0, 0.18, 0.15, 0.14)); }
    for (let k = 0; k < 4; k++) put(darkWood, new THREE.CylinderGeometry(0.05, 0.06, 0.7, 5), at(FC, 0, 0.18, 0, k * 0.8, 0, Math.PI / 2 - 0.4));
    for (const ry of [0, 1.2]) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), fireMat); fl.applyMatrix4(at(FC, 0, 0.55, 0, ry)); root.add(fl); }
    for (const [x, z, ry] of [[-1.6, 0.3, 0.2], [0.3, 1.7, 1.4]]) put(wood, new THREE.CylinderGeometry(0.22, 0.24, 1.6, 8), at(FC, x, 0.22, z, ry, 0, Math.PI / 2));
    const fire = new THREE.PointLight(0xff8a3a, 2, 10, 1.6); fire.visible = false; fire.position.copy(V(0, 0.8, 0).applyMatrix4(FC)); root.add(fire);
    post.fire = fire; circ(FC, 0, 0, 0.8);
    // 佩爾：站在櫃台後面
    const fig = pellFigure(); fig.group.scale.setScalar(1.76 / 1.75);
    const pp = V(0, 0, 0.1).applyMatrix4(S); fig.group.position.set(pp.x, groundHeight(pp.x, pp.z), pp.z);
    fig.group.rotation.y = -Math.PI / 2 - 0.15 + 0.0;   // 面向西（櫃台外）
    root.add(fig.group);
    post.pell = { fig, x: pp.x, z: pp.z, talk: V(0, 0, 1.9).applyMatrix4(S) };
    sign(...(() => { const [x, z, a] = roadSide(0.62, 4.2); return [x, z, a - Math.PI / 2]; })(), [['旅商驛站 →', 50], ['以物易物・佩爾', 28, '#d8c89a']], 1.5, 0.7);
  }

  // ================= 半倒的瞭望塔 =================
  const TW = POIS.tower.pos;
  const RI = 2.75, RO = 3.3, SR0 = 3.35, SR1 = 4.95;            // 牆內、外半徑；石階內、外半徑
  let base = -1e9; for (let a = 0; a < 6.28; a += 0.5) base = Math.max(base, groundHeight(TW[0] + Math.cos(a) * 4, TW[1] + Math.sin(a) * 4));
  base = Math.max(base, groundHeight(TW[0], TW[1])) + 0.15;
  const TOP = base + 8.2, FOOT = groundHeight(TW[0] + Math.cos(-0.25) * 4.15, TW[1] + Math.sin(-0.25) * 4.15) + 0.12, A0 = -0.25, SPAN = Math.PI * 1.35, A1 = A0 + SPAN, DOOR = A1 - 0.16;   // 石階從東側往南繞上去，止於西北
  const BROKE = A0 - (2 * Math.PI - SPAN) / 2;                   // 沒有石階的那一段牆塌了
  const tower = { x: TW[0], z: TW[1], top: TOP, base, on: false, reached: false, foot: null };
  const stairU = (x, z) => {
    const d = Math.hypot(x - TW[0], z - TW[1]); if (d < SR0 - 0.15 || d > SR1 + 0.1) return -1;
    let a = Math.atan2(z - TW[1], x - TW[0]) - A0; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return a <= SPAN ? a / SPAN : -1;
  };
  {
    // 牆：外圈、內圈、牆頂，牆頂高度依角度（塌掉的那段參差地低下去），城垛只留在完整的段落
    const N = 64, pos = [], idx = [];
    const topAt = (a) => {
      const db = Math.abs(angDiff(a, BROKE)), dd = Math.abs(angDiff(a, DOOR));
      let h = TOP + 1.05;
      if (db < 1.1) h = THREE.MathUtils.lerp(TOP - 3.4 + 1.3 * Math.sin(a * 23) + 0.8 * Math.sin(a * 41), h, THREE.MathUtils.smoothstep(db, 0.75, 1.1));
      if (dd < 0.3) h = Math.min(h, TOP);                       // 塔頂入口的缺口
      return h;
    };
    const quad = (a, b, c, d) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (let i = 0; i < N; i++) {
      const a0 = i / N * 6.2832, a1 = (i + 1) / N * 6.2832, h0 = topAt(a0), h1 = topAt(a1), y0 = base - 0.6;
      const P = (r, a, y) => [TW[0] + Math.cos(a) * r, y, TW[1] + Math.sin(a) * r];
      quad(P(RO, a0, y0), P(RO, a0, h0), P(RO, a1, h1), P(RO, a1, y0));
      quad(P(RI, a1, y0), P(RI, a1, h1), P(RI, a0, h0), P(RI, a0, y0));
      quad(P(RO, a0, h0), P(RI, a0, h0), P(RI, a1, h1), P(RO, a1, h1));
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); wg.computeVertexNormals();
    const wall = new THREE.Mesh(wg, stone); wall.castShadow = true; wall.receiveShadow = true; root.add(wall);
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) / 24 * 6.2832; if (topAt(a) < TOP + 1.0 || Math.abs(angDiff(a, DOOR)) < 0.4) continue;
      put(stone, boxG(0.55, 0.55, 0.6), T(TW[0] + Math.cos(a) * (RO + RI) / 2, TOP + 1.3, TW[1] + Math.sin(a) * (RO + RI) / 2, -a + Math.PI / 2));
    }
    // 塔頂木地板（內圈）＋碎掉的一角
    const fl = new THREE.CircleGeometry(RI + 0.05, 24); fl.rotateX(-Math.PI / 2);
    put(darkWood, fl, T(TW[0], TOP - 0.04, TW[1]));
    put(darkWood, boxG(0.12, 0.3, RI * 2), T(TW[0], TOP - 0.2, TW[1], 0.4));
    // 石階：一階一塊，下緣一直墊到地面（實心的石階牆）
    const NS = 28;
    for (let k = 0; k < NS; k++) {
      const u = (k + 0.5) / NS, a = A0 + u * SPAN, r = (SR0 + SR1) / 2, x = TW[0] + Math.cos(a) * r, z = TW[1] + Math.sin(a) * r;
      const top = FOOT + (TOP - FOOT) * Math.min(1, (k + 1) / NS / 0.9), gy = groundHeight(x, z) - 0.3, len = SPAN * r / NS + 0.08;
      put(stone, boxG(SR1 - SR0 + 0.1, top - gy, len), T(x, (top + gy) / 2, z, -a));
      if (k > 2) colliders.push({ x: TW[0] + Math.cos(a) * (SR1 + 0.35), z: TW[1] + Math.sin(a) * (SR1 + 0.35), r: 0.42 });   // 外緣：從旁邊上不來、走在上面也不會掉下去
      if (k % 4 === 2 && k > 4) put(darkStone, boxG(0.28, 0.5, 0.3), T(TW[0] + Math.cos(a) * (SR1 - 0.1), top + 0.25, TW[1] + Math.sin(a) * (SR1 - 0.1), -a));   // 殘存的護欄石
    }
    for (let k = 0; k < 4; k++) { const a = A1 + 0.12, r = SR0 + 0.2 + k * 0.5; colliders.push({ x: TW[0] + Math.cos(a) * r, z: TW[1] + Math.sin(a) * r, r: 0.4 }); }   // 石階盡頭
    tower.foot = { x: TW[0] + Math.cos(A0 + 0.05) * 4.15, z: TW[1] + Math.sin(A0 + 0.05) * 4.15 };
    // 塌下來的石塊堆（在牆外）、地面的入口（被木板封住的拱門）
    for (let k = 0; k < 16; k++) { const a = BROKE + (rand() - 0.5) * 1.6, r = RO + 0.4 + rand() * 3.2, x = TW[0] + Math.cos(a) * r, z = TW[1] + Math.sin(a) * r, s = 0.35 + rand() * 0.6; put(stone, pebbleGeometry(1, 100 + k, 0.3, 0.8), T(x, groundHeight(x, z) + s * 0.3, z, rand() * 6, rand(), 0, s * 1.4, s, s)); if (s > 0.7) colliders.push({ x, z, r: s }); }
    { const a = BROKE + 0.9, x = TW[0] + Math.cos(a) * (RO + 0.02), z = TW[1] + Math.sin(a) * (RO + 0.02), F = T(x, base, z, Math.PI / 2 - a);
      for (let k = 0; k < 5; k++) put(darkWood, boxG(0.22, 1.9, 0.06), at(F, -0.45 + k * 0.23, 0.95, 0.03, 0, 0, (k % 2 ? 0.03 : -0.02)));
      put(darkWood, boxG(1.3, 0.14, 0.08), at(F, 0, 1.2, 0.07, 0, 0, 0.35)); }
    // 塔頂：斷掉的旗桿與破旗、生鏽的火盆、望遠筒架
    const C = T(TW[0], TOP, TW[1]);
    put(darkWood, new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6), at(C, -1.4, 1.3, -1.2));
    const flag = new THREE.PlaneGeometry(1.0, 0.7, 4, 2); { const p = flag.attributes.position; for (let i = 0; i < p.count; i++) { p.setZ(i, 0.08 * Math.sin(p.getX(i) * 5)); if (p.getX(i) > 0.3 && p.getY(i) < 0) p.setY(i, p.getY(i) + 0.2); } }
    put(new THREE.MeshStandardMaterial({ color: 0x5a1a16, roughness: 1, side: THREE.DoubleSide }), flag, at(C, -0.9, 2.2, -1.2));
    put(iron, new THREE.CylinderGeometry(0.4, 0.22, 0.35, 10, 1, true), at(C, 1.3, 0.9, 1.0));
    for (let k = 0; k < 3; k++) put(iron, new THREE.CylinderGeometry(0.025, 0.025, 0.9, 4), at(C, 1.3 + Math.cos(k * 2.1) * 0.25, 0.45, 1.0 + Math.sin(k * 2.1) * 0.25, 0, 0, Math.cos(k * 2.1) * 0.2));
    put(darkWood, new THREE.CylinderGeometry(0.03, 0.03, 1.1, 4), at(C, -1.2, 0.55, 1.3, 0, 0.2));
    put(iron, new THREE.CylinderGeometry(0.05, 0.07, 0.7, 8), at(C, -1.2, 1.15, 1.3, 0.8, 0, Math.PI / 2 - 0.15));
    colliders.push({ x: TW[0], z: TW[1], r: RO + 0.1, tower: true });
    sign(...(() => { const x = TW[0] + 9, z = TW[1] + 2.5; return [x, z, Math.PI / 2 - 0.3]; })(), [['半倒的瞭望塔', 48], ['石階可登頂・看得到整片狼之原', 26, '#d8c89a']], 1.6, 0.75);
  }
  const towerCol = colliders.find((c) => c.tower);
  registerLevel({
    heightAt(x, z) {
      const d = Math.hypot(x - TW[0], z - TW[1]); if (d > SR1 + 0.6) return null;
      if (tower.on && d < RO + 0.05) return TOP;
      const u = stairU(x, z); if (u < 0) return null;
      return Math.max(groundHeight(x, z), FOOT + (TOP - FOOT) * Math.min(1, u / 0.9));
    }
  });

  // ================= 牧羊人小屋與羊圈 =================
  const HU = POIS.hut.pos;
  const PEN = { x: HU[0] + 5, z: HU[1] + 3, r: 8 };
  const hut = { x: HU[0] - 6, z: HU[1] - 4, orin: null, pen: PEN };
  {
    const hx = hut.x, hz = hut.z, hy = Math.max(groundHeight(hx - 2, hz - 2.5), groundHeight(hx + 2, hz + 2.5), groundHeight(hx, hz)) + 0.05;
    const F = T(hx, hy, hz, 0);
    put(darkStone, boxG(4.6, 0.4, 5.6), at(F, 0, -0.1, 0));                             // 石基
    for (const [x, z, w, d] of [[0, -2.5, 4.2, 0.45], [0, 2.5, 4.2, 0.45], [-2.0, 0, 0.45, 5.4], [2.0, -1.5, 0.45, 2.4], [2.0, 1.9, 0.45, 1.6]]) put(stone, boxG(w, 2.3, d), at(F, x, 1.25, z));
    put(stone, boxG(0.45, 0.55, 1.1), at(F, 2.0, 2.15, 0.45));                          // 門楣
    put(darkWood, boxG(0.08, 1.8, 1.0), at(F, 2.12, 0.98, 0.25, 0.6));                  // 半開的門
    const roof = new THREE.BufferGeometry();
    { const w = 2.8, d = 3.3, h = 1.9, y = 2.35; roof.setAttribute('position', new THREE.Float32BufferAttribute([-w, y, -d, 0, y + h, -d, 0, y + h, d, -w, y, -d, 0, y + h, d, -w, y, d, w, y, -d, w, y, d, 0, y + h, d, w, y, -d, 0, y + h, d, 0, y + h, -d], 3));
      roof.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); roof.computeVertexNormals(); }
    const thatch = new THREE.MeshStandardMaterial({ map: thatchTexture(), roughness: 1, side: THREE.DoubleSide });
    thatch.userData.rainRoof = true;
    put(thatch, roof, F);
    for (const z of [-2.5, 2.5]) { const gab = new THREE.BufferGeometry(); gab.setAttribute('position', new THREE.Float32BufferAttribute([-2.2, 2.4, 0, 2.2, 2.4, 0, 0, 4.1, 0], 3)); gab.computeVertexNormals(); put(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x6a5038, side: THREE.DoubleSide }), gab, at(F, 0, 0, z)); }
    put(stone, boxG(0.7, 1.6, 0.7), at(F, -1.3, 3.9, -1.6));                            // 煙囪
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffa040, emissiveIntensity: 0 }));
    win.applyMatrix4(at(F, 2.24, 1.4, -1.5, Math.PI / 2)); root.add(win); lights.push(['nightEmissive', win.material, 1.4]);
    boxes.push({ x0: hx - 2.3, x1: hx + 2.3, z0: hz - 2.8, z1: hz + 2.8 });
    // 乾草堆、水槽、柴堆、羊毛袋
    const hay = new THREE.MeshStandardMaterial({ map: thatchTexture(), color: 0xd8c070, roughness: 1 });
    put(hay, pebbleGeometry(2, 7, 0.12, 0.8), at(F, 3.6, 0.6, -4.0, 0.4, 0, 0, 1.4, 1.0, 1.1)); circ(F, 3.6, -4.0, 1.4);
    { const tx = PEN.x + 2, tz = PEN.z + PEN.r + 1.1, ty = groundHeight(tx, tz);   // 水槽（羊圈外南側）
      put(darkWood, boxG(2.0, 0.5, 0.6), T(tx, ty + 0.25, tz)); put(new THREE.MeshStandardMaterial({ color: 0x3a5a6a, roughness: 0.1, metalness: 0.2 }), boxG(1.8, 0.04, 0.45), T(tx, ty + 0.46, tz)); colliders.push({ x: tx - 0.5, z: tz, r: 0.5 }, { x: tx + 0.5, z: tz, r: 0.5 }); }
    for (let k = 0; k < 6; k++) put(wood, new THREE.CylinderGeometry(0.13, 0.13, 1.1, 7), at(F, -2.6, 0.15 + (k % 3) * 0.26 + (k > 2 ? 0.13 : 0), -1 + (k % 3) * 0.28 + (k > 2 ? 0.14 : 0), 0, Math.PI / 2));
    circ(F, -2.6, -0.7, 0.6);
    for (const [x, z] of [[3.0, 2.8], [3.4, 2.3]]) put(new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0xe8e0cc, roughness: 1 }), pebbleGeometry(1, 20 + x, 0.2, 1.1), at(F, x, 0.35, z, rand() * 3, 0, 0, 0.35, 0.4, 0.3));
    // 木柵羊圈（開口朝小屋）
    const gateA = Math.atan2(hz - PEN.z, hx - PEN.x);
    const NP = 40;
    for (let k = 0; k < NP; k++) {
      const a = k / NP * 6.2832; if (Math.abs(angDiff(a, gateA)) < 0.2) continue;
      const x = PEN.x + Math.cos(a) * PEN.r, z = PEN.z + Math.sin(a) * PEN.r, y = groundHeight(x, z);
      put(darkWood, new THREE.CylinderGeometry(0.06, 0.07, 1.2, 5), T(x, y + 0.5, z, 0, (rand() - 0.5) * 0.08));
      colliders.push({ x, z, r: 0.42 });
      const a2 = (k + 1) / NP * 6.2832; if (Math.abs(angDiff(a2, gateA)) < 0.2) continue;
      const x2 = PEN.x + Math.cos(a2) * PEN.r, z2 = PEN.z + Math.sin(a2) * PEN.r, y2 = groundHeight(x2, z2), len = Math.hypot(x2 - x, z2 - z);
      for (const h of [0.45, 0.85]) put(wood, new THREE.CylinderGeometry(0.035, 0.035, len + 0.1, 4), T((x + x2) / 2, (y + y2) / 2 + h, (z + z2) / 2, -Math.atan2(z2 - z, x2 - x), 0, Math.PI / 2));
    }
    for (const s of [-1, 1]) { const a = gateA + s * 0.22, x = PEN.x + Math.cos(a) * PEN.r, z = PEN.z + Math.sin(a) * PEN.r; put(darkWood, new THREE.CylinderGeometry(0.1, 0.11, 1.5, 6), T(x, groundHeight(x, z) + 0.65, z)); }
    // 歐林：站在羊圈門口
    const fig = orinFigure(); fig.group.scale.setScalar(1.7 / 1.75);
    const ox = PEN.x + Math.cos(gateA) * (PEN.r + 1.3), oz = PEN.z + Math.sin(gateA) * (PEN.r + 1.3) + 1.4;
    fig.group.position.set(ox, groundHeight(ox, oz), oz); fig.group.rotation.y = Math.atan2(hx - ox, hz - oz) + 1.6;
    root.add(fig.group); colliders.push({ x: ox, z: oz, r: 0.4 });
    hut.orin = { fig, x: ox, z: oz };
    sign(...(() => { const [x, z, a] = roadSide(0.135, -4.5); return [x, z, a - Math.PI / 2]; })(), [['← 牧羊人小屋', 48], ['歐林的羊圈', 28, '#d8c89a']], 1.4, 0.65);
  }
  // 羊群
  const SP = sheepParts(false), LP = sheepParts(true);
  const sheep = [];
  for (let k = 0; k < 9; k++) {
    const s = makeSheep(SP, false), a = rand() * 6.28, r = Math.sqrt(rand()) * (PEN.r - 2);
    Object.assign(s, { x: PEN.x + Math.cos(a) * r, z: PEN.z + Math.sin(a) * r, h: rand() * 6.28, tx: 0, tz: 0, wait: rand() * 4, ph: rand() * 6, v: 0, graze: 0 });
    s.tx = s.x; s.tz = s.z; root.add(s.g); sheep.push(s);
  }
  const lamb = makeSheep(LP, true);
  Object.assign(lamb, { x: LAMB_START[0], z: LAMB_START[1], h: 1, tx: LAMB_START[0], tz: LAMB_START[1], wait: 2, ph: 0, v: 0, graze: 0, mode: 'lost', lamb: true });
  root.add(lamb.g);
  const bleat = { t: 3 };

  for (const [mat, list] of B) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }

  // ---------------- 每幀 ----------------
  const tmp = V(0, 0, 0);
  function stepAnimal(a, dt, t, ctx, home, homeR) {
    const dp = Math.hypot(ctx.px - a.x, ctx.pz - a.z);
    let speed = 0.6;
    if (a.mode === 'follow') {
      const d = dp; if (d > 2.2) { a.tx = ctx.px - (ctx.px - a.x) / d * 1.8; a.tz = ctx.pz - (ctx.pz - a.z) / d * 1.8; speed = Math.min(6.5, 1 + d * 1.2); a.wait = 0; } else { a.tx = a.x; a.tz = a.z; }
    } else {
      if (dp < (ctx.running ? 6 : 2.6) && !a.lamb) { a.tx = a.x + (a.x - ctx.px) / dp * 3; a.tz = a.z + (a.z - ctx.pz) / dp * 3; speed = 3.2; a.wait = 1; }
      else if ((a.wait -= dt) < 0 && Math.hypot(a.tx - a.x, a.tz - a.z) < 0.3) { const ang = Math.random() * 6.28, r = Math.sqrt(Math.random()) * homeR; a.tx = home[0] + Math.cos(ang) * r; a.tz = home[1] + Math.sin(ang) * r; a.wait = 3 + Math.random() * 6; }
      const hd = Math.hypot(a.tx - home[0], a.tz - home[1]); if (hd > homeR) { a.tx = home[0] + (a.tx - home[0]) / hd * homeR; a.tz = home[1] + (a.tz - home[1]) / hd * homeR; }
    }
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    const want = d > 0.25 ? speed : 0;
    a.v += (want - a.v) * Math.min(1, dt * 4);
    if (d > 0.05) { const h = Math.atan2(dx, dz); a.h += angDiff(h, a.h) * Math.min(1, dt * 5); }
    a.x += Math.sin(a.h) * a.v * dt; a.z += Math.cos(a.h) * a.v * dt;
    a.ph += dt * a.v * 6;
    a.graze += ((a.v < 0.2 ? 1 : 0) - a.graze) * Math.min(1, dt * 2);
    a.g.position.set(a.x, groundHeight(a.x, a.z), a.z); a.g.rotation.y = a.h;
    a.head.rotation.x = a.graze * (0.75 + 0.1 * Math.sin(t * 3 + a.x));
    a.legs.forEach((l, i) => { l.rotation.x = Math.sin(a.ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * Math.min(0.6, a.v * 0.3); });
  }
  const api = {
    root, statue, post, tower, hut, lamb, sheep,
    /** 玩家附近可以按 E 的東西（'statue'、'pell'、'orin'），沒有就回傳 null。 */
    nearest(px, pz, py) {
      if (tower.on) return null;
      if (Math.hypot(px - statue.read.x, pz - statue.read.z) < 2.0) return 'statue';
      if (Math.hypot(px - post.pell.talk.x, pz - post.pell.talk.z) < 2.0) return 'pell';
      if (Math.hypot(px - hut.orin.x, pz - hut.orin.z) < 2.6) return 'orin';
      return null;
    },
    /** 塔頂：只能在矮牆圈內走，入口缺口接回石階。 */
    clamp(x, z, ox, oz) {
      if (!tower.on) return [x, z];
      const dx = x - TW[0], dz = z - TW[1], d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      if (Math.hypot(ox - TW[0], oz - TW[1]) > RO + 1) { tower.on = false; towerCol.r = RO + 0.1; return [x, z]; }   // 被傳送走了（回旅店、進洞）
      if (Math.abs(angDiff(a, DOOR)) < 0.22) return [x, z];
      if (d <= RI - 0.35) return [x, z];
      return [TW[0] + dx / d * (RI - 0.35), TW[1] + dz / d * (RI - 0.35)];
    },
    update(t, dt, ctx) {
      // 瞭望塔：走到石階頂端轉進缺口＝上到塔頂；從缺口走出去＝回到石階
      const d = Math.hypot(ctx.px - TW[0], ctx.pz - TW[1]);
      if (!tower.on && stairU(ctx.px, ctx.pz) > 0.9 && d < SR0 + 0.25) { tower.on = true; towerCol.r = 0; if (!tower.reached) { tower.reached = true; ctx.onTop?.(); } }
      else if (tower.on && d > RO + 0.05) { tower.on = false; towerCol.r = RO + 0.1; }
      if (!ctx.near) return;
      // 遠處（相機 90 m 外）的羊群與人物不畫也不更新
      const cx = ctx.camX ?? ctx.px, cz = ctx.camZ ?? ctx.pz;
      const hutNear = Math.hypot(cx - PEN.x, cz - PEN.z) < 90, postNear = Math.hypot(cx - post.x, cz - post.z) < 90;
      for (const s2 of sheep) s2.g.visible = hutNear;
      hut.orin.fig.group.visible = hutNear; post.pell.fig.group.visible = postNear;
      lamb.g.visible = lamb.mode === 'home' ? hutNear : Math.hypot(cx - lamb.x, cz - lamb.z) < 90;
      // 人物：看向玩家
      for (const n of [post.pell, hut.orin]) {
        if (!n.fig.group.visible) continue;
        const dd = Math.hypot(ctx.px - n.x, ctx.pz - n.z);
        if (dd < 7) n.fig.lookAt(n.fig.group.worldToLocal(tmp.set(ctx.px, ctx.py + 1.5, ctx.pz)).divideScalar(1)); else n.fig.lookAt(V(0, 1.5, 1));
        n.fig.pose(dt);
      }
      const ppA = post.pell.fig.arms; ppA[0].target.set(-0.12, 1.0 + 0.02 * Math.sin(t * 1.3), 0.3); ppA[1].target.set(0.12, 1.0, 0.3);
      const oA = hut.orin.fig.arms; oA[1].target.set(0.24, 1.05, 0.2); oA[0].target.set(-0.24, 0.6, 0.06);
      if (hutNear) for (const s of sheep) stepAnimal(s, dt, t, ctx, [PEN.x, PEN.z], PEN.r - 1.6);
      stepAnimal(lamb, dt, t, ctx, lamb.mode === 'home' ? [PEN.x, PEN.z] : LAMB_START, lamb.mode === 'home' ? PEN.r - 1.6 : 4);
      if ((bleat.t -= dt) < 0) { bleat.t = 5 + Math.random() * 8; ctx.bleat?.(lamb.mode === 'home' ? sheep[Math.floor(Math.random() * sheep.length)] : lamb); }
      const lit = ctx.night > 0.3;   // 點光只在夜裡開（白天少兩盞燈，每個像素的光源迴圈少兩圈）
      for (const [k, o, v] of lights) { if (k === 'night') { o.visible = lit; o.intensity = v * ctx.night; } else o.emissiveIntensity = v * ctx.night; }
      post.fire.visible = lit;
      post.fire.intensity = 2 + 0.4 * Math.sin(t * 9) + 0.3 * Math.sin(t * 15.3);
    },
    /** 小羊：'lost'（在原地吃草）→ 'follow'（跟著你）→ 'home'（回到羊圈）。 */
    setLamb(mode) {
      lamb.mode = mode;
      if (mode === 'home') { const a = Math.random() * 6.28; lamb.x = lamb.tx = PEN.x + Math.cos(a) * 2; lamb.z = lamb.tz = PEN.z + Math.sin(a) * 2; }
    },
    lambInPen: () => Math.hypot(lamb.x - PEN.x, lamb.z - PEN.z) < PEN.r - 1.2,
    lambNear: (px, pz) => Math.hypot(lamb.x - px, lamb.z - pz) < 3
  };
  return api;
}
