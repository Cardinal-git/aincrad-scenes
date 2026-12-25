// 第 028 層五位 NPC【本計畫原創，照 floors/floor-028/npcs/*.md 的外貌、口頭禪與對話鉤子】：
// 凜（布告欄右半邊）、赫爾嘉（狼燈亭門口擦燈）、索爾維（風旗塔門口拿記錄簿看旗）、托爾格（鍛冶場打鐵）、葛雷（公會聯絡所桌邊畫陣形）。
// 每人各有雕塑身體（npc-body.js）、站位、待機動作；走近出現提示，按 E 對話、再按 E 下一句、走開就結束。
// v16：照塔鐘作息（白天在幾個地方之間走動、傍晚去狼燈亭、夜裡回家、暴風雨躲雨），台詞隨時段／天氣／初見／任務變化。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { Sculpt, K, assemble, npcWalkMaterial } from './npc-body.js';

const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const mixHex = (c, hex, t) => c.lerp(new THREE.Color(hex), Math.max(0, Math.min(1, t)));

// ---------------- 通用部件 ----------------
function body(o) {
  const b = new Sculpt();
  const bw = o.bw || 1, sw = o.sw || 1;
  for (const s of [-1, 1]) {
    b.cap([s * 0.092 * bw, 0.93, 0], [s * 0.1, 0.5, 0.012], 0.078 * bw, 0.058, o.pants, K.CLOTH, 0.03);
    b.cap([s * 0.1, 0.5, 0.012], [s * 0.1, 0.15, -0.01], 0.056, 0.045, o.pants, K.CLOTH, 0.02);
    b.ell([s * 0.1, 0.5, 0.04], [0.045, 0.05, 0.03], o.pants, K.CLOTH, 0.03);
    b.cap([s * 0.1, 0.12, -0.016], [s * 0.1, o.bootTop || 0.34, -0.006], 0.062, 0.058, o.boots, K.LEATHER, 0.02);
    b.ell([s * 0.1, 0.058, 0.045], [0.058, 0.056, 0.125], o.boots, K.LEATHER, 0.03);
    b.box([s * 0.1, 0.014, 0.045], [0.06, 0.014, 0.13], 0.012, 0x2a2018, K.LEATHER, 0.008);
    b.ell([s * 0.1, (o.bootTop || 0.34) - 0.01, -0.006], [0.068, 0.02, 0.066], o.boots, K.LEATHER, 0.008);   // 靴口反摺
  }
  b.ell([0, 0.96, 0], [0.165 * bw, 0.12, 0.115], o.pants, K.CLOTH, 0.05);
  b.ell([0, 1.1, 0.0], [0.15 * bw, 0.13, 0.105], o.tunic, K.CLOTH, 0.06);
  b.ell([0, 1.28, 0.008], [0.185 * bw, 0.17, 0.12], o.tunic, K.CLOTH, 0.06);
  for (const s of [-1, 1]) b.cap([s * 0.05, 1.395, 0], [s * 0.19 * sw, 1.41, -0.006], 0.068 * Math.sqrt(bw), 0.064, o.tunic, K.CLOTH, 0.05);
  b.cap([0, 1.38, 0], [0, 1.55, 0.014], 0.052 * Math.sqrt(bw), 0.046, o.skin, K.SKIN, 0.03);
  if (o.belt) {
    b.ell([0, 1.0, 0], [0.168 * bw, 0.032, 0.122], o.belt, K.LEATHER, 0.004);
    b.box([0, 1.0, 0.118], [0.03, 0.026, 0.01], 0.004, 0x8d7a52, K.METAL, 0.003);
  }
  return b;
}
function head(o) {
  const h = new Sculpt();
  const skinPaint = (x, y, z, c) => {
    const m = Math.hypot(x / 1.6, y - 0.036, z - 0.1);
    if (m < 0.018) mixHex(c, o.lips || 0xa05a50, (0.018 - m) / 0.01);
    if (o.paint) o.paint(x, y, z, c);
  };
  skinPaint.from = [o.paint, o.lips, mixHex];                  // 給烘好的人物認指紋用（npc-body.js 的 painted）
  if (o.hair) o.hair(h);                                       // 頭髮先放（之後的臉會從挖開的窗口露出來）
  h.setLayer(1);
  h.ell([0, 0.11, 0.008], [0.094 * (o.hw || 1), 0.112, 0.1], o.skin, K.SKIN, 0, undefined, skinPaint);
  h.ell([0, 0.047, 0.03], [0.074 * (o.jw || 1), 0.07, 0.08], o.skin, K.SKIN, 0.04, undefined, skinPaint);
  h.ell([0, 0.004, 0.05], [0.04 * (o.jw || 1), 0.03, 0.046], o.skin, K.SKIN, 0.03, undefined, skinPaint);
  h.ell([0, 0.086, 0.1], [0.015, 0.03, 0.022], o.skin, K.SKIN, 0.016, [-0.25, 0, 0], skinPaint);
  h.ell([0, 0.062, 0.114], [0.013 * (o.nose || 1), 0.011, 0.012], o.skin, K.SKIN, 0.01, undefined, skinPaint);
  for (const s of [-1, 1]) {
    h.ell([s * 0.093, 0.088, 0.0], [0.014, 0.03, 0.022], o.skin, K.SKIN, 0.012, undefined, skinPaint);
    h.ell([s * 0.038, 0.074, 0.086], [0.026, 0.018, 0.02], o.skin, K.SKIN, 0.02, undefined, skinPaint);
    h.cutSph([s * 0.034, 0.099, 0.1], 0.0185, 0.012);
    h.ell([s * 0.036, 0.124, 0.097], [0.026, 0.0075, 0.011], o.brow, K.HAIR, 0.006, [0, 0, s * (o.browTilt || 0.12)]);
  }
  h.cutEll([0, 0.036, 0.106], [0.024, 0.0035, 0.014], 0.004);
  if (o.beard) { h.setLayer(2); o.beard(h); }
  return h;
}
function upper(o, s) {
  const u = new Sculpt(), aw = o.aw || 1;
  u.sph([0, 0, 0], 0.064 * aw, o.sleeve, K.CLOTH, 0);
  u.cap([0, 0, 0], [0, -0.29, 0], 0.056 * aw, 0.046 * aw, o.sleeve, K.CLOTH, 0.03);
  if (o.upperExtra) o.upperExtra(u, s);
  return u;
}
function fore(o, s) {
  const f = new Sculpt(), aw = o.aw || 1, foreCol = o.bareFore ? o.skin : o.sleeve, foreKind = o.bareFore ? K.SKIN : K.CLOTH;
  f.sph([0, 0, 0], 0.049 * aw, foreCol, foreKind, 0);
  f.cap([0, 0, 0], [0, -0.21, -0.004], 0.048 * aw, 0.036 * aw, foreCol, foreKind, 0.03);
  if (o.cuff) f.ell([0, -0.19, -0.004], [0.044 * aw, 0.028, 0.044 * aw], o.cuff, o.cuffKind ?? K.CLOTH, 0.01);
  const hand = o.glove || o.skin, hk = o.glove ? K.LEATHER : K.SKIN;
  f.cap([0, -0.2, -0.004], [0, -0.235, -0.004], 0.03 * aw, 0.033 * aw, hand, hk, 0.015);
  f.ell([0, -0.27, -0.006], [0.022 * aw, 0.048, 0.04 * aw], hand, hk, 0.02);
  for (let k = 0; k < 4; k++) f.ell([0, -0.305, -0.03 + k * 0.019], [0.018 * aw, 0.022, 0.011], hand, hk, 0.008);
  f.cap([s ? -0.008 : 0.008, -0.245, -0.035], [s ? -0.006 : 0.006, -0.285, -0.05], 0.012 * aw, 0.01, hand, hk, 0.01);
  if (o.foreExtra) o.foreExtra(f, s);
  return f;
}
function rig(o, extraBody) {
  const b = body(o);
  if (extraBody) extraBody(b);
  return assemble({
    body: b, head: head(o), upper: [upper(o, 0), upper(o, 1)], fore: [fore(o, 0), fore(o, 1)],
    shoulder: [0.2 * (o.sw || 1), 1.415, -0.004], neck: [0, 1.53, 0.012], a: 0.29, b: 0.275,
    eyes: [[-0.034, 0.1, 0.09], [0.034, 0.1, 0.09]], eyeR: 0.0135, iris: o.iris, props: o.props, step: 0.0125
  });
}

// ---------------- 小道具 ----------------
const M = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6e5038, roughness: 0.8 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.4, metalness: 0.85 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.95 }),
  cover: new THREE.MeshStandardMaterial({ color: 0x6a4e34, roughness: 0.7 }),
  logcover: new THREE.MeshStandardMaterial({ color: 0x2e2a26, roughness: 0.6 }),
  rag: new THREE.MeshStandardMaterial({ color: 0xcfc3a6, roughness: 1 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x8fa2ab, roughness: 1, side: THREE.DoubleSide }),
  hot: new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff6a1a, emissiveIntensity: 2.2, roughness: 0.6 })
};
function book(cover, w = 0.15, h = 0.2, t = 0.025, open = true) {
  const g = new THREE.Group();
  if (open) {
    for (const s of [-1, 1]) {
      const half = new THREE.Group(); half.rotation.y = s * 0.25; g.add(half);
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.006), cover); c.position.set(s * w / 2, 0, -0.003); half.add(c);
      const p = new THREE.Mesh(new THREE.BoxGeometry(w - 0.01, h - 0.012, t * 0.5), M.paper); p.position.set(s * (w / 2 - 0.004), 0, t * 0.25); half.add(p);
      for (let k = 0; k < 6; k++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.003, 0.001), M.logcover); ln.position.set(s * w * 0.5, h * 0.35 - k * h * 0.12, t * 0.5 + 0.001); half.add(ln); }
    }
  } else g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, t), cover));
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}
function attach(obj, { y = -0.27, z = -0.0, rx = 0, ry = 0, rz = 0, x = 0 } = {}) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); g.add(obj); return g; }

