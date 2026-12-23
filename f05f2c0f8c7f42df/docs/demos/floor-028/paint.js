// 第 028 層「狼之原」機制原型：執行時用 canvas 手繪的貼圖（不放任何圖片檔），以及岩石／苔蘚的世界座標著色。
// AI-assisted（Claude），human_curator: @clktease。
// 技法參考 docs/demos/floor-041/world.js 的 canvas 貼圖（未複製程式）：一張多層雜訊重複用在岩面、地面、苔蘚，
// 其他貼圖都是程序畫出來的筆觸（針葉、花、蕨、樹皮、旗面、符文）。
import * as THREE from '../../../vendor/three/build/three.module.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rnd = mulberry(2028);
const memo = {};
const once = (key, fn) => memo[key] || (memo[key] = fn());

export function canvasTexture(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 多層雜訊（R、G、B 三個獨立通道，可無縫重複）。 */
export const noiseTexture = () => once('noise', () => canvasTexture(256, 256, (c, n) => {
  c.fillStyle = '#808080'; c.fillRect(0, 0, n, n);
  c.imageSmoothingEnabled = true;
  for (let k = 4; k <= 256; k *= 2) {
    const l = document.createElement('canvas'); l.width = l.height = k;
    const a = l.getContext('2d'), d = a.createImageData(k, k);
    for (let j = 0; j < d.data.length; j += 4) { d.data[j] = rnd() * 255; d.data[j + 1] = rnd() * 255; d.data[j + 2] = rnd() * 255; d.data[j + 3] = 255; }
    a.putImageData(d, 0, 0);
    c.globalAlpha = k === 4 ? 1 : 0.34;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.drawImage(l, i * n, j * n, n, n);
  }
}, { srgb: false }));

// 水平可無縫：畫在 x 與 x±w
function wrapX(c, w, fn) { for (const o of [-w, 0, w]) { c.save(); c.translate(o, 0); fn(); c.restore(); } }

/** 玄武岩面：柱狀節理的縱向裂縫、橫向斷口、地衣斑點（灰階為主，用來調變原本的岩色）。 */
export const rockTexture = () => once('rock', () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#7b7873'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 30, v = rnd();
    c.fillStyle = v < 0.5 ? `rgba(40,38,40,${0.05 + rnd() * 0.08})` : `rgba(170,165,155,${0.04 + rnd() * 0.07})`;
    wrapX(c, w, () => { c.beginPath(); c.ellipse(x, y, r, r * (0.4 + rnd()), rnd() * 3, 0, 7); c.fill(); });
  }
  // 柱狀節理
  for (let i = 0; i < 13; i++) {
    let x = (i + rnd() * 0.6) * w / 13;
    const pts = [];
    for (let y = 0; y <= h; y += 16) { x += (rnd() - 0.5) * 3.5; pts.push([x, y]); }
    wrapX(c, w, () => {
      for (const [col, lw, dx] of [['rgba(185,180,170,0.55)', 1.5, 2.5], ['rgba(28,26,28,0.85)', 2.5 + rnd() * 2, 0]]) {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        pts.forEach(([px, py], k) => (k ? c.lineTo(px + dx, py) : c.moveTo(px + dx, py))); c.stroke();
      }
    });
  }
  // 橫向斷口
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w, y = rnd() * h, l = 10 + rnd() * 30;
    wrapX(c, w, () => {
      c.strokeStyle = 'rgba(25,24,26,0.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (rnd() - 0.5) * 6); c.stroke();
      c.strokeStyle = 'rgba(200,195,185,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x + l, y + 2); c.stroke();
    });
  }
  // 地衣
  for (let i = 0; i < 160; i++) {
    const x = rnd() * w, y = rnd() * h, col = rnd() < 0.7 ? '150,165,110' : '200,140,70';
    for (let k = 0; k < 8; k++) {
      const px = x + (rnd() - 0.5) * 14, py = y + (rnd() - 0.5) * 10;
      wrapX(c, w, () => { c.fillStyle = `rgba(${col},${0.25 + rnd() * 0.35})`; c.beginPath(); c.arc(px, py, 1 + rnd() * 2.6, 0, 7); c.fill(); });
    }
  }
}, { srgb: false }));