// ================= 五位 NPC =================
const CHARS = {
  // 凜：小個子、補了又補的斗篷（每塊補丁顏色不同、縫線）、腰間獵刀、畫滿碎石路的筆記
  rin: () => {
    const PATCH = [0x6b5a44, 0x4e5a48, 0x7a4a3a, 0x5a5466, 0x8a7a55, 0x46525a, 0x6e6250, 0x5b3f35, 0x77705a];
    const patch = (x, y, z, c) => {
      const a = Math.atan2(x, z), u = a * 2.4 + 9, v = y * 7.0 + Math.floor(u) * 0.41;
      const cu = Math.floor(u), cv = Math.floor(v), fu = u - cu, fv = v - cv;
      c.setHex(PATCH[hash(cu, cv) % PATCH.length]);
      const edge = Math.min(fu, 1 - fu, fv * 0.8, (1 - fv) * 0.8);
      if (edge < 0.035) c.multiplyScalar(0.5);
      else if (edge < 0.08 && Math.floor(y * 160 + a * 25) % 2 === 0) c.offsetHSL(0, -0.05, 0.12);
    };
    patch.from = [PATCH, hash];
    const notebook = book(M.cover, 0.12, 0.16);
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), M.wood); pencil.rotation.x = 1.2;
    const o = {
      bw: 0.86, sw: 0.9, skin: 0xd7b59a, pants: 0x3e3a36, boots: 0x5a4330, tunic: 0x4a5058, belt: 0x3a2a1e, sleeve: 0x33402f, cuff: 0x5b3f35, iris: 0x3a2a20,
      brow: 0x1e1a18, lips: 0xa86a60, jw: 0.92,
      hair: (h) => {
        h.ell([0, 0.128, -0.006], [0.104, 0.112, 0.11], 0x1e1a18, K.HAIR, 0);
        h.ell([0, 0.155, 0.075], [0.088, 0.045, 0.045], 0x1e1a18, K.HAIR, 0.02, [0.3, 0, 0]);
        for (const s of [-1, 1]) h.ell([s * 0.078, 0.06, 0.005], [0.04, 0.075, 0.08], 0x1e1a18, K.HAIR, 0.03);
        h.cutBox([0, 0.06, 0.1], [0.072, 0.07, 0.06], 0.02, 0.02);
      },
      props: { L: attach(notebook, { y: -0.29, z: -0.05, rx: -0.4, ry: 0.5 }), R: attach(pencil, { y: -0.29, z: -0.03 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.cap([0, 1.4, -0.015], [0, 0.6, -0.03], 0.17, 0.29, 0x6b5a44, K.CLOTH, 0.04, patch);
      b.ell([0, 1.35, -0.015], [0.205, 0.085, 0.145], 0x6b5a44, K.CLOTH, 0.04, undefined, patch);
      b.cutBox([0, 0.98, 0.25], [0.075, 0.5, 0.16], 0.03, 0.03);
      b.cutBox([0, 0.55, 0], [0.4, 0.05, 0.4], 0.01, 0.01);
      for (let k = 0; k < 9; k++) { const a = -0.9 + k * 0.22; b.ell([Math.sin(a) * 0.27, 0.62, Math.cos(a) * 0.27 - 0.03], [0.05, 0.05, 0.04], 0x6b5a44, K.CLOTH, 0.04, undefined, patch); }
      b.ell([0, 1.42, -0.135], [0.14, 0.07, 0.075], 0x5a5466, K.CLOTH, 0.03, undefined, patch);       // 放下的兜帽
      b.setLayer(2);
      b.sph([0, 1.385, 0.12], 0.018, 0x8d7a52, K.METAL, 0.005);
      b.box([-0.05, 0.94, 0.12], [0.02, 0.11, 0.012], 0.008, 0x3a2a1e, K.LEATHER, 0.004, [0, 0, 0.35]);     // 獵刀刀鞘
      b.cap([-0.085, 1.04, 0.125], [-0.1, 1.1, 0.125], 0.013, 0.012, 0x2a2018, K.LEATHER, 0.003);
      b.box([0.06, 0.9, 0.125], [0.05, 0.065, 0.014], 0.006, 0x6a4e34, K.LEATHER, 0.003);                  // 腰間的另一本舊筆記
    });
    return { n, H: 1.55, idle: rinIdle };
  },
  // 赫爾嘉：約六十歲、頭髮盤得很緊、圍裙口袋裡一盒火柴；披肩、長裙
  helga: () => {
    const rag = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 1), M.rag); rag.scale.set(1.2, 0.8, 1);
    const o = {
      bw: 1.1, sw: 1.0, skin: 0xd9b8a0, pants: 0x34402f, boots: 0x3a2c22, tunic: 0x3d4a3a, sleeve: 0x3d4a3a, cuff: 0xcabfa4, iris: 0x4a5a5a,
      brow: 0x6e6a64, lips: 0x9a6058, bootTop: 0.2,
      paint: (x, y, z, c) => { if (Math.abs(Math.abs(x) - 0.055) < 0.01 && y > 0.085 && y < 0.105 && z > 0.07) c.multiplyScalar(0.85); },
      hair: (h) => {
        h.ell([0, 0.126, -0.012], [0.1, 0.106, 0.106], 0x8a8580, K.HAIR, 0);
        h.sph([0, 0.155, -0.112], 0.05, 0x7e7974, K.HAIR, 0.02);
        h.ell([0, 0.155, -0.112], [0.056, 0.016, 0.056], 0x6b4a36, K.CLOTH, 0.004, [0.5, 0, 0]);   // 髮髻上的布帶
        h.cutBox([0, 0.055, 0.1], [0.076, 0.072, 0.06], 0.02, 0.02);
      },
      props: { R: attach(rag, { y: -0.29, z: -0.03 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.cap([0, 1.06, 0], [0, 0.14, 0.0], 0.165, 0.3, 0x3d4a3a, K.CLOTH, 0.05);               // 長裙
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; b.ell([Math.sin(a) * 0.29, 0.2, Math.cos(a) * 0.29], [0.045, 0.08, 0.045], 0x3d4a3a, K.CLOTH, 0.05); }
      b.setLayer(2);
      b.box([0, 0.72, 0.15], [0.17, 0.36, 0.02], 0.02, 0xd4c9ae, K.CLOTH, 0.01, [-0.2, 0, 0]);   // 圍裙
      b.box([0, 1.17, 0.125], [0.11, 0.11, 0.015], 0.02, 0xd4c9ae, K.CLOTH, 0.01);
      b.ell([0, 1.04, 0.0], [0.17, 0.028, 0.128], 0xd4c9ae, K.CLOTH, 0.004);
      b.box([0.075, 0.67, 0.2], [0.058, 0.055, 0.012], 0.008, 0xb8ab8e, K.CLOTH, 0.004, [-0.2, 0, 0]);   // 口袋
      b.box([0.075, 0.735, 0.205], [0.028, 0.018, 0.011], 0.003, 0xa0281e, K.CLOTH, 0.002, [-0.2, 0, 0.1]); // 火柴盒
      b.box([0.075, 0.752, 0.206], [0.024, 0.004, 0.009], 0.002, 0xd8c8a0, K.CLOTH, 0.001, [-0.2, 0, 0.1]);
      b.ell([0, 1.37, -0.015], [0.215, 0.08, 0.145], 0x6b4a36, K.CLOTH, 0.04);                  // 披肩
      for (const s of [-1, 1]) b.cap([s * 0.13, 1.37, 0.08], [s * 0.035, 1.22, 0.128], 0.03, 0.022, 0x6b4a36, K.CLOTH, 0.03);
    });
    return { n, H: 1.6, idle: helgaIdle };
  },
  // 索爾維：約五十歲、臉被風吹得又乾又紅、短鬍子；左手腕纏著褪色的布條（全層第一面風標）；長外套、圍巾、記錄簿
  solvi: () => {
    const logbook = book(M.logcover, 0.17, 0.23, 0.03);
    const quill = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.14, 6), M.paper); quill.rotation.x = 1.1;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.16, 1, 6), M.cloth); strip.geometry.translate(0, -0.08, 0);
    const o = {
      bw: 1.0, sw: 1.04, skin: 0xc99a82, pants: 0x3c3630, boots: 0x4a3626, tunic: 0x3a4352, sleeve: 0x3a4352, cuff: 0x2f3744, iris: 0x4a6070,
      brow: 0x6e6050, lips: 0x9a5a50, nose: 1.15, belt: 0x2e2218,
      paint: (x, y, z, c) => {
        const cheek = Math.min(Math.hypot(x - 0.042, y - 0.07, z - 0.088), Math.hypot(x + 0.042, y - 0.07, z - 0.088));
        mixHex(c, 0xb0584a, (0.035 - cheek) / 0.03 * 0.55);
        mixHex(c, 0xb0584a, (0.03 - Math.hypot(x, y - 0.065, z - 0.11)) / 0.03 * 0.6);
      },
      hair: (h) => { h.ell([0, 0.138, -0.022], [0.108, 0.104, 0.114], 0x4e463e, K.HAIR, 0); h.ell([0, 0.2, 0.02], [0.08, 0.04, 0.07], 0x4e463e, K.HAIR, 0.03); h.cutBox([0, 0.06, 0.11], [0.085, 0.08, 0.06], 0.02, 0.02); },
      beard: (h) => {
        h.ell([0, 0.022, 0.056], [0.084, 0.064, 0.074], 0x7a6c5a, K.HAIR, 0.012);
        h.ell([0, -0.03, 0.08], [0.045, 0.04, 0.04], 0x7a6c5a, K.HAIR, 0.02);
        h.ell([0, 0.05, 0.1], [0.03, 0.01, 0.014], 0x7a6c5a, K.HAIR, 0.006);
        h.cutEll([0, 0.036, 0.108], [0.022, 0.006, 0.02], 0.004);
      },
      foreExtra: (f, s) => { if (!s) { for (let k = 0; k < 3; k++) f.ell([0, -0.17 - k * 0.014, -0.004], [0.043, 0.008, 0.043], 0x8fa2ab, K.CLOTH, 0.004, [0.1 * k, 0, 0.1]); } },
      props: { L: attach(logbook, { y: -0.3, z: -0.06, rx: -0.5, ry: -0.4 }), R: attach(quill, { y: -0.29, z: -0.03 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.ell([0, 1.27, 0.005], [0.2, 0.19, 0.13], 0x3a4352, K.CLOTH, 0.02);
      b.cap([0, 1.08, -0.005], [0, 0.42, -0.015], 0.17, 0.25, 0x3a4352, K.CLOTH, 0.04);
      b.cutBox([0, 0.72, 0.21], [0.035, 0.32, 0.1], 0.02, 0.02);
      b.ell([0, 1.475, 0.0], [0.105, 0.065, 0.09], 0x3a4352, K.CLOTH, 0.02);                    // 立領
      for (let k = 0; k < 5; k++) b.sph([0.045, 1.33 - k * 0.09, 0.122 + (k < 2 ? 0.006 : 0)], 0.011, 0x8d7a52, K.METAL, 0.003);
      b.ell([0, 1.0, 0], [0.185, 0.03, 0.135], 0x2e2218, K.LEATHER, 0.004);
      b.box([0, 1.0, 0.134], [0.028, 0.024, 0.008], 0.004, 0x8d7a52, K.METAL, 0.002);
      b.setLayer(2);
      b.ell([0, 1.45, 0.03], [0.09, 0.042, 0.085], 0xa08a3a, K.CLOTH, 0.02);                    // 圍巾
      b.cap([0.03, 1.43, 0.1], [0.05, 1.2, 0.155], 0.03, 0.026, 0xa08a3a, K.CLOTH, 0.02);
      b.box([0.05, 1.17, 0.16], [0.028, 0.01, 0.006], 0.003, 0x6e5a24, K.CLOTH, 0.004);
    });
    n.windStrip = strip;
    n.arms[0].fo.add(strip); strip.position.set(0.04, -0.18, -0.01);
    return { n, H: 1.77, idle: solviIdle };
  },
  // 托爾格：約四十五歲、雙臂粗壯、臉上一層煤灰、狼皮圍裙；捲起的袖子、皮護腕、錘與火鉗
  torg: () => {
    const hammer = new THREE.Group();
    { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.38, 8), M.wood); h.rotation.x = Math.PI / 2; h.position.z = -0.12; hammer.add(h);
      const hd = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.15), M.iron); hd.rotation.y = Math.PI / 2; hd.position.z = -0.3; hammer.add(hd);
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 10), M.iron); f.rotation.z = Math.PI / 2; f.position.set(0.075, 0, -0.3); hammer.add(f); }
    const tongs = new THREE.Group();
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.42), M.iron); t.position.set(s * 0.008, 0, -0.2); t.rotation.y = s * 0.03; tongs.add(t); }
    const hot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.16), M.hot); hot.position.z = -0.46; tongs.add(hot);
    hammer.traverse((m) => { if (m.isMesh) m.castShadow = true; }); tongs.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    const soot = (x, y, z, c) => {
      const s = Math.sin(x * 95 + y * 41) * Math.sin(z * 77 - y * 63) + 0.5 * Math.sin(x * 210 - z * 160);
      if (s > 0.25) c.multiplyScalar(0.55 + 0.25 * (1 - Math.min(1, (s - 0.25) * 2)));
      if (y > 0.05 && y < 0.09 && z > 0.07) c.multiplyScalar(0.85);
    };
    const o = {
      bw: 1.24, sw: 1.12, aw: 1.32, skin: 0xb98a6c, pants: 0x3a2e26, boots: 0x2e231b, tunic: 0x8d8070, sleeve: 0x8d8070, iris: 0x2a1d14,
      brow: 0x2a201a, lips: 0x8a5048, jw: 1.12, hw: 1.04, bareFore: true, cuff: 0x4a3426, cuffKind: K.LEATHER, glove: 0x4a3426, belt: 0x2e2218, paint: soot,
      hair: (h) => {
        h.ell([0, 0.14, -0.012], [0.098, 0.09, 0.103], 0x2a201a, K.HAIR, 0);
        h.ell([0, 0.165, 0.0], [0.105, 0.03, 0.108], 0x6a2c20, K.CLOTH, 0.01);                 // 頭巾
        h.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02);
      },
      beard: (h) => { h.ell([0, 0.05, 0.1], [0.045, 0.014, 0.02], 0x2a201a, K.HAIR, 0.008); for (const s of [-1, 1]) h.ell([s * 0.04, 0.034, 0.096], [0.012, 0.022, 0.012], 0x2a201a, K.HAIR, 0.006); },
      upperExtra: (u) => { u.ell([0, -0.2, 0], [0.068, 0.035, 0.068], 0x8d8070, K.CLOTH, 0.012); u.ell([0, -0.24, 0], [0.054, 0.05, 0.054], 0xb98a6c, K.SKIN, 0.02); },
      props: { R: attach(hammer, { y: -0.28, z: -0.0 }), L: attach(tongs, { y: -0.28, z: 0 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.box([0, 0.88, 0.155], [0.215, 0.42, 0.035], 0.03, 0x6d6157, K.FUR, 0.02, [-0.12, 0, 0]);     // 狼皮圍裙
      b.box([0, 1.3, 0.15], [0.16, 0.15, 0.03], 0.03, 0x6d6157, K.FUR, 0.03);
      for (let k = 0; k < 9; k++) b.ell([-0.2 + k * 0.05, 0.46 + (k % 2) * 0.02, 0.2], [0.03, 0.05, 0.022], 0x5e534a, K.FUR, 0.02);   // 毛邊
      for (const s of [-1, 1]) b.ell([s * 0.21, 0.88, 0.12], [0.02, 0.3, 0.04], 0x6d6157, K.FUR, 0.02);
      b.setLayer(2);
      for (const s of [-1, 1]) { b.cap([s * 0.13, 1.43, 0.14], [s * 0.12, 1.47, -0.02], 0.018, 0.018, 0x3a2a1e, K.LEATHER, 0.005); b.cap([s * 0.12, 1.47, -0.02], [s * 0.1, 1.15, -0.13], 0.018, 0.018, 0x3a2a1e, K.LEATHER, 0.005); }
      b.ell([0, 1.0, 0], [0.21, 0.034, 0.145], 0x2e2218, K.LEATHER, 0.004);
      for (const s of [-1, 1]) b.sph([s * 0.12, 1.42, 0.165], 0.012, 0x8d7a52, K.METAL, 0.002);
    });
    n.hot = hot;
    return { n, H: 1.8, idle: torgIdle };
  },
  // 葛雷：三十出頭、身材厚實、右肩甲上一道修補過的爪痕；鐵爪聯隊的紅腰帶、胸甲、棉甲、長槍與塔盾
  gray: () => {
    const o = {
      bw: 1.26, sw: 1.12, aw: 1.18, skin: 0xcfa486, pants: 0x3a352f, boots: 0x2e2620, tunic: 0x6b5f4f, sleeve: 0x6b5f4f, iris: 0x3a4a40,
      brow: 0x3a2c22, lips: 0x9a6052, jw: 1.15, glove: 0x3a2a1e, cuff: 0x4a3426, cuffKind: K.LEATHER, belt: 0x2a2018,
      paint: (x, y, z, c) => { if (y < 0.065 && z > 0.02) mixHex(c, 0x6a5a50, 0.35); },
      hair: (h) => { h.ell([0, 0.148, -0.016], [0.097, 0.08, 0.1], 0x3a2c22, K.HAIR, 0); h.ell([0.02, 0.19, 0.05], [0.07, 0.025, 0.05], 0x3a2c22, K.HAIR, 0.02, [0, 0, -0.2]); h.cutBox([0, 0.075, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },
      upperExtra: (u, s) => {
        if (s) {   // 右肩甲：圓頂鐵甲、三道爪痕、鉚上的補片
          u.ell([0, -0.02, 0], [0.098, 0.085, 0.095], 0x6e7378, K.METAL, 0.01);
          u.ell([0, -0.08, 0], [0.09, 0.05, 0.09], 0x6e7378, K.METAL, 0.01);
          for (let k = 0; k < 3; k++) u.cutCap([0.095, 0.04 - k * 0.03, -0.05 + k * 0.012], [0.1, -0.03 - k * 0.03, 0.06 + k * 0.012], 0.007, 0.005, 0.003);
          u.box([0.098, -0.04, 0.01], [0.012, 0.035, 0.04], 0.006, 0x9a8f80, K.METAL, 0.003, [0, 0, 0.15]);
          for (const [yy, zz] of [[-0.01, -0.02], [-0.01, 0.04], [-0.07, -0.02], [-0.07, 0.04]]) u.sph([0.108, yy, zz], 0.008, 0x5a5048, K.METAL, 0.002);
        } else u.ell([0, -0.03, 0], [0.085, 0.07, 0.085], 0x4a3426, K.LEATHER, 0.01);
        for (let k = 0; k < 4; k++) u.ell([0, -0.12 - k * 0.04, 0], [0.06, 0.008, 0.06], 0x5a4f40, K.CLOTH, 0.006);
      },
      foreExtra: (f) => f.cap([0, -0.06, -0.004], [0, -0.18, -0.004], 0.052, 0.044, 0x4a3426, K.LEATHER, 0.008)
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.box([0, 1.25, 0.03], [0.205, 0.17, 0.125], 0.085, 0x6e7378, K.METAL, 0.01);                // 胸甲
      b.ell([0, 1.3, 0.1], [0.16, 0.11, 0.07], 0x6e7378, K.METAL, 0.03);
      b.cap([0, 1.32, 0.15], [0, 1.12, 0.15], 0.012, 0.012, 0x969ba0, K.METAL, 0.006);
      for (let k = 0; k < 3; k++) b.ell([0, 1.05 - k * 0.06, 0.03], [0.2 + k * 0.012, 0.03, 0.14 + k * 0.01], 0x737880, K.METAL, 0.006);
      b.cap([0, 0.95, 0], [0, 0.66, 0], 0.18, 0.21, 0x6b5f4f, K.CLOTH, 0.03);                       // 棉甲下擺
      b.cutBox([0, 0.7, 0.2], [0.03, 0.2, 0.1], 0.01, 0.01);
      b.ell([0, 0.98, 0], [0.205, 0.04, 0.15], 0x7d1c16, K.CLOTH, 0.006);                          // 聯隊紅腰帶
      b.ell([0.12, 0.9, 0.12], [0.035, 0.09, 0.02], 0x7d1c16, K.CLOTH, 0.01, [0, 0, -0.3]);
      b.ell([0, 1.48, -0.02], [0.11, 0.05, 0.09], 0x6b5f4f, K.CLOTH, 0.02);
    });
    return { n, H: 1.82, idle: grayIdle };
  },
  // ---- 鐵爪聯隊本部（2026-12 擴建）----
  // 米拉：本部一樓櫃台的接待員；聯隊暗紅制服、白領、長馬尾，手裡的討伐名冊
  mira: () => {
    const ledger = book(M.cover, 0.14, 0.19);
    const o = {
      bw: 0.86, sw: 0.88, skin: 0xe2c0a4, pants: 0x3a2a26, boots: 0x3a2a20, tunic: 0x7d1c16, sleeve: 0x7d1c16, cuff: 0xd8ccb0, belt: 0x2a2018, iris: 0x4a3a2a,
      brow: 0x5a3a26, lips: 0xb06a60, jw: 0.9,
      hair: (h) => {
        h.ell([0, 0.132, -0.012], [0.106, 0.112, 0.112], 0x5a3a26, K.HAIR, 0);
        h.cap([0, 0.15, -0.1], [0, -0.14, -0.14], 0.045, 0.03, 0x5a3a26, K.HAIR, 0.02);
        h.cutBox([0, 0.06, 0.11], [0.085, 0.08, 0.06], 0.02, 0.02);
      },
      props: { L: attach(ledger, { y: -0.3, z: -0.06, rx: -0.5, ry: -0.4 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.cap([0, 1.0, 0], [0, 0.52, -0.01], 0.17, 0.23, 0x5e1712, K.CLOTH, 0.03);                  // 長裙
      b.ell([0, 1.44, 0.05], [0.11, 0.04, 0.08], 0xd8ccb0, K.CLOTH, 0.02);                         // 白領
      b.ell([0, 0.98, 0], [0.175, 0.03, 0.125], 0x2a2018, K.LEATHER, 0.004);
    });
    return { n, H: 1.66, idle: miraIdle };
  },
  // 布蘭德：鐵爪聯隊的盾兵，壯、短鬍子、鏈甲背心、紅腰帶
  brand: () => {
    const o = {
      bw: 1.22, sw: 1.12, aw: 1.2, skin: 0xc89a7a, pants: 0x3a352f, boots: 0x2e2620, tunic: 0x5a5a58, sleeve: 0x4a4038, iris: 0x2e3a2a,
      brow: 0x6a4a2a, lips: 0x9a6052, jw: 1.1, glove: 0x3a2a1e, belt: 0x7d1c16,
      hair: (h) => { h.ell([0, 0.15, -0.016], [0.097, 0.075, 0.1], 0x6a4a2a, K.HAIR, 0); h.cutBox([0, 0.075, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02); },
      beard: (h) => { h.ell([0, 0.025, 0.06], [0.08, 0.05, 0.07], 0x6a4a2a, K.HAIR, 0.012); h.cutEll([0, 0.036, 0.108], [0.022, 0.006, 0.02], 0.004); }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.ell([0, 1.22, 0.01], [0.2, 0.2, 0.135], 0x6e7378, K.METAL, 0.03);                         // 鏈甲背心
      b.cap([0, 1.02, 0], [0, 0.7, 0], 0.19, 0.2, 0x6e7378, K.METAL, 0.03);
      b.ell([0, 0.98, 0], [0.205, 0.04, 0.15], 0x7d1c16, K.CLOTH, 0.006);
    });
    return { n, H: 1.84, idle: () => {} };
  },
  // ---- 黑岩關的店（第三階段）----
  // 奧托：炭火亭的廚師；大塊頭、捲起的袖子、沾了炭灰的白圍裙、頭上綁著布巾，手裡一把長柄鐵叉
  otto: () => {
    const fork = new THREE.Group();
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.62, 6), M.wood); sh.position.y = -0.18; fork.add(sh);
    for (const s of [-1, 1]) { const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.14, 4), M.iron); tn.position.set(s * 0.018, 0.18, 0); fork.add(tn); }
    const o = {
      bw: 1.25, sw: 1.12, aw: 1.18, skin: 0xd09a78, pants: 0x3e3630, boots: 0x3a2a20, tunic: 0x8a7a64, sleeve: 0xd0c4aa, bareFore: true, belt: 0x4a3424, iris: 0x3a2a1a,
      brow: 0x3a2a1e, lips: 0x9a5a4a, jw: 1.12,
      hair: (h) => {
        h.ell([0, 0.14, -0.01], [0.103, 0.09, 0.105], 0x3a2a1e, K.HAIR, 0);
        h.ell([0, 0.17, -0.005], [0.112, 0.05, 0.115], 0xd8ccb0, K.CLOTH, 0.01);                 // 頭巾
        h.cutBox([0, 0.07, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02);
      },
      beard: (h) => { h.ell([0, 0.04, 0.085], [0.06, 0.018, 0.03], 0x3a2a1e, K.HAIR, 0.008); },          // 八字鬍
      props: { R: attach(fork, { y: -0.3, z: 0.02, rx: -1.2 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.ell([0, 1.12, 0.06], [0.2, 0.24, 0.12], 0xe4dccb, K.CLOTH, 0.02);                          // 圍裙（胸前）
      b.cap([0, 0.95, 0.04], [0, 0.52, 0.06], 0.2, 0.21, 0xe4dccb, K.CLOTH, 0.02);
      b.cutBox([0, 0.7, -0.2], [0.3, 0.3, 0.12], 0.02, 0.02);
      b.ell([0.08, 0.86, 0.19], [0.05, 0.04, 0.012], 0x4a4038, K.CLOTH, 0.02);                    // 炭灰手印
      b.ell([0, 0.98, 0], [0.215, 0.03, 0.16], 0x4a3424, K.LEATHER, 0.004);
    });
    return { n, H: 1.8, idle: ottoIdle };
  },
  // 薇拉：黑鋼甲冑的甲冑師；精瘦、短髮綁頭帶、皮圍裙、一隻手套、鉚釘錘
  vera: () => {
    const hammer = new THREE.Group();
    const hs = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.28, 6), M.wood); hs.position.y = -0.04; hammer.add(hs);
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.035), M.iron); hh.position.y = 0.1; hammer.add(hh);
    const o = {
      bw: 0.92, sw: 0.96, aw: 1.02, skin: 0xd8b090, pants: 0x34302c, boots: 0x2e2620, tunic: 0x4a4a4e, sleeve: 0x4a4a4e, cuff: 0x3a2a1e, cuffKind: K.LEATHER, belt: 0x2a2018, iris: 0x4a5a3a,
      brow: 0x2a1e18, lips: 0xa8645a, jw: 0.94, glove: 0x3a2a1e,
      hair: (h) => {
        h.ell([0, 0.13, -0.012], [0.102, 0.105, 0.108], 0x2a1e18, K.HAIR, 0);
        h.ell([0, 0.155, 0.0], [0.108, 0.02, 0.112], 0x7d1c16, K.CLOTH, 0.006);                  // 頭帶
        h.cutBox([0, 0.06, 0.1], [0.08, 0.075, 0.06], 0.02, 0.02);
      },
      props: { R: attach(hammer, { y: -0.29, z: 0.02, rx: -0.9 }) }
    };
    const n = rig(o, (b) => {
      b.setLayer(1);
      b.ell([0, 1.1, 0.05], [0.17, 0.22, 0.11], 0x5a3e2a, K.LEATHER, 0.02);                        // 皮圍裙
      b.cap([0, 0.95, 0.03], [0, 0.58, 0.05], 0.17, 0.18, 0x5a3e2a, K.LEATHER, 0.02);
      b.cutBox([0, 0.75, -0.18], [0.28, 0.3, 0.1], 0.02, 0.02);
      for (const x of [-0.06, 0.06]) b.sph([x, 1.28, 0.155], 0.012, 0x8d7a52, K.METAL, 0.003);      // 圍裙的鉚釘
      b.ell([0, 0.98, 0], [0.18, 0.03, 0.13], 0x2a2018, K.LEATHER, 0.004);
    });
    return { n, H: 1.68, idle: veraIdle };
  },
  // 凱：玩家・單手劍士；藍灰外套、皮護肩、亂翹的頭髮
  kai: () => {
    const o = {
      bw: 0.98, sw: 1.0, skin: 0xdcb498, pants: 0x34383e, boots: 0x4a3626, tunic: 0x3e5266, sleeve: 0x3e5266, cuff: 0x4a3626, cuffKind: K.LEATHER, belt: 0x3a2a1e, iris: 0x2a3a4a,
      brow: 0x2a2420, lips: 0xa86a60,
      hair: (h) => { h.ell([0, 0.14, -0.01], [0.104, 0.1, 0.108], 0x2a2420, K.HAIR, 0); for (const s of [-1, 0, 1]) h.ell([s * 0.05, 0.2, 0.05], [0.03, 0.03, 0.05], 0x2a2420, K.HAIR, 0.02, [0.5, 0, s * 0.4]); h.cutBox([0, 0.07, 0.11], [0.085, 0.075, 0.06], 0.02, 0.02); },
      upperExtra: (u) => u.ell([0, -0.02, 0], [0.085, 0.07, 0.085], 0x5a4030, K.LEATHER, 0.01)
    };
    const n = rig(o, (b) => { b.setLayer(1); b.cap([0, 1.05, -0.01], [0, 0.6, -0.02], 0.17, 0.21, 0x3e5266, K.CLOTH, 0.04); b.cutBox([0, 0.8, 0.2], [0.03, 0.25, 0.1], 0.01, 0.01); });
    return { n, H: 1.76, idle: () => {} };
  },
  // 芙蘿：玩家・短槍使；綠色短斗篷、雙馬尾
  flo: () => {
    const o = {
      bw: 0.84, sw: 0.86, skin: 0xe8c6ac, pants: 0x3a3428, boots: 0x5a4330, tunic: 0x4e6a3e, sleeve: 0x6e6450, belt: 0x3a2a1e, iris: 0x3a5a3a,
      brow: 0x8a5a30, lips: 0xb87068, jw: 0.88,
      hair: (h) => {
        h.ell([0, 0.132, -0.01], [0.104, 0.11, 0.11], 0x8a5a30, K.HAIR, 0);
        for (const s of [-1, 1]) h.cap([s * 0.09, 0.15, -0.05], [s * 0.12, -0.05, -0.08], 0.035, 0.022, 0x8a5a30, K.HAIR, 0.02);
        h.cutBox([0, 0.06, 0.11], [0.085, 0.08, 0.06], 0.02, 0.02);
      }
    };
    const n = rig(o, (b) => { b.setLayer(2); b.ell([0, 1.38, -0.02], [0.22, 0.12, 0.16], 0x4e6a3e, K.CLOTH, 0.03); b.cap([0, 1.36, -0.08], [0, 1.05, -0.14], 0.17, 0.2, 0x4e6a3e, K.CLOTH, 0.03); });
    return { n, H: 1.62, idle: () => {} };
  }
};