/** 樹皮：縱向深溝與淺脊。 */
export const barkTexture = () => once('bark', () => canvasTexture(256, 512, (c, w, h) => {
  c.fillStyle = '#5a4433'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    let x = rnd() * w; const pts = [];
    for (let y = -20; y <= h + 20; y += 12) { x += (rnd() - 0.5) * 6; pts.push([x, y]); }
    const dark = rnd() < 0.6;
    wrapX(c, w, () => {
      c.strokeStyle = dark ? `rgba(30,20,14,${0.5 + rnd() * 0.4})` : `rgba(140,112,88,${0.25 + rnd() * 0.3})`;
      c.lineWidth = dark ? 2 + rnd() * 4 : 1 + rnd() * 2; c.beginPath();
      pts.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke();
    });
  }
  for (let i = 0; i < 60; i++) {
    const x = rnd() * w, y = rnd() * h;
    c.fillStyle = 'rgba(25,18,12,0.6)'; c.fillRect(x, y, 6 + rnd() * 14, 2);
  }
}));

/** 年輪斷面（倒木、樹樁的切口）。 */
export const ringTexture = () => once('ring', () => canvasTexture(128, 128, (c, w) => {
  c.fillStyle = '#a07e58'; c.fillRect(0, 0, w, w);
  for (let r = 60; r > 2; r -= 3 + rnd() * 2) {
    c.strokeStyle = `rgba(90,62,38,${0.35 + rnd() * 0.3})`; c.lineWidth = 1 + rnd();
    c.beginPath(); c.ellipse(64 + (rnd() - 0.5) * 2, 64 + (rnd() - 0.5) * 2, r, r * 0.97, 0, 0, 7); c.stroke();
  }
  c.strokeStyle = 'rgba(60,40,25,0.8)'; c.lineWidth = 2;
  for (let i = 0; i < 5; i++) { const a = rnd() * 6.28; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); c.stroke(); }
  c.fillStyle = 'rgba(50,34,22,0.9)'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.lineWidth = 6; c.strokeStyle = '#4a3424'; c.stroke();
}, { repeat: false }));

/** 針葉樹一層枝條（由上往下看的放射狀枝葉，外緣鋸齒透明）。 */
export const needleTexture = () => once('needle', () => canvasTexture(512, 512, (c, n) => {
  const R = n * 0.49, cx = n / 2, cy = n / 2;
  c.fillStyle = '#16271f'; c.beginPath(); c.arc(cx, cy, R * 0.55, 0, 7); c.fill();
  const N = 30;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.12, len = R * (0.82 + rnd() * 0.18);
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let t = 0.15; t < 1; t += 0.018) {
      const bx = cx + ca * len * t, by = cy + sa * len * t;
      const nl = (1 - t * 0.65) * R * 0.16 * (0.7 + rnd() * 0.5);
      const shade = Math.min(1, t * 1.1 + rnd() * 0.25);
      const g = Math.round(38 + shade * 70), r = Math.round(22 + shade * 52), b = Math.round(30 + shade * 22);
      c.strokeStyle = `rgb(${r},${g},${b})`; c.lineWidth = 2.2 - t;
      for (const s of [-1, 1]) {
        const na = a + s * (0.95 + rnd() * 0.3);
        c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + Math.cos(na) * nl + ca * nl * 0.5, by + Math.sin(na) * nl + sa * nl * 0.5); c.stroke();
      }
    }
    c.strokeStyle = '#2b2219'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + ca * len * 0.8, cy + sa * len * 0.8); c.stroke();
  }
}, { repeat: false }));

/** 遠景樹林剪影帶（白色，材質再上色）。 */
export const treelineTexture = () => once('treeline', () => { const t = canvasTexture(1024, 256, (c, w, h) => {
  c.fillStyle = '#fff';
  c.fillRect(0, h * 0.82, w, h * 0.18);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w, th = h * (0.4 + rnd() * 0.5), tw = th * (0.3 + rnd() * 0.1), base = h * 0.86;
    wrapX(c, w, () => {
      c.beginPath(); c.moveTo(x, base - th);
      const tiers = 7;
      for (let k = 1; k <= tiers; k++) { const y = base - th + (th * k) / tiers; const ww = (tw * k) / tiers; c.lineTo(x + ww, y); c.lineTo(x + ww * 0.55, y - th / tiers * 0.25); }
      for (let k = tiers; k >= 1; k--) { const y = base - th + (th * k) / tiers; const ww = (tw * k) / tiers; c.lineTo(x - ww * 0.55, y - th / tiers * 0.25); c.lineTo(x - ww, y); }
      c.closePath(); c.fill();
    });
  }
}, { srgb: false }); t.wrapT = THREE.ClampToEdgeWrapping; return t; });

/** 花卉圖集 2×2：柳蘭（洋紅穗）、蓍草（白色繖房）、風鈴草（藍紫垂鈴）、山金車（黃菊）。 */
export const flowerAtlas = () => once('flowers', () => canvasTexture(512, 512, (c) => {
  const cell = 256;
  const stem = (x0, y0, x1, y1, col = '#4f6b2c', lw = 2.5) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + (rnd() - 0.5) * 20, (y0 + y1) / 2, x1, y1); c.stroke(); };
  const leaf = (x, y, a, l, col = '#4a6a2a') => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.ellipse(0, -l / 2, l * 0.14, l / 2, 0, 0, 7); c.fill(); c.restore(); };
  // 0 柳蘭
  c.save(); c.translate(0, 0);
  for (let s = 0; s < 4; s++) {
    const x = 70 + s * 38 + (rnd() - 0.5) * 16, top = 30 + rnd() * 50;
    stem(128, 252, x, top + 70, '#58452e', 3);
    for (let k = 0; k < 6; k++) leaf(128 + (x - 128) * (k / 7), 240 - k * 26, (rnd() - 0.5) * 1.4, 34, '#3f5f27');
    for (let k = 0; k < 16; k++) {
      const y = top + k * 6, px = x + (rnd() - 0.5) * 14 * (k / 16 + 0.3);
      c.fillStyle = k < 4 ? '#8a2a62' : rnd() < 0.5 ? '#c4428c' : '#e070ad';
      c.beginPath(); c.arc(px, y, 4 + (k / 16) * 4, 0, 7); c.fill();
    }
  }
  c.restore();
  // 1 蓍草
  c.save(); c.translate(cell, 0);
  for (let s = 0; s < 4; s++) {
    const x = 60 + s * 45 + (rnd() - 0.5) * 18, top = 60 + rnd() * 50;
    stem(128, 252, x, top, '#5b6a3a', 2.5);
    for (let k = 0; k < 5; k++) leaf(128 + (x - 128) * (k / 6), 235 - k * 30, (rnd() - 0.5) * 1.6, 26, '#56713a');
    for (let k = 0; k < 40; k++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 26;
      c.fillStyle = rnd() < 0.2 ? '#cfc5ad' : '#f4eee0';
      c.beginPath(); c.arc(x + Math.cos(a) * r, top + Math.sin(a) * r * 0.45, 3.2, 0, 7); c.fill();
    }
  }
  c.restore();
  // 2 風鈴草
  c.save(); c.translate(0, cell);
  for (let s = 0; s < 5; s++) {
    const x = 50 + s * 38 + (rnd() - 0.5) * 16, top = 50 + rnd() * 70;
    stem(128, 252, x, top, '#4e6a32', 1.8);
    for (let k = 0; k < 3; k++) {
      const bx = x + (k - 1) * 12, by = top + k * 22;
      c.fillStyle = k % 2 ? '#6b63cc' : '#8c82e8';
      c.beginPath(); c.moveTo(bx - 7, by + 14); c.quadraticCurveTo(bx - 8, by, bx, by - 2); c.quadraticCurveTo(bx + 8, by, bx + 7, by + 14); c.lineTo(bx + 9, by + 17); c.lineTo(bx - 9, by + 17); c.closePath(); c.fill();
    }
  }
  c.restore();
  // 3 山金車
  c.save(); c.translate(cell, cell);
  for (let s = 0; s < 4; s++) {
    const x = 60 + s * 44 + (rnd() - 0.5) * 16, top = 60 + rnd() * 60;
    stem(128, 252, x, top, '#4d6a2c', 2.6);
    leaf(128, 250, -0.6, 50, '#47662a'); leaf(128, 250, 0.7, 46, '#47662a');
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * 6.28;
      c.fillStyle = k % 2 ? '#f2c230' : '#e9a91c';
      c.save(); c.translate(x, top); c.rotate(a); c.beginPath(); c.ellipse(0, -12, 4.2, 12, 0, 0, 7); c.fill(); c.restore();
    }
    c.fillStyle = '#b5671a'; c.beginPath(); c.arc(x, top, 6.5, 0, 7); c.fill();
  }
  c.restore();
}, { repeat: false }));