// ---------------- 待機動作（目標都在身體座標） ----------------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tmpW = new THREE.Vector3();
function toLocal(npc, w) { return npc.n.group.worldToLocal(tmpW.copy(w)).clone(); }
function rinIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms;
  L.target.set(-0.02, 1.07, 0.27); L.pole.set(-1, -0.6, -0.4);
  R.target.set(0.03 + 0.025 * Math.sin(t * 6.5), 1.09 + 0.008 * Math.sin(t * 13), 0.26); R.pole.set(1, -0.6, -0.4);
  const up = (t % 9) < 2.6;
  if (near) n.lookAt(near); else if (up) n.lookAt(V(0.3 * Math.sin(t * 0.6), 1.75, 1.0)); else n.lookAt(V(0, 1.05, 0.3), 0.02);
  if (up && !near) { R.target.set(0.06, 1.2, 0.32); }
}
function helgaIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms, lamp = npc.lampLocal;
  if (npc.talk) {                                               // 有人搭話：放下抹布、轉過來
    R.target.set(0.06, 0.98, 0.2); R.pole.set(1, -0.6, -0.4); L.target.set(-0.06, 0.97, 0.2); L.pole.set(-1, -0.6, -0.4);
    if (near) n.lookAt(near); return;
  }
  const a = t * 4.2;
  if (npc.sp.wipe && !npc.atLamp) {                                            // 站在櫃檯後擦檯面：右手畫圈、左手撐在檯邊
    R.target.set(lamp.x + 0.1 + 0.11 * Math.cos(a * 0.7), lamp.y + 0.02, lamp.z + 0.06 * Math.sin(a * 0.7)); R.pole.set(1, -0.4, -0.6);
    L.target.set(lamp.x - 0.26, lamp.y + 0.01, lamp.z - 0.05); L.pole.set(-1, -0.4, -0.6);
    if (near && (t % 11) > 5) n.lookAt(near); else n.lookAt(V(lamp.x + 0.1, lamp.y, lamp.z));
    return;
  }
  R.target.set(lamp.x + 0.07 * Math.cos(a), lamp.y + 0.055 * Math.sin(a), lamp.z - 0.1); R.pole.set(1, -1, -0.2);
  L.target.set(lamp.x - 0.04, lamp.y - 0.24, lamp.z - 0.06); L.pole.set(-1, -1, -0.2);
  if ((t % 11) > 8.5) { L.target.set(-0.19, 0.98, 0.05); L.pole.set(-1, 0, -0.5); }
  if (near && (t % 11) > 6) n.lookAt(near); else n.lookAt(lamp);
}
function solviIdle(npc, t, dt, near, ctx) {
  const { n } = npc, [L, R] = n.arms;
  const point = (t % 12) > 8.5;
  L.target.set(-0.03, 1.12, 0.28); L.pole.set(-1, -0.7, -0.3);
  if (point) { R.target.set(0.22, 1.95, 0.42); R.pole.set(1, 0, -0.6); n.lookAt(V(0.6, 3.5, 2.5)); }
  else { R.target.set(0.04 + 0.02 * Math.sin(t * 5), 1.14, 0.27); R.pole.set(1, -0.7, -0.3); if (near) n.lookAt(near); else n.lookAt(V(0, 1.1, 0.3), 0.2); }
  // 腕上的布條順著風飄
  if (n.windStrip && ctx.windFrom) { n.windStrip.rotation.set(0.6 + 0.25 * Math.sin(t * 9), 0, 0.3 * Math.sin(t * 6.3)); }
}
function torgIdle(npc, t, dt, near, ctx, fx) {
  const { n } = npc, [L, R] = n.arms, anv = npc.anvilLocal;
  const T = 1.15, cyc = Math.floor(t / T), u = (t % T) / T, rest = cyc % 5 === 4;
  const strike = V(anv.x + 0.03, anv.y + 0.13, anv.z - 0.02), top = V(anv.x + 0.14, anv.y + 0.62, anv.z - 0.28);
  let k;
  if (rest) k = 0.15; else if (u < 0.5) k = Math.sin(u / 0.5 * Math.PI / 2); else if (u < 0.62) k = 1 - (u - 0.5) / 0.12; else k = 0;
  R.target.copy(strike).lerp(top, k); R.pole.set(1, -0.3, -1);
  L.target.set(anv.x - 0.22, anv.y + 0.12, anv.z - 0.12); L.pole.set(-1, -0.5, -0.6);
  n.root.rotation.x = 0.1 + 0.06 * (1 - k);
  if (!rest && npc.lastU < 0.62 && u >= 0.62 && fx) fx(npc.anvilWorld);
  npc.lastU = u;
  if (near && rest) n.lookAt(near); else n.lookAt(V(anv.x, anv.y, anv.z), 0.1);
  n.hot && (n.hot.material.emissiveIntensity = 1.8 + 0.5 * Math.sin(t * 3));
}
function miraIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms;
  L.target.set(-0.08, 1.0, 0.3); L.pole.set(-1, -0.6, -0.4);
  R.target.set(0.06 + 0.02 * Math.sin(t * 5.3), 0.99 + 0.005 * Math.sin(t * 11), 0.32); R.pole.set(1, -0.6, -0.4);
  if (near) n.lookAt(near); else if ((t % 11) < 2) n.lookAt(V(0, 1.6, 3)); else n.lookAt(V(0.1 * Math.sin(t * 0.4), 0.95, 0.45), 0.05);
}
/** 奧托：在爐前翻烤（右手長叉來回、左手撐腰），偶爾抬頭看櫃台。 */
function ottoIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms;
  const turn = (t % 8) < 5;
  if (turn) { const a = t * 2.2; R.target.set(0.12 + 0.12 * Math.sin(a), 1.02 + 0.04 * Math.abs(Math.sin(a * 2)), 0.34); R.pole.set(1, -0.5, -0.5); }
  else { R.target.set(0.2, 1.05, 0.12); R.pole.set(1, -0.3, -0.5); }
  L.target.set(-0.26, 1.0, 0.02); L.pole.set(-1, 0.2, -0.6);
  if (near && !turn) n.lookAt(near); else if (turn) n.lookAt(V(0.1, 0.95, 0.6), 0.1); else n.lookAt(V(0, 1.6, 3));
}
/** 薇拉：在櫃台上敲鉚釘（右手小錘上下、左手按住鋼片）。 */
function veraIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms;
  const T = 0.55, u = (t % T) / T, rest = Math.floor(t / T) % 9 > 6;
  const k = rest ? 0.2 : u < 0.6 ? Math.sin(u / 0.6 * Math.PI / 2) : 1 - (u - 0.6) / 0.4;
  R.target.set(0.06, 1.08 + 0.18 * k, 0.4 - 0.06 * k); R.pole.set(1, -0.4, -0.6);
  L.target.set(-0.1, 1.07, 0.42); L.pole.set(-1, -0.5, -0.4);
  n.root.rotation.x = 0.08;
  if (near && rest) n.lookAt(near); else n.lookAt(V(0, 1.05, 0.45), 0.08);
}
function grayIdle(npc, t, dt, near) {
  const { n } = npc, [L, R] = n.arms, tb = npc.tableLocal;
  const ph = t % 10;
  if (ph < 6) { const a = t * 1.6; R.target.set(tb.x - 0.05 + 0.13 * Math.cos(a), tb.y + 0.03, tb.z + 0.02 + 0.1 * Math.sin(a)); }
  else { const k = (ph - 6) / 4; R.target.set(tb.x + 0.1 - k * 0.2, tb.y + 0.03, tb.z - 0.08 + Math.abs(k - 0.5) * 0.3); }
  R.pole.set(1, 0.2, -1);
  L.target.copy(npc.spearLocal); L.pole.set(-1, -0.4, -0.4);
  n.root.rotation.x = 0.14;
  if (near && ph > 7) n.lookAt(near); else n.lookAt(V(tb.x, tb.y, tb.z), 0.15);
}

// ---------------- 對話（照人物卡口頭禪與對話鉤子） ----------------
// 每人：first（第一次見面）、時段（morning 5–10／day 10–17／evening 17–21／night 21–5）、天氣（warning 黑旗、storm 暴風雨）、
// 所在位置（drink 旅店喝一杯、look 城門看人、warm 爐邊、lamp 點燈）各一小撮台詞；開口第一句從符合當下的池子隨機挑，
// 接著是跟任務有關的一句（quest，沒有就略過），再來是平常的台詞（lines）洗牌輪流。台詞可以是 (ctx) => 字串。
const DIR8 = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
const dirName = (x, z) => DIR8[(Math.round(Math.atan2(x, -z) / (Math.PI / 4)) + 8) % 8];
const LINES = {
  rin: { name: '凜', role: '獨行者・布告欄右半邊', voice: { pitch: 1.15, rate: 1.02, blip: 520, female: true, prefer: 'Yating|HsiaoYu' },
    first: ['（她抬眼看了你一下，又看回路面）「新來的？布告欄右半邊是我的。路線免費，照著走就活得下來。」'],
    morning: ['「早上的露水會把味道壓低。想去狼穴那邊，就趁現在。」', '「嗯。」（她點了一下頭，繼續看路面）'],
    day: ['「今天碎石路很乾，腳步聲傳得遠。走慢一點。」', '「嗯。」（她點了一下頭）'],
    evening: ['「天快黑了。黃昏的狼最餓。」', '「今天出城的人，回來的比出去的少一個。……不是你就好。」'],
    night: ['「睡不著。夜裡的風比較好聞。」'],
    drink: ['「……我不喝酒。熱茶。」', '「赫爾嘉的湯，是這一層唯一不會騙人的東西。」'],
    look: ['「我在看今天誰出去，誰沒回來。」'],
    warning: ['「黑旗升了。你還站在這裡幹什麼？」'],
    storm: ['「雨聲會蓋掉腳步聲，也會蓋掉牠們的。兩邊都聽不見，誰先動誰輸。」', '「別出去。這不是勇敢的天氣。」'],
    quest: (c) => c.q.active('scout') ? '「指路石就在出城往北的路邊。獵人營地偏東北，狼穴在西北的坡下。三個都貼在右半邊了。」'
      : c.q.active('boss') ? '「山道入口在北邊崖壁的缺口。……一個人去？跟我一樣。」' : null,
    lines: [
      '（她的眼睛一直看著路面）「人越多，味道越重。」',
      '「碎石不會說謊。」',
      '「西坡那條碎石路？今天早上剛走過。斷柱後面的樹線有人狼斥候，別在那裡停。」',
      '「為什麼不組隊？……你知道一支隊伍的味道有多重嗎？」',
      '「路線我都貼在右半邊了，免費的。一個人也能活，這種方法應該讓每個人都知道。」'
    ] },
  helga: { name: '赫爾嘉', role: '旅店「狼燈亭」老闆', voice: { pitch: 0.9, rate: 0.92, blip: 330, female: true },
    first: ['「新面孔。」（她打量你的靴子）「我是赫爾嘉。湯是熱的，床在裡面那個角落——睡過一晚，我就記得你。」'],
    morning: ['「早。麵包剛出爐，先吃再出城。」', '「昨晚有人沒回來。你別是下一個。」'],
    day: ['「湯是熱的，你先坐下。」'],
    evening: ['「晚上的客人多，別佔著爐邊不走。」', '「天黑前回來的人，我都會多舀一勺。」'],
    night: ['「這麼晚還醒著？去睡。」', '「燈我顧著，你顧好你自己。」'],
    warm: ['「爐火要一直添，跟記性一樣，一停就冷了。」'],
    lamp: ['「別擋著，我要點燈。」', '（她劃亮一根火柴，用手掌護著火苗）「鐘響了，燈就亮。」'],
    warning: ['「黑旗升了。進來，把門關好。」'],
    storm: ['「進來，把門關上。雨天的客人最多，也最安靜。」', '（雨打在窗上）「燈還亮著。今晚誰都別出城。」'],
    quest: (c) => c.q.step('inn') === 1 ? '「累了就去角落那張床躺一晚。睡過了，你的東西跟你走過的路我都記著。」'
      : c.q.active('storm') && c.q.step('storm') === 0 ? '「布告板在櫃檯對面那面牆。索爾維的預報每天都會換，自己看。」' : null,
    lines: [
      '「燈亮了，今晚誰都別出城。」',
      '「煙燻山羊肉？吃了味道會變重，你自己想清楚。」',
      '（你問她燈為什麼只在暴風雨夜點。她看向城門，沒有回答。）',
      '「鐘響了，燈就亮。我跟索爾維從沒對過時間，也從沒錯過。」',
      '「床在裡面那個角落，累了就去躺。箱子是給你寄東西的，鑰匙在我這，東西不會少。」',
      '「布告板上的單子自己看。懸賞是真的，路線是凜貼的，其他的……看看就好。」'
    ] },
  solvi: { name: '索爾維', role: '風旗塔關守', voice: { pitch: 0.72, rate: 0.88, blip: 210 },
    first: ['「你是新來的。」（他沒看你，看著旗子）「記住一件事：看旗子，不要看天。」'],
    morning: ['「今天的風很穩。穩的風最危險，大家都以為沒事。」'],
    day: [(c) => windLine(c)],
    evening: ['「天暗了，旗子還看得見。看得見旗子，就還來得及。」'],
    night: ['「夜班的旗子掛的是燈。風向一樣看得出來。」'],
    look: ['「我在數今天出去幾個人。回來的時候，我也會數。」'],
    warning: ['「黑旗升了！鐘響了就回城！」', '（他拉著鐘繩，頭也不回）「進城！別在門口看熱鬧！」'],
    storm: ['「這種雨，旗子都濕透了也照樣指著風。」'],
    quest: (c) => c.q.active('storm') && c.q.step('storm') === 1 ? (c.stormText ? `「布告板那張預報是我寫的。${c.stormText}」` : '「布告板那張預報是我寫的。看旗子，照預報，鐘響了就回城。」') : null,
    lines: [
      '「看旗子，不要看天。」',
      (c) => windLine(c),
      '「風不會騙人，騙人的是你鼻子。」',
      '「記錄簿最後一頁為什麼空白？……給下一個人。」',
      '「鐘響了就回城。我再說一次：鐘響了，就回城。」'
    ] },
  torg: { name: '托爾格', role: '黑岩鍛冶場鍛造師', voice: { pitch: 0.6, rate: 0.95, blip: 160 },
    first: ['（錘子停在半空）「……你的劍。」（他瞄了一眼）「砍狼不夠。帶素材來，我幫你打一把『逆鬃』。」'],
    morning: ['「爐子剛升火，鐵還沒紅。」'],
    day: ['（錘聲）「好鋼——」（錘聲）「——要好牙。」'],
    evening: ['「今天打完最後一把就收工。」'],
    drink: ['「打了一天鐵，耳朵還在響。」', '「狼燈亭的燈罩框……我說過了？嗯，那是我打的。」'],
    quest: (c) => c.crafted ? '「逆鬃用起來怎樣？刃口別拿去砍石頭。」'
      : c.matsReady ? '「素材齊了？放上來。按 F，我現在就打。」'
      : c.q.active('blade') ? `「逆鬃要的東西：${c.matText}。帶齊了再來找我，按 F 看單子。」` : null,
    lines: [
      '（錘聲）「好鋼——」（錘聲）「——要好牙。」',
      '「煙囪為什麼在南邊？煙往南走，狼就不會往北來。」',
      '（他停下錘子）「利齒的行情？上個月還算公道，這個月聯隊又壓了價。不收沒素材，收了等於認了這個價。」',
      '「索爾維的旗桿鉚釘是我打的，每年送他一把新的。」',
      '「狼燈亭那盞燈的燈罩框，也是我打的。」'
    ] },
  gray: { name: '葛雷', role: '鐵爪聯隊隊長', voice: { pitch: 0.8, rate: 1.0, blip: 240 },
    first: ['「新人。」（他用手指敲了敲桌面）「我是葛雷，鐵爪聯隊。你一個人？……先排隊形，再談別的。」'],
    morning: ['「早上的操練從不遲到。遲到的人，在野外也會遲到。」'],
    day: ['「先排隊形，再談別的。」'],
    evening: ['「今天的隊員都回來了。每天都要數一次。」'],
    drink: ['「隊員都睡了。隊長最後一個睡。」', '「凜那傢伙……一個人走得比誰都遠。我不認同，但我服氣。」'],
    look: ['「看到這個廣場嗎？三十個人排成圓陣，剛好。」'],
    office: ['「坐。」（他指了指桌前）「這裡是我想事情的地方。陽台看得到整個公會廣場。」', '「名冊要每天看一次。少一個名字，我都要知道是誰。」', '「東邊森林那個洞……狼王舊巢。我在等人數湊齊。」'],
    storm: ['「雨天不出隊。這不是怕，是紀律。」'],
    quest: (c) => c.q.active('den') && c.q.step('den') === 2 ? '（他把手記翻到最後一頁，看了很久）「……四道爪痕。斥候的字我認得。」「朔牙回過舊巢，那牠就記得那條路。這件事，我會親自報給全隊。」「你下去了，還上得來。很好。」' : c.q.active('boss') ? '「黑岩山道在北邊的崖壁缺口。朔牙不是一個人能打的……但我看得出來你會去。」' : null,
    lines: [
      '「一個人會死，一群人才能活。」',
      '「先排隊形，再談別的。」',
      '（他用手指在桌上畫出圓陣）「一個人能做到的，一群人都能做得更好。」',
      '「第 25 層？……站在一起的人活下來了。」（他突然停下來）「你會用盾嗎？」',
      '「索爾維的預報很準。可是隊形比風向重要。」'
    ] },
  mira: { name: '米拉', role: '鐵爪聯隊本部・接待', voice: { pitch: 1.1, rate: 1.0, blip: 470, female: true },
    first: ['「歡迎來到鐵爪聯隊本部。」（她把帳簿轉過來）「我是米拉，櫃台的事都找我。討伐令貼在進門左手邊的公告板，看完再來登記。」'],
    morning: ['「早。今天的討伐令剛貼上去。」'],
    day: ['「要登記、回報，還是找隊長？隊長的辦公室在二樓。」'],
    evening: ['「天快黑了，今天的討伐隊都回來了嗎……」（她低頭點名冊）'],
    night: ['「這麼晚？櫃台還開著，聯隊的燈不熄。」'],
    warning: ['「黑旗升了。今天的討伐令暫停，先待在城裡。」'],
    storm: ['「暴風雨天不受理出城的登記。坐一下吧，壁爐那邊比較暖。」'],
    quest: (c) => {
      const s = c.q.step('bounty');
      if (c.q.done('bounty')) return '「討伐名冊上有你的名字了。下一張討伐令貼出來，我第一個通知你。」';
      if (s === 0) return '「公告板在進門左手邊。先看看，有興趣再來找我登記。」';
      if (s === 1) return '「好，登記了。血狼三隻——數字我會記著，你回來說一聲就好。黑旗升起就先回城，賞金不會跑。」';
      if (s === 2) return `「還差 ${Math.max(0, 3 - c.q.count('bounty'))} 隻。不用急，活著回來比較重要。」`;
      return '「三隻，確認了。」（她在名冊上寫下你的名字）「賞金在這裡。葛雷隊長說，歡迎你隨時上二樓坐坐。」';
    },
    lines: [
      '「二樓是葛雷隊長的辦公室。樓梯在後面，靠左邊那道。」',
      '「名冊上每一個名字我都記得。回來的、沒回來的。」',
      '「獨行者也可以接討伐令。凜？她從來不接，但她會把路線貼在外面。」',
      '「賞金帳是我管的。托爾格每個月都來抱怨利齒的價格。」',
      '「公告板上那張『狼王舊巢』，是隊長親手寫的。他已經盯著那個洞口很久了。」'
    ] },
  brand: { name: '布蘭德', role: '鐵爪聯隊・盾兵', voice: { pitch: 0.7, rate: 0.95, blip: 200 },
    first: ['「新面孔。」（他把手從爐火前收回來）「我是布蘭德，盾兵。在這裡，盾比劍值錢。」'],
    warm: ['「血狼的牙咬在盾上，聲音你一輩子忘不掉。」', '「今天扛了十二下。手還在抖。」'],
    storm: ['「雨天不出隊。紀律。……其實我也不想出去。」'],
    lines: [
      '「隊長說，一個人會死，一群人才能活。我信。」',
      '「楔陣最前面就是我。最前面的人最先聞到狼。」',
      '「森林那邊的洞？聽說隊長想帶一隊人進去。我會跟。」',
      '「托爾格打的盾最好，就是貴。」',
      '「凱跟芙蘿是最近常來的玩家。他們還在爭要不要入隊。」'
    ] },
  otto: { name: '奧托', role: '炭火亭的廚師', voice: { pitch: 0.75, rate: 1.0, blip: 220 },
    first: ['「喔！新面孔！」（他用鐵叉指了指菜單板）「我是奧托。坐，坐。今天的燉肉燉了一整晚。」'],
    morning: ['「早上的爐子最難伺候，炭還沒燒透。燉肉再等一下。」'],
    day: ['「中午討伐隊回來就擠滿了。要吃趁現在。」'],
    evening: ['「傍晚了，煙燻山羊肉剛好出爐。」（他壓低聲音）「出城前別吃，狼聞得到。」'],
    night: ['「爐火不熄。鐵爪聯隊的人半夜回來也要吃飯。」'],
    warning: ['「黑旗升了？那今晚的客人會很多。我再加一鍋。」'],
    storm: ['「暴風雨天，整條街就我這裡最暖。」'],
    lines: [
      '「薄荷茶是凜教我的。她說出城前喝一杯，身上的味道比較淡。」',
      '「煙燻山羊肉是招牌。香到隔一條街都聞得到——狼也聞得到，吃完別急著出城。」',
      '「帳都記在聯隊身上。米拉每個月來結一次，每次都嘆氣。」',
      '「凱每次都點燉肉。芙蘿只喝茶，說是為了省嗅跡。」',
      '「黑岩關的炭是從東邊森林燒來的。那邊的樹，燒起來有樹脂香。」'
    ] },
  vera: { name: '薇拉', role: '黑鋼甲冑的甲冑師', voice: { pitch: 0.95, rate: 1.05, blip: 420, female: true },
    first: ['（她沒抬頭，手上的錘子停了一下）「黑鋼甲冑。我是薇拉。不收珂爾，收素材——狼皮、黑岩鐵、霧杉樹脂。」'],
    morning: ['「早上鍛爐才剛升溫。要訂東西先說，下午拿。」'],
    evening: ['「天黑前要出城的話，肩甲先穿上。血狼喜歡從側面咬。」'],
    warning: ['「黑旗？那我今天的鉚釘可以慢慢敲了。」'],
    storm: ['「打雷的時候別碰鐵。……開玩笑的。坐吧。」'],
    lines: [
      '「狼皮披肩擋風也擋牙。三張硬皮就夠，邊要縫兩道。」',
      '「黑岩鐵很硬，可是脆。所以胸甲裡面要襯皮，再用霧杉樹脂封起來。」',
      '「托爾格打劍，我打甲。他說我的鉚釘排得太密，我說他的劍太重。」',
      '「布蘭德那面塔盾是我補的。上面有十二道牙印，他一道都捨不得磨掉。」',
      '「全套穿上，被咬的傷害少一成半。剩下的，靠你自己閃。」'
    ] },
  kai: { name: '凱', role: '玩家・單手劍士', voice: { pitch: 1.0, rate: 1.05, blip: 380 },
    first: ['「喔，你也是玩家？」（他舉了一下杯子）「這裡的賞金比外面好賺，就是規矩多。」'],
    drink: ['「芙蘿說要入隊，我說再想想。一入隊就不能自己決定什麼時候出城了。」', '「這杯是蜂蜜酒。系統說不會醉，可是我覺得我有點醉。」'],
    lines: [
      '「血狼三隻的討伐令？我昨天接了。第二隻差點把我咬回城。」',
      '「凜那種獨行者……我做不到。一個人在森林裡聞到狼的味道，會怕。」',
      '「聽說二樓的狼王頭顱是第 27 層打下來的。你上去看過嗎？」',
      '「這一層的狼會聞你的味道。我學乖了，出城前不吃炭火亭的煙燻肉。」'
    ] },
  flo: { name: '芙蘿', role: '玩家・短槍使', voice: { pitch: 1.2, rate: 1.05, blip: 560, female: true },
    first: ['「你好！」（她探頭看你）「你也是來看討伐令的？一起去嗎？……啊，凱說不要隨便約陌生人。」'],
    drink: ['「我想入鐵爪聯隊。至少有人會數我有沒有回來。」', '「米拉姊人很好，賞金都會多算一點零頭給新人。」'],
    lines: [
      '「短槍的好處是可以站在盾兵後面戳。壞處是……要有盾兵。」',
      '「市集那邊的蘋果很甜，可是吃了味道會變重嗎？」',
      '「我想去狼王舊巢看看。不是現在，等我等級再高一點。」',
      '「葛雷隊長看起來很兇，其實會記得每個人的名字。」'
    ] }
};
function windLine(c) {
  const [fx, fz] = c.windFrom;
  return `（他指著塔頂的旗子）「風從${dirName(fx, fz)}邊來，往${dirName(-fx, -fz)}吹，風速 ${Math.max(4, Math.round(c.windSpeed - 1))}–${Math.min(9, Math.round(c.windSpeed + 1))} m/s。站在狼的下風，牠們就聞不到你。」`;
}
const partOfDay = (h) => (h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
/** 開口第一句：天氣池優先，否則所在位置＋時段兩池合併隨機挑。 */
function greeting(info, mode, ctx) {
  const ph = ctx.stormPhase;
  if (ph !== 'clear' && info[ph]) return pick(info[ph]);
  const pool = [...(info[mode] || []), ...(info[partOfDay(ctx.hour)] || [])];
  return pick(pool.length ? pool : info.lines);
}

// ---------------- 尋路：主城 0.5 m 格子＋A*，再拉直成幾段直線 ----------------
function buildNav(colliders, boxes, B, cell = 0.5) {
  const nx = Math.ceil((B.x1 - B.x0) / cell), nz = Math.ceil((B.z1 - B.z0) / cell), N = nx * nz;
  const grid = new Uint8Array(N);
  const cxOf = (i) => B.x0 + (i + 0.5) * cell, czOf = (j) => B.z0 + (j + 0.5) * cell;
  const mark = (x0, x1, z0, z1, test) => {
    const i0 = Math.max(0, Math.floor((x0 - B.x0) / cell)), i1 = Math.min(nx - 1, Math.floor((x1 - B.x0) / cell));
    const j0 = Math.max(0, Math.floor((z0 - B.z0) / cell)), j1 = Math.min(nz - 1, Math.floor((z1 - B.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (test(cxOf(i), czOf(j))) grid[j * nx + i] = 1;
  };
  const PB = 0.22, PC = 0.3;
  for (const b of boxes) {
    if ('off' in b) continue;                                   // 可開關的門：NPC 會自己開
    const x0 = b.x0 - PB, x1 = b.x1 + PB, z0 = b.z0 - PB, z1 = b.z1 + PB;
    mark(x0, x1, z0, z1, (x, z) => x > x0 && x < x1 && z > z0 && z < z1);
  }
  for (const c of colliders) {
    const r = c.r + PC;
    if (c.x + r < B.x0 || c.x - r > B.x1 || c.z + r < B.z0 || c.z - r > B.z1) continue;
    mark(c.x - r, c.x + r, c.z - r, c.z + r, (x, z) => (x - c.x) ** 2 + (z - c.z) ** 2 < r * r);
  }
  const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !grid[j * nx + i];
  const cellOf = (x, z) => [Math.floor((x - B.x0) / cell), Math.floor((z - B.z0) / cell)];
  function nearestFree(i, j) {
    if (free(i, j)) return [i, j];
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) === r && free(i + di, j + dj)) return [i + di, j + dj];
    }
    return null;
  }
  const g = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N), shut = new Uint32Array(N);
  let run = 0;
  const heap = [], hf = [];
  const push = (n, f) => { heap.push(n); hf.push(f); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [hf[p], hf[k]] = [hf[k], hf[p]]; k = p; } };
  const pop = () => {
    const top = heap[0], ln = heap.pop(), lf = hf.pop();
    if (heap.length) {
      heap[0] = ln; hf[0] = lf; let k = 0;
      for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && hf[a] < hf[m]) m = a; if (b < heap.length && hf[b] < hf[m]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [hf[m], hf[k]] = [hf[k], hf[m]]; k = m; }
    }
    return top;
  };
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function astar(s, e) {
    run++; heap.length = 0; hf.length = 0;
    const si = s[1] * nx + s[0], ei = e[1] * nx + e[0];
    const H = (i, j) => { const dx = Math.abs(i - e[0]), dz = Math.abs(j - e[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    g[si] = 0; seen[si] = run; from[si] = -1; push(si, H(s[0], s[1]));
    while (heap.length) {
      const c = pop();
      if (c === ei) { const out = []; for (let k = c; k >= 0; k = from[k]) out.push(k); return out.reverse(); }
      if (shut[c] === run) continue; shut[c] = run;
      const ci = c % nx, cj = (c - ci) / nx;
      for (const [di, dj, w] of NB) {
        const i = ci + di, j = cj + dj;
        if (!free(i, j) || (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj)))) continue;   // 斜走不切牆角
        const n = j * nx + i, ng = g[c] + w;
        if (seen[n] === run && ng >= g[n]) continue;
        seen[n] = run; g[n] = ng; from[n] = c; push(n, ng + H(i, j));
      }
    }
    return null;
  }
  function los(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / (cell * 0.35));
    for (let k = 1; k < n; k++) { const [i, j] = cellOf(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); if (!free(i, j)) return false; }
    return true;
  }
  /** 從 (ax,az) 走到 (bx,bz) 的折線（不含起點、含終點）。起點或終點在擋格裡（站在桌邊、砧邊）時先走到最近的空格。 */
  function path(ax, az, bx, bz) {
    const s = nearestFree(...cellOf(ax, az)), e = nearestFree(...cellOf(bx, bz));
    if (!s || !e) return [[bx, bz]];
    const cells = astar(s, e);
    if (!cells) return [[bx, bz]];
    const pts = cells.map((k) => [cxOf(k % nx), czOf(Math.floor(k / nx))]);
    const out = [pts[0]];
    let k = 0;
    while (k < pts.length - 1) {
      let m = k + 1;
      while (m + 1 < pts.length && los(pts[k][0], pts[k][1], pts[m + 1][0], pts[m + 1][1])) m++;
      out.push(pts[m]); k = m;
    }
    if (Math.hypot(out[0][0] - ax, out[0][1] - az) < 0.4) out.shift();
    out.push([bx, bz]);
    return out;
  }
  return { path, free: (x, z) => free(...cellOf(x, z)), los };
}