/** 蕨葉（單片羽狀複葉）。 */
export const fernTexture = () => once('fern', () => canvasTexture(128, 256, (c, w, h) => {
  const pts = [];
  for (let t = 0; t <= 1; t += 0.025) pts.push([w / 2 + Math.sin(t * 2.2) * 8, h - t * h * 0.97]);
  for (let i = 2; i < pts.length - 1; i++) {
    const [x, y] = pts[i], t = i / pts.length, l = (1 - t) * 46 + 6;
    const g = Math.round(80 + t * 70), r = Math.round(45 + t * 60);
    c.fillStyle = `rgb(${r},${g},40)`;
    for (const s of [-1, 1]) {
      c.save(); c.translate(x, y); c.rotate(s * (1.2 - t * 0.5));
      c.beginPath(); c.moveTo(0, 0);
      for (let k = 0; k <= 6; k++) { const u = k / 6; c.lineTo(s * 0 + (k % 2 ? 4 : 6) * (1 - u), -u * l); }
      for (let k = 6; k >= 0; k--) { const u = k / 6; c.lineTo(-(k % 2 ? 2 : 3) * (1 - u), -u * l); }
      c.fill(); c.restore();
    }
  }
  c.strokeStyle = '#3c4a22'; c.lineWidth = 2; c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
}, { repeat: false }));

/** 遺跡哨的軍旗：深紅布、金邊、淺色風玫瑰紋，下緣撕裂。 */
export const bannerTexture = (hue = 0) => once('banner' + hue, () => canvasTexture(256, 512, (c, w, h) => {
  c.fillStyle = hue ? '#2b3148' : '#6a1a1c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,230,200'},${rnd() * 0.06})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 6 + rnd() * 18); }
  c.strokeStyle = '#b48a3c'; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, h - 70);
  c.lineWidth = 3; c.strokeRect(30, 30, w - 60, h - 102);
  // 風玫瑰
  const cx = w / 2, cy = h * 0.4;
  c.fillStyle = '#e3d6b4'; c.strokeStyle = '#e3d6b4'; c.lineWidth = 4;
  c.beginPath(); c.arc(cx, cy, 62, 0, 7); c.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, L = k % 2 ? 48 : 92, s = k % 2 ? 9 : 14;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
    c.lineTo(cx + Math.cos(a + 1.57) * s, cy + Math.sin(a + 1.57) * s); c.lineTo(cx, cy);
    c.lineTo(cx + Math.cos(a - 1.57) * s, cy + Math.sin(a - 1.57) * s); c.closePath(); c.fill();
  }
  c.fillStyle = hue ? '#2b3148' : '#6a1a1c'; c.beginPath(); c.arc(cx, cy, 10, 0, 7); c.fill();
  // 三道爪痕
  c.strokeStyle = 'rgba(20,8,8,0.6)'; c.lineWidth = 7;
  for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(60 + k * 26, h * 0.62); c.lineTo(110 + k * 26, h * 0.8); c.stroke(); }
  // 撕裂的下緣、磨損
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w; x += 12) c.lineTo(x, h - 40 - rnd() * 60);
  c.lineTo(w, h); c.closePath(); c.fill();
  for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(rnd() * w, h * 0.3 + rnd() * h * 0.5, 2 + rnd() * 6, 0, 7); c.fill(); }
  c.globalCompositeOperation = 'source-over';
}, { repeat: false }));

/** 刻符石碑面：粗石＋刻入的角狀符文（暗槽＋亮邊）。 */
export const runeTexture = () => once('rune', () => canvasTexture(256, 512, (c, w, h) => {
  c.fillStyle = '#8d877b'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,38,36' : '200,195,185'},${rnd() * 0.12})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 2 + rnd() * 16, 0, 7); c.fill(); }
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 4; col++) {
      if (rnd() < 0.15) continue;
      const x = 34 + col * 52, y = 40 + row * 50;
      const strokes = 2 + Math.floor(rnd() * 3);
      const segs = [];
      for (let s = 0; s < strokes; s++) segs.push([x + rnd() * 26, y + rnd() * 10, x + rnd() * 26, y + 24 + rnd() * 14]);
      segs.push([x + 13, y, x + 13, y + 38]);
      for (const [col2, dx, lw] of [['rgba(225,220,205,0.7)', 1.5, 3], ['rgba(35,30,28,0.9)', 0, 3.5]]) {
        c.strokeStyle = col2; c.lineWidth = lw;
        segs.forEach(([a, b, cc, d]) => { c.beginPath(); c.moveTo(a + dx, b + dx); c.lineTo(cc + dx, d + dx); c.stroke(); });
      }
    }
  }
  // 裂縫與苔痕
  c.strokeStyle = 'rgba(30,28,26,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.7, 0);
  for (let y = 0; y < h * 0.6; y += 20) c.lineTo(w * 0.7 + (rnd() - 0.5) * 30, y); c.stroke();
  const g = c.createLinearGradient(0, h, 0, h * 0.6); g.addColorStop(0, 'rgba(70,90,40,0.75)'); g.addColorStop(1, 'rgba(70,90,40,0)');
  c.fillStyle = g; c.fillRect(0, h * 0.6, w, h * 0.4);
}));

/** 地面上的柔和接觸陰影。 */
export const blobTexture = () => once('blob', () => canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.55, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
}, { repeat: false, srgb: false }));

/**
 * 岩面著色：世界座標三平面投影的岩紋＋朝上面的苔蘚（雜訊打散邊界）＋底部濕暗。
 * 適用一般 Mesh 與 InstancedMesh（MeshStandardMaterial / MeshLambertMaterial）。
 */