// ---------------- 作息：照塔鐘（真實時間）與天氣 ----------------
// 白天在 2–4 個地方之間來回（loop，每站停 dwell 秒）；傍晚去狼燈亭喝一杯；夜裡回家（走到自家門口就進門不見）；
// 黑旗（warning）與暴風雨（storm）各有躲雨的去處。赫爾嘉一直在旅店，黑旗時出門到門口點燈。
function inHours(h, a, b) { return a <= b ? h >= a && h < b : h >= a || h < b; }
// late：夜裡不回家，留在狼燈亭一樓（在外殼裡用：晚上來的玩家走進旅店就找得到人；平常照舊）
function buildSchedules(town, late = false) {
  const S = town.inn.npcSpots, sp = town.spots;
  const at = (key, x, z, fx, fz, mode = 'stand', dwell = 40) => ({ key, x, z, ry: Math.atan2(fx - x, fz - z), mode, dwell });
  const work = (key, dwell) => ({ key: 'work', x: sp[key].x, z: sp[key].z, y: sp[key].y, ry: sp[key].ry, mode: 'work', dwell });
  const inn = (s, mode = 'drink') => ({ key: 'inn', x: s.x, z: s.z, y: s.y, ry: s.ry, mode, dwell: 1e9 });
  const taken = new Set();
  const homeOf = (x, z) => {                       // 離工作地點最近、還沒人住的那間
    let best = null, bd = 1e9;
    for (const d of town.doors) { const dd = Math.hypot(d.x - x, d.z - z); if (dd < bd && !taken.has(d)) { bd = dd; best = d; } }
    taken.add(best);
    return { key: 'home', x: best.x, z: best.z, ry: best.ry + Math.PI, mode: 'home', dwell: 1e9 };
  };
  const home = {}; for (const k of ['gray', 'torg', 'solvi', 'rin']) home[k] = homeOf(sp[k].x, sp[k].z);
  if (late) {
    // 各有位置：凜與索爾維在門邊那張桌、葛雷在裡面那張、托爾格在另一側；赫爾嘉照舊在吧台、爐火與門口之間走動
    Object.assign(home, { rin: inn(S.tableA), solvi: inn(S.tableA2), gray: inn(S.tableB), torg: inn(S.tableC) });
  }
  const lamp = town.stormLamp.pos;
  const P = town.plazaCentre || { x: 0, z: 168 };
  // 鐵爪聯隊本部：葛雷白天會上二樓辦公室（走到本部門口就「進門」，直接出現在辦公桌後；離開時從門口走出來）
  const office = sp.grayOffice && sp.hqVia ? { key: 'office', x: sp.grayOffice.x, z: sp.grayOffice.z, y: sp.grayOffice.y, ry: sp.grayOffice.ry, mode: 'office', dwell: 70, via: sp.hqVia } : null;
  const post = (key, mode) => ({ loop: [{ key: 'post', x: sp[key].x, z: sp[key].z, y: sp[key].y, ry: sp[key].ry, mode, dwell: 1e9 }], times: [[0, 24, 'loop']], warning: null, storm: null });
  const hqFolk = sp.mira ? { mira: { ...post('mira', 'work') }, brand: post('brand', 'warm'), kai: post('kai', 'drink'), flo: post('flo', 'drink') } : {};
  if (sp.otto) hqFolk.otto = post('otto', 'work');
  if (sp.vera) hqFolk.vera = post('vera', 'work');
  return {
    ...hqFolk,
    rin: { loop: [work('rin', 75), at('gate', -3.2, 147.5, -3.2, 138, 'look', 35), at('plazaW', P.x - 9, P.z - 5, P.x, P.z, 'stand', 30)],
      times: [[6, 19, 'loop'], [19, 23.5, inn(S.tableA)], [23.5, 6, home.rin]], warning: null, storm: inn(S.tableA2) },
    helga: { loop: [work('helga', 95), inn(S.fire, 'warm'), inn(S.doorIn, 'stand')],
      times: [[0, 24, 'loop']], warning: at('lamp', lamp.x, lamp.z - 0.75, lamp.x, lamp.z, 'lamp', 1e9), storm: work('helga', 1e9) },
    solvi: { loop: [work('solvi', 90), at('gate', 3.4, 147.5, 3.4, 138, 'look', 35), at('plazaN', P.x + 6, P.z - 9, P.x, P.z, 'stand', 30)],
      times: [[5, 21.5, 'loop'], [21.5, 5, home.solvi]], warning: work('solvi', 1e9), storm: late ? inn(S.fire, 'warm') : home.solvi },
    torg: { loop: [work('torg', 110), at('plazaE', P.x + 10, P.z + 3, P.x, P.z, 'stand', 30)],
      times: [[7, 19, 'loop'], [19, 22, inn(S.tableC)], [22, 7, home.torg]], warning: null, storm: home.torg },
    gray: { loop: [work('gray', 80), at('plazaS', P.x - 6, P.z + 8, P.x, P.z, 'look', 35), ...(office ? [office] : []), at('gate', 0.2, 148.5, 0.2, 138, 'look', 25)],
      times: [[6, 19, 'loop'], [19, 23, inn(S.tableB)], [23, 6, home.gray]], warning: null, storm: inn(S.tableB) }
  };
}

/** 建立五位 NPC，放到 town.spots；回傳 { update, tryTalk, list }。 */
// apart(x, z)：在外殼裡用，平常一律 false。站在 (x, z) 的人跟玩家隔著牆（一個在旅店裡、一個在外面），不算在旁邊。
// stay：在外殼裡用，平常照舊。對話中只看說話對象自己的距離，別人走得比較近不會打斷；夜裡留在旅店（buildSchedules 的 late）
export function createNpcs(scene, { town, heightAt, onUI, colliders, boxes, bounds, hooks = {}, stay = false, apart = () => false }) {
  const list = [];
  // 打鐵火星：每次錘落在砧上噴一小撮
  const SN = 60, sPos = new Float32Array(SN * 3), sVel = new Float32Array(SN * 3), sLife = new Float32Array(SN);
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sTex = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,200,120,0.8)'); g.addColorStop(1, 'rgba(255,100,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c; })());
  const sparkPts = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.06, map: sTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparkPts.frustumCulled = false; scene.add(sparkPts);
  for (let i = 0; i < SN; i++) sPos[i * 3 + 1] = -100;
  let sNext = 0;
  const sparks = (w) => { for (let k = 0; k < 14; k++) { const i = sNext++ % SN; sPos[i * 3] = w.x; sPos[i * 3 + 1] = w.y + 0.02; sPos[i * 3 + 2] = w.z; const a = Math.random() * 6.28, sp = 0.8 + Math.random() * 2.2; sVel[i * 3] = Math.cos(a) * sp; sVel[i * 3 + 1] = 1 + Math.random() * 2.2; sVel[i * 3 + 2] = Math.sin(a) * sp; sLife[i] = 0.35 + Math.random() * 0.4; } };
  const stepSparks = (dt) => { for (let i = 0; i < SN; i++) { if (sLife[i] <= 0) { sPos[i * 3 + 1] = -100; continue; } sLife[i] -= dt; sVel[i * 3 + 1] -= 9 * dt; sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt; } sGeo.attributes.position.needsUpdate = true; };

  const nav = buildNav(colliders, boxes, { x0: bounds.x0, x1: bounds.x1, z0: bounds.z0 - 3, z1: bounds.z1 });
  const sched = buildSchedules(town, stay);
  const innR = town.inn, innFloor = town.spots.helga.y;
  const inInn = (x, z) => { const [lx, lz] = innR.toLocal(x, z); return Math.abs(lx) < innR.ix + 0.1 && Math.abs(lz) < innR.iz + 0.5; };
  const hq = town.hq;   // 鐵爪聯隊本部：NPC 永遠走一樓（heightAt 會跟著玩家所在的樓層變）
  const groundAt = (x, z) => (inInn(x, z) ? innFloor : hq && hq.contains(x, z) ? (hq.inInterior(x, z) ? hq.FY1 : hq.y) : heightAt(x, z));
  // 走路的步幅與擺幅（赫爾嘉穿長裙：步子小、膝蓋幾乎不彎）
  const GAIT = { rin: [1.3, 0.42, 0.6], helga: [1.0, 0.24, 0.12], solvi: [1.15, 0.36, 0.45], torg: [1.15, 0.38, 0.5], gray: [1.25, 0.36, 0.45], mira: [1.0, 0.24, 0.12], brand: [1.15, 0.36, 0.45], kai: [1.25, 0.4, 0.55], flo: [1.2, 0.38, 0.5], otto: [1.15, 0.36, 0.45], vera: [1.2, 0.38, 0.5] };

  for (const key of ['rin', 'helga', 'solvi', 'torg', 'gray', 'mira', 'brand', 'kai', 'flo', 'otto', 'vera']) {
    const sp = town.spots[key]; if (!sp) continue;
    const { n, H, idle } = CHARS[key]();
    n.group.scale.setScalar(H / 1.75);
    n.group.position.set(sp.x, sp.y ?? heightAt(sp.x, sp.z), sp.z);
    n.group.rotation.y = sp.ry;
    scene.add(n.group);
    n.group.updateMatrixWorld(true);
    const uWalk = { value: new THREE.Vector4() };
    const wm = npcWalkMaterial(uWalk);
    n.body.material = wm.mat; n.body.customDepthMaterial = wm.depth;
    for (const a of n.arms) a.rest = new THREE.Vector3(a.S.x * 1.12, a.target.y + 0.05, 0.03);
    const npc = {
      key, n, idle, sp, info: LINES[key], line: -1, lastU: 0, turn: 0, talk: false, turnable: !['torg', 'gray', 'mira', 'otto', 'vera'].includes(key),
      uWalk, gait: GAIT[key], sched: sched[key], loopI: 0,
      mv: { goal: null, path: [], pi: 0, arrived: true, dwellT: 0, v: 0, ph: 0, hidden: false, wait: 0, jump: null, y: n.group.position.y },
      col: { x: sp.x, z: sp.z, r: 0.55 }, conv: null
    };
    if (key === 'helga') { npc.counterLocal = toLocal(npc, sp.lamp); npc.lampLocal = npc.counterLocal; }
    if (key === 'torg') { npc.anvilWorld = town.anvil.clone(); npc.anvilLocal = toLocal(npc, town.anvil); }
    if (key === 'gray') {
      npc.tableLocal = toLocal(npc, town.grayTable);
      // 長槍立在桌邊、塔盾靠著桌腳（他走開時留在原地）
      const spear = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.5, 8), M.wood); shaft.position.y = 1.25; spear.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.3, 4), M.iron); tip.position.y = 2.65; tip.scale.set(1, 1, 0.35); spear.add(tip);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8), M.iron); ring.position.y = 2.48; spear.add(ring);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0x7d1c16, roughness: 1 })); tassel.position.y = 2.4; tassel.rotation.x = Math.PI; spear.add(tassel);
      const local = V(-0.42, 0, 0.12); spear.position.copy(local); spear.rotation.z = 0.05;
      n.group.add(spear); spear.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      npc.spearLocal = V(-0.4, 1.12, 0.12);
      const shield = buildShield(); shield.position.set(0.55, 0, 0.55); shield.rotation.set(-0.22, -0.5, 0); n.group.add(shield);
      n.group.updateMatrixWorld(true); scene.attach(spear); scene.attach(shield);
    }
    list.push(npc);
  }

  // ---- 作息與移動 ----
  function planFor(npc, ctx) {
    const s = npc.sched, ph = ctx.stormPhase;
    if (ph === 'storm' && s.storm) return s.storm;
    if (ph !== 'clear' && s.warning) return s.warning;
    for (const [a, b, stop] of s.times) if (inHours(ctx.hour, a, b)) return stop === 'loop' ? s.loop[npc.loopI % s.loop.length] : stop;
    return s.loop[0];
  }
  function setGoal(npc, stop, snap) {
    const g = npc.n.group, mv = npc.mv;
    mv.goal = stop; mv.dwellT = 0; mv.wait = 0;
    if (snap) {                                    // 一開場、時間一下子跳了：直接站在該在的地方
      mv.v = 0; if (mv.hidden) { mv.hidden = false; g.visible = true; }
      g.position.set(stop.x, stop.y ?? groundAt(stop.x, stop.z), stop.z); g.rotation.y = stop.ry; mv.y = g.position.y;
      mv.path = []; mv.pi = 0; mv.arrived = true; mv.inVia = stop.via || null; arrive(npc);
      return;
    }
    if (mv.hidden) { mv.hidden = false; g.visible = true; }   // 從家門走出來
    if (mv.inVia) {                                // 從本部二樓下來：直接出現在本部門口
      const v = mv.inVia; mv.inVia = null;
      g.position.set(v.x, groundAt(v.x, v.z), v.z); g.rotation.y = v.ry; mv.y = g.position.y;
    }
    const tx = stop.via ? stop.via.x : stop.x, tz = stop.via ? stop.via.z : stop.z;
    mv.path = nav.path(g.position.x, g.position.z, tx, tz); mv.pi = 0; mv.arrived = false;
  }
  function arrive(npc) {
    const mv = npc.mv, stop = mv.goal;
    mv.arrived = true; mv.dwellT = 0;
    if (stop.via && !mv.inVia) {                   // 走到本部門口：進門，直接站到樓上的位置
      const g = npc.n.group; g.position.set(stop.x, stop.y, stop.z); g.rotation.y = stop.ry; mv.y = stop.y; mv.inVia = stop.via;
    }
    if (stop.mode === 'home') { mv.hidden = true; npc.n.group.visible = false; }
    if (npc.key === 'helga') {
      npc.atLamp = stop.mode === 'lamp';
      npc.lampLocal = npc.atLamp ? localAt(stop, town.stormLamp.pos, npc.n.group.scale.x) : npc.counterLocal;
    }
  }
  /** 世界座標點 → 站在 stop（位置＋朝向）時的身體座標。 */
  function localAt(stop, w, s) {
    const dx = w.x - stop.x, dz = w.z - stop.z, c = Math.cos(stop.ry), sn = Math.sin(stop.ry);
    return V((c * dx - sn * dz) / s, (w.y - (stop.y ?? groundAt(stop.x, stop.z))) / s, (sn * dx + c * dz) / s);
  }
  let started = false;
  function move(npc, dt, ctx) {
    const g = npc.n.group, mv = npc.mv;
    const want = npc.stay && started && !mv.hidden ? mv.goal : planFor(npc, ctx);      // stay：玩家問的事還沒聽到回答，不走開（seed-link.js）
    if (want !== mv.goal) setGoal(npc, want, !started || (mv.jump !== null && mv.jump({ x: ctx.px, z: ctx.pz }, g.position, want, mv.hidden)));
    mv.jump = null;
    let speed = 0;
    if (!mv.hidden && !mv.arrived && !npc.talk && !npc.stay) {
      const tgt = mv.path[mv.pi];
      let dx = tgt[0] - g.position.x, dz = tgt[1] - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.18) { mv.pi++; if (mv.pi >= mv.path.length) arrive(npc); }
      else {
        dx /= d; dz /= d;
        // 玩家擋在前面就停下來等；旅店門口先把門推開
        const px = ctx.px - g.position.x, pz = ctx.pz - g.position.z, pd = Math.hypot(px, pz);
        let blocked = pd < 1.15 && (px * dx + pz * dz) / (pd || 1) > 0.35;
        const door = innR.door;
        const dd = Math.hypot(door.pos.x - g.position.x, door.pos.z - g.position.z);
        if (ctx.inn && dd < 3) { const open = ctx.inn.holdDoor(1.0); if (!open && dd < 1.5) blocked = true; }
        if (blocked) {
          // 停一下；玩家還擋著就從旁邊繞過去（往玩家的另一側插一個繞行點）
          mv.wait += dt;
          if (mv.wait > 1.2 && pd < 1.15) {
            const side = (dx * pz - dz * px) > 0 ? -1 : 1, nx = -dz * side, nz = dx * side;
            for (const k of [1.3, 0.9]) {
              const wx = g.position.x + nx * k + dx * 0.9, wz = g.position.z + nz * k + dz * 0.9;
              if (nav.free(wx, wz) && nav.los(g.position.x, g.position.z, wx, wz)) { mv.path.splice(mv.pi, 0, [wx, wz]); break; }
            }
            mv.wait = 0;
          } else if (mv.wait > 4) { mv.path = nav.path(g.position.x, g.position.z, mv.goal.x, mv.goal.z); mv.pi = 0; mv.wait = 0; }
        }
        else {
          mv.wait = 0;
          speed = npc.gait[0];
          const step = Math.min(d, mv.v * dt);
          g.position.x += dx * step; g.position.z += dz * step;
          let dA = Math.atan2(dx, dz) - g.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
          g.rotation.y += dA * Math.min(1, dt * 7);
        }
      }
    }
    mv.v += (speed - mv.v) * Math.min(1, dt * (speed ? 4 : 8));
    if (mv.v < 0.02 && !speed) mv.v = 0;
    // 到站：轉向該站的朝向、停 dwell 秒再往下一站（對話中不算時間）
    if (mv.arrived && !mv.hidden) {
      if (!npc.talk) {
        let dA = mv.goal.ry - g.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
        g.rotation.y += dA * Math.min(1, dt * 3);
        mv.dwellT += dt;
        const s = npc.sched;
        if (s.loop.includes(mv.goal) && mv.dwellT > mv.goal.dwell) npc.loopI = (s.loop.indexOf(mv.goal) + 1) % s.loop.length;
      }
    }
    const gy = mv.goal && mv.arrived && mv.goal.y != null ? mv.goal.y : groundAt(g.position.x, g.position.z);
    mv.y += (gy - mv.y) * Math.min(1, dt * 10);
    g.position.y = mv.y;
    npc.col.x = g.position.x; npc.col.z = g.position.z; npc.col.r = mv.hidden || Math.abs((ctx.py ?? mv.y) - mv.y) > 2.5 ? 0 : 0.55;   // 不同樓層不擋人
  }

  // ---- 動作：走路（腿在 shader 裡擺、手臂反向擺、身體上下起伏）與各站的待機 ----
  function walkPose(npc, dt) {
    const { n } = npc, mv = npc.mv, [L, R] = n.arms;
    const k = Math.min(1, mv.v / npc.gait[0]);
    mv.ph += mv.v * dt * Math.PI * 2 / (npc.gait[0] * 1.05);
    npc.uWalk.value.set(npc.gait[1] * k, mv.ph, npc.gait[2] * k, 0);
    const s = Math.sin(mv.ph);
    L.target.set(L.rest.x, L.rest.y + 0.03 * k * Math.max(0, s), L.rest.z + 0.17 * k * s); L.pole.set(-0.4, 0, -1);
    R.target.set(R.rest.x, R.rest.y + 0.03 * k * Math.max(0, -s), R.rest.z - 0.17 * k * s); R.pole.set(0.4, 0, -1);
    n.root.position.y = 0.022 * k * (Math.abs(Math.cos(mv.ph)) - 0.5);
    n.root.rotation.set(0.04 * k, 0.05 * k * s, 0);
    n.lookAt(V(0, 1.6, 3), 0.08);
  }
  function standIdle(npc, t, near, mode) {
    const { n } = npc, [L, R] = n.arms;
    L.pole.set(-0.4, 0, -1); R.pole.set(0.4, 0, -1);
    const sway = Math.sin(t * 0.5);
    n.root.position.y = 0; n.root.rotation.set(0, 0, 0.012 * sway);
    if (mode === 'drink') {                         // 手撐在桌邊，偶爾舉杯
      L.target.set(-0.16, 0.83, 0.34); R.target.set(0.15, 0.83, 0.34);
      L.pole.set(-1, -0.3, -0.4); R.pole.set(1, -0.3, -0.4);
      if ((t % 9) < 1.6) { R.target.set(0.05, 1.5, 0.17); R.pole.set(1, -1, 0); }
      n.root.rotation.x = 0.08;
    } else if (mode === 'warm') {                   // 雙手伸向爐火
      const r = 0.015 * Math.sin(t * 3);
      L.target.set(-0.1 + r, 1.06, 0.36); R.target.set(0.1 - r, 1.06, 0.36);
      L.pole.set(-1, -0.6, -0.2); R.pole.set(1, -0.6, -0.2);
    } else if (mode === 'look') {                   // 雙手交握在身前，望著遠處
      L.target.set(-0.03, 0.98, 0.17); R.target.set(0.03, 0.98, 0.17);
      L.pole.set(-1, -0.5, -0.3); R.pole.set(1, -0.5, -0.3);
    } else {
      L.target.copy(L.rest); R.target.copy(R.rest);
      if ((t % 13) < 2.2) { R.target.set(0.2, 1.12, 0.3); R.pole.set(1, -0.8, -0.3); }   // 偶爾比個手勢
    }
    if (near) n.lookAt(near);
    else if (mode === 'drink') n.lookAt(V(0, 0.85, 0.45), 0.1);
    else n.lookAt(V(0.9 * Math.sin(t * 0.23), 1.62, 3), 0);
  }

  let talking = null, lastCtx = null;
  const tmp = new THREE.Vector3();
  function update(t, dt, ctx) {
    stepSparks(dt);
    lastCtx = ctx;
    let best = null, bd = 3.2, talkD = Infinity;
    for (const npc of list) {
      npc.talk = npc === talking;
      move(npc, dt, ctx);
      const g = npc.n.group, mv = npc.mv;
      if (mv.hidden) { if (npc.talk) talking = null; continue; }
      const d = Math.abs(ctx.py - g.position.y) > 2.5 || apart(g.position.x, g.position.z) ? 99 : Math.hypot(ctx.px - g.position.x, ctx.pz - g.position.z);   // 不同樓層的 NPC 不算在旁邊
      const near = d < 5 ? g.worldToLocal(tmp.set(ctx.px, ctx.py + 1.55, ctx.pz)).clone() : null;
      const atWork = mv.arrived && mv.goal.mode === 'work';
      // 對話中停下來轉身面向玩家（鍛冶師與隊長在砧邊／桌邊工作時只轉頭）
      if (npc.talk && (npc.turnable || !atWork)) {
        const want = Math.atan2(ctx.px - g.position.x, ctx.pz - g.position.z);
        let dA = want - g.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
        g.rotation.y += dA * Math.min(1, dt * 3);
      }
      if (mv.v > 0.05 || !mv.arrived) walkPose(npc, dt);
      else {
        npc.uWalk.value.x = 0;
        if (atWork || mv.goal.mode === 'lamp') { npc.n.root.position.y = 0; npc.n.root.rotation.set(0, 0, 0); npc.idle(npc, t + npc.key.length * 1.7, dt, near, ctx, sparks); }
        else standIdle(npc, t + npc.key.length * 1.7, near, mv.goal.mode);
      }
      npc.n.body.scale.y = 1 + 0.006 * Math.sin(t * 1.7 + npc.key.length);
      npc.think?.(t);   // 等伺服器回應時的姿勢（seed-link.js 才會設定；平常沒有）
      npc.n.pose(dt);
      if (d < bd) { bd = d; best = npc; }
      if (npc === talking) talkD = d;
    }
    started = true;
    if (talking && (stay ? !(talkD < 3.2) : talking !== best)) { talking.line = -1; talking = null; }
    onUI(best, talking, talking ? lineOf(talking, ctx) : null);
  }
  const lineOf = (npc, ctx) => { const l = npc.conv[npc.line]; return typeof l === 'function' ? l(ctx) : l; };
  /** 開口時排好這次的台詞：招呼（第一次見面／天氣／位置／時段）→ 任務相關 → 平常台詞洗牌。 */
  function startConv(npc, ctx) {
    const info = npc.info, q = ctx.q;
    const first = !q.met(npc.key);
    const conv = [first ? pick(info.first) : greeting(info, npc.mv.goal?.mode, ctx)];
    const ql = info.quest && info.quest(ctx);
    if (ql) conv.push(ql);
    const said = conv.filter((l) => typeof l === 'string').join('');
    for (const l of shuffle(info.lines)) if (typeof l !== 'string' || !said.includes(l.replace(/^（[^）]*）/, ''))) conv.push(l);   // 剛講過的不重複
    npc.conv = conv;
    hooks.onTalk && hooks.onTalk(npc, first);
  }
  function tryTalk(px, pz) {
    let best = null, bd = 3.2;
    for (const npc of list) { if (npc.mv.hidden || (lastCtx && Math.abs(lastCtx.py - npc.n.group.position.y) > 2.5) || apart(npc.n.group.position.x, npc.n.group.position.z)) continue; const d = Math.hypot(px - npc.n.group.position.x, pz - npc.n.group.position.z); if (d < bd) { bd = d; best = npc; } }
    if (!best || !lastCtx) return false;
    if (talking !== best || best.line < 0) { best.line = 0; startConv(best, lastCtx); }
    else { best.line += 1; if (best.line >= best.conv.length) { best.conv.push(...shuffle(best.info.lines)); } }
    talking = best;
    return true;
  }
  /** 時間一下子跳了（在外殼裡第一次收到世界時間）：大家直接站到該在的地方，不用從中午的位置走過去。may 說這個人可不可以（seed-world.js 的 unseen），不可以的用走的；正在說話的不動。 */
  const arrange = (may) => { for (const npc of list) npc.mv.jump = npc === talking ? null : may; };
  // 外殼（seed-link.js）用的：走近時的一句招呼；說話時留在原地、面向玩家（null：放開）。不排台詞，但第一次見面照樣算進任務
  const murmur = (npc) => { const l = lastCtx?.q && !lastCtx.q.met(npc.key) ? pick(npc.info.first) : greeting(npc.info, npc.mv.goal?.mode, lastCtx); return typeof l === 'function' ? l(lastCtx) : l; };
  const hold = (npc) => { if (talking && !npc) talking.line = -1; talking = npc; if (npc) { npc.line = 0; if (lastCtx) startConv(npc, lastCtx); else npc.conv = []; } };      // 還沒走第一格就在說話：重新載入前就開始的，那時已經算過
  return { update, tryTalk, list, nav, arrange, murmur, hold };
}