export function paintRock(mat, { scale = 0.12, moss = 0.8, mossColor = 0x4c5a2a, strength = 1, wet = 0.3, mossFrom = 0.42, tex = null } = {}) {
  const uniforms = {
    uRock: { value: tex || rockTexture() }, uNoise: { value: noiseTexture() }, uRockScale: { value: scale },
    uMoss: { value: moss }, uMossCol: { value: new THREE.Color(mossColor) }, uRockK: { value: strength }, uWet: { value: wet }, uMossFrom: { value: mossFrom }
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vRockW;\nvarying vec3 vRockN;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 rw = vec4(transformed, 1.0);
      vec3 rn = objectNormal;
      #ifdef USE_INSTANCING
        rw = instanceMatrix * rw;
        rn = mat3(instanceMatrix) * rn;
      #endif
      rw = modelMatrix * rw;
      vRockW = rw.xyz;
      vRockN = normalize(mat3(modelMatrix) * rn);`);
    sh.fragmentShader = `varying vec3 vRockW;\nvarying vec3 vRockN;\nuniform sampler2D uRock;\nuniform sampler2D uNoise;\nuniform float uRockScale;\nuniform float uMoss;\nuniform vec3 uMossCol;\nuniform float uRockK;\nuniform float uWet;\nuniform float uMossFrom;\n`
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 bw = pow(abs(vRockN), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 p = vRockW * uRockScale;
        vec3 rk = texture2D(uRock, p.zy * vec2(1.0, 0.5)).rgb * bw.x + texture2D(uRock, p.xz).rgb * bw.y + texture2D(uRock, p.xy * vec2(1.0, 0.5)).rgb * bw.z;
        diffuseColor.rgb *= mix(vec3(1.0), rk * 2.05, uRockK);
        vec3 nz = texture2D(uNoise, vRockW.xz * 0.05 + vRockW.y * 0.02).rgb;
        float n2 = texture2D(uNoise, vRockW.xz * 0.37 + vRockW.y * 0.11).g;
        float moss = smoothstep(uMossFrom, uMossFrom + 0.3, vRockN.y + (nz.r - 0.5) * 0.7 + (n2 - 0.5) * 0.3) * uMoss;
        diffuseColor.rgb = mix(diffuseColor.rgb, uMossCol * (0.65 + 0.7 * nz.g) * (0.8 + 0.4 * n2), moss);
        diffuseColor.rgb *= 1.0 - uWet * (1.0 - smoothstep(-0.2, 0.6, vRockN.y)) * (0.5 + 0.5 * nz.b);
      }`);
  };
  mat.customProgramCacheKey = () => 'rock-' + (prev ? 'p' : '') + mat.type;
  return mat;
}

/**
 * 世界座標風化（疊在 paintRock 之後，參考第 41 層 harbour.js 的 onBeforeCompile 做舊）：
 * 大尺度冷暖石色交錯、牆腳返潮（偏暗偏綠）、雨水垂直流痕（或鐵鏽色流痕）、朝上面日曬褪色。
 * base＝地面高度（返潮從這裡往上 1–1.7 m）；base 很低（如 -1e3）時等於關掉返潮。
 */
export function weatherStone(mat, { base = 0, damp = 1, streak = 1, stain = 0x000000, warmCool = 1, bleach = 0.5 } = {}) {
  const u = {
    uWBase: { value: base }, uWDamp: { value: damp }, uWStreak: { value: streak }, uWStain: { value: new THREE.Color(stain) },
    uWWarm: { value: warmCool }, uWBleach: { value: bleach }
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);       // 需要 paintRock 先宣告 vRockW／vRockN／uNoise
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform float uWBase;\nuniform float uWDamp;\nuniform float uWStreak;\nuniform vec3 uWStain;\nuniform float uWWarm;\nuniform float uWBleach;\n'
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float hb = vRockW.y - uWBase;
        float nA = texture2D(uNoise, vRockW.xz * 0.031 + vRockW.y * 0.013).r;
        float nB = texture2D(uNoise, vRockW.zx * 0.011 - vRockW.y * 0.007).g;
        float nS = texture2D(uNoise, vec2((vRockW.x + vRockW.z) * 0.37, vRockW.y * 0.018)).g;
        float side = 1.0 - abs(vRockN.y);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.9, 0.96, 1.08), vec3(1.1, 1.0, 0.84), smoothstep(0.32, 0.68, nA * 0.7 + nB * 0.6)), uWWarm);
        float dampK = (1.0 - smoothstep(0.0, 1.0 + 0.7 * nA, hb)) * side * uWDamp;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.66, 0.56), dampK);
        float st = smoothstep(0.56, 0.82, nS) * side * smoothstep(0.4, 2.2, hb) * uWStreak;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.72), uWStain * 1.6, step(0.001, uWStain.r + uWStain.g)), st * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.16 + 0.015, smoothstep(0.55, 0.95, vRockN.y) * uWBleach);
      }`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => 'w' + (key ? key() : '') + (stain ? 's' : '');
  return mat;
}

/** 風化木：灰褐木紋、節眼、乾裂（柵欄、桿、木箱）。 */
export const woodTexture = () => once('wood', () => canvasTexture(256, 512, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#6b5a48'); g.addColorStop(0.5, '#7d6a55'); g.addColorStop(1, '#665443');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    let x = rnd() * w; const pts = [];
    for (let y = -10; y <= h + 10; y += 10) { x += (rnd() - 0.5) * 2.5; pts.push([x, y]); }
    wrapX(c, w, () => {
      c.strokeStyle = rnd() < 0.5 ? `rgba(40,30,22,${0.2 + rnd() * 0.4})` : `rgba(170,155,135,${0.15 + rnd() * 0.25})`;
      c.lineWidth = 0.6 + rnd() * 1.6; c.beginPath(); pts.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke();
    });
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd() * w, y = rnd() * h;
    wrapX(c, w, () => {
      c.fillStyle = 'rgba(45,32,22,0.8)'; c.beginPath(); c.ellipse(x, y, 4 + rnd() * 4, 9 + rnd() * 8, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(60,45,32,0.6)'; c.lineWidth = 1.2;
      for (let r = 1; r < 4; r++) { c.beginPath(); c.ellipse(x, y, 6 + r * 4, 12 + r * 7, 0, 0, 7); c.stroke(); }
    });
  }
  for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h; c.fillStyle = 'rgba(25,18,12,0.7)'; c.fillRect(x, y, 1.5, 20 + rnd() * 60); }
  // 灰白風化斑
  for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(190,185,175,${rnd() * 0.08})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 3 + rnd() * 14, 0, 7); c.fill(); }
}));

/** 帳篷帆布：米褐底、縫線、補丁、下緣泥漬。 */
export const clothTexture = () => once('cloth', () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#a8957a'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.03})`; c.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 3) { c.fillStyle = `rgba(255,240,220,${0.02 + rnd() * 0.03})`; c.fillRect(x, 0, 1, h); }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(80,60,40,${rnd() * 0.08})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 10 + rnd() * 50, 0, 7); c.fill(); }
  // 布幅接縫
  for (const x of [128, 256, 384]) {
    c.fillStyle = 'rgba(70,55,40,0.35)'; c.fillRect(x - 3, 0, 6, h);
    c.strokeStyle = 'rgba(240,230,210,0.6)'; c.setLineDash([6, 5]); c.lineWidth = 1.5;
    for (const dx of [-6, 6]) { c.beginPath(); c.moveTo(x + dx, 0); c.lineTo(x + dx, h); c.stroke(); }
    c.setLineDash([]);
  }
  // 補丁
  for (let i = 0; i < 4; i++) {
    const x = rnd() * (w - 90), y = rnd() * (h - 120), pw = 40 + rnd() * 50, ph = 40 + rnd() * 50;
    c.fillStyle = ['#7a6a52', '#8d7a5c', '#6c5d4a', '#9c8664'][i]; c.fillRect(x, y, pw, ph);
    c.strokeStyle = 'rgba(40,30,20,0.7)'; c.setLineDash([4, 4]); c.lineWidth = 2; c.strokeRect(x + 3, y + 3, pw - 6, ph - 6); c.setLineDash([]);
  }
  const g = c.createLinearGradient(0, h, 0, h * 0.7); g.addColorStop(0, 'rgba(60,45,30,0.75)'); g.addColorStop(1, 'rgba(60,45,30,0)');
  c.fillStyle = g; c.fillRect(0, h * 0.7, w, h * 0.3);
}));

/** 繩索：斜向絞股。 */
export const ropeTexture = () => once('rope', () => canvasTexture(64, 64, (c, w) => {
  c.fillStyle = '#8f7a58'; c.fillRect(0, 0, w, w);
  c.strokeStyle = 'rgba(60,45,28,0.8)'; c.lineWidth = 5;
  for (let i = -w; i < w * 2; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + w, w); c.stroke(); }
  c.strokeStyle = 'rgba(200,180,140,0.5)'; c.lineWidth = 2;
  for (let i = -w; i < w * 2; i += 16) { c.beginPath(); c.moveTo(i + 5, 0); c.lineTo(i + w + 5, w); c.stroke(); }
}));