function buildShield() {
  const g = new THREE.Group();
  const face = new THREE.CylinderGeometry(0.9, 0.9, 1.15, 24, 1, true, -0.38, 0.76);
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x6a1c16, roughness: 0.7, side: THREE.DoubleSide });
  const m = new THREE.Mesh(face, faceMat); m.position.set(0, 0.6, -0.86); g.add(m);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 0.4, metalness: 0.85 });
  for (const y of [0.03, 1.17]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.018, 5, 20, 0.76), rimMat); r.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.38); r.position.set(0, y, -0.86); g.add(r); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.15, 0.03), rimMat); e.position.set(Math.sin(0.38 * s) * 0.9, 0.6, Math.cos(0.38) * 0.9 - 0.86); g.add(e); }
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), rimMat); boss.rotation.x = Math.PI / 2; boss.position.set(0, 0.62, 0.05); g.add(boss);
  const clawMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.5, metalness: 0.6 });
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.01), clawMat); c.position.set(-0.11 + k * 0.11, 0.85, 0.045); c.rotation.z = 0.12; g.add(c); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** 第六階段（poi.js）：草原上不走動的人物（驛站商人、牧羊人）共用這裡的身體雕塑與小道具材質。 */
export function makeFigure(o, extraBody) { return rig(o, extraBody); }
export { attach as attachProp, M as PROP_MAT, K as FIG_K };