/** 旗面：wind＝赭黃底黑色雙 V；black＝撕裂黑旗、白色三道爪痕。 */
export const flagTexture = (kind) => once('flag-' + kind, () => canvasTexture(256, 160, (c, w, h) => {
  c.fillStyle = kind === 'wind' ? '#c39a3c' : '#151313'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1200; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,240,210'},${rnd() * 0.07})`; c.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 20, 1 + rnd() * 2); }
  if (kind === 'wind') {
    c.fillStyle = '#2a211a';
    for (const x of [70, 140]) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x + 50, h / 2); c.lineTo(x, h - 10); c.lineTo(x + 22, h / 2); c.closePath(); c.fill(); }
    c.fillStyle = '#7a5a24'; c.fillRect(0, 0, 14, h);
  } else {
    c.strokeStyle = '#d8d2c4'; c.lineWidth = 9; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(80 + k * 28, 30); c.quadraticCurveTo(100 + k * 28, 80, 90 + k * 28, 130); c.stroke(); }
    c.fillStyle = '#3a3330'; c.fillRect(0, 0, 14, h);
  }
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.moveTo(w, 0);
  for (let y = 0; y <= h; y += 10) c.lineTo(w - (kind === 'wind' ? 6 : 14) - rnd() * (kind === 'wind' ? 14 : 46), y);
  c.lineTo(w, h); c.closePath(); c.fill();
  if (kind !== 'wind') for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(60 + rnd() * 170, rnd() * h, 2 + rnd() * 5, 0, 7); c.fill(); }
  c.globalCompositeOperation = 'source-over';
}, { repeat: false }));

/** 程序火焰（交叉面片用）：雜訊往上流動、外焰紅內焰黃。 */
export function flameMaterial(uTime) {
  const uniforms = { uTime, uNoise: { value: noiseTexture() }, uStorm: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vSeed = modelMatrix[3][0] * 0.13 + modelMatrix[3][2] * 0.07 + position.x * 0.3; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform float uStorm;
      varying vec2 vUv; varying float vSeed;
      void main() {
        vec2 p = vUv;
        float n = texture2D(uNoise, vec2(p.x * 0.6 + vSeed, p.y * 0.5 - uTime * 0.9)).r;
        float n2 = texture2D(uNoise, vec2(p.x * 1.3 - vSeed, p.y * 1.1 - uTime * 1.7)).g;
        float w = (1.0 - p.y) * 0.42 + 0.06;
        float body = 1.0 - smoothstep(w * 0.6, w, abs(p.x - 0.5 + (n - 0.5) * 0.25 * p.y));
        float f = body * smoothstep(1.0, 0.25, p.y + (n2 - 0.5) * 0.5) * smoothstep(0.0, 0.08, p.y);
        vec3 c = mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.85, 0.45), smoothstep(0.2, 0.9, f));
        gl_FragColor = vec4(c * f * 1.6 * (1.0 - 0.6 * uStorm), f);
      }`
  });
  m.userData.uniforms = uniforms;
  return m;
}

/** 圓滑的石頭幾何（mergeVertices 後用雜訊推擠）。 */
export function pebbleGeometry(detail = 2, seed = 0, rough = 0.25, flat = 0.6) {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('normal'); base.deleteAttribute('uv');
  const g = mergeVerts(base);
  const p = g.attributes.position, v = new THREE.Vector3();
  const r = mulberry(seed * 977 + 13);
  const o = [r() * 10, r() * 10, r() * 10];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 2.1 + o[0]) * Math.sin(v.y * 2.7 + o[1]) * Math.sin(v.z * 2.3 + o[2]);
    const n2 = Math.sin(v.x * 5.3 + o[1]) * Math.sin(v.z * 4.7 + o[2]);
    v.multiplyScalar(1 + rough * n + rough * 0.4 * n2);
    if (v.y > 0) v.y *= flat; else v.y *= flat * 0.55;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
// 不依賴 addons：位置相同的頂點合併成一個
function mergeVerts(g) {
  const p = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}
